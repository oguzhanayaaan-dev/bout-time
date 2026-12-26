import { useState } from 'react'
import { LogSheet } from '../components/LogSheet'
import { Sheet } from '../components/Sheet'
import { WeekChart } from '../components/WeekChart'
import { WEEKDAYS, WEEK_ORDER, formatLongDate, formatMinutes } from '../lib/dates'
import { minutesBy, thisWeekRange } from '../lib/stats'
import { live, newId, remove, upsert, useData } from '../lib/store'
import type { Activity, Category, LogEntry, ProgramDay } from '../lib/types'

type View = 'logs' | 'program' | 'activities'

export function Tracker() {
  const [view, setView] = useState<View>('logs')
  return (
    <>
      <h1>Tracker</h1>
      <div className="seg" style={{ margin: '12px 0 16px' }}>
        {(
          [
            ['logs', 'Kayıtlar'],
            ['program', 'Program'],
            ['activities', 'Aktiviteler'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>
            {l}
          </button>
        ))}
      </div>
      {view === 'logs' && <Logs />}
      {view === 'program' && <Program />}
      {view === 'activities' && <Activities />}
    </>
  )
}

// ---------- Kayıtlar ----------

function Logs() {
  const data = useData()
  const logs = live(data.logs)
  const actById = new Map(data.activities.map((a) => [a.id, a]))
  const [ws, we] = thisWeekRange()
  const [sheet, setSheet] = useState<{ entry?: LogEntry } | null>(null)
  const [limit, setLimit] = useState(14)

  const dates = [...new Set(logs.map((l) => l.date))].sort().reverse()
  const shown = dates.slice(0, limit)

  return (
    <>
      <div className="card">
        <WeekChart logs={logs} activities={data.activities} />
      </div>
      <div className="stats" style={{ gridTemplateColumns: '1fr 1fr', marginTop: 8 }}>
        <div className="card stat">
          <span className="muted small row"><i className="dot spor" /> Bu hafta spor</span>
          <span className="num">{formatMinutes(minutesBy(logs, data.activities, ws, we, 'spor'))}</span>
        </div>
        <div className="card stat">
          <span className="muted small row"><i className="dot calisma" /> Bu hafta çalışma</span>
          <span className="num">{formatMinutes(minutesBy(logs, data.activities, ws, we, 'calisma'))}</span>
        </div>
      </div>

      {shown.length === 0 && <div className="empty">Henüz kayıt yok. + ile ilk kaydını ekle.</div>}
      {shown.map((d) => (
        <div key={d}>
          <h2 style={{ textTransform: 'capitalize', fontSize: 15 }} className="muted">
            {formatLongDate(d)}
          </h2>
          <div className="list">
            {logs
              .filter((l) => l.date === d)
              .map((l) => {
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
        </div>
      ))}
      {dates.length > limit && (
        <button className="btn block" style={{ marginTop: 16 }} onClick={() => setLimit((n) => n + 14)}>
          Daha fazla göster
        </button>
      )}

      <button className="fab" onClick={() => setSheet({})} aria-label="Kayıt ekle">
        +
      </button>
      {sheet && <LogSheet {...sheet} onClose={() => setSheet(null)} />}
    </>
  )
}

// ---------- Program ----------

function Program() {
  const data = useData()
  const activities = live(data.activities)
  const actById = new Map(data.activities.map((a) => [a.id, a]))
  const [adding, setAdding] = useState<ProgramDay | null>(null)

  const save = (day: ProgramDay, patch: Partial<ProgramDay>) => upsert('program', { ...day, ...patch })

  return (
    <>
      <p className="muted small" style={{ marginTop: 0 }}>
        Her gün için yapılacakları ve hatırlatma saatini belirle. Hatırlatmalar Faz 2'de telefonuna bildirim olarak gelecek.
      </p>
      <div className="stack">
        {WEEK_ORDER.map((w) => {
          const day = data.program.find((p) => p.weekday === w)
          if (!day) return null
          return (
            <div key={w} className="card stack" style={{ gap: 8 }}>
              <div className="row between">
                <h3 style={{ margin: 0 }}>{WEEKDAYS[w]}</h3>
                <label className="row small muted" style={{ gap: 6 }}>
                  🔔
                  <input
                    type="time"
                    style={{ width: 'auto', padding: '6px 8px' }}
                    value={day.reminderTime ?? ''}
                    onChange={(e) => save(day, { reminderTime: e.target.value || undefined })}
                  />
                </label>
              </div>
              {day.items.length === 0 && <div className="muted small">Dinlenme günü</div>}
              {day.items.map((it, i) => {
                const a = actById.get(it.activityId)
                return (
                  <div key={i} className="row">
                    <i className={`dot ${a?.category ?? ''}`} />
                    <span className="grow">
                      {a?.name ?? 'Silinmiş aktivite'}
                      {it.target && <span className="muted"> · {it.target}</span>}
                    </span>
                    <button
                      className="icon-btn"
                      aria-label="Kaldır"
                      onClick={() => save(day, { items: day.items.filter((_, j) => j !== i) })}
                    >
                      ✕
                    </button>
                  </div>
                )
              })}
              <button className="btn ghost" style={{ alignSelf: 'flex-start' }} onClick={() => setAdding(day)}>
                + Aktivite ekle
              </button>
            </div>
          )
        })}
      </div>
      {adding && <ProgramItemSheet day={adding} activities={activities} onClose={() => setAdding(null)} />}
    </>
  )
}

function ProgramItemSheet({ day, activities, onClose }: { day: ProgramDay; activities: Activity[]; onClose: () => void }) {
  const [actId, setActId] = useState(activities[0]?.id ?? '')
  const [target, setTarget] = useState('')
  return (
    <Sheet title={`${WEEKDAYS[day.weekday]} — aktivite ekle`} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Aktivite
          <select value={actId} onChange={(e) => setActId(e.target.value)}>
            {activities.map((a) => (
              <option key={a.id} value={a.id}>
                {a.category === 'spor' ? '🏃 ' : '📚 '}
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Hedef (opsiyonel)
          <input placeholder="ör. 5 km, 45 dk, bacak günü" value={target} onChange={(e) => setTarget(e.target.value)} />
        </label>
        <button
          className="btn primary block"
          disabled={!actId}
          onClick={() => {
            upsert('program', { ...day, items: [...day.items, { activityId: actId, target: target.trim() || undefined }] })
            onClose()
          }}
        >
          Ekle
        </button>
      </div>
    </Sheet>
  )
}

// ---------- Aktiviteler ----------

function Activities() {
  const data = useData()
  const activities = live(data.activities)
  const [edit, setEdit] = useState<Activity | 'new' | null>(null)
  const groups: [Category, string][] = [
    ['spor', 'Spor'],
    ['calisma', 'Çalışma'],
  ]
  return (
    <>
      {groups.map(([cat, label]) => (
        <div key={cat}>
          <h2>{label}</h2>
          <div className="list">
            {activities
              .filter((a) => a.category === cat)
              .map((a) => (
                <button key={a.id} className="list-item" onClick={() => setEdit(a)}>
                  <i className={`dot ${a.category}`} />
                  <span className="grow">{a.name}</span>
                  {a.unit && <span className="tag">{a.unit}</span>}
                </button>
              ))}
          </div>
        </div>
      ))}
      <button className="fab" onClick={() => setEdit('new')} aria-label="Aktivite ekle">
        +
      </button>
      {edit && <ActivitySheet activity={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function ActivitySheet({ activity, onClose }: { activity?: Activity; onClose: () => void }) {
  const [name, setName] = useState(activity?.name ?? '')
  const [category, setCategory] = useState<Category>(activity?.category ?? 'spor')
  const [unit, setUnit] = useState(activity?.unit ?? '')
  return (
    <Sheet title={activity ? 'Aktiviteyi düzenle' : 'Yeni aktivite'} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Ad
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Yüzme, ABAP" />
        </label>
        <div className="seg">
          <button className={category === 'spor' ? 'on' : ''} onClick={() => setCategory('spor')}>
            Spor
          </button>
          <button className={category === 'calisma' ? 'on' : ''} onClick={() => setCategory('calisma')}>
            Çalışma
          </button>
        </div>
        <label className="field">
          Ek ölçü birimi (opsiyonel)
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="ör. km, tekrar, sayfa" />
        </label>
        <button
          className="btn primary block"
          disabled={!name.trim()}
          onClick={() => {
            upsert('activities', { id: activity?.id ?? newId('act-'), name: name.trim(), category, unit: unit.trim() || undefined })
            onClose()
          }}
        >
          Kaydet
        </button>
        {activity && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm(`"${activity.name}" silinsin mi? Eski kayıtlar korunur.`)) {
                remove('activities', activity.id)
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
