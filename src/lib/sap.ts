import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { getSyncConfig } from './sync'

// SAP ajanı her sabah private veri reposuna data/sap.json yazar.
// Uygulama bu dosyayı senkron ayarlarındaki token ile okur ve cihazda önbelleğe alır.

export interface SapItem {
  id: string
  title: string
  link: string
  source: string
  date: string
  modules: string[]
  kind?: string
  mode: 'is' | 'gelisim'
  score: number
  summary: string
  why?: string
  text?: string
  ai: boolean
}

export interface SapFeed {
  updatedAt: string
  model?: string
  lastError?: string
  items: SapItem[]
}

interface SapStatus {
  feed: SapFeed | null
  loading: boolean
  error?: string
  fetchedAt?: number
}

const CACHE_KEY = 'bt-sap-v1'
let status: SapStatus = { feed: null, loading: false }
const listeners = new Set<() => void>()
const setStatus = (s: Partial<SapStatus>) => {
  status = { ...status, ...s }
  listeners.forEach((l) => l())
}

export function useSap(): SapStatus {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )
}

let cacheLoaded: Promise<void> | null = null
function loadCache() {
  cacheLoaded ??= get<{ feed: SapFeed; fetchedAt: number }>(CACHE_KEY).then((c) => {
    if (c && !status.feed) setStatus({ feed: c.feed, fetchedAt: c.fetchedAt })
  })
  return cacheLoaded
}

/** force değilse son 30 dakikada çekildiyse tekrar çekmez */
export async function refreshSap(force = false) {
  await loadCache()
  const cfg = await getSyncConfig()
  if (!cfg) {
    setStatus({ error: 'SAP akışı için önce Ayarlar’dan GitHub bağlantısını kur.' })
    return
  }
  if (status.loading) return
  if (!force && status.fetchedAt && Date.now() - status.fetchedAt < 30 * 60000) return
  if (!navigator.onLine) return
  setStatus({ loading: true })
  try {
    const path = cfg.path.replace(/[^/]*$/, '') + 'sap.json'
    const res = await fetch(
      `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/contents/${path}?ref=${encodeURIComponent(cfg.branch)}`,
      {
        headers: { Authorization: `Bearer ${cfg.token}`, Accept: 'application/vnd.github.raw+json', 'X-GitHub-Api-Version': '2022-11-28' },
        cache: 'no-store',
      },
    )
    if (res.status === 404) throw new Error('Ajan henüz veri üretmedi.')
    if (!res.ok) throw new Error(`GitHub ${res.status}`)
    const feed = (await res.json()) as SapFeed
    const fetchedAt = Date.now()
    await set(CACHE_KEY, { feed, fetchedAt })
    setStatus({ feed, fetchedAt, loading: false, error: undefined })
  } catch (e) {
    setStatus({ loading: false, error: e instanceof Error ? e.message : String(e) })
  }
}

export const sapStateId = (itemId: string) => `sap-${itemId}`

export const KIND_LABEL: Record<string, string> = {
  ogretici: 'Öğretici',
  surum: 'Yenilik',
  haber: 'Haber',
  cozum: 'Çözüm',
  gorus: 'Görüş',
}

export const FEED_MODULES = ['MM', 'EWM', 'SD', 'PP', 'PM', 'Fiori', 'Integration Suite', 'Ariba', 'S/4HANA', 'BTP']
