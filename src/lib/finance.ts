import { addDays } from './dates'
import { live } from './store'
import type { AppData, Card, CardMonth } from './types'

// Harcamalar: tek seferlik giderler + her ay tekrarlayan giderler (kira, abonelik...) + kart ekstreleri.
// Harcama yapıldığı ayda sayılır; kart ekstresi yalnızca "ne zaman ne kadar ödeyeceğim"i gösterir, gidere eklenmez.
// Gelir, bakiye ve faiz takibi yok; eski kayıtlar veride durur ama kullanılmaz.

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
  kind: 'exp' | 'rec' | 'ek' // tek seferlik | her ay | ekstreye elle girilen ek gider
  refId: string // 'ek' için CardMonth id'si
  sub?: string // ör. "2/6 taksit"
  method?: string
}

export const EK_CATEGORY = 'Ek giderler'

const monthDiff = (a: string, b: string) => (Number(a.slice(0, 4)) - Number(b.slice(0, 4))) * 12 + Number(a.slice(5, 7)) - Number(b.slice(5, 7))

/** Bir ayın giderleri. Gelecek aylarda düzenli giderler planlanan olarak yer alır. */
export function monthItems(data: AppData, ym: string): SpendItem[] {
  const out: SpendItem[] = []
  for (const e of live(data.expenses)) {
    // Taksitli alışveriş, alışveriş ayından başlayarak aylara bölünür
    const n = Math.max(1, e.installments ?? 1)
    const i = monthDiff(ym, ymOf(e.date))
    if (i < 0 || i >= n) continue
    out.push({
      date: i ? dateInMonth(ym, Number(e.date.slice(8, 10))) : e.date,
      name: e.name,
      amount: e.amount / n,
      category: e.category,
      kind: 'exp',
      refId: e.id,
      sub: n > 1 ? `${i + 1}/${n} taksit` : undefined,
      method: e.method,
    })
  }
  for (const r of live(data.recurring)) {
    if (r.kind === 'gelir') continue
    if (r.startMonth && ym < r.startMonth) continue
    if (r.endMonth && ym > r.endMonth) continue
    out.push({ date: dateInMonth(ym, r.day), name: r.name, amount: r.amount, category: r.category ?? 'Diğer', kind: 'rec', refId: r.id, method: r.method })
  }
  // Ek giderler, ekstre döneminin ortasının düştüğü ayda sayılır (3 Şubat kesimi → Ocak).
  // Silinen kartın geçmişteki ek giderleri de toplamda kalır.
  for (const cm of live(data.cardMonths)) {
    const card = data.cards.find((c) => c.id === cm.cardId)
    const ek = extraOf(cm)
    if (!card || !ek) continue
    const date = addDays(cutDate(card, cm.month), -15)
    if (ymOf(date) === ym) out.push({ date, name: `${card.name} ek giderler`, amount: ek, category: EK_CATEGORY, kind: 'ek', refId: cm.id, method: card.id })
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

// ---------- Kart ekstreleri ----------

// Kesim günü girilmemiş kart ay sonunda kesiliyor sayılır
const cutOf = (c: Card) => c.cutDay ?? 31
/** Son ödeme günü girilmemişse kesimden yaklaşık 10 gün sonrası */
const dueOf = (c: Card) => c.dueDay ?? (cutOf(c) + 10 > 28 ? Math.max(1, cutOf(c) + 10 - 30) : cutOf(c) + 10)
/** Son ödeme, kesimle aynı ayda mı (0) sonraki ayda mı (1) */
const payShift = (c: Card) => (dueOf(c) <= cutOf(c) ? 1 : 0)

/** Ekstre, kesildiği ayla anılır (YYYY-MM) */
export const cutDate = (c: Card, month: string) => dateInMonth(month, cutOf(c))
export const dueDate = (c: Card, month: string) => dateInMonth(addMonths(month, payShift(c)), dueOf(c))

/** Bu tarihteki harcama hangi ayın ekstresine girer */
export function statementMonth(c: Card, date: string): string {
  return Number(date.slice(8, 10)) > cutOf(c) ? addMonths(ymOf(date), 1) : ymOf(date)
}
/** Bu tarihteki harcama hangi ayda ödenir */
export const payMonth = (c: Card, date: string) => ymOf(dueDate(c, statementMonth(c, date)))

/** Elle girilen ek gider (eski sürümde elle girilen taksit de buna dahil) */
export const extraOf = (cm?: CardMonth) => (cm?.other ?? 0) + (cm?.installment ?? 0)
export const cardMonthId = (cardId: string, month: string) => `${cardId}:${month}`

export interface Statement {
  card: Card
  month: string // kesildiği ay
  cut: string
  due: string
  items: SpendItem[]
  single: number // tek çekim + her ay olanlar
  installments: number
  extra: number
  total: number
}

export function statement(data: AppData, card: Card, month: string): Statement {
  const items: SpendItem[] = []
  for (const e of live(data.expenses)) {
    if (e.method !== card.id) continue
    const n = Math.max(1, e.installments ?? 1)
    const i = monthDiff(month, statementMonth(card, e.date))
    if (i < 0 || i >= n) continue
    items.push({ date: e.date, name: e.name, amount: e.amount / n, category: e.category, kind: 'exp', refId: e.id, sub: n > 1 ? `${i + 1}/${n} taksit` : undefined })
  }
  // Düzenli giderler: dönem, önceki ayın kesiminden bu ayın kesimine kadar
  for (const m of [addMonths(month, -1), month]) {
    for (const r of live(data.recurring)) {
      if (r.kind === 'gelir' || r.method !== card.id) continue
      if ((r.startMonth && m < r.startMonth) || (r.endMonth && m > r.endMonth)) continue
      const date = dateInMonth(m, r.day)
      if (statementMonth(card, date) === month) items.push({ date, name: r.name, amount: r.amount, category: r.category ?? 'Diğer', kind: 'rec', refId: r.id })
    }
  }
  items.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const installments = sum(items.filter((i) => i.sub))
  const single = sum(items) - installments
  const extra = extraOf(live(data.cardMonths).find((c) => c.id === cardMonthId(card.id, month)))
  return { card, month, cut: cutDate(card, month), due: dueDate(card, month), items, single, installments, extra, total: single + installments + extra }
}

/** Bu ay ödenecek ekstreler (kart başına bir tane) */
export function statementsDue(data: AppData, ym: string): Statement[] {
  return live(data.cards)
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((c) => statement(data, c, addMonths(ym, -payShift(c))))
}
