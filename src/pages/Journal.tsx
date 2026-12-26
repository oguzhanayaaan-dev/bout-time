import { useState } from 'react'
import { JournalBody } from '../components/JournalCard'
import { JournalSheet, journalId } from '../components/JournalSheet'
import { WEEKDAYS_SHORT, WEEK_ORDER, formatLongDate, parseISODate, todayISO } from '../lib/dates'
import { addMonths, dateInMonth, monthLabel, ymOf } from '../lib/finance'
import { live, useData } from '../lib/store'
import type { Tab } from '../App'

const norm = (s: string) => s.toLocaleLowerCase('tr-TR')

export function Journal({ go }: { go: (t: Tab) => void }) {
  const data = useData()
  const today = todayISO()
  const [ym, setYm] = useState(ymOf(today))
  const [sel, setSel] = useState(today)
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<string | null>(null)

  const entries = live(data.journal).filter((j) => j.text || j.title || j.quote)
  const byDate = new Map(entries.map((j) => [j.date, j]))
  const query = norm(q.trim())
  const results = query
    ? entries
        .filter((j) => norm(`${j.title ?? ''} ${j.quote ?? ''} ${j.text}`).includes(query))
        .sort((a, b) => (a.date < b.date ? 1 : -1))
    : []

  // Takvim: Pazartesi başlangıçlı
  const first = dateInMonth(ym, 1)
  const offset = (parseISODate(first).getDay() + 6) % 7
  const daysInMonth = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0).getDate()
  const cells: (string | null)[] = [
    ...Array(offset).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => dateInMonth(ym, i + 1)),
  ]
  const monthCount = entries.filter((j) => j.date.startsWith(ym)).length
  const yearCount = entries.filter((j) => j.date.startsWith(today.slice(0, 4))).length
  const selEntry = byDate.get(sel)

  return (
    <>
      <button className="btn ghost" style={{ marginLeft: -8 }} onClick={() => go('today')}>
        ‹ Bugün
      </button>
      <h1>Günlük</h1>
      <div className="muted small">
        Bu yıl {yearCount} gün not aldın · toplam {entries.length}
      </div>
      <input type="search" placeholder="Notlarda ara" value={q} onChange={(e) => setQ(e.target.value)} style={{ margin: '12px 0' }} />

      {query ? (
        <div className="list">
          {results.length === 0 && <div className="empty">Eşleşen not yok.</div>}
          {results.map((j) => (
            <button key={j.id} className="list-item" style={{ display: 'block' }} onClick={() => setEditing(j.date)}>
              <div className="muted small" style={{ marginBottom: 6, textTransform: 'capitalize' }}>
                {formatLongDate(j.date)} {j.date.slice(0, 4)}
              </div>
              <JournalBody entry={j} clamp={3} />
            </button>
          ))}
        </div>
      ) : (
        <>
          <div className="card">
            <div className="row between" style={{ marginBottom: 8 }}>
              <button className="icon-btn" aria-label="Önceki ay" onClick={() => setYm(addMonths(ym, -1))}>
                ‹
              </button>
              <button className="btn ghost" style={{ color: 'var(--text-primary)' }} onClick={() => (setYm(ymOf(today)), setSel(today))}>
                {monthLabel(ym)}
              </button>
              <button className="icon-btn" aria-label="Sonraki ay" onClick={() => setYm(addMonths(ym, 1))}>
                ›
              </button>
            </div>
            <div className="cal">
              {WEEK_ORDER.map((w) => (
                <div key={w} className="cal-head">
                  {WEEKDAYS_SHORT[w]}
                </div>
              ))}
              {cells.map((d, i) =>
                d ? (
                  <button
                    key={d}
                    className={`cal-day ${d === sel ? 'sel' : ''} ${d === today ? 'today' : ''} ${d > today ? 'future' : ''}`}
                    onClick={() => setSel(d)}
                    aria-label={`${formatLongDate(d)}${byDate.has(d) ? ', not var' : ''}`}
                  >
                    {Number(d.slice(8, 10))}
                    {byDate.has(d) && <span className="cal-dot" />}
                  </button>
                ) : (
                  <span key={`e${i}`} />
                ),
              )}
            </div>
            <div className="muted small" style={{ marginTop: 8 }}>
              Bu ay {monthCount} gün not
            </div>
          </div>

          <h2 style={{ textTransform: 'capitalize' }}>{formatLongDate(sel)}</h2>
          {selEntry ? (
            <button className="list-item" style={{ display: 'block' }} onClick={() => setEditing(sel)}>
              <JournalBody entry={selEntry} />
              <div className="muted small" style={{ marginTop: 8 }}>
                Düzenlemek için dokun
              </div>
            </button>
          ) : (
            <button className="btn block" onClick={() => setEditing(sel)} disabled={sel > today}>
              {sel > today ? 'Gelecek bir gün' : '+ Bu güne not yaz'}
            </button>
          )}

          {entries.some((j) => j.date.slice(5) === sel.slice(5) && j.date !== sel) && (
            <>
              <h2>Diğer yıllarda bu gün</h2>
              <div className="list">
                {entries
                  .filter((j) => j.date.slice(5) === sel.slice(5) && j.date !== sel)
                  .sort((a, b) => (a.date < b.date ? 1 : -1))
                  .map((j) => (
                    <button key={j.id} className="list-item" style={{ display: 'block' }} onClick={() => setEditing(j.date)}>
                      <div className="muted small" style={{ marginBottom: 6 }}>
                        {j.date.slice(0, 4)}
                      </div>
                      <JournalBody entry={j} clamp={4} />
                    </button>
                  ))}
              </div>
            </>
          )}
        </>
      )}

      {editing && <JournalSheet key={journalId(editing)} date={editing} onClose={() => setEditing(null)} />}
    </>
  )
}
