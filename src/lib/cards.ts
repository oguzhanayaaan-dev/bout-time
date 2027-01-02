import { addMonths, currentYM } from './finance'
import { live } from './store'
import type { AppData, Card, RateTier } from './types'

// Kredi kartı takibi: kullanıcının Excel'indeki tablo. Harcamalardan tamamen bağımsızdır;
// buradaki hiçbir değer gider toplamlarına girmez, oradaki giderler de buraya gelmez.

export const CARD_RATES_ID = 'card-rates'

// TCMB azami akdi faiz oranları (1 Ocak 2026, aylık %)
export const DEFAULT_TIERS: RateTier[] = [
  { upTo: 30000, rate: 3.25 },
  { upTo: 180000, rate: 3.75 },
  { upTo: null, rate: 4.25 },
]

export function cardTiers(data: AppData): RateTier[] {
  const t = (live(data.prefs).find((p) => p.id === CARD_RATES_ID)?.value as { tiers?: RateTier[] } | undefined)?.tiers
  return t?.length ? t : DEFAULT_TIERS
}

export function rateFor(total: number, tiers: RateTier[]): number {
  for (const t of tiers) if (t.upTo === null || total <= t.upTo) return t.rate
  return tiers.at(-1)?.rate ?? 0
}

export const cardMonthId = (cardId: string, month: string) => `${cardId}:${month}`

export interface CardRow {
  month: string
  installment?: number // Ay Borcu (Taksit) — elle
  other?: number // Diğer Giderler — elle
  payment?: number // Ödemeniz — elle; boşsa dönem borcunun tamamı ödenecek sayılır
  carried: number // Devreden Bakiye: önceki ayın kalanı + faizi
  total: number // Toplam Dönem Borcu
  rate: number // aylık %
  minPay: number
  remaining: number
  interest: number // bir sonraki aya eklenir
  belowMin: boolean
}

/** İlk kayıtlı aydan son kayıtlı aya (en az bu aya) kadar zincirleme hesap */
export function cardRows(data: AppData, card: Card): CardRow[] {
  const recs = new Map(
    live(data.cardMonths)
      .filter((c) => c.cardId === card.id)
      .map((c) => [c.month, c]),
  )
  const months = [...recs.keys(), currentYM()].sort()
  const first = recs.size ? [...recs.keys()].sort()[0] : months[0]
  const last = months[months.length - 1]
  const tiers = cardTiers(data)
  const rows: CardRow[] = []
  let carried = 0
  for (let m = first; m <= last; m = addMonths(m, 1)) {
    const r = recs.get(m)
    const total = (r?.installment ?? 0) + (r?.other ?? 0) + carried
    const rate = rateFor(total, tiers)
    const minPay = total * card.minPayRate
    const remaining = r?.payment === undefined ? 0 : Math.max(0, total - r.payment)
    const interest = (remaining * rate) / 100
    rows.push({
      month: m,
      installment: r?.installment,
      other: r?.other,
      payment: r?.payment,
      carried,
      total,
      rate,
      minPay,
      remaining,
      interest,
      belowMin: r?.payment !== undefined && r.payment < minPay - 0.005,
    })
    carried = remaining + interest
  }
  return rows
}
