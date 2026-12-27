import { useState } from 'react'
import { JournalBody } from '../components/JournalCard'
import { JournalSheet, journalId } from '../components/JournalSheet'
import { formatLongDate, todayISO } from '../lib/dates'
import { live, useData } from '../lib/store'
import type { Tab } from '../App'

export function Today({ go }: { go: (t: Tab) => void }) {
  const data = useData()
  const today = todayISO()
  const reading = live(data.books).filter((b) => b.status === 'okunuyor')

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

      {journalDate && <JournalSheet key={journalDate} date={journalDate} onClose={() => setJournalDate(null)} />}
    </>
  )
}
