import { addDays, todayISO, weekStart } from './dates'
import type { Activity, Category, LogEntry } from './types'

/** Bugünden (bugün boşsa dünden) geriye, en az bir kayıt olan ardışık gün sayısı */
export function streak(logs: LogEntry[], today = todayISO()): number {
  const days = new Set(logs.map((l) => l.date))
  let d = days.has(today) ? today : addDays(today, -1)
  let n = 0
  while (days.has(d)) {
    n++
    d = addDays(d, -1)
  }
  return n
}

export function minutesBy(logs: LogEntry[], activities: Activity[], from: string, to: string, cat?: Category): number {
  const catOf = new Map(activities.map((a) => [a.id, a.category]))
  return logs
    .filter((l) => l.date >= from && l.date <= to && (!cat || catOf.get(l.activityId) === cat))
    .reduce((s, l) => s + (l.minutes ?? 0), 0)
}

export function thisWeekRange(today = todayISO()): [string, string] {
  const s = weekStart(today)
  return [s, addDays(s, 6)]
}
