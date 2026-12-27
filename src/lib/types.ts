// Her kayıt id + updatedAt taşır; silinenler "deleted" ile işaretlenir (tombstone).
// Böylece telefon ve GitHub'daki kopya kayıt kayıt birleştirilebilir.
export interface BaseRecord {
  id: string
  updatedAt: number
  deleted?: boolean
}

export type Category = 'spor' | 'calisma'

export interface Activity extends BaseRecord {
  name: string
  category: Category
  /** Süre dışında ölçülen miktar birimi: km, tekrar, sayfa ... (opsiyonel) */
  unit?: string
}

export interface LogEntry extends BaseRecord {
  date: string // YYYY-MM-DD (yerel saat)
  activityId: string
  minutes?: number
  amount?: number
  note?: string
}

export interface ProgramItem {
  activityId: string
  target?: string // ör. "5 km", "45 dk", "3x12"
}

export interface ProgramDay extends BaseRecord {
  weekday: number // 0 = Pazar ... 6 = Cumartesi (JS Date ile aynı)
  items: ProgramItem[]
  reminderTime?: string // "HH:MM" — Faz 2'de push bildirimi için kullanılacak
}

export type BookStatus = 'okunacak' | 'okunuyor' | 'bitti'

export interface Book extends BaseRecord {
  title: string
  author?: string
  coverUrl?: string
  olKey?: string // Open Library anahtarı
  pageCount?: number
  genres?: string[] // türler (kullanıcının kendi listesi)
  status: BookStatus
  rating?: number // 1-5
  startedAt?: string
  finishedAt?: string
  createdAt: number
}

export interface Note extends BaseRecord {
  bookId: string
  kind: 'not' | 'alinti'
  text: string
  page?: number
  tags: string[]
  createdAt: number
}

// ---------- Mali Takip ----------

/** Nakit/banka için 'nakit', kartla ödemede kartın id'si */
export type PayMethod = string

export interface Expense extends BaseRecord {
  date: string // YYYY-MM-DD
  name: string
  amount: number // toplam tutar (taksitliyse tüm taksitlerin toplamı)
  category: string
  method: PayMethod
  installments?: number // kartla ödemede taksit sayısı (1 = tek çekim)
}

export interface Card extends BaseRecord {
  name: string
  minPayRate: number // asgari ödeme oranı, ör. 0.4 (limit 50.000 altıysa 0.2)
  cutDay?: number // hesap kesim günü; bu günden sonraki harcamalar sonraki ayın ekstresine girer
  dueDay?: number // son ödeme günü; kart ödemesi bu tarihte bakiyeden düşer
  createdAt: number
}

/** Bir kartın bir aylık ekstresi için elle girilen değerler. id = `${cardId}:${YYYY-MM}` */
export interface CardMonth extends BaseRecord {
  cardId: string
  month: string // YYYY-MM
  installment?: number // elle eklenen taksit tutarı (uygulamaya girilmemiş taksitler)
  other?: number // elle eklenen diğer giderler
  payment?: number // yaptığın / planladığın ödeme
}

export interface RateTier {
  upTo: number | null // null = üst sınır yok
  rate: number // aylık %, ör. 3.75
}

export interface FinanceSettings {
  tiers: RateTier[]
  /** Faize eklenen vergi oranı % (KKDF + BSMV). 0 = Excel'deki gibi vergisiz. */
  interestTax: number
  /** Bütçe döneminin başladığı gün (ör. maaş günü 5). 1 = takvim ayı. */
  periodStartDay: number
  categories: string[]
}

export interface Income extends BaseRecord {
  date: string
  name: string
  amount: number
}

/** Her dönem tekrarlayan gelir/gider (kira, aidat, kredi taksiti, maaş...) */
export interface Recurring extends BaseRecord {
  name: string
  amount: number
  day: number // ayın kaçında
  kind: 'gider' | 'gelir'
  category?: string // giderler için
  startMonth?: string // YYYY-MM, bu aydan itibaren
  endMonth?: string // YYYY-MM, bu aya kadar (dahil)
  createdAt: number
}

/** Gerçek bakiye düzeltmesi: o günkü hesap bakiyesi. Hesap buradan devam eder. */
export interface BalanceAnchor extends BaseRecord {
  date: string
  amount: number
}

/** Günlük not (ör. Daily Stoic okuması). Her güne bir kayıt: id = `jr-YYYY-MM-DD` */
export interface JournalEntry extends BaseRecord {
  date: string
  title?: string // günün başlığı / konusu
  quote?: string // günün alıntısı
  text: string // notum
}

// ---------- SAP ----------

/** Bir SAP yazısıyla ilgili kişisel durum: id = `sap-<yazı id>`. Kaydedilenler yazı akıştan düşse de kalsın diye özetiyle saklanır. */
export interface SapState extends BaseRecord {
  itemId: string
  read?: boolean
  saved?: boolean
  savedAt?: number
  title?: string
  link?: string
  source?: string
  date?: string
  summary?: string
}

export type LearnTrack = 'fiori' | 'is' | 'ariba'
export type LearnStatus = 'yok' | 'devam' | 'bitti'

/** Öğrenme planındaki bir konu */
export interface LearnItem extends BaseRecord {
  track: LearnTrack
  title: string
  order: number
  status: LearnStatus
  note?: string
  link?: string
  doneAt?: string
}

/** Uygulama ayarları gibi tekil değerler: id = anahtar */
export interface Pref extends BaseRecord {
  value: unknown
}

export interface Collections {
  activities: Activity[]
  logs: LogEntry[]
  program: ProgramDay[]
  books: Book[]
  notes: Note[]
  expenses: Expense[]
  cards: Card[]
  cardMonths: CardMonth[]
  incomes: Income[]
  recurring: Recurring[]
  balances: BalanceAnchor[]
  journal: JournalEntry[]
  sapState: SapState[]
  learning: LearnItem[]
  prefs: Pref[]
}

export type CollectionKey = keyof Collections
export type ItemOf<K extends CollectionKey> = Collections[K][number]

export interface AppData extends Collections {
  schema: 1
}

export const COLLECTION_KEYS: CollectionKey[] = ['activities', 'logs', 'program', 'books', 'notes', 'expenses', 'cards', 'cardMonths', 'incomes', 'recurring', 'balances', 'journal', 'sapState', 'learning', 'prefs']
