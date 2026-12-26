import { useState } from 'react'
import { formatLongDate } from '../lib/dates'
import { live, remove, upsert, useData } from '../lib/store'
import { Sheet } from './Sheet'

export const journalId = (date: string) => `jr-${date}`

export function JournalSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const data = useData()
  const entry = live(data.journal).find((j) => j.id === journalId(date))
  const [title, setTitle] = useState(entry?.title ?? '')
  const [quote, setQuote] = useState(entry?.quote ?? '')
  const [text, setText] = useState(entry?.text ?? '')
  const empty = !title.trim() && !quote.trim() && !text.trim()

  return (
    <Sheet title={formatLongDate(date)} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Günün başlığı
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ör. Kontrol edebildiklerin" />
        </label>
        <label className="field">
          Alıntı (opsiyonel)
          <textarea style={{ minHeight: 80 }} value={quote} onChange={(e) => setQuote(e.target.value)} placeholder="Günün sözü…" />
        </label>
        <label className="field">
          Notum
          <textarea
            autoFocus={!entry}
            style={{ minHeight: 160 }}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Bugün ne okudum, bana ne düşündürdü, nasıl uygulayacağım…"
          />
        </label>
        <button
          className="btn primary block"
          disabled={empty}
          onClick={() => {
            upsert('journal', {
              id: journalId(date),
              date,
              title: title.trim() || undefined,
              quote: quote.trim() || undefined,
              text: text.trim(),
            })
            onClose()
          }}
        >
          Kaydet
        </button>
        {entry && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Bu günün notu silinsin mi?')) {
                remove('journal', entry.id)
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
