export const WEEKDAYS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi']
export const WEEKDAYS_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt']
/** Pazartesi ile başlayan hafta sırası */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0]

const pad = (n: number) => String(n).padStart(2, '0')

/** Yerel saate göre YYYY-MM-DD (toISOString UTC'ye çevirdiği için kullanılmaz). */
export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addDays(s: string, n: number): string {
  const d = parseISODate(s)
  d.setDate(d.getDate() + n)
  return toISODate(d)
}

export function formatLongDate(s: string): string {
  return parseISODate(s).toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' })
}

export function formatShortDate(s: string): string {
  return parseISODate(s).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })
}

/** Haftanın pazartesisi */
export function weekStart(s: string): string {
  const d = parseISODate(s)
  const offset = (d.getDay() + 6) % 7
  d.setDate(d.getDate() - offset)
  return toISODate(d)
}

export function formatMinutes(min: number): string {
  if (min < 60) return `${min} dk`
  const h = Math.floor(min / 60)
  const m = min % 60
  return m ? `${h} sa ${m} dk` : `${h} sa`
}
