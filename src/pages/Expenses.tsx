import { useState } from 'react'
import { Bars } from '../components/Bars'
import { Sheet } from '../components/Sheet'
import { formatShortDate, todayISO } from '../lib/dates'
import {
  FIN_SETTINGS_ID,
  MONTHS,
  MONTHS_SHORT,
  addMonths,
  byCategory,
  categories,
  currentYM,
  money,
  money0,
  moneyInput,
  monthItems,
  monthLabel,
  parseMoney,
  sum,
  type SpendItem,
} from '../lib/finance'
import { getData, live, newId, remove, upsert, useData } from '../lib/store'
import type { Expense, Recurring } from '../lib/types'

type View = 'ay' | 'yil' | 'duzenli'
type Editing = { kind: 'exp'; item?: Expense } | { kind: 'rec'; item?: Recurring } | null

const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0)
const axisK = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}b` : String(Math.round(n)))

export function Expenses() {
  const [view, setView] = useState<View>('ay')
  const [ym, setYm] = useState(currentYM())
  const [editing, setEditing] = useState<Editing>(null)
  const [cats, setCats] = useState(false)

  // Listeden bir kaleme dokununca kendi kaydını aç
  const openItem = (it: SpendItem) => {
    const d = getData()
    if (it.kind === 'exp') setEditing({ kind: 'exp', item: live(d.expenses).find((e) => e.id === it.refId) })
    else setEditing({ kind: 'rec', item: live(d.recurring).find((r) => r.id === it.refId) })
  }

  return (
    <>
      <div className="row between">
        <h1>Harcamalar</h1>
        <button className="icon-btn" aria-label="Kategoriler" onClick={() => setCats(true)}>
          ⚙️
        </button>
      </div>
      <div className="seg" style={{ margin: '12px 0 16px' }}>
        {(
          [
            ['ay', 'Aylık'],
            ['yil', 'Yıllık'],
            ['duzenli', 'Her ay olanlar'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
            {l}
          </button>
        ))}
      </div>
      {view === 'ay' && <MonthView ym={ym} setYm={setYm} onItem={openItem} />}
      {view === 'yil' && <YearView year={Number(ym.slice(0, 4))} setYear={(y) => setYm(`${y}${ym.slice(4)}`)} onItem={openItem} />}
      {view === 'duzenli' && <RecurringView onEdit={(r) => setEditing({ kind: 'rec', item: r })} />}

      <button className="fab" aria-label="Gider ekle" onClick={() => setEditing({ kind: view === 'duzenli' ? 'rec' : 'exp' })}>
        +
      </button>
      {editing && (
        <ItemSheet
          editing={editing}
          defaultDate={ym === currentYM() ? todayISO() : `${ym}-01`}
          onClose={() => setEditing(null)}
        />
      )}
      {cats && <CategoriesSheet onClose={() => setCats(false)} />}
    </>
  )
}

// ---------- Aylık ----------

function MonthView({ ym, setYm, onItem }: { ym: string; setYm: (m: string) => void; onItem: (it: SpendItem) => void }) {
  const data = useData()
  const items = monthItems(data, ym)
  const total = sum(items)
  const prev = sum(monthItems(data, addMonths(ym, -1)))
  const recTotal = sum(items.filter((i) => i.kind === 'rec'))
  const diff = prev > 0 ? Math.round(((total - prev) / prev) * 100) : null

  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="icon-btn" aria-label="Önceki ay" onClick={() => setYm(addMonths(ym, -1))}>
          ‹
        </button>
        <button className="btn ghost" onClick={() => setYm(currentYM())} style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
          {monthLabel(ym)}
        </button>
        <button className="icon-btn" aria-label="Sonraki ay" onClick={() => setYm(addMonths(ym, 1))}>
          ›
        </button>
      </div>

      <div className="card" style={{ marginBottom: 12 }}>
        <div className="muted small">{ym > currentYM() ? 'Bu ay için planlanan gider' : 'Bu ayın toplam gideri'}</div>
        <div style={{ fontSize: 32, fontWeight: 700, letterSpacing: '-0.02em' }}>{money0(total)}</div>
        <div className="muted small">
          {recTotal > 0 && `${money0(recTotal)} her ay olanlar · ${money0(total - recTotal)} diğer`}
          {diff !== null && `${recTotal > 0 ? ' · ' : ''}geçen aya göre ${diff > 0 ? '+' : diff < 0 ? '−' : ''}%${Math.abs(diff)}`}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty">
          {ym > currentYM() ? 'Bu ay henüz gelmedi.' : 'Bu ay gider yok.'}
          <br />
          Eklemek için + butonuna dokun.
        </div>
      ) : (
        <>
          <h3 className="sec-h">Kategoriler</h3>
          <CategoryList items={items} onItem={onItem} />
          <h3 className="sec-h">Tüm giderler</h3>
          <div className="list">
            {items.map((it, i) => (
              <button key={`${it.refId}-${i}`} className="list-item" onClick={() => onItem(it)}>
                <span className="grow">
                  <div>
                    {it.name}
                    {it.kind === 'rec' && <span className="muted small"> · 🔁</span>}
                  </div>
                  <div className="muted small">
                    {formatShortDate(it.date)} · {it.category}
                  </div>
                </span>
                <span style={{ fontWeight: 600 }}>{money(it.amount)}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </>
  )
}

// ---------- Yıllık ----------

function YearView({ year, setYear, onItem }: { year: number; setYear: (y: number) => void; onItem: (it: SpendItem) => void }) {
  const data = useData()
  const [showTable, setShowTable] = useState(false)
  const months = MONTHS.map((_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)
  const perMonth = months.map((m) => ({ ym: m, items: monthItems(data, m) }))
  const items = perMonth.flatMap((m) => m.items)
  const total = sum(items)
  const active = perMonth.filter((m) => m.items.length > 0)
  const avg = active.length ? total / active.length : 0
  const cur = currentYM()
  const cats = byCategory(items)
  const hasFuture = perMonth.some((m) => m.ym > cur && m.items.length > 0)
  const soFar = sum(perMonth.filter((m) => m.ym <= cur).flatMap((m) => m.items))

  return (
    <>
      <div className="row between" style={{ marginBottom: 12 }}>
        <button className="icon-btn" aria-label="Önceki yıl" onClick={() => setYear(year - 1)}>
          ‹
        </button>
        <b>{year}</b>
        <button className="icon-btn" aria-label="Sonraki yıl" onClick={() => setYear(year + 1)}>
          ›
        </button>
      </div>

      <div className="stats" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 12 }}>
        <div className="card stat">
          <span className="muted small">{hasFuture ? 'Yıl sonu (planlanan dahil)' : 'Yıllık toplam'}</span>
          <span className="num">{money0(total)}</span>
          {hasFuture && <span className="muted small">Şimdiye kadar {money0(soFar)}</span>}
        </div>
        <div className="card stat">
          <span className="muted small">Aylık ortalama</span>
          <span className="num">{money0(avg)}</span>
        </div>
      </div>

      {items.length === 0 ? (
        <div className="empty">{year} için gider yok.</div>
      ) : (
        <>
          <div className="card" style={{ marginBottom: 12 }}>
            <div className="row between" style={{ marginBottom: 8 }}>
              <b>Aylara göre</b>
            </div>
            <Bars
              data={perMonth.map((m, i) => ({ key: m.ym, label: MONTHS_SHORT[i], title: monthLabel(m.ym), value: sum(m.items) }))}
              format={money0}
              axisFormat={axisK}
              highlightKey={cur.startsWith(String(year)) ? cur : undefined}
              valueHeader="Gider"
            />
          </div>

          <div className="row between">
            <h3 className="sec-h">Kategoriler</h3>
            <button className="btn ghost small" onClick={() => setShowTable(!showTable)}>
              {showTable ? 'Listeye dön' : 'Ay ay tablo'}
            </button>
          </div>
          {showTable ? <CategoryTable year={year} perMonth={perMonth} cats={cats.map((c) => c.name)} /> : <CategoryList items={items} onItem={onItem} yearly />}
        </>
      )}
    </>
  )
}

/** Kategori × ay tablosu */
function CategoryTable({ perMonth, cats }: { year: number; perMonth: { ym: string; items: SpendItem[] }[]; cats: string[] }) {
  const shown = perMonth.filter((m) => m.items.length)
  const cell = (m: { items: SpendItem[] }, c: string) => sum(m.items.filter((i) => i.category === c))
  const k = (n: number) => (n ? new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(n) : '–')
  return (
    <div className="card" style={{ overflowX: 'auto', padding: 0 }}>
      <table className="data" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>
        <thead>
          <tr>
            <th>Kategori</th>
            {shown.map((m) => (
              <th key={m.ym}>{MONTHS_SHORT[Number(m.ym.slice(5)) - 1]}</th>
            ))}
            <th>Toplam</th>
          </tr>
        </thead>
        <tbody>
          {cats.map((c) => (
            <tr key={c}>
              <td>{c}</td>
              {shown.map((m) => (
                <td key={m.ym}>{k(cell(m, c))}</td>
              ))}
              <td>
                <b>{k(sum(shown.flatMap((m) => m.items.filter((i) => i.category === c))))}</b>
              </td>
            </tr>
          ))}
          <tr className="tot">
            <td>Toplam</td>
            {shown.map((m) => (
              <td key={m.ym}>{k(sum(m.items))}</td>
            ))}
            <td>{k(sum(shown.flatMap((m) => m.items)))}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** Kategoriler: oran çubuğu + dokununca o kategorideki kalemler (aynı isimliler birleşik) */
function CategoryList({ items, onItem, yearly }: { items: SpendItem[]; onItem: (it: SpendItem) => void; yearly?: boolean }) {
  const [open, setOpen] = useState<string | null>(null)
  const [openGroup, setOpenGroup] = useState<string | null>(null)
  const total = sum(items)
  const cats = byCategory(items)
  const max = cats[0]?.total ?? 1

  return (
    <div className="list">
      {cats.map((c) => {
        const isOpen = open === c.name
        const groups = new Map<string, { label: string; items: SpendItem[]; total: number; rec: boolean }>()
        for (const it of c.items) {
          const key = it.kind === 'rec' ? `rec:${it.refId}` : `exp:${it.name.trim().toLocaleLowerCase('tr-TR')}`
          const g = groups.get(key) ?? { label: it.name.trim(), items: [], total: 0, rec: it.kind === 'rec' }
          g.items.push(it)
          g.total += it.amount
          groups.set(key, g)
        }
        const list = [...groups.entries()].sort((a, b) => b[1].total - a[1].total)
        return (
          <div key={c.name} className="card" style={{ padding: 0, overflow: 'hidden' }}>
            <button className="cat-row" onClick={() => setOpen(isOpen ? null : c.name)} aria-expanded={isOpen}>
              <span className="muted" style={{ width: 14, transform: isOpen ? 'rotate(90deg)' : undefined, transition: 'transform .15s' }}>
                ›
              </span>
              <span className="grow">
                <div className="row between">
                  <span style={{ fontWeight: 600 }}>{c.name}</span>
                  <span style={{ fontWeight: 600 }}>{money0(c.total)}</span>
                </div>
                <div className="row" style={{ gap: 8, marginTop: 6 }}>
                  <div className="bar-track">
                    <div style={{ width: `${(c.total / max) * 100}%` }} />
                  </div>
                  <span className="muted small" style={{ width: 38, textAlign: 'right' }}>
                    %{pct(c.total, total)}
                  </span>
                </div>
              </span>
            </button>
            {isOpen && (
              <div style={{ borderTop: '1px solid var(--border)' }}>
                {list.map(([key, g]) => {
                  const multi = g.items.length > 1
                  const expanded = openGroup === key
                  return (
                    <div key={key} style={{ borderBottom: '1px solid var(--border)' }}>
                      <button className="sub-row" onClick={() => (multi ? setOpenGroup(expanded ? null : key) : onItem(g.items[0]))}>
                        <span className="grow">
                          <div>
                            {g.label}
                            {g.rec && <span className="muted small"> · 🔁</span>}
                          </div>
                          <div className="muted small">
                            {multi
                              ? `${g.items.length} kez${yearly && !g.rec ? ` · ort. ${money0(g.total / g.items.length)}` : g.rec ? ` · aylık ${money0(g.total / g.items.length)}` : ''}`
                              : formatShortDate(g.items[0].date)}
                          </div>
                        </span>
                        <span>{money0(g.total)}</span>
                      </button>
                      {expanded &&
                        g.items.map((it, i) => (
                          <button key={i} className="sub-row deep" onClick={() => onItem(it)}>
                            <span className="muted grow">{formatShortDate(it.date)}</span>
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
      })}
    </div>
  )
}

// ---------- Her ay olanlar ----------

function RecurringView({ onEdit }: { onEdit: (r: Recurring) => void }) {
  const data = useData()
  const cur = currentYM()
  const all = live(data.recurring).filter((r) => r.kind !== 'gelir')
  const isActive = (r: Recurring) => (!r.startMonth || r.startMonth <= cur) && (!r.endMonth || r.endMonth >= cur)
  const active = all.filter(isActive).sort((a, b) => b.amount - a.amount)
  const later = all.filter((r) => r.startMonth && r.startMonth > cur)
  const ended = all.filter((r) => r.endMonth && r.endMonth < cur)
  // Bu ay hiçbiri işlemiyorsa en yakın başlangıç ayını göster
  const ref = active.length || !later.length ? cur : later.map((r) => r.startMonth!).sort()[0]
  const refItems = monthItems(data, ref).filter((i) => i.kind === 'rec')
  const monthly = sum(refItems)
  const refYear = ref.slice(0, 4)
  const yearTotal = sum(MONTHS.flatMap((_, i) => monthItems(data, `${refYear}-${String(i + 1).padStart(2, '0')}`).filter((x) => x.kind === 'rec')))

  const row = (r: Recurring) => (
    <button key={r.id} className="list-item" onClick={() => onEdit(r)}>
      <span className="grow">
        <div>{r.name}</div>
        <div className="muted small">
          Her ayın {r.day}'i · {r.category ?? 'Diğer'}
          {r.endMonth ? ` · bitiş: ${monthLabel(r.endMonth)}` : ''}
          {r.startMonth && r.startMonth > cur ? ` · başlangıç: ${monthLabel(r.startMonth)}` : ''}
        </div>
      </span>
      <span style={{ fontWeight: 600 }}>{money0(r.amount)}</span>
    </button>
  )

  return (
    <>
      <div className="card" style={{ marginBottom: 12 }}>
        <div className="muted small">{ref === cur ? 'Bu ay ödediklerin' : `Aylık tutar · ${monthLabel(ref)} itibarıyla`}</div>
        <div style={{ fontSize: 28, fontWeight: 700 }}>{money0(monthly)}</div>
        <div className="muted small">
          {refYear} yılı toplamı {money0(yearTotal)}
        </div>
      </div>
      {all.length === 0 && <div className="empty">Kira, aidat, abonelikler gibi her ay tekrarlayan giderleri buraya ekle. Her ay kendiliğinden yazılır.</div>}
      <div className="list">{active.map(row)}</div>
      {later.length > 0 && (
        <>
          <h3 className="sec-h">Başlayacak</h3>
          <div className="list">{later.map(row)}</div>
        </>
      )}
      {ended.length > 0 && (
        <>
          <h3 className="sec-h">Bitenler</h3>
          <div className="list" style={{ opacity: 0.6 }}>
            {ended.map(row)}
          </div>
        </>
      )}
    </>
  )
}

// ---------- Ekle / düzenle ----------

function ItemSheet({ editing, defaultDate, onClose }: { editing: NonNullable<Editing>; defaultDate: string; onClose: () => void }) {
  const data = useData()
  const cats = categories(data)
  const exp = editing.kind === 'exp' ? editing.item : undefined
  const rec = editing.kind === 'rec' ? editing.item : undefined
  const existing = exp ?? rec
  const [kind, setKind] = useState<'exp' | 'rec'>(editing.kind)
  const [name, setName] = useState(existing?.name ?? '')
  const [amount, setAmount] = useState(moneyInput(existing?.amount))
  const [category, setCategory] = useState(exp?.category ?? rec?.category ?? cats[0] ?? 'Diğer')
  const [date, setDate] = useState(exp?.date ?? defaultDate)
  const [day, setDay] = useState(String(rec?.day ?? Number(defaultDate.slice(8, 10))))
  const [startMonth, setStartMonth] = useState(rec?.startMonth ?? defaultDate.slice(0, 7))
  const [endMonth, setEndMonth] = useState(rec?.endMonth ?? '')
  const amt = parseMoney(amount)
  const d = parseInt(day, 10)
  const valid = !!name.trim() && !!amt && amt > 0 && (kind === 'exp' || (d >= 1 && d <= 31))

  const save = () => {
    if (!valid) return
    if (kind === 'exp') {
      upsert('expenses', { ...(exp ?? {}), id: exp?.id ?? newId('exp-'), name: name.trim(), amount: amt!, date, category })
    } else {
      upsert('recurring', {
        id: rec?.id ?? newId('rec-'),
        name: name.trim(),
        amount: amt!,
        day: d,
        kind: 'gider',
        category,
        startMonth: startMonth || undefined,
        endMonth: endMonth || undefined,
        createdAt: rec?.createdAt ?? Date.now(),
      })
    }
    onClose()
  }

  return (
    <Sheet title={existing ? 'Gideri düzenle' : 'Yeni gider'} onClose={onClose}>
      <div className="stack">
        {!existing && (
          <div className="seg">
            <button className={kind === 'exp' ? 'on' : ''} onClick={() => setKind('exp')}>
              Tek seferlik
            </button>
            <button className={kind === 'rec' ? 'on' : ''} onClick={() => setKind('rec')}>
              Her ay
            </button>
          </div>
        )}
        <label className="field">
          {kind === 'exp' ? 'Ne için?' : 'Ad'}
          <input
            autoFocus={!existing}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={kind === 'exp' ? 'ör. Market alışverişi' : 'ör. Kira, Netflix, Spor salonu'}
          />
        </label>
        <div className="row">
          <label className="field grow">
            Tutar (₺)
            <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="ör. 1.250,50" />
          </label>
          {kind === 'exp' ? (
            <label className="field grow">
              Tarih
              <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
            </label>
          ) : (
            <label className="field" style={{ width: 110 }}>
              Ayın kaçı
              <input inputMode="numeric" value={day} onChange={(e) => setDay(e.target.value)} />
            </label>
          )}
        </div>
        <div className="field">
          Kategori
          <div className="chips" style={{ flexWrap: 'wrap' }}>
            {[...new Set([...cats, category])].map((c) => (
              <button key={c} className={`chip ${category === c ? 'on' : ''}`} onClick={() => setCategory(c)}>
                {c}
              </button>
            ))}
          </div>
        </div>
        {kind === 'rec' && (
          <>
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
            <div className="muted small">
              Her ay kendiliğinden gider olarak yazılır. Tutar değişirse (ör. kira zammı) bunu bitiş ayıyla kapatıp yeni tutarla yenisini ekle; geçmiş aylar
              bozulmaz.
            </div>
          </>
        )}
        <button className="btn primary block" disabled={!valid} onClick={save}>
          Kaydet
        </button>
        {existing && (
          <button
            className="btn danger block"
            onClick={() => {
              const msg = rec ? `"${rec.name}" silinsin mi? Geçmiş aylardan da kalkar; sadece bitirmek için bitiş ayı koy.` : 'Bu gider silinsin mi?'
              if (confirm(msg)) {
                if (rec) remove('recurring', rec.id)
                else if (exp) remove('expenses', exp.id)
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

function CategoriesSheet({ onClose }: { onClose: () => void }) {
  const data = useData()
  const [text, setText] = useState(categories(data).join(', '))
  return (
    <Sheet title="Kategoriler" onClose={onClose}>
      <div className="stack">
        <label className="field">
          Virgülle ayırarak yaz
          <textarea style={{ minHeight: 100 }} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="muted small">Bir kategoriyi listeden çıkarmak eski giderleri silmez; onlar kendi kategorileriyle görünmeye devam eder.</div>
        <button
          className="btn primary block"
          onClick={() => {
            const list = [...new Set(text.split(',').map((c) => c.trim()).filter(Boolean))]
            upsert('prefs', { id: FIN_SETTINGS_ID, value: { categories: list } })
            onClose()
          }}
        >
          Kaydet
        </button>
      </div>
    </Sheet>
  )
}
