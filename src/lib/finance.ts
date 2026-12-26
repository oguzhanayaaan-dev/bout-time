import { live } from './store'
import { addDays, toISODate } from './dates'
import type { AppData, Card, CardMonth, FinanceSettings, RateTier } from './types'

export const FIN_SETTINGS_ID = 'fin-settings'

// TCMB azami akdi faiz oranları (1 Ocak 2026, aylık) — kullanıcının Excel'indeki tablo.
export const DEFAULT_FIN: FinanceSettings = {
  tiers: [
    { upTo: 30000, rate: 3.25 },
    { upTo: 180000, rate: 3.75 },
    { upTo: null, rate: 4.25 },
  ],
  interestTax: 0,
  periodStartDay: 1,
  categories: ['Market', 'Yeme-içme', 'Fatura', 'Kira', 'Ulaşım', 'Sağlık', 'Giyim', 'Eğitim', 'Eğlence', 'Abonelik', 'Teknoloji', 'Diğer'],
}

export function finSettings(data: AppData): FinanceSettings {
  const p = live(data.prefs).find((x) => x.id === FIN_SETTINGS_ID)
  return { ...DEFAULT_FIN, ...((p?.value as Partial<FinanceSettings>) ?? {}) }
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

// ---------- Kredi kartı hesabı (Excel'deki "Kartların Takibi" mantığı) ----------

export function rateFor(total: number, tiers: RateTier[]): number {
  const sorted = [...tiers].sort((a, b) => (a.upTo ?? Infinity) - (b.upTo ?? Infinity))
  for (const t of sorted) if (t.upTo === null || total <= t.upTo) return t.rate
  return sorted[sorted.length - 1]?.rate ?? 0
}

/** Harcamanın hangi ayın ekstresine gireceği (hesap kesim gününe göre) */
export function statementMonth(date: string, cutDay?: number): string {
  const ym = ymOf(date)
  const day = Number(date.slice(8, 10))
  return cutDay && day > cutDay ? addMonths(ym, 1) : ym
}

export interface CardRow {
  month: string
  autoInstallment: number // uygulamaya girilen taksitli harcamalardan
  autoOther: number // uygulamaya girilen tek çekim harcamalardan
  installment: number // Ay Borcu (Taksit)
  other: number // Diğer Giderler
  carried: number // Devreden Bakiye (önceki ay kalan + faiz)
  total: number // Toplam Dönem Borcu
  rate: number // Akdi faiz oranı (%)
  minPay: number // Asgari ödeme
  payment: number // Ödemeniz (girilmediyse tam ödeme varsayılır)
  paymentEntered: boolean
  remaining: number // Kalan / Devreden
  interest: number // Faiz (bir sonraki aya eklenir)
  belowMin: boolean
}

export function cardCharges(data: AppData, card: Card): Map<string, { installment: number; other: number }> {
  const out = new Map<string, { installment: number; other: number }>()
  const add = (m: string, k: 'installment' | 'other', v: number) => {
    const cur = out.get(m) ?? { installment: 0, other: 0 }
    cur[k] += v
    out.set(m, cur)
  }
  for (const e of live(data.expenses)) {
    if (e.method !== card.id) continue
    const n = Math.max(1, e.installments ?? 1)
    const start = statementMonth(e.date, card.cutDay)
    if (n === 1) add(start, 'other', e.amount)
    else for (let i = 0; i < n; i++) add(addMonths(start, i), 'installment', e.amount / n)
  }
  return out
}

export function monthRecord(data: AppData, cardId: string, month: string): CardMonth | undefined {
  return live(data.cardMonths).find((c) => c.id === `${cardId}:${month}`)
}

/** Kartın ilk veri ayından `until` ayına kadar tüm satırları zincirleme hesaplar. */
export function computeCard(data: AppData, card: Card, until = currentYM()): CardRow[] {
  const fin = finSettings(data)
  const charges = cardCharges(data, card)
  const manual = live(data.cardMonths).filter((c) => c.cardId === card.id)
  const months = [...charges.keys(), ...manual.map((c) => c.month)].sort()
  if (!months.length) return []
  const last = months[months.length - 1] > until ? months[months.length - 1] : until
  const rows: CardRow[] = []
  let carried = 0
  for (let m = months[0]; m <= last; m = addMonths(m, 1)) {
    const auto = charges.get(m) ?? { installment: 0, other: 0 }
    const cm = manual.find((c) => c.month === m)
    const installment = auto.installment + (cm?.installment ?? 0)
    const other = auto.other + (cm?.other ?? 0)
    const total = installment + other + carried
    const rate = rateFor(total, fin.tiers)
    const minPay = total * card.minPayRate
    const paymentEntered = cm?.payment !== undefined
    const payment = paymentEntered ? cm!.payment! : total
    const remaining = Math.max(0, total - payment)
    const interest = remaining * (rate / 100) * (1 + fin.interestTax / 100)
    rows.push({
      month: m,
      autoInstallment: auto.installment,
      autoOther: auto.other,
      installment,
      other,
      carried,
      total,
      rate,
      minPay,
      payment,
      paymentEntered,
      remaining,
      interest,
      belowMin: paymentEntered && payment + 0.005 < minPay && total > 0,
    })
    carried = remaining + interest
  }
  return rows
}


// ---------- Bütçe dönemi (ör. 5'inden 5'ine) ----------

const daysIn = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
/** O ayda verilen gün; ay kısaysa son güne sabitlenir (31 → 30 Kasım) */
export const dateInMonth = (ym: string, day: number) => `${ym}-${String(Math.min(day, daysIn(ym))).padStart(2, '0')}`

/** Tarihin ait olduğu dönem: dönemin başladığı ay (YYYY-MM) */
export function periodOf(date: string, startDay: number): string {
  const ym = ymOf(date)
  return Number(date.slice(8, 10)) >= startDay ? ym : addMonths(ym, -1)
}

export function periodRange(p: string, startDay: number): [string, string] {
  const start = dateInMonth(p, startDay)
  const end = addDays(dateInMonth(addMonths(p, 1), startDay), -1)
  return [start, end]
}

export function periodLabel(p: string, startDay: number): string {
  if (startDay === 1) return monthLabel(p)
  const [s, e] = periodRange(p, startDay)
  const f = (d: string) => `${Number(d.slice(8, 10))} ${MONTHS_SHORT[Number(d.slice(5, 7)) - 1]}`
  return `${f(s)} – ${f(e)} ${e.slice(0, 4)}`
}

export const currentPeriod = (startDay: number) => periodOf(toISODate(new Date()), startDay)

// ---------- Nakit akışı ----------

export type FlowType = 'gelir' | 'harcama' | 'duzenli' | 'kart'

export interface FlowEvent {
  date: string
  label: string
  amount: number // + giriş, − çıkış
  type: FlowType
  refId: string
  category?: string
  ts?: number // aynı gün bakiye düzeltmesinden önce mi sonra mı girildi
  planned?: boolean // kart ödemesi tutarı girilmemiş, tahmin
}

export function recurringEvents(data: AppData, from: string, to: string): FlowEvent[] {
  const out: FlowEvent[] = []
  for (const r of live(data.recurring)) {
    for (let m = addMonths(ymOf(from), -1); m <= ymOf(to); m = addMonths(m, 1)) {
      if (r.startMonth && m < r.startMonth) continue
      if (r.endMonth && m > r.endMonth) continue
      const date = dateInMonth(m, r.day)
      if (date < from || date > to) continue
      out.push({
        date,
        label: r.name,
        amount: r.kind === 'gelir' ? r.amount : -r.amount,
        type: 'duzenli',
        refId: r.id,
        category: r.category,
      })
    }
  }
  return out
}

/** Ekstre ayına göre son ödeme tarihi */
export function dueDate(card: Card, statementMonth: string): string {
  const due = card.dueDay ?? Math.min(28, (card.cutDay ?? 1) + 10)
  const m = card.cutDay && due <= card.cutDay ? addMonths(statementMonth, 1) : statementMonth
  return dateInMonth(m, due)
}

export function cardPaymentEvents(data: AppData, from: string, to: string): FlowEvent[] {
  const out: FlowEvent[] = []
  for (const c of live(data.cards)) {
    for (const r of computeCard(data, c, addMonths(ymOf(to), 1))) {
      if (r.payment <= 0) continue
      const date = dueDate(c, r.month)
      if (date < from || date > to) continue
      out.push({
        date,
        label: `${c.name} kart ödemesi`,
        amount: -r.payment,
        type: 'kart',
        refId: `${c.id}:${r.month}`,
        planned: !r.paymentEntered,
      })
    }
  }
  return out
}

export function flowEvents(data: AppData, from: string, to: string): FlowEvent[] {
  const inRange = (d: string) => d >= from && d <= to
  const ev: FlowEvent[] = [
    ...live(data.incomes)
      .filter((i) => inRange(i.date))
      .map((i) => ({ date: i.date, label: i.name, amount: i.amount, type: 'gelir' as const, refId: i.id, ts: i.updatedAt })),
    ...live(data.expenses)
      .filter((e) => e.method === 'nakit' && inRange(e.date))
      .map((e) => ({ date: e.date, label: e.name, amount: -e.amount, type: 'harcama' as const, refId: e.id, category: e.category, ts: e.updatedAt })),
    ...recurringEvents(data, from, to),
    ...cardPaymentEvents(data, from, to),
  ]
  return ev.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export interface DayBalance {
  date: string
  balance: number | null // null: bu tarihten önce bakiye bilgisi yok
  events: FlowEvent[]
  anchor?: number
}

/**
 * Gün sonu bakiyeleri. En yakın bakiye düzeltmesinden başlar; aynı gün düzeltmeden sonra
 * girilen gelir/harcamalar düzeltmeye eklenir (öncekilerin bankaya yansıdığı varsayılır).
 */
export function balanceSeries(data: AppData, from: string, to: string): DayBalance[] {
  const anchors = live(data.balances).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.updatedAt - b.updatedAt))
  const startAnchor = [...anchors].reverse().find((a) => a.date < from)
  const walkFrom = startAnchor ? startAnchor.date : from
  const events = flowEvents(data, walkFrom, to)
  const out: DayBalance[] = []
  let bal: number | null = null
  for (let d = walkFrom; d <= to; d = addDays(d, 1)) {
    const dayEv = events.filter((e) => e.date === d)
    const anchor = [...anchors].reverse().find((a) => a.date === d)
    if (anchor) {
      // Düzeltmeden sonra girilen kayıtlar henüz bakiyeye yansımamış sayılır
      bal = anchor.amount + dayEv.filter((e) => e.ts !== undefined && e.ts > anchor.updatedAt).reduce((s, e) => s + e.amount, 0)
    } else if (bal !== null) {
      bal += dayEv.reduce((s, e) => s + e.amount, 0)
    }
    if (d >= from) out.push({ date: d, balance: bal, events: dayEv, anchor: anchor?.amount })
  }
  return out
}

// ---------- Harcama görünümü: alışveriş tarihine göre / ödemeye göre ----------

export type SpendMode = 'alisveris' | 'odeme'

export interface SpendItem {
  key: string
  date: string
  name: string
  amount: number
  category: string
  kind: 'exp' | 'rec' | 'card'
  refId: string // exp: harcama id, rec: düzenli kalem id, card: `${cardId}:${YYYY-MM}`
  cash: boolean // nakit/banka mı (kart değil)
  sub?: string // ör. "Taksit 2/6"
  cardName?: string
  installments?: number
}

/**
 * Bir tarih aralığındaki harcamalar.
 * alisveris: kart harcamaları alışveriş gününde, tam tutarıyla.
 * odeme: kart harcamaları ekstresinin son ödeme gününde; taksitliyse her ay o ayın taksiti.
 *        Kartlar sekmesinde elle girilen taksit/diğer tutarları da ödeme gününde yer alır.
 */
export function spendItems(data: AppData, from: string, to: string, mode: SpendMode): SpendItem[] {
  const out: SpendItem[] = []
  const cards = new Map(data.cards.map((c) => [c.id, c]))
  const inRange = (d: string) => d >= from && d <= to

  for (const e of live(data.expenses)) {
    const card = e.method === 'nakit' ? undefined : cards.get(e.method)
    const n = Math.max(1, e.installments ?? 1)
    const base = { name: e.name, category: e.category, kind: 'exp' as const, refId: e.id, cardName: card?.name, installments: n }
    if (e.method === 'nakit' || mode === 'alisveris') {
      if (inRange(e.date)) out.push({ ...base, key: e.id, date: e.date, amount: e.amount, cash: e.method === 'nakit' })
      continue
    }
    const c: Card = card ?? { id: e.method, name: 'Silinmiş kart', minPayRate: 0, createdAt: 0, updatedAt: 0 }
    const start = statementMonth(e.date, c.cutDay)
    for (let i = 0; i < n; i++) {
      const date = dueDate(c, addMonths(start, i))
      if (!inRange(date)) continue
      out.push({ ...base, key: `${e.id}#${i}`, date, amount: e.amount / n, cash: false, sub: n > 1 ? `Taksit ${i + 1}/${n}` : 'Tek çekim' })
    }
  }

  for (const ev of recurringEvents(data, from, to)) {
    if (ev.amount >= 0) continue
    out.push({
      key: `${ev.refId}:${ev.date}`,
      date: ev.date,
      name: ev.label,
      amount: -ev.amount,
      category: ev.category ?? 'Diğer',
      kind: 'rec',
      refId: ev.refId,
      cash: true,
    })
  }

  if (mode === 'odeme') {
    for (const cm of live(data.cardMonths)) {
      const c = cards.get(cm.cardId)
      if (!c || c.deleted) continue
      const date = dueDate(c, cm.month)
      if (!inRange(date)) continue
      const manual = (cm.installment ?? 0) + (cm.other ?? 0)
      if (manual <= 0) continue
      out.push({
        key: `card:${cm.id}`,
        date,
        name: `${c.name} · elle girilen tutar`,
        amount: manual,
        category: 'Kart (elle girilen)',
        kind: 'card',
        refId: cm.id,
        cash: false,
        cardName: c.name,
      })
    }
  }
  return out
}

const MODE_KEY = 'bt-spend-mode'
export const loadSpendMode = (): SpendMode => (localStorage.getItem(MODE_KEY) === 'odeme' ? 'odeme' : 'alisveris')
export const saveSpendMode = (m: SpendMode) => localStorage.setItem(MODE_KEY, m)
