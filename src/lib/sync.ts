import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { canonical, getData, mergeData, onLocalChange, replaceData } from './store'
import type { AppData } from './types'

// Veriler, kullanıcının private GitHub reposunda tek bir JSON dosyası olarak tutulur.
// Token yalnızca bu cihazda saklanır, asla senkronize edilmez.

export interface SyncConfig {
  owner: string
  repo: string
  token: string
  branch: string
  path: string
}

export interface SyncStatus {
  config: SyncConfig | null
  state: 'off' | 'idle' | 'syncing' | 'error'
  lastSyncAt?: number
  error?: string
}

const CFG_KEY = 'bt-sync-cfg-v1'
const LAST_KEY = 'bt-sync-last-v1'

let status: SyncStatus = { config: null, state: 'off' }
const listeners = new Set<() => void>()

function setStatus(s: Partial<SyncStatus>) {
  status = { ...status, ...s }
  listeners.forEach((l) => l())
}

export function useSyncStatus(): SyncStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )
}

let timer: number | undefined
function scheduleSync(delay = 3000) {
  if (!status.config) return
  clearTimeout(timer)
  timer = window.setTimeout(() => void syncNow(), delay)
}

export async function initSync() {
  const config = (await get<SyncConfig>(CFG_KEY)) ?? null
  const lastSyncAt = await get<number>(LAST_KEY)
  setStatus({ config, state: config ? 'idle' : 'off', lastSyncAt })
  onLocalChange(() => scheduleSync())
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(500)
  })
  window.addEventListener('online', () => scheduleSync(500))
  if (config) scheduleSync(300)
}

/** Ayar, uygulama açılışında henüz yüklenmemiş olabilir: o durumda doğrudan cihazdan oku */
export async function getSyncConfig(): Promise<SyncConfig | null> {
  return status.config ?? (await get<SyncConfig>(CFG_KEY)) ?? null
}

export async function saveConfig(config: SyncConfig | null) {
  await set(CFG_KEY, config)
  setStatus({ config, state: config ? 'idle' : 'off', error: undefined })
  if (config) await syncNow()
}

// ---- GitHub Contents API ----

function b64EncodeUtf8(s: string): string {
  const bytes = new TextEncoder().encode(s)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}

function b64DecodeUtf8(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''))
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0))
  return new TextDecoder().decode(bytes)
}

function headers(cfg: SyncConfig): HeadersInit {
  return {
    Authorization: `Bearer ${cfg.token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  }
}

const api = (cfg: SyncConfig, p: string) => `https://api.github.com/repos/${cfg.owner}/${cfg.repo}${p}`

async function ghError(res: Response): Promise<Error> {
  let msg = `${res.status}`
  try {
    const j = await res.json()
    if (j.message) msg += ` — ${j.message}`
  } catch {
    /* yoksay */
  }
  if (res.status === 401) msg = 'Token geçersiz veya süresi dolmuş (401)'
  if (res.status === 404) msg = 'Repo bulunamadı ya da token bu repoya erişemiyor (404)'
  if (res.status === 403) msg = 'Yetki yok: token’a "Contents: Read and write" izni verilmeli (403)'
  return new Error(msg)
}

async function readRemote(cfg: SyncConfig): Promise<{ data: AppData | null; sha?: string }> {
  const res = await fetch(api(cfg, `/contents/${cfg.path}?ref=${encodeURIComponent(cfg.branch)}`), {
    headers: headers(cfg),
    cache: 'no-store',
  })
  if (res.status === 404) {
    // Dosya yok mu, repo mu yok? Repo'yu kontrol et.
    const repoRes = await fetch(api(cfg, ''), { headers: headers(cfg), cache: 'no-store' })
    if (!repoRes.ok) throw await ghError(repoRes)
    return { data: null }
  }
  if (!res.ok) throw await ghError(res)
  const j = await res.json()
  let content: string = j.content ?? ''
  if (j.encoding === 'none' || !content) {
    // 1 MB üstü dosyalar için blob API
    const blobRes = await fetch(api(cfg, `/git/blobs/${j.sha}`), { headers: headers(cfg), cache: 'no-store' })
    if (!blobRes.ok) throw await ghError(blobRes)
    content = (await blobRes.json()).content
  }
  return { data: JSON.parse(b64DecodeUtf8(content)) as AppData, sha: j.sha }
}

async function writeRemote(cfg: SyncConfig, data: AppData, sha?: string): Promise<Response> {
  return fetch(api(cfg, `/contents/${cfg.path}`), {
    method: 'PUT',
    headers: { ...headers(cfg), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: `veri: ${new Date().toLocaleString('tr-TR')}`,
      content: b64EncodeUtf8(canonical(data)),
      branch: cfg.branch,
      ...(sha ? { sha } : {}),
    }),
  })
}

let running: Promise<void> | null = null
let again = false

export function syncNow(): Promise<void> {
  if (!status.config) return Promise.resolve()
  if (running) {
    again = true // senkron sırasında yapılan değişiklik kaçmasın
    return running
  }
  running = doSync(status.config).finally(() => {
    running = null
    if (again) {
      again = false
      scheduleSync(500)
    }
  })
  return running
}

async function doSync(cfg: SyncConfig) {
  if (!navigator.onLine) return
  setStatus({ state: 'syncing' })
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      const remote = await readRemote(cfg)
      const merged = remote.data ? mergeData(getData(), remote.data) : getData()
      const mergedStr = canonical(merged)
      if (mergedStr !== canonical(getData())) await replaceData(merged)
      if (remote.data && mergedStr === canonical(remote.data)) break // GitHub zaten güncel
      const res = await writeRemote(cfg, merged, remote.sha)
      if (res.ok) break
      if (res.status === 409 || res.status === 422) continue // başka cihaz arada yazdı; tekrar dene
      throw await ghError(res)
    }
    const now = Date.now()
    await set(LAST_KEY, now)
    setStatus({ state: 'idle', lastSyncAt: now, error: undefined })
  } catch (e) {
    setStatus({ state: 'error', error: e instanceof Error ? e.message : String(e) })
  }
}
