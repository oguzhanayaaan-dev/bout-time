import { useState } from 'react'
import { Bars } from '../components/Bars'
import { LineChart } from '../components/LineChart'
import { Sheet } from '../components/Sheet'
import { formatLongDate, formatShortDate, todayISO } from '../lib/dates'
import {
  FIN_SETTINGS_ID,
  MONTHS_SHORT,
  addMonths,
  balanceSeries,
  computeCard,
  currentPeriod,
  currentYM,
  finSettings,
  money,
  money0,
  moneyInput,
  monthLabel,
  monthRecord,
  parseMoney,
  periodLabel,
  periodOf,
  periodRange,
  rateFor,
  loadSpendMode,
  recurringEvents,
  saveSpendMode,
  spendItems,
  type CardRow,
  type SpendItem,
  type SpendMode,
  type FlowEvent,
  type FlowType,
} from '../lib/finance'
import { getData, live, newId, remove, upsert, useData } from '../lib/store'
import type { BalanceAnchor, Card, Expense, FinanceSettings, Income, Recurring } from '../lib/types'

type View = 'expenses' | 'balance' | 'cards' | 'summary'

export function Finance() {
  const [view, setView] = useState<View>('expenses')
  const [settings, setSettings] = useState(false)
  return (
    <>
      <div className="row between">
        <h1>Mali Takip</h1>
        <button className="icon-btn" aria-label="Mali ayarlar" onClick={() => setSettings(true)}>
          ⚙️
        </button>
      </div>
      <div className="seg" style={{ margin: '12px 0 16px' }}>
        {(
          [
            ['expenses', 'Harcama'],
            ['balance', 'Bakiye'],
            ['cards', 'Kartlar'],
            ['summary', 'Özet'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
            {l}
          </button>
        ))}
      </div>
      {view === 'expenses' && <Expenses />}
      {view === 'balance' && <Balance />}
      {view === 'cards' && <Cards />}
      {view === 'summary' && <Summary />}
      {settings && <FinSettingsSheet onClose={() => setSettings(false)} />}
    </>
  )
}

function MonthNav({ ym, setYm }: { ym: string; setYm: (m: string) => void }) {
  return (
    <div className="row between card" style={{ padding: '6px 8px' }}>
      <button className="icon-btn" aria-label="Önceki ay" onClick={() => setYm(addMonths(ym, -1))}>
        ‹
      </button>
      <button className="btn ghost" style={{ color: 'var(--text-primary)' }} onClick={() => setYm(currentYM())}>
        {monthLabel(ym)}
      </button>
      <button className="icon-btn" aria-label="Sonraki ay" onClick={() => setYm(addMonths(ym, 1))}>
        ›
      </button>
    </div>
  )
}

// ---------- Harcamalar ----------

function PeriodNav({ p, setP, startDay }: { p: string; setP: (m: string) => void; startDay: number }) {
  return (
    <div className="row between card" style={{ padding: '6px 8px' }}>
      <button className="icon-btn" aria-label="Önceki dönem" onClick={() => setP(addMonths(p, -1))}>
        ‹
      </button>
      <button className="btn ghost" style={{ color: 'var(--text-primary)' }} onClick={() => setP(currentPeriod(startDay))}>
        {periodLabel(p, startDay)}
      </button>
      <button className="icon-btn" aria-label="Sonraki dönem" onClick={() => setP(addMonths(p, 1))}>
        ›
      </button>
    </div>
  )
}

interface ListRow {
  id: string
  date: string
  name: string
  amount: number
  category: string
  sub: string
  open: () => void
  cash: boolean
}

function Expenses() {
  const data = useData()
  const fin = finSettings(data)
  const S = fin.periodStartDay
  const [p, setP] = useState(currentPeriod(S))
  const [cat, setCat] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Expense | 'new' | null>(null)
  const [recSheet, setRecSheet] = useState<Recurring | null>(null)
  const [start, end] = periodRange(p, S)

  const [mode, setMode] = useSpendMode()
  const [cardMonth, setCardMonth] = useState<{ card: Card; month: string } | null>(null)
  const rows: ListRow[] = spendItems(data, start, end, mode).map((it) => ({
    id: it.key,
    date: it.date,
    name: it.name,
    amount: it.amount,
    category: it.category,
    sub: [it.category, itemSource(it)].filter(Boolean).join(' · '),
    open: () => openSpend(data, it, { setExpense: setSheet, setRec: setRecSheet, setCardMonth }),
    cash: it.cash,
  }))
  const total = rows.reduce((s, r) => s + r.amount, 0)
  const cashTotal = rows.filter((r) => r.cash).reduce((s, r) => s + r.amount, 0)
  const byCat = new Map<string, number>()
  for (const r of rows) byCat.set(r.category, (byCat.get(r.category) ?? 0) + r.amount)
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])
  const shown = rows.filter((r) => !cat || r.category === cat).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
  const dates = [...new Set(shown.map((r) => r.date))]
  const today = todayISO()

  return (
    <>
      <PeriodNav p={p} setP={(m) => (setP(m), setCat(null))} startDay={S} />
      <ModeSwitch mode={mode} setMode={setMode} />
      <div className="card stat" style={{ marginTop: 8 }}>
        <span className="muted small">{mode === 'odeme' ? 'Bu dönem ekstreye düşen harcamalar' : 'Bu dönem toplam harcama'}</span>
        <span className="num">{money(total)}</span>
        <span className="muted small">
          Nakit/banka {money0(cashTotal)} · Kart {money0(total - cashTotal)}
        </span>
      </div>

      {cats.length > 0 && (
        <div className="card stack" style={{ marginTop: 8, gap: 8 }}>
          {cats.map(([c, v]) => (
            <button
              key={c}
              className="row"
              style={{ border: 'none', background: 'none', padding: 0, cursor: 'pointer', opacity: cat && cat !== c ? 0.45 : 1 }}
              onClick={() => setCat(cat === c ? null : c)}
            >
              <span style={{ width: 92, textAlign: 'left' }} className="small">
                {c}
              </span>
              <span className="grow" style={{ height: 10, background: 'var(--surface-2)', borderRadius: 5, overflow: 'hidden' }}>
                <span style={{ display: 'block', height: '100%', width: `${(v / cats[0][1]) * 100}%`, background: 'var(--series-calisma)', borderRadius: 5 }} />
              </span>
              <span className="small" style={{ width: 96, textAlign: 'right' }}>
                {money0(v)}
              </span>
            </button>
          ))}
          {cat && <div className="muted small">Filtre: {cat} — kaldırmak için tekrar dokun</div>}
        </div>
      )}

      {shown.length === 0 && <div className="empty">Bu dönem harcama yok. + ile ekle.</div>}
      {dates.map((d) => (
        <div key={d}>
          <h2 style={{ textTransform: 'capitalize', fontSize: 15 }} className="muted">
            {formatLongDate(d)}
            {d > today ? ' · planlı' : ''}
          </h2>
          <div className="list">
            {shown
              .filter((r) => r.date === d)
              .map((r) => (
                <button key={r.id} className="list-item" onClick={r.open} style={{ opacity: d > today ? 0.7 : 1 }}>
                  <span className="grow">
                    <div style={{ fontWeight: 600 }}>{r.name}</div>
                    <div className="muted small">{r.sub}</div>
                  </span>
                  <span style={{ fontWeight: 600 }}>{money(r.amount)}</span>
                </button>
              ))}
          </div>
        </div>
      ))}

      <button className="fab" onClick={() => setSheet('new')} aria-label="Harcama ekle">
        +
      </button>
      {sheet && (
        <ExpenseSheet
          expense={sheet === 'new' ? undefined : sheet}
          defaultDate={today >= start && today <= end ? today : start}
          onClose={() => setSheet(null)}
        />
      )}
      {recSheet && <RecurringSheet item={recSheet} onClose={() => setRecSheet(null)} />}
      {cardMonth && <CardMonthSheet {...cardMonth} onClose={() => setCardMonth(null)} />}
    </>
  )
}

function useSpendMode(): [SpendMode, (m: SpendMode) => void] {
  const [mode, setMode] = useState<SpendMode>(loadSpendMode)
  return [mode, (m) => (saveSpendMode(m), setMode(m))]
}

function ModeSwitch({ mode, setMode }: { mode: SpendMode; setMode: (m: SpendMode) => void }) {
  return (
    <div style={{ marginTop: 8 }}>
      <div className="seg">
        <button className={mode === 'alisveris' ? 'on' : ''} onClick={() => setMode('alisveris')}>
          Alışveriş tarihine göre
        </button>
        <button className={mode === 'odeme' ? 'on' : ''} onClick={() => setMode('odeme')}>
          Ekstre ayına göre
        </button>
      </div>
      <div className="muted small" style={{ marginTop: 6 }}>
        {mode === 'alisveris'
          ? 'Kart harcamaları alışveriş gününde, tam tutarıyla.'
          : 'Kart harcamaları ekstreye girdiği ayda (son ödeme gününde); taksitliyse her ay o ayın taksiti. Gerçekte ödediğin tutar Bakiye sekmesinde.'}
      </div>
    </div>
  )
}

/** Liste satırında harcamanın kaynağı: nakit / kart · taksit / düzenli */
function itemSource(it: SpendItem): string {
  if (it.kind === 'rec') return '🔁 Düzenli'
  if (it.kind === 'card') return 'Kartlar sekmesinden'
  if (it.cash) return 'Nakit / banka'
  if (it.sub) return `${it.cardName ?? 'Kart'} · ${it.sub}`
  return `${it.cardName ?? 'Silinmiş kart'}${(it.installments ?? 1) > 1 ? ` · ${it.installments} taksit` : ''}`
}

function openSpend(
  data: ReturnType<typeof useData>,
  it: SpendItem,
  h: {
    setExpense: (e: Expense | null) => void
    setRec: (r: Recurring | null) => void
    setCardMonth: (c: { card: Card; month: string } | null) => void
  },
) {
  if (it.kind === 'exp') h.setExpense(live(data.expenses).find((e) => e.id === it.refId) ?? null)
  if (it.kind === 'rec') h.setRec(live(data.recurring).find((r) => r.id === it.refId) ?? null)
  if (it.kind === 'card') {
    const i = it.refId.lastIndexOf(':')
    const card = live(data.cards).find((c) => c.id === it.refId.slice(0, i))
    if (card) h.setCardMonth({ card, month: it.refId.slice(i + 1) })
  }
}

function ExpenseSheet({ expense, defaultDate, onClose }: { expense?: Expense; defaultDate: string; onClose: () => void }) {
  const data = useData()
  const fin = finSettings(data)
  const cards = live(data.cards)
  const [name, setName] = useState(expense?.name ?? '')
  const [amount, setAmount] = useState(moneyInput(expense?.amount))
  const [date, setDate] = useState(expense?.date ?? defaultDate)
  const [category, setCategory] = useState(expense?.category ?? fin.categories[0] ?? 'Diğer')
  const [method, setMethod] = useState(expense?.method ?? 'nakit')
  const [inst, setInst] = useState(expense?.installments ?? 1)
  const amt = parseMoney(amount)
  const isCard = method !== 'nakit'

  const save = () => {
    if (!name.trim() || !amt || amt <= 0) return
    upsert('expenses', {
      id: expense?.id ?? newId('exp-'),
      name: name.trim(),
      amount: amt,
      date,
      category,
      method,
      installments: isCard && inst > 1 ? inst : undefined,
    })
    onClose()
  }

  return (
    <Sheet title={expense ? 'Harcamayı düzenle' : 'Yeni harcama'} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Ne aldın?
          <input autoFocus={!expense} value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Market alışverişi" />
        </label>
        <div className="row">
          <label className="field grow">
            Tutar (₺)
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="ör. 1.250,50" />
          </label>
          <label className="field grow">
            Tarih
            <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
          </label>
        </div>
        <div className="field">
          Kategori
          <div className="chips wrap" style={{ flexWrap: 'wrap' }}>
            {[...new Set([...fin.categories, category])].map((c) => (
              <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          Ödeme
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="nakit">Nakit / banka kartı</option>
            {cards.map((c) => (
              <option key={c.id} value={c.id}>
                💳 {c.name}
              </option>
            ))}
          </select>
        </label>
        {cards.length === 0 && <div className="muted small">Kredi kartlarını Kartlar sekmesinden ekleyebilirsin.</div>}
        {isCard && (
          <label className="field">
            Taksit
            <select value={inst} onChange={(e) => setInst(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Tek çekim' : `${n} taksit${amt ? ` (aylık ${money(amt / n)})` : ''}`}
                </option>
              ))}
            </select>
          </label>
        )}
        <button className="btn primary block" disabled={!name.trim() || !amt || amt <= 0} onClick={save}>
          Kaydet
        </button>
        {expense && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Bu harcama silinsin mi?')) {
                remove('expenses', expense.id)
                onClose()
              }
            }}
          >
            Sil
          </button>
        )}
      </div>
    </Sheet>
  )
}

// ---------- Kartlar ----------

function Cards() {
  const data = useData()
  const cards = live(data.cards).sort((a, b) => a.createdAt - b.createdAt)
  const [ym, setYm] = useState(currentYM())
  const [cardSheet, setCardSheet] = useState<Card | 'new' | null>(null)
  const [monthSheet, setMonthSheet] = useState<{ card: Card; month: string } | null>(null)
  const [tableFor, setTableFor] = useState<string | null>(null)

  const rowsByCard = new Map(cards.map((c) => [c.id, computeCard(data, c, ym)]))
  const rowAt = (c: Card) => rowsByCard.get(c.id)?.find((r) => r.month === ym)
  const sum = (f: (r: CardRow) => number) => cards.reduce((s, c) => s + (rowAt(c) ? f(rowAt(c)!) : 0), 0)

  if (!cards.length)
    return (
      <>
        <div className="empty">
          Henüz kart yok. Kartlarını ekle; taksitlerini, asgari ödemeyi, faizi ve bir sonraki aya devreden tutarı Excel'deki gibi
          hesaplayayım.
        </div>
        <button className="btn primary block" onClick={() => setCardSheet('new')}>
          + Kart ekle
        </button>
        {cardSheet && <CardSheet onClose={() => setCardSheet(null)} />}
      </>
    )

  return (
    <>
      <MonthNav ym={ym} setYm={setYm} />

      {cards.length > 1 && (
        <div className="card" style={{ marginTop: 8 }}>
          <h3>Toplam (tüm kartlar)</h3>
          <Kv k="Dönem borcu" v={money(sum((r) => r.total))} bold />
          <Kv k="Asgari ödeme" v={money(sum((r) => r.minPay))} />
          <Kv k="Ödeme" v={money(sum((r) => r.payment))} />
          <Kv k="Kalan / devreden" v={money(sum((r) => r.remaining))} />
          <Kv k="Faiz (sonraki aya)" v={money(sum((r) => r.interest))} />
        </div>
      )}

      {cards.map((c) => {
        const r = rowAt(c)
        const rows = rowsByCard.get(c.id) ?? []
        return (
          <div key={c.id} className="card" style={{ marginTop: 8 }}>
            <div className="row between">
              <h3 style={{ margin: 0 }}>💳 {c.name}</h3>
              <button className="btn ghost small" onClick={() => setCardSheet(c)}>
                Kart ayarları
              </button>
            </div>
            <div className="muted small" style={{ marginBottom: 8 }}>
              Asgari oranı %{Math.round(c.minPayRate * 100)}
              {c.cutDay ? ` · Kesim ${c.cutDay}` : ''}
              {c.dueDay ? ` · Son ödeme ${c.dueDay}` : ''}
            </div>
            {!r ? (
              <div className="muted small">Bu ay için veri yok.</div>
            ) : (
              <>
                <Kv k="Ay borcu (taksit)" v={money(r.installment)} />
                <Kv k="Diğer giderler" v={money(r.other)} />
                <Kv k="Devreden bakiye" v={money(r.carried)} />
                <Kv k="Toplam dönem borcu" v={money(r.total)} bold />
                <Kv k="Akdi faiz oranı" v={`%${r.rate.toLocaleString('tr-TR')}`} />
                <Kv k="Asgari ödeme" v={money(r.minPay)} />
                <Kv
                  k="Ödemen"
                  v={r.paymentEntered ? money(r.payment) : 'girilmedi (tamamı varsayıldı)'}
                  color={r.belowMin ? 'var(--danger)' : undefined}
                />
                <Kv k="Kalan / devreden" v={money(r.remaining)} />
                <Kv k="Faiz (sonraki aya eklenir)" v={money(r.interest)} color={r.interest > 0 ? 'var(--danger)' : undefined} />
                {r.belowMin && (
                  <div className="small" style={{ color: 'var(--danger)', marginTop: 6 }}>
                    ⚠ Ödeme asgarinin altında. Banka gecikme faizi uygular; buradaki hesap gerçeği tam yansıtmaz.
                  </div>
                )}
              </>
            )}
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn primary grow" onClick={() => setMonthSheet({ card: c, month: ym })}>
                Bu ayı düzenle
              </button>
              {rows.length > 0 && (
                <button className="btn" onClick={() => setTableFor(tableFor === c.id ? null : c.id)}>
                  {tableFor === c.id ? 'Tabloyu gizle' : 'Tüm aylar'}
                </button>
              )}
            </div>
            {tableFor === c.id && <CardTable rows={rows} onPick={(m) => setMonthSheet({ card: c, month: m })} />}
          </div>
        )
      })}

      <button className="btn block" style={{ marginTop: 12 }} onClick={() => setCardSheet('new')}>
        + Kart ekle
      </button>

      {cardSheet && <CardSheet card={cardSheet === 'new' ? undefined : cardSheet} onClose={() => setCardSheet(null)} />}
      {monthSheet && <CardMonthSheet {...monthSheet} onClose={() => setMonthSheet(null)} />}
    </>
  )
}

function Kv({ k, v, bold, color }: { k: string; v: string; bold?: boolean; color?: string }) {
  return (
    <div className="row between" style={{ padding: '3px 0', fontWeight: bold ? 700 : undefined }}>
      <span className={bold ? '' : 'muted'}>{k}</span>
      <span style={{ color, textAlign: 'right' }}>{v}</span>
    </div>
  )
}

function CardTable({ rows, onPick }: { rows: CardRow[]; onPick: (m: string) => void }) {
  const n = (v: number) => v.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return (
    <div style={{ overflowX: 'auto', marginTop: 12, marginInline: -14, paddingInline: 14 }}>
      <table className="data" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>
        <thead>
          <tr>
            <th>Ay</th>
            <th>Taksit</th>
            <th>Diğer</th>
            <th>Devreden</th>
            <th>Dönem borcu</th>
            <th>Faiz %</th>
            <th>Asgari</th>
            <th>Ödeme</th>
            <th>Kalan</th>
            <th>Faiz</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.month} onClick={() => onPick(r.month)} style={{ cursor: 'pointer' }}>
              <td>{monthLabel(r.month)}</td>
              <td>{n(r.installment)}</td>
              <td>{n(r.other)}</td>
              <td>{n(r.carried)}</td>
              <td style={{ fontWeight: 700 }}>{n(r.total)}</td>
              <td>{r.rate.toLocaleString('tr-TR')}</td>
              <td>{n(r.minPay)}</td>
              <td style={{ color: r.belowMin ? 'var(--danger)' : r.paymentEntered ? undefined : 'var(--text-secondary)' }}>
                {r.paymentEntered ? n(r.payment) : '(tamamı)'}
              </td>
              <td>{n(r.remaining)}</td>
              <td>{n(r.interest)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="muted small" style={{ marginTop: 6 }}>
        Bir aya dokunarak düzenleyebilirsin.
      </div>
    </div>
  )
}

function CardSheet({ card, onClose }: { card?: Card; onClose: () => void }) {
  const [name, setName] = useState(card?.name ?? '')
  const [rate, setRate] = useState(String(Math.round((card?.minPayRate ?? 0.4) * 100)))
  const [cutDay, setCutDay] = useState(card?.cutDay?.toString() ?? '')
  const [dueDay, setDueDay] = useState(card?.dueDay?.toString() ?? '')
  const dd = parseInt(dueDay, 10)
  const r = Number(rate)
  const cd = parseInt(cutDay, 10)
  return (
    <Sheet title={card ? 'Kart ayarları' : 'Yeni kart'} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Kart adı
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Garanti BBVA" />
        </label>
        <div className="field">
          Asgari ödeme oranı
          <div className="seg">
            {['40', '20'].map((v) => (
              <button key={v} className={rate === v ? 'on' : ''} onClick={() => setRate(v)}>
                %{v}
              </button>
            ))}
          </div>
          <span className="small">Kart limiti 50.000 TL altındaysa %20, üstündeyse %40.</span>
        </div>
        <label className="field">
          Hesap kesim günü (opsiyonel)
          <input inputMode="numeric" value={cutDay} onChange={(e) => setCutDay(e.target.value)} placeholder="ör. 15" />
          <span className="small">Girersen, kesimden sonraki harcamalar otomatik olarak sonraki ayın ekstresine yazılır.</span>
        </label>
        <label className="field">
          Son ödeme günü (opsiyonel)
          <input inputMode="numeric" value={dueDay} onChange={(e) => setDueDay(e.target.value)} placeholder="ör. 13" />
          <span className="small">Kart ödemesi Bakiye ekranında bu tarihte hesabından düşer. Boşsa kesim + 10 gün varsayılır.</span>
        </label>
        <button
          className="btn primary block"
          disabled={!name.trim() || !(r > 0 && r <= 100)}
          onClick={() => {
            upsert('cards', {
              id: card?.id ?? newId('card-'),
              name: name.trim(),
              minPayRate: r / 100,
              cutDay: cd >= 1 && cd <= 31 ? cd : undefined,
              dueDay: dd >= 1 && dd <= 31 ? dd : undefined,
              createdAt: card?.createdAt ?? Date.now(),
            })
            onClose()
          }}
        >
          Kaydet
        </button>
        {card && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm(`"${card.name}" silinsin mi? Harcama kayıtların silinmez.`)) {
                remove('cards', card.id)
                onClose()
              }
            }}
          >
            Kartı sil
          </button>
        )}
      </div>
    </Sheet>
  )
}

function CardMonthSheet({ card, month, onClose }: { card: Card; month: string; onClose: () => void }) {
  const data = useData()
  const fin = finSettings(data)
  const cm = monthRecord(data, card.id, month)
  const row = computeCard(data, card, month).find((r) => r.month === month)
  const [inst, setInst] = useState(moneyInput(cm?.installment))
  const [other, setOther] = useState(moneyInput(cm?.other))
  const [pay, setPay] = useState(moneyInput(cm?.payment))

  // Önizleme: girilen değerlerle bu ayın hesabı
  const autoInst = row?.autoInstallment ?? 0
  const autoOther = row?.autoOther ?? 0
  const carried = row?.carried ?? 0
  const total = autoInst + (parseMoney(inst) ?? 0) + autoOther + (parseMoney(other) ?? 0) + carried
  const rate = rateFor(total, fin.tiers)
  const minPay = total * card.minPayRate
  const p = parseMoney(pay)
  const remaining = Math.max(0, total - (p ?? total))
  const interest = remaining * (rate / 100) * (1 + fin.interestTax / 100)
  const belowMin = p !== undefined && p + 0.005 < minPay && total > 0

  const save = () => {
    upsert('cardMonths', {
      id: `${card.id}:${month}`,
      cardId: card.id,
      month,
      installment: parseMoney(inst) || undefined,
      other: parseMoney(other) || undefined,
      payment: p,
    })
    onClose()
  }

  return (
    <Sheet title={`${card.name} — ${monthLabel(month)}`} onClose={onClose}>
      <div className="stack">
        {(autoInst > 0 || autoOther > 0) && (
          <div className="card small muted" style={{ padding: 10 }}>
            Uygulamaya girdiğin harcamalardan bu ekstreye gelen: taksit {money(autoInst)}, tek çekim {money(autoOther)}. Aşağıya
            sadece uygulamada olmayan tutarları yaz.
          </div>
        )}
        <div className="row">
          <label className="field grow">
            Ay borcu / taksit (₺)
            <input inputMode="decimal" value={inst} onChange={(e) => setInst(e.target.value)} placeholder="0" />
          </label>
          <label className="field grow">
            Diğer giderler (₺)
            <input inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value)} placeholder="0" />
          </label>
        </div>
        <div className="card" style={{ padding: 10 }}>
          <Kv k="Devreden bakiye" v={money(carried)} />
          <Kv k="Toplam dönem borcu" v={money(total)} bold />
          <Kv k="Akdi faiz oranı" v={`%${rate.toLocaleString('tr-TR')}`} />
          <Kv k="Asgari ödeme" v={money(minPay)} />
        </div>
        <label className="field">
          Ödemen (₺) — boş bırakırsan tamamını ödediğin varsayılır
          <input inputMode="decimal" value={pay} onChange={(e) => setPay(e.target.value)} placeholder="ör. 40.000" />
        </label>
        <div className="row">
          <button className="btn grow" onClick={() => setPay(moneyInput(minPay))}>
            Asgari kadar
          </button>
          <button className="btn grow" onClick={() => setPay(moneyInput(total))}>
            Tamamı
          </button>
          <button className="btn grow" onClick={() => setPay('')}>
            Temizle
          </button>
        </div>
        <div className="card" style={{ padding: 10 }}>
          <Kv k="Kalan / devreden" v={money(remaining)} />
          <Kv k="Faiz" v={money(interest)} color={interest > 0 ? 'var(--danger)' : undefined} />
          <Kv k="Sonraki aya devreden" v={money(remaining + interest)} bold />
          {belowMin && (
            <div className="small" style={{ color: 'var(--danger)', marginTop: 6 }}>
              ⚠ Asgarinin altında: gecikme faizi uygulanır.
            </div>
          )}
        </div>
        <button className="btn primary block" onClick={save}>
          Kaydet
        </button>
      </div>
    </Sheet>
  )
}

// ---------- Özet ----------

function Summary() {
  const data = useData()
  const S = finSettings(data).periodStartDay
  const [year, setYear] = useState(Number(currentPeriod(S).slice(0, 4)))
  // Dönemler: başlangıç ayı bu yıl olan 12 dönem (S=1 ise takvim ayları)
  const months = Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const [yStart] = periodRange(months[0], S)
  const [, yEnd] = periodRange(months[11], S)
  const [mode, setMode] = useSpendMode()
  const exps = spendItems(data, yStart, yEnd, mode)
  const [openCat, setOpenCat] = useState<string | null>(null)
  const [expense, setExpense] = useState<Expense | null>(null)
  const [rec, setRec] = useState<Recurring | null>(null)
  const [cardMonth, setCardMonth] = useState<{ card: Card; month: string } | null>(null)
  const openItem = (it: SpendItem) => openSpend(data, it, { setExpense, setRec, setCardMonth })
  const perMonth = months.map((m) => exps.filter((e) => periodOf(e.date, S) === m).reduce((s, e) => s + e.amount, 0))
  const total = perMonth.reduce((a, b) => a + b, 0)
  const activeMonths = perMonth.filter((v) => v > 0).length
  // Gelirler: tek seferlik gelirler + düzenli gelirler (maaş vb.)
  const incomes = [
    ...live(data.incomes).filter((i) => i.date >= yStart && i.date <= yEnd).map((i) => ({ date: i.date, amount: i.amount })),
    ...recurringEvents(data, yStart, yEnd).filter((ev) => ev.amount > 0).map((ev) => ({ date: ev.date, amount: ev.amount })),
  ]
  const incomePerMonth = months.map((m) => incomes.filter((i) => periodOf(i.date, S) === m).reduce((s, i) => s + i.amount, 0))
  const incomeTotal = incomePerMonth.reduce((a, b) => a + b, 0)
  const [showFlowTable, setShowFlowTable] = useState(false)
  const byCat = new Map<string, number>()
  for (const e of exps) byCat.set(e.category, (byCat.get(e.category) ?? 0) + e.amount)
  const cats = [...byCat.entries()].sort((a, b) => b[1] - a[1])

  const cards = live(data.cards)
  const dec = `${year}-12`
  let interest = 0
  let paid = 0
  for (const c of cards)
    for (const r of computeCard(data, c, dec))
      if (r.month.startsWith(`${year}-`)) {
        interest += r.interest
        if (r.paymentEntered) paid += r.payment
      }

  return (
    <>
      <div className="row between card" style={{ padding: '6px 8px' }}>
        <button className="icon-btn" aria-label="Önceki yıl" onClick={() => setYear(year - 1)}>
          ‹
        </button>
        <strong>{year}</strong>
        <button className="icon-btn" aria-label="Sonraki yıl" onClick={() => setYear(year + 1)}>
          ›
        </button>
      </div>
      <ModeSwitch mode={mode} setMode={setMode} />
      <div className="stats" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 8 }}>
        <div className="card stat">
          <span className="muted small">Yıllık harcama</span>
          <span className="num" style={{ fontSize: 22 }}>{money0(total)}</span>
        </div>
        <div className="card stat">
          <span className="muted small">Aylık ortalama</span>
          <span className="num" style={{ fontSize: 22 }}>{money0(activeMonths ? total / activeMonths : 0)}</span>
          <span className="muted small">{activeMonths} ay verisi</span>
        </div>
      </div>
      <div className="card" style={{ marginTop: 8 }}>
        <Bars
          data={months.map((m, i) => ({ key: m, label: MONTHS_SHORT[i], title: periodLabel(m, S), value: perMonth[i] }))}
          format={money0}
          axisFormat={(n) => (n >= 1000 ? `${(n / 1000).toLocaleString('tr-TR')}b` : String(n))}
          highlightKey={currentPeriod(S)}
          valueHeader="Harcama"
        />
      </div>

      <h2>Gelir – Gider</h2>
      <div className="card">
        <Kv k="Gelir" v={money0(incomeTotal)} color="var(--good)" />
        <Kv k="Gider" v={money0(total)} />
        <Kv k="Net" v={`${incomeTotal - total >= 0 ? '+' : '−'}${money0(Math.abs(incomeTotal - total))}`} color={incomeTotal - total < 0 ? 'var(--danger)' : undefined} bold />
        {incomeTotal === 0 && (
          <div className="muted small" style={{ marginTop: 6 }}>
            Gelirleri Bakiye sekmesinden ekle (maaş için düzenli gelir).
          </div>
        )}
        <button className="btn block" style={{ marginTop: 10 }} onClick={() => setShowFlowTable(!showFlowTable)}>
          {showFlowTable ? 'Aylık tabloyu gizle' : 'Aylık tabloyu göster'}
        </button>
        {showFlowTable && (
          <div style={{ overflowX: 'auto', marginTop: 10 }}>
            <table className="data" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
              <thead>
                <tr>
                  <th>{S === 1 ? 'Ay' : 'Dönem'}</th>
                  <th>Gelir</th>
                  <th>Gider</th>
                  <th>Net</th>
                </tr>
              </thead>
              <tbody>
                {months.map((m, i) => {
                  const net = incomePerMonth[i] - perMonth[i]
                  const empty = !incomePerMonth[i] && !perMonth[i]
                  return (
                    <tr key={m} style={{ fontWeight: m === currentPeriod(S) ? 700 : undefined }}>
                      <td>{S === 1 ? monthLabel(m) : periodLabel(m, S)}</td>
                      <td>{incomePerMonth[i] ? money0(incomePerMonth[i]) : '–'}</td>
                      <td>{perMonth[i] ? money0(perMonth[i]) : '–'}</td>
                      <td style={{ color: net < 0 ? 'var(--danger)' : undefined }}>
                        {empty ? '–' : `${net >= 0 ? '+' : '−'}${money0(Math.abs(net))}`}
                      </td>
                    </tr>
                  )
                })}
                <tr style={{ fontWeight: 700 }}>
                  <td>Toplam</td>
                  <td>{money0(incomeTotal)}</td>
                  <td>{money0(total)}</td>
                  <td style={{ color: incomeTotal - total < 0 ? 'var(--danger)' : undefined }}>
                    {`${incomeTotal - total >= 0 ? '+' : '−'}${money0(Math.abs(incomeTotal - total))}`}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>

      {cats.length > 0 && (
        <>
          <h2>Kategoriler</h2>
          <div className="muted small" style={{ marginTop: -4, marginBottom: 8 }}>
            Ayrıntı için bir kategoriye dokun.
          </div>
          <div className="list">
            {cats.map(([c, v]) => (
              <CategoryGroup
                key={c}
                name={c}
                total={v}
                share={v / total}
                max={cats[0][1]}
                items={exps.filter((e) => e.category === c)}
                open={openCat === c}
                onToggle={() => setOpenCat(openCat === c ? null : c)}
                onItem={openItem}
              />
            ))}
          </div>
        </>
      )}
      {cards.length > 0 && (
        <>
          <h2>Kredi kartları</h2>
          <div className="card">
            <Kv k="Yıl içinde yapılan ödemeler" v={money0(paid)} />
            <Kv k="Ödenen / oluşan faiz" v={money(interest)} color={interest > 0 ? 'var(--danger)' : undefined} bold />
          </div>
        </>
      )}
      {expense && <ExpenseSheet expense={expense} defaultDate={expense.date} onClose={() => setExpense(null)} />}
      {rec && <RecurringSheet item={rec} onClose={() => setRec(null)} />}
      {cardMonth && <CardMonthSheet {...cardMonth} onClose={() => setCardMonth(null)} />}
    </>
  )
}

/** Özet'te açılır kategori: içindeki kalemler isme göre gruplanır, grup açılınca tek tek harcamalar */
function CategoryGroup({
  name,
  total,
  share,
  max,
  items,
  open,
  onToggle,
  onItem,
}: {
  name: string
  total: number
  share: number
  max: number
  items: SpendItem[]
  open: boolean
  onToggle: () => void
  onItem: (it: SpendItem) => void
}) {
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const groups = new Map<string, { label: string; items: SpendItem[]; total: number; rec: boolean }>()
  for (const it of items) {
    const key = it.kind === 'exp' ? `exp:${it.name.trim().toLocaleLowerCase('tr-TR')}` : `${it.kind}:${it.kind === 'card' ? it.name : it.refId}`
    const g = groups.get(key) ?? { label: it.name.trim(), items: [], total: 0, rec: it.kind === 'rec' }
    g.items.push(it)
    g.total += it.amount
    groups.set(key, g)
  }
  const list = [...groups.entries()].sort((a, b) => b[1].total - a[1].total)

  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
      <button
        className="row"
        style={{ width: '100%', border: 'none', background: 'none', padding: '12px 14px', cursor: 'pointer', textAlign: 'left' }}
        onClick={onToggle}
        aria-expanded={open}
      >
        <span className="muted" style={{ width: 14, transform: open ? 'rotate(90deg)' : undefined, transition: 'transform .15s' }}>
          ›
        </span>
        <span className="grow">
          <div style={{ fontWeight: 600 }}>{name}</div>
          <div className="muted small">
            %{Math.round(share * 100)} · {list.length} kalem{items.length > list.length ? ` · ${items.length} harcama` : ''}
          </div>
          <div style={{ height: 6, background: 'var(--surface-2)', borderRadius: 3, marginTop: 6, overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${(total / max) * 100}%`, background: 'var(--series-calisma)', borderRadius: 3 }} />
          </div>
        </span>
        <span style={{ fontWeight: 600, marginLeft: 8 }}>{money0(total)}</span>
      </button>
      {open && (
        <div style={{ borderTop: '1px solid var(--border)' }}>
          {list.map(([key, g]) => {
            const multi = g.items.length > 1
            const expanded = openGroup === key
            return (
              <div key={key} style={{ borderBottom: '1px solid var(--border)' }}>
                <button
                  className="row"
                  style={{ width: '100%', border: 'none', background: 'none', padding: '10px 14px 10px 38px', cursor: 'pointer', textAlign: 'left' }}
                  onClick={() => (multi ? setOpenGroup(expanded ? null : key) : onItem(g.items[0]))}
                >
                  <span className="grow">
                    <div>
                      {g.label}
                      {g.rec && <span className="muted small"> · 🔁</span>}
                    </div>
                    <div className="muted small">
                      {multi
                        ? `${g.items.length} kez · ort. ${money0(g.total / g.items.length)}${expanded ? '' : ' · tarihler için dokun'}`
                        : `${formatShortDate(g.items[0].date)}${g.items[0].sub ? ` · ${g.items[0].sub}` : ''}`}
                    </div>
                  </span>
                  <span>{money0(g.total)}</span>
                </button>
                {expanded &&
                  [...g.items]
                    .sort((a, b) => (a.date < b.date ? 1 : -1))
                    .map((it, i) => (
                      <button
                        key={i}
                        className="row between small"
                        style={{ width: '100%', border: 'none', background: 'var(--surface-2)', padding: '8px 14px 8px 52px', cursor: 'pointer' }}
                        onClick={() => onItem(it)}
                      >
                        <span className="muted">
                          {formatShortDate(it.date)} {it.date.slice(0, 4)}
                          {it.sub ? ` · ${it.sub}` : ''}
                        </span>
                        <span>{money(it.amount)}</span>
                      </button>
                    ))}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ---------- Ayarlar ----------

function FinSettingsSheet({ onClose }: { onClose: () => void }) {
  const data = useData()
  const fin = finSettings(data)
  const [tiers, setTiers] = useState(fin.tiers.map((t) => ({ upTo: t.upTo === null ? '' : moneyInput(t.upTo), rate: String(t.rate).replace('.', ',') })))
  const [tax, setTax] = useState(String(fin.interestTax).replace('.', ','))
  const [psd, setPsd] = useState(String(fin.periodStartDay))
  const [cats, setCats] = useState(fin.categories.join(', '))
  const num = (s: string) => parseMoney(s)

  const save = () => {
    const value: FinanceSettings = {
      tiers: tiers.map((t, i) => ({ upTo: i === tiers.length - 1 ? null : num(t.upTo) ?? null, rate: num(t.rate) ?? 0 })),
      interestTax: num(tax) ?? 0,
      periodStartDay: Math.min(28, Math.max(1, parseInt(psd, 10) || 1)),
      categories: [...new Set(cats.split(',').map((c) => c.trim()).filter(Boolean))],
    }
    upsert('prefs', { id: FIN_SETTINGS_ID, value })
    onClose()
  }

  return (
    <Sheet title="Mali ayarlar" onClose={onClose}>
      <div className="stack">
        <label className="field">
          Bütçe dönemi başlangıç günü
          <input inputMode="numeric" value={psd} onChange={(e) => setPsd(e.target.value)} />
          <span className="small">Maaşın 5'inde yatıyorsa 5 yaz: harcamalar, bakiye ve özet 5'inden 4'üne dönemlerle gösterilir. 1 = takvim ayı.</span>
        </label>
        <div className="field">
          Akdi faiz oranları (aylık, dönem borcuna göre)
          {tiers.map((t, i) => (
            <div key={i} className="row">
              <span className="small" style={{ width: 70 }}>
                {i === tiers.length - 1 ? 'Üstü' : 'En fazla'}
              </span>
              <input
                inputMode="decimal"
                disabled={i === tiers.length - 1}
                value={i === tiers.length - 1 ? '∞' : t.upTo}
                onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, upTo: e.target.value } : x)))}
              />
              <span className="small">₺ →</span>
              <input
                inputMode="decimal"
                style={{ width: 80 }}
                value={t.rate}
                onChange={(e) => setTiers(tiers.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))}
              />
              <span className="small">%</span>
            </div>
          ))}
          <span className="small">
            Varsayılanlar Excel'indeki TCMB azami oranları. Bankanın uyguladığı oran daha düşükse ekstrene göre güncelle.
          </span>
        </div>
        <label className="field">
          Faiz vergisi (KKDF + BSMV) %
          <input inputMode="decimal" value={tax} onChange={(e) => setTax(e.target.value)} />
          <span className="small">Excel'deki gibi vergisiz hesap için 0 bırak. Ekstrende faize vergi ekleniyorsa toplam oranı yaz.</span>
        </label>
        <label className="field">
          Harcama kategorileri (virgülle)
          <textarea style={{ minHeight: 80 }} value={cats} onChange={(e) => setCats(e.target.value)} />
        </label>
        <button className="btn primary block" onClick={save}>
          Kaydet
        </button>
      </div>
    </Sheet>
  )
}

// ---------- Bakiye (nakit akışı) ----------

const FLOW_ICON: Record<FlowType, string> = { gelir: '⬇️', harcama: '🧾', duzenli: '🔁', kart: '💳' }
const FLOW_LABEL: Record<FlowType, string> = { gelir: 'Gelir', harcama: 'Harcama', duzenli: 'Düzenli', kart: 'Kart ödemesi' }

function Balance() {
  const data = useData()
  const fin = finSettings(data)
  const S = fin.periodStartDay
  const [p, setP] = useState(currentPeriod(S))
  const [start, end] = periodRange(p, S)
  const today = todayISO()
  const series = balanceSeries(data, start, end)
  const anchors = live(data.balances)
  const cards = live(data.cards)

  const [chooser, setChooser] = useState(false)
  const [income, setIncome] = useState<Income | 'new' | null>(null)
  const [expense, setExpense] = useState<Expense | 'new' | null>(null)
  const [anchor, setAnchor] = useState<BalanceAnchor | 'new' | null>(null)
  const [rec, setRec] = useState<Recurring | 'new' | null>(null)
  const [cardMonth, setCardMonth] = useState<{ card: Card; month: string } | null>(null)

  const known = series.filter((d) => d.balance !== null)
  const todayRow = series.find((d) => d.date === today)
  const endRow = series[series.length - 1]
  const low = known.reduce<typeof known[number] | null>((m, d) => (!m || d.balance! < m.balance! ? d : m), null)
  const allEvents = series.flatMap((d) => d.events)
  const inflow = allEvents.filter((e) => e.amount > 0).reduce((s, e) => s + e.amount, 0)
  const outflow = allEvents.filter((e) => e.amount < 0).reduce((s, e) => s - e.amount, 0)
  const anchorByDate = new Map(anchors.map((a) => [a.date, a]))

  const openEvent = (e: FlowEvent) => {
    if (e.type === 'gelir') setIncome(live(data.incomes).find((x) => x.id === e.refId) ?? null)
    if (e.type === 'harcama') setExpense(live(data.expenses).find((x) => x.id === e.refId) ?? null)
    if (e.type === 'duzenli') setRec(live(data.recurring).find((x) => x.id === e.refId) ?? null)
    if (e.type === 'kart') {
      const i = e.refId.lastIndexOf(':')
      const card = cards.find((c) => c.id === e.refId.slice(0, i))
      if (card) setCardMonth({ card, month: e.refId.slice(i + 1) })
    }
  }

  const days = series.filter((d) => d.events.length || anchorByDate.has(d.date))
  const recurring = live(data.recurring).sort((a, b) => a.day - b.day)

  return (
    <>
      <PeriodNav p={p} setP={setP} startDay={S} />

      {anchors.length === 0 ? (
        <div className="card stack" style={{ marginTop: 8 }}>
          <h3>Bakiye takibine başla</h3>
          <div className="muted small">
            Banka hesabındaki güncel bakiyeyi bir kez gir. Sonrasında gelirler, nakit harcamalar, düzenli ödemeler ve kart ödemeleri
            üzerinden gün gün hesaplanır; dönem sonunda elinde ne kalacağını gösterir.
          </div>
          {S === 1 && <div className="muted small">İpucu: maaşın ayın 5'inde yatıyorsa ⚙️ Mali ayarlar'dan dönem başlangıç gününü 5 yap.</div>}
          <button className="btn primary block" onClick={() => setAnchor('new')}>
            Güncel bakiyemi gir
          </button>
        </div>
      ) : (
        <>
          <div className="stats" style={{ marginTop: 8 }}>
            <div className="card stat">
              <span className="muted small">{todayRow ? 'Bugün' : 'Dönem başı'}</span>
              <span className="num" style={{ fontSize: 19 }}>
                {(todayRow ?? series[0])?.balance != null ? money0((todayRow ?? series[0]).balance!) : '–'}
              </span>
            </div>
            <div className="card stat">
              <span className="muted small">Dönem sonu{endRow?.date > today ? ' (tahmin)' : ''}</span>
              <span className="num" style={{ fontSize: 19, color: (endRow?.balance ?? 0) < 0 ? 'var(--danger)' : undefined }}>
                {endRow?.balance != null ? money0(endRow.balance) : '–'}
              </span>
            </div>
            <div className="card stat">
              <span className="muted small">En düşük</span>
              <span className="num" style={{ fontSize: 19, color: (low?.balance ?? 0) < 0 ? 'var(--danger)' : undefined }}>
                {low ? money0(low.balance!) : '–'}
              </span>
              {low && <span className="muted small">{formatShortDate(low.date)}</span>}
            </div>
          </div>
          {low && low.balance! < 0 && (
            <div className="card small" style={{ marginTop: 8, color: 'var(--danger)' }}>
              ⚠ {formatShortDate(low.date)} tarihinde bakiye eksiye düşüyor. Bir ödemeyi kaydırmayı veya kart ödemesini azaltmayı
              düşünebilirsin.
            </div>
          )}
          <div className="card" style={{ marginTop: 8 }}>
            <div className="row between small" style={{ marginBottom: 6 }}>
              <span>
                <span className="muted">Giriş</span> <strong>+{money0(inflow)}</strong>
              </span>
              <span>
                <span className="muted">Çıkış</span> <strong>−{money0(outflow)}</strong>
              </span>
            </div>
            {known.length > 0 ? (
              <LineChart
                points={series.map((d) => ({ key: d.date, label: String(Number(d.date.slice(8, 10))), title: formatShortDate(d.date), value: d.balance }))}
                format={money}
                axisFormat={(n) => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString('tr-TR')}b` : String(n))}
                todayKey={today}
              />
            ) : (
              <div className="muted small">Bu dönem için bakiye bilgisi yok (ilk bakiye girişin daha sonra).</div>
            )}
          </div>

          <h2>Hareketler</h2>
          {days.length === 0 && <div className="muted small">Bu dönem hareket yok.</div>}
          <div className="stack" style={{ gap: 14 }}>
            {days.map((d) => (
              <div key={d.date}>
                <div className="row between small muted" style={{ marginBottom: 6 }}>
                  <span style={{ textTransform: 'capitalize', fontWeight: 600 }}>
                    {formatLongDate(d.date)}
                    {d.date === today ? ' · bugün' : d.date > today ? ' · planlı' : ''}
                  </span>
                  {d.balance !== null && <span>Gün sonu {money0(d.balance)}</span>}
                </div>
                <div className="list">
                  {anchorByDate.has(d.date) && (
                    <button className="list-item" onClick={() => setAnchor(anchorByDate.get(d.date)!)}>
                      <span>🏦</span>
                      <span className="grow">
                        <div style={{ fontWeight: 600 }}>Bakiye düzeltildi</div>
                        <div className="muted small">Gerçek hesap bakiyesi</div>
                      </span>
                      <span style={{ fontWeight: 600 }}>{money(anchorByDate.get(d.date)!.amount)}</span>
                    </button>
                  )}
                  {d.events.map((e, i) => (
                    <button key={i} className="list-item" onClick={() => openEvent(e)} style={{ opacity: d.date > today ? 0.75 : 1 }}>
                      <span>{FLOW_ICON[e.type]}</span>
                      <span className="grow">
                        <div style={{ fontWeight: 600 }}>{e.label}</div>
                        <div className="muted small">
                          {FLOW_LABEL[e.type]}
                          {e.planned ? ' · tutar girilmedi, dönem borcunun tamamı varsayıldı' : ''}
                        </div>
                      </span>
                      <span style={{ fontWeight: 600, color: e.amount > 0 ? 'var(--good)' : undefined }}>
                        {e.amount > 0 ? '+' : '−'}
                        {money(Math.abs(e.amount))}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </>
      )}

      <h2>Düzenli gelir ve giderler</h2>
      <div className="list">
        {recurring.length === 0 && (
          <div className="muted small">Kira, aidat, kredi taksiti, maaş gibi her ay tekrarlayan kalemleri bir kez ekle.</div>
        )}
        {recurring.map((r) => (
          <button key={r.id} className="list-item" onClick={() => setRec(r)}>
            <span>{r.kind === 'gelir' ? '⬇️' : '🔁'}</span>
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{r.name}</div>
              <div className="muted small">
                Her ayın {r.day}'i{r.category ? ` · ${r.category}` : ''}
                {r.endMonth ? ` · ${monthLabel(r.endMonth)}'a kadar` : ''}
              </div>
            </span>
            <span style={{ fontWeight: 600, color: r.kind === 'gelir' ? 'var(--good)' : undefined }}>
              {r.kind === 'gelir' ? '+' : '−'}
              {money0(r.amount)}
            </span>
          </button>
        ))}
        <button className="btn" onClick={() => setRec('new')}>
          + Düzenli kalem ekle
        </button>
      </div>

      <button className="fab" onClick={() => setChooser(true)} aria-label="Ekle">
        +
      </button>
      {chooser && (
        <Sheet title="Ne eklemek istiyorsun?" onClose={() => setChooser(false)}>
          <div className="stack">
            {(
              [
                ['⬇️ Gelir (maaş, gelen para)', () => setIncome('new')],
                ['🧾 Harcama', () => setExpense('new')],
                ['🏦 Bakiye düzelt', () => setAnchor('new')],
                ['🔁 Düzenli gelir / gider', () => setRec('new')],
              ] as const
            ).map(([l, f]) => (
              <button
                key={l}
                className="btn block"
                style={{ textAlign: 'left' }}
                onClick={() => {
                  setChooser(false)
                  f()
                }}
              >
                {l}
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {income && <IncomeSheet income={income === 'new' ? undefined : income} onClose={() => setIncome(null)} />}
      {expense && <ExpenseSheet expense={expense === 'new' ? undefined : expense} defaultDate={today} onClose={() => setExpense(null)} />}
      {anchor && <AnchorSheet anchor={anchor === 'new' ? undefined : anchor} onClose={() => setAnchor(null)} />}
      {rec && <RecurringSheet item={rec === 'new' ? undefined : rec} onClose={() => setRec(null)} />}
      {cardMonth && <CardMonthSheet {...cardMonth} onClose={() => setCardMonth(null)} />}
    </>
  )
}

function IncomeSheet({ income, onClose }: { income?: Income; onClose: () => void }) {
  const [name, setName] = useState(income?.name ?? '')
  const [amount, setAmount] = useState(moneyInput(income?.amount))
  const [date, setDate] = useState(income?.date ?? todayISO())
  const amt = parseMoney(amount)
  return (
    <Sheet title={income ? 'Geliri düzenle' : 'Yeni gelir'} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Açıklama
          <input autoFocus={!income} value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Melis gönderdi, prim" />
        </label>
        <div className="row">
          <label className="field grow">
            Tutar (₺)
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="field grow">
            Tarih
            <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
          </label>
        </div>
        <div className="muted small">Maaş gibi her ay gelenleri "Düzenli gelir" olarak eklemek daha pratik.</div>
        <button
          className="btn primary block"
          disabled={!name.trim() || !amt || amt <= 0}
          onClick={() => {
            upsert('incomes', { id: income?.id ?? newId('inc-'), name: name.trim(), amount: amt!, date })
            onClose()
          }}
        >
          Kaydet
        </button>
        {income && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Bu gelir silinsin mi?')) {
                remove('incomes', income.id)
                onClose()
              }
            }}
          >
            Sil
          </button>
        )}
      </div>
    </Sheet>
  )
}

function AnchorSheet({ anchor, onClose }: { anchor?: BalanceAnchor; onClose: () => void }) {
  const [amount, setAmount] = useState(moneyInput(anchor?.amount))
  const [date, setDate] = useState(anchor?.date ?? todayISO())
  const amt = parseMoney(amount)
  return (
    <Sheet title={anchor ? 'Bakiye düzeltmesi' : 'Güncel bakiye'} onClose={onClose}>
      <div className="stack">
        <div className="muted small">
          Banka uygulamandaki bakiyeyi yaz. O güne kadar girdiğin kayıtların bankaya yansıdığı kabul edilir; bundan sonra
          girdiklerin bu tutarın üstüne hesaplanır.
        </div>
        <div className="row">
          <label className="field grow">
            Bakiye (₺)
            <input autoFocus={!anchor} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="ör. 58.500" />
          </label>
          <label className="field grow">
            Tarih
            <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
          </label>
        </div>
        <button
          className="btn primary block"
          disabled={amt === undefined}
          onClick={() => {
            // Aynı güne tek düzeltme: o günün diğer kayıtlarını kaldır
            const id = anchor?.id ?? newId('bal-')
            for (const o of live(getData().balances)) if (o.date === date && o.id !== id) remove('balances', o.id)
            upsert('balances', { id, date, amount: amt! })
            onClose()
          }}
        >
          Kaydet
        </button>
        {anchor && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Bu bakiye düzeltmesi silinsin mi?')) {
                remove('balances', anchor.id)
                onClose()
              }
            }}
          >
            Sil
          </button>
        )}
      </div>
    </Sheet>
  )
}

function RecurringSheet({ item, onClose }: { item?: Recurring; onClose: () => void }) {
  const data = useData()
  const fin = finSettings(data)
  const [kind, setKind] = useState<Recurring['kind']>(item?.kind ?? 'gider')
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(moneyInput(item?.amount))
  const [day, setDay] = useState(String(item?.day ?? fin.periodStartDay))
  const [category, setCategory] = useState(item?.category ?? 'Kira')
  const [startMonth, setStartMonth] = useState(item?.startMonth ?? currentYM())
  const [endMonth, setEndMonth] = useState(item?.endMonth ?? '')
  const amt = parseMoney(amount)
  const d = parseInt(day, 10)
  return (
    <Sheet title={item ? 'Düzenli kalemi düzenle' : 'Yeni düzenli kalem'} onClose={onClose}>
      <div className="stack">
        <div className="seg">
          <button className={kind === 'gider' ? 'on' : ''} onClick={() => setKind('gider')}>
            Gider
          </button>
          <button className={kind === 'gelir' ? 'on' : ''} onClick={() => setKind('gelir')}>
            Gelir
          </button>
        </div>
        <label className="field">
          Ad
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'gelir' ? 'ör. Maaş' : 'ör. Kira + Aidat'} />
        </label>
        <div className="row">
          <label className="field grow">
            Tutar (₺)
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </label>
          <label className="field" style={{ width: 110 }}>
            Ayın kaçı
            <input inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
        </div>
        {kind === 'gider' && (
          <div className="field">
            Kategori
            <div className="chips" style={{ flexWrap: 'wrap' }}>
              {[...new Set([...fin.categories, 'Kira', 'Kredi', category])].map((c) => (
                <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="row">
          <label className="field grow">
            Başlangıç ayı
            <input type="month" value={startMonth} onChange={(e) => setStartMonth(e.target.value)} />
          </label>
          <label className="field grow">
            Bitiş ayı (opsiyonel)
            <input type="month" value={endMonth} onChange={(e) => setEndMonth(e.target.value)} />
          </label>
        </div>
        <div className="muted small">Tutar değişirse (ör. kira zammı) eskisine bitiş ayı koyup yeni tutarla yeni bir kalem ekle; geçmiş aylar bozulmaz.</div>
        <button
          className="btn primary block"
          disabled={!name.trim() || !amt || amt <= 0 || !(d >= 1 && d <= 31)}
          onClick={() => {
            upsert('recurring', {
              id: item?.id ?? newId('rec-'),
              name: name.trim(),
              amount: amt!,
              day: d,
              kind,
              category: kind === 'gider' ? category : undefined,
              startMonth: startMonth || undefined,
              endMonth: endMonth || undefined,
              createdAt: item?.createdAt ?? Date.now(),
            })
            onClose()
          }}
        >
          Kaydet
        </button>
        {item && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm(`"${item.name}" silinsin mi? Geçmiş dönemlerden de kalkar; sadece bitirmek için bitiş ayı koy.`)) {
                remove('recurring', item.id)
                onClose()
              }
            }}
          >
            Sil
          </button>
        )}
      </div>
    </Sheet>
  )
}
