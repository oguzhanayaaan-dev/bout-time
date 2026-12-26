import { useState } from 'react'
import { JournalBody } from '../components/JournalCard'
import { JournalSheet, journalId } from '../components/JournalSheet'
import { LogSheet } from '../components/LogSheet'
import { formatLongDate, formatMinutes, parseISODate, todayISO } from '../lib/dates'
import { minutesBy, streak, thisWeekRange } from '../lib/stats'
import { live, useData } from '../lib/store'
import type { LogEntry } from '../lib/types'
import type { Tab } from '../App'

export function Today({ go }: { go: (t: Tab) => void }) {
  const data = useData()
  const today = todayISO()
  const activities = live(data.activities)
  const logs = live(data.logs)
  const actById = new Map(data.activities.map((a) => [a.id, a]))
  const todayLogs = logs.filter((l) => l.date === today)
  const plan = data.program.find((p) => p.weekday === parseISODate(today).getDay())
  const liveIds = new Set(activities.map((a) => a.id))
  const planItems = (plan?.items ?? []).filter((i) => liveIds.has(i.activityId))
  const [ws, we] = thisWeekRange(today)
  const reading = live(data.books).filter((b) => b.status === 'okunuyor')

  const [sheet, setSheet] = useState<{ activityId?: string; entry?: LogEntry } | null>(null)
  const [journalDate, setJournalDate] = useState<string | null>(null)
  const journal = live(data.journal)
  const todayNote = journal.find((j) => j.id === journalId(today))
  const pastYears = journal
    .filter((j) => j.date.slice(5) === today.slice(5) && j.date < today)
    .sort((a, b) => (a.date < b.date ? 1 : -1))

  return (
    <>
      <div className="row between">
        <div className="muted small">'Bout Time</div>
        <button className="icon-btn" aria-label="Ayarlar" onClick={() => go('settings')}>
          ⚙️
        </button>
      </div>
      <h1 style={{ textTransform: 'capitalize' }}>{formatLongDate(today)}</h1>

      <div className="stats" style={{ marginTop: 16 }}>
        <div className="card stat">
          <span className="muted small">Bugün</span>
          <span className="num">{minutesBy(todayLogs, data.activities, today, today)}</span>
          <span className="muted small">dakika</span>
        </div>
        <div className="card stat">
          <span className="muted small">Bu hafta spor</span>
          <span className="num">{minutesBy(logs, data.activities, ws, we, 'spor')}</span>
          <span className="muted small">dakika</span>
        </div>
        <div className="card stat">
          <span className="muted small">Seri</span>
          <span className="num">{streak(logs, today)}</span>
          <span className="muted small">gün</span>
        </div>
      </div>

      <div className="row between" style={{ marginTop: 24, marginBottom: 10 }}>
        <h2 style={{ margin: 0 }}>Günün notu</h2>
        <button className="btn ghost small" onClick={() => go('journal')}>
          Tüm notlar →
        </button>
      </div>
      {todayNote ? (
        <button className="list-item" style={{ display: 'block' }} onClick={() => setJournalDate(today)}>
          <JournalBody entry={todayNote} clamp={6} />
        </button>
      ) : (
        <button className="card row" style={{ width: '100%', cursor: 'pointer', textAlign: 'left' }} onClick={() => setJournalDate(today)}>
          <span style={{ fontSize: 22 }}>🏛️</span>
          <span className="grow">
            <div style={{ fontWeight: 600 }}>Bugünün notunu yaz</div>
            <div className="muted small">Daily Stoic okuman, düşüncelerin…</div>
          </span>
        </button>
      )}
      {pastYears.map((j) => (
        <button key={j.id} className="list-item" style={{ display: 'block', marginTop: 8, opacity: 0.85 }} onClick={() => setJournalDate(j.date)}>
          <div className="muted small" style={{ marginBottom: 6 }}>
            {Number(today.slice(0, 4)) - Number(j.date.slice(0, 4))} yıl önce bugün
          </div>
          <JournalBody entry={j} clamp={3} />
        </button>
      ))}

      <h2>Bugünün programı</h2>
      {planItems.length === 0 ? (
        <div className="card muted">
          Bugün için program yok.{' '}
          <button className="btn ghost" onClick={() => go('tracker')}>
            Program oluştur →
          </button>
        </div>
      ) : (
        <div className="list">
          {planItems.map((item, i) => {
            const a = actById.get(item.activityId)!
            const done = todayLogs.some((l) => l.activityId === item.activityId)
            return (
              <button key={i} className="list-item" onClick={() => setSheet({ activityId: item.activityId })}>
                <span className={`check ${done ? 'done' : ''}`}>✓</span>
                <span className="grow">
                  <div style={{ fontWeight: 600 }}>{a.name}</div>
                  {item.target && <div className="muted small">Hedef: {item.target}</div>}
                </span>
                <i className={`dot ${a.category}`} />
              </button>
            )
          })}
        </div>
      )}

      <h2>Bugünün kayıtları</h2>
      {todayLogs.length === 0 ? (
        <div className="muted small">Henüz kayıt yok. Sağ alttaki + ile ekle.</div>
      ) : (
        <div className="list">
          {todayLogs.map((l) => {
            const a = actById.get(l.activityId)
            return (
              <button key={l.id} className="list-item" onClick={() => setSheet({ entry: l })}>
                <i className={`dot ${a?.category ?? ''}`} />
                <span className="grow">
                  <div style={{ fontWeight: 600 }}>{a?.name ?? 'Silinmiş aktivite'}</div>
                  {l.note && <div className="muted small">{l.note}</div>}
                </span>
                <span className="muted small">
                  {[l.minutes ? formatMinutes(l.minutes) : null, l.amount && a?.unit ? `${l.amount} ${a.unit}` : null]
                    .filter(Boolean)
                    .join(' · ')}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {reading.length > 0 && (
        <>
          <h2>Okuduğun</h2>
          <div className="list">
            {reading.map((b) => (
              <button key={b.id} className="list-item" onClick={() => go('books')}>
                {b.coverUrl ? <img className="cover" src={b.coverUrl} alt="" /> : <span className="cover cover-ph">📖</span>}
                <span className="grow">
                  <div style={{ fontWeight: 600 }}>{b.title}</div>
                  <div className="muted small">{b.author}</div>
                </span>
              </button>
            ))}
          </div>
        </>
      )}

      <button className="fab" onClick={() => setSheet({})} aria-label="Kayıt ekle">
        +
      </button>
      {journalDate && <JournalSheet key={journalDate} date={journalDate} onClose={() => setJournalDate(null)} />}
      {sheet && <LogSheet {...sheet} date={today} onClose={() => setSheet(null)} />}
    </>
  )
}
