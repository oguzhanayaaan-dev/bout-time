import { useState } from 'react'
import { todayISO } from '../lib/dates'
import { live, newId, remove, upsert, useData } from '../lib/store'
import type { LogEntry } from '../lib/types'
import { Sheet } from './Sheet'

interface Props {
  entry?: LogEntry // düzenleme
  activityId?: string // hızlı kayıt için ön seçim
  date?: string
  onClose: () => void
}

export function LogSheet({ entry, activityId, date, onClose }: Props) {
  const data = useData()
  const activities = live(data.activities)
  const [actId, setActId] = useState(entry?.activityId ?? activityId ?? activities[0]?.id ?? '')
  const [day, setDay] = useState(entry?.date ?? date ?? todayISO())
  const [minutes, setMinutes] = useState(entry?.minutes?.toString() ?? '')
  const [amount, setAmount] = useState(entry?.amount?.toString() ?? '')
  const [note, setNote] = useState(entry?.note ?? '')
  const act = activities.find((a) => a.id === actId)

  const num = (s: string) => {
    const n = parseFloat(s.replace(',', '.'))
    return Number.isFinite(n) && n > 0 ? n : undefined
  }

  const save = () => {
    if (!actId) return
    upsert('logs', {
      id: entry?.id ?? newId('log-'),
      date: day,
      activityId: actId,
      minutes: num(minutes) !== undefined ? Math.round(num(minutes)!) : undefined,
      amount: act?.unit ? num(amount) : undefined,
      note: note.trim() || undefined,
    })
    onClose()
  }

  return (
    <Sheet title={entry ? 'Kaydı düzenle' : 'Yeni kayıt'} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Aktivite
          <select value={actId} onChange={(e) => setActId(e.target.value)}>
            <optgroup label="Spor">
              {activities.filter((a) => a.category === 'spor').map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </optgroup>
            <optgroup label="Çalışma">
              {activities.filter((a) => a.category === 'calisma').map((a) => (
                <option key={a.id} value={a.id}>{a.name}</option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="field">
          Tarih
          <input type="date" value={day} onChange={(e) => setDay(e.target.value || todayISO())} />
        </label>
        <div className="row">
          <label className="field grow">
            Süre (dk)
            <input inputMode="numeric" placeholder="ör. 45" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
          </label>
          {act?.unit && (
            <label className="field grow">
              Miktar ({act.unit})
              <input inputMode="decimal" placeholder="ör. 5" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </label>
          )}
        </div>
        <label className="field">
          Not
          <input placeholder="opsiyonel" value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button className="btn primary block" onClick={save} disabled={!actId}>
          Kaydet
        </button>
        {entry && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Bu kayıt silinsin mi?')) {
                remove('logs', entry.id)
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
