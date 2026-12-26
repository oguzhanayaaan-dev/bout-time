import type { JournalEntry } from '../lib/types'

/** Bir günlük notunun gövdesi (başlık, alıntı, not) */
export function JournalBody({ entry, clamp }: { entry: JournalEntry; clamp?: number }) {
  const clampStyle = clamp
    ? ({ display: '-webkit-box', WebkitLineClamp: clamp, WebkitBoxOrient: 'vertical', overflow: 'hidden' } as const)
    : undefined
  return (
    <div className="stack" style={{ gap: 6 }}>
      {entry.title && <div style={{ fontWeight: 700 }}>{entry.title}</div>}
      {entry.quote && (
        <blockquote className="quote note-text" style={clampStyle}>
          {entry.quote}
        </blockquote>
      )}
      {entry.text && (
        <div className="note-text" style={clampStyle}>
          {entry.text}
        </div>
      )}
    </div>
  )
}
