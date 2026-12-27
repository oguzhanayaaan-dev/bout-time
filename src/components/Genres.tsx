import { useState } from 'react'
import { addGenre, bookGenres, renameGenre } from '../lib/genres'
import { live, useData } from '../lib/store'
import { Sheet } from './Sheet'

/** Kitap için çoklu tür seçimi + yeni tür ekleme */
export function GenrePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const data = useData()
  const genres = bookGenres(data)
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const toggle = (g: string) => onChange(value.includes(g) ? value.filter((x) => x !== g) : [...value, g])

  const commit = () => {
    const g = name.trim()
    if (g) {
      const existing = genres.find((x) => x.toLocaleLowerCase('tr-TR') === g.toLocaleLowerCase('tr-TR'))
      addGenre(g)
      const pick = existing ?? g
      if (!value.includes(pick)) onChange([...value, pick])
    }
    setName('')
    setAdding(false)
  }

  return (
    <div className="field">
      Tür
      <div className="chips" style={{ flexWrap: 'wrap' }}>
        {genres.map((g) => (
          <button key={g} className={`chip ${value.includes(g) ? 'on' : ''}`} onClick={() => toggle(g)}>
            {g}
          </button>
        ))}
        {adding ? (
          <span className="row" style={{ gap: 6 }}>
            <input
              autoFocus
              style={{ width: 150, padding: '6px 10px' }}
              value={name}
              placeholder="Yeni tür"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && commit()}
            />
            <button className="btn small" style={{ minHeight: 0, padding: '6px 10px' }} onClick={commit}>
              Ekle
            </button>
          </span>
        ) : (
          <button className="chip" onClick={() => setAdding(true)}>
            + Yeni tür
          </button>
        )}
      </div>
    </div>
  )
}

/** Tür listesini yönet: ekle, yeniden adlandır, sil */
export function GenreManager({ onClose }: { onClose: () => void }) {
  const data = useData()
  const genres = bookGenres(data)
  const books = live(data.books)
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [newName, setNewName] = useState('')

  return (
    <Sheet title="Türler" onClose={onClose}>
      <div className="stack">
        <div className="row">
          <input placeholder="Yeni tür adı" value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (addGenre(newName), setNewName(''))} />
          <button className="btn primary" disabled={!newName.trim()} onClick={() => (addGenre(newName), setNewName(''))}>
            Ekle
          </button>
        </div>
        <div className="list">
          {genres.map((g) => {
            const n = books.filter((b) => b.genres?.includes(g)).length
            return (
              <div key={g} className="list-item" style={{ padding: '8px 10px 8px 14px' }}>
                {editing === g ? (
                  <>
                    <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} />
                    <button
                      className="btn small"
                      disabled={!draft.trim()}
                      onClick={() => {
                        if (draft.trim() !== g) renameGenre(g, draft)
                        setEditing(null)
                      }}
                    >
                      Kaydet
                    </button>
                  </>
                ) : (
                  <>
                    <span className="grow">
                      {g} <span className="muted small">· {n} kitap</span>
                    </span>
                    <button className="icon-btn" aria-label={`${g} adını değiştir`} onClick={() => (setEditing(g), setDraft(g))}>
                      ✎
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={`${g} sil`}
                      onClick={() => {
                        if (confirm(n ? `"${g}" silinsin mi? ${n} kitaptan bu tür kaldırılır, kitaplar silinmez.` : `"${g}" silinsin mi?`)) renameGenre(g)
                      }}
                    >
                      🗑
                    </button>
                  </>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </Sheet>
  )
}
