import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import { seedData } from './seed'
import { COLLECTION_KEYS, type AppData, type BaseRecord, type CollectionKey, type ItemOf } from './types'

const DATA_KEY = 'bt-data-v1'

let state: AppData = seedData()
const listeners = new Set<() => void>()
/** Kullanıcı bir şeyi değiştirdiğinde çağrılır (senkron modülü buna abone olur). */
const localChangeListeners = new Set<() => void>()

function emit() {
  listeners.forEach((l) => l())
}

function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function getData(): AppData {
  return state
}

export function useData(): AppData {
  return useSyncExternalStore(subscribe, getData)
}

export function onLocalChange(l: () => void) {
  localChangeListeners.add(l)
  return () => localChangeListeners.delete(l)
}

export async function initStore() {
  const saved = await get<AppData>(DATA_KEY)
  if (saved) state = normalize(saved)
  emit()
  // Tarayıcıdan, depolamanın kendiliğinden silinmemesini iste (iOS'ta ana ekran PWA'larında genelde verilir).
  navigator.storage?.persist?.().catch(() => {})
}

function normalize(d: Partial<AppData>): AppData {
  const base = seedData()
  const out = { ...base } as AppData
  for (const k of COLLECTION_KEYS) {
    out[k] = mergeCollection(base[k] as BaseRecord[], (d[k] ?? []) as BaseRecord[]) as never
  }
  return out
}

/** Dışarıdan (GitHub) gelen veriyi yerel durumla değiştir. */
export async function replaceData(d: AppData) {
  state = d
  await set(DATA_KEY, state)
  emit()
}

/** Yedek dosyasından içe aktar: mevcut verilerle birleştirir, hiçbir şeyi silmez. */
export function importData(d: Partial<AppData>) {
  commit(mergeData(state, normalize(d)))
}

function commit(next: AppData) {
  state = next
  emit()
  set(DATA_KEY, state).catch((e) => console.error('Kaydetme hatası', e))
  localChangeListeners.forEach((l) => l())
}

export function newId(prefix = ''): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
}

type Draft<K extends CollectionKey> = Omit<ItemOf<K>, 'updatedAt'>

export function upsert<K extends CollectionKey>(col: K, rec: Draft<K>) {
  const item = { ...rec, updatedAt: Date.now() } as ItemOf<K>
  const list = state[col] as ItemOf<K>[]
  const idx = list.findIndex((r) => r.id === item.id)
  const nextList = idx === -1 ? [...list, item] : list.map((r, i) => (i === idx ? item : r))
  commit({ ...state, [col]: nextList })
}

export function remove<K extends CollectionKey>(col: K, id: string) {
  const list = state[col] as ItemOf<K>[]
  const nextList = list.map((r) => (r.id === id ? { ...r, deleted: true, updatedAt: Date.now() } : r))
  commit({ ...state, [col]: nextList })
}

/** Silinmemiş kayıtlar */
export function live<T extends BaseRecord>(list: T[]): T[] {
  return list.filter((r) => !r.deleted)
}

// ---- Birleştirme ----

function mergeCollection<T extends BaseRecord>(a: T[], b: T[]): T[] {
  const map = new Map<string, T>()
  for (const r of a) map.set(r.id, r)
  for (const r of b) {
    const cur = map.get(r.id)
    if (!cur || r.updatedAt > cur.updatedAt) map.set(r.id, r)
  }
  return [...map.values()]
}

export function mergeData(a: AppData, b: AppData): AppData {
  const out = { schema: 1 } as AppData
  for (const k of COLLECTION_KEYS) {
    out[k] = mergeCollection((a[k] ?? []) as BaseRecord[], (b[k] ?? []) as BaseRecord[]) as never
  }
  return out
}

/** Sıralamadan bağımsız karşılaştırma için kararlı JSON */
export function canonical(d: AppData): string {
  const out: Record<string, unknown> = { schema: 1 }
  for (const k of COLLECTION_KEYS) {
    out[k] = [...((d[k] ?? []) as BaseRecord[])].sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0))
  }
  return JSON.stringify(out, null, 1)
}
