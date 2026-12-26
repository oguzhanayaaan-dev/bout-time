import { useState } from 'react'
import { WEEKDAYS_SHORT, addDays, formatMinutes, formatShortDate, parseISODate, todayISO } from '../lib/dates'
import type { Activity, Category, LogEntry } from '../lib/types'

interface DayTotals {
  date: string
  spor: number
  calisma: number
}

const SERIES: { key: Category; label: string; color: string }[] = [
  { key: 'spor', label: 'Spor', color: 'var(--series-spor)' },
  { key: 'calisma', label: 'Çalışma', color: 'var(--series-calisma)' },
]

/** Üstü 4px yuvarlatılmış, tabana oturan çubuk */
function barPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return ''
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

function niceMax(v: number) {
  if (v <= 60) return 60
  const step = v <= 240 ? 60 : 120
  return Math.ceil(v / step) * step
}

export function WeekChart({ logs, activities, endDate = todayISO() }: { logs: LogEntry[]; activities: Activity[]; endDate?: string }) {
  const [sel, setSel] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const catOf = new Map(activities.map((a) => [a.id, a.category]))

  const days: DayTotals[] = Array.from({ length: 7 }, (_, i) => ({ date: addDays(endDate, i - 6), spor: 0, calisma: 0 }))
  const byDate = new Map(days.map((d) => [d.date, d]))
  for (const l of logs) {
    const d = byDate.get(l.date)
    const c = catOf.get(l.activityId)
    if (d && c && l.minutes) d[c] += l.minutes
  }

  const W = 340
  const H = 170
  const left = 34
  const bottom = 22
  const top = 8
  const plotW = W - left - 4
  const plotH = H - top - bottom
  const max = niceMax(Math.max(...days.map((d) => Math.max(d.spor, d.calisma)), 0))
  const ticks = [0, max / 2, max]
  const groupW = plotW / 7
  const barW = Math.min(16, (groupW - 12) / 2)
  const y = (v: number) => top + plotH - (v / max) * plotH

  const selDay = sel !== null ? days[sel] : null
  const label = (d: string) => WEEKDAYS_SHORT[parseISODate(d).getDay()]

  return (
    <div className="chart stack" style={{ gap: 8 }}>
      <div className="row between">
        <div className="chart-legend">
          {SERIES.map((s) => (
            <span key={s.key}>
              <i className="dot" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
        <button className="btn ghost small" onClick={() => setTable((t) => !t)}>
          {table ? 'Grafik' : 'Tablo'}
        </button>
      </div>

      {table ? (
        <table className="data">
          <thead>
            <tr><th>Gün</th><th>Spor</th><th>Çalışma</th></tr>
          </thead>
          <tbody>
            {days.map((d) => (
              <tr key={d.date}>
                <td>{label(d.date)} {formatShortDate(d.date)}</td>
                <td>{d.spor ? formatMinutes(d.spor) : '–'}</td>
                <td>{d.calisma ? formatMinutes(d.calisma) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <>
          <div className="readout muted">
            {selDay
              ? `${label(selDay.date)} ${formatShortDate(selDay.date)} · Spor ${formatMinutes(selDay.spor)} · Çalışma ${formatMinutes(selDay.calisma)}`
              : 'Son 7 gün, dakika. Ayrıntı için bir güne dokun.'}
          </div>
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Son 7 günün spor ve çalışma süreleri">
            {ticks.map((t) => (
              <g key={t}>
                <line x1={left} x2={W - 4} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
                <text x={left - 6} y={y(t) + 4} textAnchor="end">
                  {t === 0 ? "0" : `${String(t / 60).replace(".", ",")}sa`}
                </text>
              </g>
            ))}
            {days.map((d, i) => {
              const gx = left + i * groupW
              const cx = gx + groupW / 2
              return (
                <g key={d.date}>
                  {sel === i && <rect x={gx + 2} y={top} width={groupW - 4} height={plotH} rx={6} fill="var(--surface-2)" />}
                  {SERIES.map((s, si) => {
                    const v = d[s.key]
                    const x = si === 0 ? cx - barW - 1 : cx + 1 // çubuklar arasında 2px boşluk
                    return <path key={s.key} d={barPath(x, y(v), barW, plotH + top - y(v))} fill={s.color} />
                  })}
                  <text x={cx} y={H - 6} textAnchor="middle" style={d.date === endDate ? { fill: 'var(--text-primary)', fontWeight: 700 } : undefined}>
                    {label(d.date)}
                  </text>
                  {/* Dokunma alanı çubuktan büyük */}
                  <rect
                    x={gx}
                    y={0}
                    width={groupW}
                    height={H}
                    fill="transparent"
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSel(sel === i ? null : i)}
                    onMouseEnter={() => setSel(i)}
                  />
                </g>
              )
            })}
          </svg>
        </>
      )}
    </div>
  )
}
