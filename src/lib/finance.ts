import { live } from './store'
import type { AppData } from './types'

// Harcamalar: tek seferlik giderler + her ay tekrarlayan giderler (kira, abonelik...).
// Gelir, kart ve bakiye takibi yok; eski kayıtlar veride durur ama kullanılmaz.

export const FIN_SETTINGS_ID = 'fin-settings'
export const DEFAULT_CATEGORIES = ['Market', 'Yeme-içme', 'Fatura', 'Kira', 'Ulaşım', 'Sağlık', 'Giyim', 'Eğitim', 'Eğlence', 'Abonelik', 'Teknoloji', 'Diğer']

export function categories(data: AppData): string[] {
  const p = live(data.prefs).find((x) => x.id === FIN_SETTINGS_ID)
  const c = (p?.value as { categories?: string[] } | undefined)?.categories
  return c?.length ? c : DEFAULT_CATEGORIES
}

// ---------- Para biçimi ----------

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const nf0 = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 })

export const money = (n: number) => `${nf.format(n)} ₺`
export const money0 = (n: number) => `${nf0.format(n)} ₺`

/** "1.234,56", "1234,56", "1234.56", "1.500" (=1500) biçimlerini okur. */
export function parseMoney(s: string): number | undefined {
  let t = s.trim().replace(/\s|₺|TL/gi, '')
  if (!t) return undefined
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '')
  const n = Number(t)
  return Number.isFinite(n) ? n : undefined
}

/** Input'ta göstermek için: 1234.5 -> "1234,5" */
export const moneyInput = (n?: number) => (n === undefined ? '' : String(Math.round(n * 100) / 100).replace('.', ','))

// ---------- Aylar ----------

export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']
export const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']

export const ymOf = (date: string) => date.slice(0, 7)
export function addMonths(ym: string, n: number): string {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
export function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}
export function currentYM(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const daysIn = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
/** O ayda verilen gün; ay kısaysa son güne sabitlenir (31 → 30 Kasım) */
export const dateInMonth = (ym: string, day: number) => `${ym}-${String(Math.min(day, daysIn(ym))).padStart(2, '0')}`

// ---------- Giderler ----------

export interface SpendItem {
  date: string
  name: string
  amount: number
  category: string
  kind: 'exp' | 'rec' // tek seferlik | her ay
  refId: string
}

/** Bir ayın giderleri. Düzenli giderler bu aya kadar (dahil) sayılır; gelecek aylar boş kalır. */
export function monthItems(data: AppData, ym: string): SpendItem[] {
  const out: SpendItem[] = []
  for (const e of live(data.expenses)) {
    if (ymOf(e.date) === ym) out.push({ date: e.date, name: e.name, amount: e.amount, category: e.category, kind: 'exp', refId: e.id })
  }
  if (ym <= currentYM()) {
    for (const r of live(data.recurring)) {
      if (r.kind === 'gelir') continue
      if (r.startMonth && ym < r.startMonth) continue
      if (r.endMonth && ym > r.endMonth) continue
      out.push({ date: dateInMonth(ym, r.day), name: r.name, amount: r.amount, category: r.category ?? 'Diğer', kind: 'rec', refId: r.id })
    }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
}

export const sum = (items: { amount: number }[]) => items.reduce((s, i) => s + i.amount, 0)

/** Kategori toplamları, büyükten küçüğe */
export function byCategory(items: SpendItem[]): { name: string; total: number; items: SpendItem[] }[] {
  const m = new Map<string, SpendItem[]>()
  for (const i of items) m.set(i.category, [...(m.get(i.category) ?? []), i])
  return [...m.entries()].map(([name, list]) => ({ name, total: sum(list), items: list })).sort((a, b) => b.total - a.total)
}
