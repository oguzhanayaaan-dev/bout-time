import type { AppData } from './types'
import { LEARNING_SEED } from './learning'

// updatedAt: 1 — GitHub'da daha yeni bir kopya varsa her zaman o kazanır.
export function seedData(): AppData {
  const a = (id: string, name: string, category: 'spor' | 'calisma', unit?: string) => ({
    id,
    name,
    category,
    unit,
    updatedAt: 1,
  })
  return {
    schema: 1,
    activities: [
      a('act-kosu', 'Koşu', 'spor', 'km'),
      a('act-fitness', 'Fitness', 'spor'),
      a('act-yuruyus', 'Yürüyüş', 'spor', 'km'),
      a('act-mm', 'SAP MM / Lojistik', 'calisma'),
      a('act-fiori', 'Fiori', 'calisma'),
      a('act-is', 'Integration Suite', 'calisma'),
      a('act-ariba', 'Ariba / SLP / Sourcing', 'calisma'),
    ],
    logs: [],
    program: [0, 1, 2, 3, 4, 5, 6].map((w) => ({ id: `day-${w}`, weekday: w, items: [], updatedAt: 1 })),
    books: [],
    notes: [],
    expenses: [],
    cards: [],
    cardMonths: [],
    incomes: [],
    recurring: [],
    balances: [],
    journal: [],
    sapState: [],
    learning: LEARNING_SEED.map((x) => ({ ...x, status: 'yok' as const, updatedAt: 1 })),
    prefs: [],
  }
}
