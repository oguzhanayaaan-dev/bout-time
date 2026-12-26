import { useState } from 'react'

export interface BarDatum {
  key: string
  label: string // eksen etiketi (kısa)
  title: string // okuma satırında / tabloda (uzun)
  value: number
}

function barPath(x: number, y: number, w: number, h: number) {
  if (h <= 0) return ''
  const r = Math.min(4, w / 2, h)
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

function niceMax(v: number): number {
  if (v <= 0) return 1
  const exp = Math.pow(10, Math.floor(Math.log10(v)))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * exp >= v) return m * exp
  return 10 * exp
}

/** Tek seri çubuk grafik: lejant yok, dokununca değer, tablo görünümü. */
export function Bars({
  data,
  format,
  axisFormat = format,
  color = 'var(--series-calisma)',
  hint = 'Ayrıntı için bir çubuğa dokun.',
  highlightKey,
  valueHeader = 'Değer',
}: {
  data: BarDatum[]
  format: (n: number) => string
  axisFormat?: (n: number) => string
  color?: string
  hint?: string
  highlightKey?: string
  valueHeader?: string
}) {
  const [sel, setSel] = useState<number | null>(null)
  const [table, setTable] = useState(false)

  const W = 340
  const H = 160
  const left = 44
  const bottom = 22
  const top = 8
  const plotW = W - left - 4
  const plotH = H - top - bottom
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)))
  const ticks = [0, max / 2, max]
  const groupW = plotW / data.length
  const barW = Math.max(4, Math.min(18, groupW - 6))
  const y = (v: number) => top + plotH - (v / max) * plotH
  const s = sel !== null ? data[sel] : null

  return (
    <div className="chart stack" style={{ gap: 8 }}>
      <div className="row between">
        <div className="readout muted grow">{table ? '' : s ? `${s.title}: ${format(s.value)}` : hint}</div>
        <button className="btn ghost small" onClick={() => setTable((t) => !t)}>
          {table ? 'Grafik' : 'Tablo'}
        </button>
      </div>
      {table ? (
        <table className="data">
          <thead>
            <tr>
              <th></th>
              <th>{valueHeader}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.key}>
                <td>{d.title}</td>
                <td>{d.value ? format(d.value) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Çubuk grafik">
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={W - 4} y1={y(t)} y2={y(t)} stroke="var(--grid)" strokeWidth={1} />
              <text x={left - 6} y={y(t) + 4} textAnchor="end">
                {axisFormat(t)}
              </text>
            </g>
          ))}
          {data.map((d, i) => {
            const gx = left + i * groupW
            const cx = gx + groupW / 2
            return (
              <g key={d.key}>
                {sel === i && <rect x={gx + 1} y={top} width={groupW - 2} height={plotH} rx={5} fill="var(--surface-2)" />}
                <path d={barPath(cx - barW / 2, y(d.value), barW, top + plotH - y(d.value))} fill={color} />
                <text
                  x={cx}
                  y={H - 6}
                  textAnchor="middle"
                  style={d.key === highlightKey ? { fill: 'var(--text-primary)', fontWeight: 700 } : undefined}
                >
                  {d.label}
                </text>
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
      )}
    </div>
  )
}
