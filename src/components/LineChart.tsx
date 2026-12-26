import { useState } from 'react'

export interface LinePoint {
  key: string
  label: string // eksen etiketi
  title: string // okuma satırı / tablo
  value: number | null
}

function niceStep(range: number): number {
  if (range <= 0) return 1
  const raw = range / 3
  const exp = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= raw) return m * exp
  return 10 * exp
}

/** Tek seri çizgi: lejant yok; dokununca dikey çizgi + değer; bugünden sonrası kesikli (tahmin). */
export function LineChart({
  points,
  format,
  axisFormat = format,
  todayKey,
  hint = 'Bir güne dokun.',
}: {
  points: LinePoint[]
  format: (n: number) => string
  axisFormat?: (n: number) => string
  todayKey?: string
  hint?: string
}) {
  const [sel, setSel] = useState<number | null>(null)
  const [table, setTable] = useState(false)
  const vals = points.map((p) => p.value).filter((v): v is number => v !== null)
  if (!vals.length) return null

  const W = 340
  const H = 170
  const left = 48
  const bottom = 22
  const top = 10
  const plotW = W - left - 6
  const plotH = H - top - bottom
  const lo0 = Math.min(0, ...vals)
  const hi0 = Math.max(...vals)
  const step = niceStep(hi0 - lo0 || Math.abs(hi0) || 1)
  const lo = Math.floor(lo0 / step) * step
  const hi = Math.max(lo + step, Math.ceil(hi0 / step) * step)
  const ticks: number[] = []
  for (let t = lo; t <= hi + 1e-9; t += step) ticks.push(t)
  const x = (i: number) => left + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW)
  const y = (v: number) => top + plotH - ((v - lo) / (hi - lo)) * plotH
  const todayIdx = todayKey ? points.findIndex((p) => p.key === todayKey) : -1

  // Geçmiş (düz) ve gelecek (kesikli) yolları
  const path = (from: number, to: number) => {
    let d = ''
    let pen = false
    for (let i = from; i <= to; i++) {
      const v = points[i]?.value
      if (v === null || v === undefined) {
        pen = false
        continue
      }
      d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`
      pen = true
    }
    return d
  }
  const last = points.length - 1
  const solidEnd = todayIdx >= 0 ? todayIdx : last
  const labelEvery = Math.ceil(points.length / 6)
  const s = sel !== null ? points[sel] : null

  return (
    <div className="chart stack" style={{ gap: 8 }}>
      <div className="row between">
        <div className="readout muted grow">
          {table ? '' : s ? `${s.title}: ${s.value === null ? 'bilgi yok' : format(s.value)}` : hint}
        </div>
        <button className="btn ghost small" onClick={() => setTable((t) => !t)}>
          {table ? 'Grafik' : 'Tablo'}
        </button>
      </div>
      {table ? (
        <div style={{ maxHeight: 260, overflowY: 'auto' }}>
          <table className="data">
            <tbody>
              {points.map((p) => (
                <tr key={p.key}>
                  <td>{p.title}</td>
                  <td>{p.value === null ? '–' : format(p.value)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <svg
          viewBox={`0 0 ${W} ${H}`}
          role="img"
          aria-label="Günlük bakiye grafiği"
          onMouseLeave={() => setSel(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={W - 6} y1={y(t)} y2={y(t)} stroke={t === 0 && lo < 0 ? 'var(--text-secondary)' : 'var(--grid)'} strokeWidth={1} />
              <text x={left - 6} y={y(t) + 4} textAnchor="end">
                {axisFormat(t)}
              </text>
            </g>
          ))}
          {points.map((p, i) =>
            i % labelEvery === 0 || i === last ? (
              <text key={p.key} x={x(i)} y={H - 6} textAnchor="middle" style={p.key === todayKey ? { fill: 'var(--text-primary)', fontWeight: 700 } : undefined}>
                {p.label}
              </text>
            ) : null,
          )}
          {todayIdx >= 0 && <line x1={x(todayIdx)} x2={x(todayIdx)} y1={top} y2={top + plotH} stroke="var(--border)" strokeWidth={1} />}
          <path d={path(0, solidEnd)} fill="none" stroke="var(--series-spor)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          {solidEnd < last && (
            <path d={path(solidEnd, last)} fill="none" stroke="var(--series-spor)" strokeWidth={2} strokeDasharray="4 4" strokeLinecap="round" />
          )}
          {s && s.value !== null && (
            <>
              <line x1={x(sel!)} x2={x(sel!)} y1={top} y2={top + plotH} stroke="var(--text-secondary)" strokeWidth={1} />
              <circle cx={x(sel!)} cy={y(s.value)} r={5} fill="var(--series-spor)" stroke="var(--surface-1)" strokeWidth={2} />
            </>
          )}
          {points.map((p, i) => (
            <rect
              key={p.key}
              x={x(i) - plotW / (2 * Math.max(1, last))}
              y={0}
              width={plotW / Math.max(1, last)}
              height={H}
              fill="transparent"
              onClick={() => setSel(sel === i ? null : i)}
              onMouseEnter={() => setSel(i)}
            />
          ))}
        </svg>
      )}
      {!table && todayIdx >= 0 && todayIdx < last && <div className="muted small">Kesikli çizgi: bugünden sonrası, planlı kalemlere göre tahmin.</div>}
    </div>
  )
}
