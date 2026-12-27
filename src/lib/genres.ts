import { getData, live, upsert } from './store'
import type { AppData } from './types'

export const GENRES_PREF = 'book-genres'
export const DEFAULT_GENRES = ['Felsefe', 'Tarih', 'Biyografi', 'Roman', 'Kişisel gelişim', 'Bilim', 'İş ve ekonomi', 'Siyaset']

/** Kullanıcının tür listesi + kitaplarda kullanılan ama listede olmayanlar */
export function bookGenres(data: AppData): string[] {
  const p = live(data.prefs).find((x) => x.id === GENRES_PREF)
  const list = Array.isArray(p?.value) ? (p!.value as string[]) : DEFAULT_GENRES
  const used = live(data.books).flatMap((b) => b.genres ?? [])
  return [...new Set([...list, ...used])]
}

export function saveGenres(list: string[]) {
  upsert('prefs', { id: GENRES_PREF, value: [...new Set(list.map((g) => g.trim()).filter(Boolean))] })
}

export function addGenre(name: string) {
  const g = name.trim()
  if (!g) return
  const list = bookGenres(getData())
  if (!list.some((x) => x.toLocaleLowerCase('tr-TR') === g.toLocaleLowerCase('tr-TR'))) saveGenres([...list, g])
}

/** Türü yeniden adlandır (to verilirse) ya da sil; kitaplardaki etiketleri de günceller */
export function renameGenre(from: string, to?: string) {
  const data = getData()
  const target = to?.trim()
  for (const b of live(data.books)) {
    if (!b.genres?.includes(from)) continue
    const next = [...new Set(b.genres.map((g) => (g === from ? target : g)).filter((g): g is string => !!g))]
    upsert('books', { ...b, genres: next.length ? next : undefined })
  }
  saveGenres(bookGenres(getData()).flatMap((g) => (g === from ? (target ? [target] : []) : [g])))
}
