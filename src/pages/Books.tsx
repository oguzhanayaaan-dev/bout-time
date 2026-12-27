import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { Bars } from '../components/Bars'
import { GenreManager, GenrePicker } from '../components/Genres'
import { bookGenres } from '../lib/genres'
import { formatShortDate, parseISODate, toISODate, todayISO } from '../lib/dates'
import { live, newId, remove, upsert, useData } from '../lib/store'
import type { Book, BookStatus, Note } from '../lib/types'

const STATUS: { key: BookStatus; label: string }[] = [
  { key: 'okunuyor', label: 'Okunuyor' },
  { key: 'okunacak', label: 'Okunacak' },
  { key: 'bitti', label: 'Bitti' },
]

const norm = (s: string) => s.toLocaleLowerCase('tr-TR')

export function Books() {
  const data = useData()
  const [openId, setOpenId] = useState<string | null>(null)
  const book = openId ? live(data.books).find((b) => b.id === openId) : undefined
  if (book) return <BookDetail book={book} onBack={() => setOpenId(null)} />
  return <BookList onOpen={setOpenId} />
}

// ---------- Liste ----------

function BookList({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useData()
  const books = live(data.books).sort((a, b) => b.createdAt - a.createdAt)
  const [filter, setFilter] = useState<BookStatus | 'stats'>(() =>
    books.some((b) => b.status === 'okunuyor') ? 'okunuyor' : books.some((b) => b.status === 'okunacak') ? 'okunacak' : 'okunuyor',
  )
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const [finishing, setFinishing] = useState<Book | null>(null)
  const [genreSel, setGenre] = useState<string | null>(null)
  const [managing, setManaging] = useState(false)
  const genres = bookGenres(data)
  // Seçili tür silinir ya da adı değişirse filtre kendiliğinden kalkar
  const genre = genreSel && genres.includes(genreSel) ? genreSel : null
  const notes = live(data.notes)
  const query = norm(q.trim())
  const count = (s: BookStatus) => books.filter((b) => b.status === s).length

  const shownBooks = books
    .filter((b) => (query ? norm(`${b.title} ${b.author ?? ''} ${(b.genres ?? []).join(' ')}`).includes(query) : b.status === filter))
    .filter((b) => query || !genre || b.genres?.includes(genre))
    .sort((a, b) => (filter === 'bitti' && !query ? (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '') : 0))
  const bookById = new Map(books.map((b) => [b.id, b]))
  const matchedNotes = query
    ? notes.filter((n) => bookById.has(n.bookId) && norm(`${n.text} ${n.tags.join(' ')}`).includes(query)).slice(0, 30)
    : []
  const noteCount = (id: string) => notes.filter((n) => n.bookId === id).length

  return (
    <>
      <h1>Kitaplar</h1>
      <input
        type="search"
        placeholder="Kitap, yazar, not veya etiket ara"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        style={{ margin: '12px 0 10px' }}
      />
      {!query && (
        <div className="chips">
          {STATUS.map((s) => (
            <button key={s.key} className={`chip ${filter === s.key ? 'on' : ''}`} onClick={() => setFilter(s.key)}>
              {s.label} {count(s.key)}
            </button>
          ))}
          <button className={`chip ${filter === 'stats' ? 'on' : ''}`} onClick={() => setFilter('stats')}>
            📊 İstatistik
          </button>
        </div>
      )}
      {!query && filter !== 'stats' && (
        <div className="chips" style={{ marginTop: 8 }}>
          <button className={`chip ${!genre ? 'on' : ''}`} onClick={() => setGenre(null)}>
            Tüm türler
          </button>
          {genres
            .map((g) => [g, books.filter((b) => b.status === filter && b.genres?.includes(g)).length] as const)
            .filter(([g, n]) => n > 0 || g === genre)
            .map(([g, n]) => (
              <button key={g} className={`chip ${genre === g ? 'on' : ''}`} onClick={() => setGenre(genre === g ? null : g)}>
                {g} {n}
              </button>
            ))}
          <button className="chip" onClick={() => setManaging(true)} aria-label="Türleri düzenle">
            ✎ Türler
          </button>
        </div>
      )}

      {filter === 'stats' && !query ? (
        <ReadingStats onOpen={onOpen} />
      ) : (
        <div className="list" style={{ marginTop: 14 }}>
          {shownBooks.length === 0 && !matchedNotes.length && (
            <div className="empty">
              {query
                ? 'Eşleşen kitap yok.'
                : genre
                  ? `Bu listede ${genre} türünde kitap yok.`
                  : filter === 'okunuyor'
                  ? 'Şu an okuduğun kitap yok. Okunacaklar listesinden birine başla ya da + ile ekle.'
                  : filter === 'okunacak'
                    ? 'Okunacaklar listen boş. + ile ekle.'
                    : 'Henüz bitirdiğin kitap yok.'}
            </div>
          )}
          {shownBooks.map((b) => (
            <div key={b.id} className="list-item" style={{ padding: 0, gap: 0 }}>
              <button
                className="row grow"
                style={{ border: 'none', background: 'none', padding: '12px 14px', textAlign: 'left', cursor: 'pointer', gap: 12 }}
                onClick={() => onOpen(b.id)}
              >
                <Cover book={b} />
                <span className="grow">
                  <div style={{ fontWeight: 600 }}>{b.title}</div>
                  {b.author && <div className="muted small">{b.author}</div>}
                  <div className="row small muted wrap" style={{ marginTop: 4, gap: 8 }}>
                    {query && <span className="tag">{STATUS.find((s) => s.key === b.status)?.label}</span>}
                    {b.genres?.map((g) => (
                      <span key={g} className="tag">
                        {g}
                      </span>
                    ))}
                    {b.status === 'okunuyor' && b.startedAt && <span>{formatShortDate(b.startedAt)}'den beri</span>}
                    {b.status === 'bitti' && b.finishedAt && <span>Bitti: {formatShortDate(b.finishedAt)}</span>}
                    {noteCount(b.id) > 0 && <span>{noteCount(b.id)} not</span>}
                    {b.rating ? <span>{'★'.repeat(b.rating)}</span> : null}
                  </div>
                </span>
              </button>
              {b.status === 'okunacak' && (
                <button className="btn small" style={{ marginRight: 12, whiteSpace: 'nowrap' }} onClick={() => startReading(b)}>
                  📖 Başla
                </button>
              )}
              {b.status === 'okunuyor' && (
                <button className="btn small" style={{ marginRight: 12, whiteSpace: 'nowrap' }} onClick={() => setFinishing(b)}>
                  ✅ Bitirdim
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {matchedNotes.length > 0 && (
        <>
          <h2>Notlarda bulunanlar</h2>
          <div className="list">
            {matchedNotes.map((n) => (
              <button key={n.id} className="list-item" onClick={() => onOpen(n.bookId)} style={{ display: 'block' }}>
                <div className="muted small" style={{ marginBottom: 4 }}>
                  {bookById.get(n.bookId)?.title}
                  {n.page ? ` · s. ${n.page}` : ''}
                </div>
                <div className="note-text" style={{ display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                  {n.text}
                </div>
              </button>
            ))}
          </div>
        </>
      )}

      {finishing && <FinishSheet book={finishing} onClose={() => setFinishing(null)} />}
      {managing && <GenreManager onClose={() => setManaging(false)} />}

      <button className="fab" onClick={() => setAdding(true)} aria-label="Kitap ekle">
        +
      </button>
      {adding && (
        <AddBookSheet
          defaultStatus={filter === 'stats' ? 'okunacak' : filter}
          onClose={() => setAdding(false)}
          onAdded={(id, status) => {
            setAdding(false)
            if (status === 'okunacak') setFilter('okunacak')
            else onOpen(id)
          }}
        />
      )}
    </>
  )
}

function Cover({ book, large }: { book: Book; large?: boolean }) {
  const [broken, setBroken] = useState(false)
  if (!book.coverUrl || broken) return <span className={`cover cover-ph ${large ? 'lg' : ''}`}>📖</span>
  return <img className={`cover ${large ? 'lg' : ''}`} src={book.coverUrl} alt="" onError={() => setBroken(true)} />
}

// ---------- Kitap ekleme (Open Library araması) ----------

interface OLDoc {
  key: string
  title: string
  author_name?: string[]
  cover_i?: number
  first_publish_year?: number
  number_of_pages_median?: number
}

function AddBookSheet({ defaultStatus, onClose, onAdded }: { defaultStatus: BookStatus; onClose: () => void; onAdded: (id: string, status: BookStatus) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<OLDoc[]>([])
  const [loading, setLoading] = useState(false)
  const [err, setErr] = useState('')
  const [manual, setManual] = useState(false)
  const [title, setTitle] = useState('')
  const [author, setAuthor] = useState('')
  const [status, setStatus] = useState<BookStatus>(defaultStatus)
  const [genres, setGenres] = useState<string[]>([])

  useEffect(() => {
    const term = q.trim()
    if (term.length < 3 || manual) {
      setResults([])
      return
    }
    const ctrl = new AbortController()
    const t = setTimeout(async () => {
      setLoading(true)
      setErr('')
      try {
        const res = await fetch(
          `https://openlibrary.org/search.json?q=${encodeURIComponent(term)}&limit=10&fields=key,title,author_name,cover_i,first_publish_year,number_of_pages_median`,
          { signal: ctrl.signal },
        )
        const j = await res.json()
        setResults(j.docs ?? [])
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setErr('Arama yapılamadı. Elle ekleyebilirsin.')
      } finally {
        setLoading(false)
      }
    }, 450)
    return () => {
      clearTimeout(t)
      ctrl.abort()
    }
  }, [q, manual])

  const add = (b: { title: string; author?: string; coverUrl?: string; olKey?: string; pageCount?: number }) => {
    const id = newId('book-')
    upsert('books', {
      id,
      ...b,
      genres: genres.length ? genres : undefined,
      status,
      createdAt: Date.now(),
      startedAt: status === 'okunuyor' ? todayISO() : undefined,
      finishedAt: status === 'bitti' ? todayISO() : undefined,
    })
    onAdded(id, status)
  }

  return (
    <Sheet title="Kitap ekle" onClose={onClose}>
      <div className="stack">
        <div className="seg">
          {STATUS.map((s) => (
            <button key={s.key} className={status === s.key ? 'on' : ''} onClick={() => setStatus(s.key)}>
              {s.label}
            </button>
          ))}
        </div>
        <GenrePicker value={genres} onChange={setGenres} />
        {!manual ? (
          <>
            <input autoFocus type="search" placeholder="Kitap adı veya yazar ara" value={q} onChange={(e) => setQ(e.target.value)} />
            {loading && <div className="muted small">Aranıyor…</div>}
            {err && <div className="small" style={{ color: 'var(--danger)' }}>{err}</div>}
            <div className="list">
              {results.map((r) => (
                <button
                  key={r.key}
                  className="list-item"
                  onClick={() =>
                    add({
                      title: r.title,
                      author: r.author_name?.slice(0, 2).join(', '),
                      coverUrl: r.cover_i ? `https://covers.openlibrary.org/b/id/${r.cover_i}-M.jpg` : undefined,
                      olKey: r.key,
                      pageCount: r.number_of_pages_median,
                    })
                  }
                >
                  {r.cover_i ? (
                    <img className="cover" src={`https://covers.openlibrary.org/b/id/${r.cover_i}-S.jpg`} alt="" />
                  ) : (
                    <span className="cover cover-ph">📖</span>
                  )}
                  <span className="grow">
                    <div style={{ fontWeight: 600 }}>{r.title}</div>
                    <div className="muted small">
                      {r.author_name?.slice(0, 2).join(', ')}
                      {r.first_publish_year ? ` · ${r.first_publish_year}` : ''}
                    </div>
                  </span>
                </button>
              ))}
            </div>
            <button
              className="btn block"
              onClick={() => {
                setManual(true)
                setTitle(q)
              }}
            >
              Bulamadım, elle ekle
            </button>
          </>
        ) : (
          <>
            <label className="field">
              Kitap adı
              <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
            </label>
            <label className="field">
              Yazar
              <input value={author} onChange={(e) => setAuthor(e.target.value)} />
            </label>
            <button
              className="btn primary block"
              disabled={!title.trim()}
              onClick={() => add({ title: title.trim(), author: author.trim() || undefined })}
            >
              Ekle
            </button>
          </>
        )}
      </div>
    </Sheet>
  )
}

// ---------- Kitap detayı ----------

function BookDetail({ book, onBack }: { book: Book; onBack: () => void }) {
  const data = useData()
  const [kind, setKind] = useState<'all' | Note['kind']>('all')
  const [tag, setTag] = useState<string | null>(null)
  const [noteSheet, setNoteSheet] = useState<Note | 'new' | null>(null)
  const [editing, setEditing] = useState(false)

  const notes = live(data.notes)
    .filter((n) => n.bookId === book.id)
    .sort((a, b) => (a.page ?? Infinity) - (b.page ?? Infinity) || a.createdAt - b.createdAt)
  const tags = [...new Set(notes.flatMap((n) => n.tags))].sort((a, b) => a.localeCompare(b, 'tr'))
  const shown = notes.filter((n) => (kind === 'all' || n.kind === kind) && (!tag || n.tags.includes(tag)))

  const [finishing, setFinishing] = useState(false)

  return (
    <>
      <button className="btn ghost" style={{ marginLeft: -8 }} onClick={onBack}>
        ‹ Kitaplar
      </button>
      <div className="row" style={{ alignItems: 'flex-start', gap: 14, marginTop: 6 }}>
        <Cover book={book} large />
        <div className="grow stack" style={{ gap: 4 }}>
          <h1 style={{ fontSize: 22 }}>{book.title}</h1>
          {book.author && <div className="muted">{book.author}</div>}
          {book.genres && book.genres.length > 0 && (
            <div className="row wrap" style={{ gap: 6 }}>
              {book.genres.map((g) => (
                <span key={g} className="tag">
                  {g}
                </span>
              ))}
            </div>
          )}
          <div className="row" style={{ gap: 2 }}>
            {[1, 2, 3, 4, 5].map((r) => (
              <button
                key={r}
                className="icon-btn"
                style={{ width: 32, height: 32, color: (book.rating ?? 0) >= r ? 'var(--accent)' : 'var(--border)' }}
                aria-label={`${r} yıldız`}
                onClick={() => upsert('books', { ...book, rating: book.rating === r ? undefined : r })}
              >
                ★
              </button>
            ))}
          </div>
          <div className="muted small">
            {book.startedAt && `Başlangıç ${formatShortDate(book.startedAt)}`}
            {book.finishedAt && ` · Bitiş ${formatShortDate(book.finishedAt)}`}
          </div>
          <button className="btn ghost small" style={{ alignSelf: 'flex-start', marginLeft: -8 }} onClick={() => setEditing(true)}>
            Düzenle
          </button>
        </div>
      </div>

      <div style={{ marginTop: 14 }}>
        {book.status === 'okunacak' && (
          <button className="btn primary block" onClick={() => startReading(book)}>
            📖 Okumaya başla
          </button>
        )}
        {book.status === 'okunuyor' && (
          <button className="btn primary block" onClick={() => setFinishing(true)}>
            ✅ Bitirdim
          </button>
        )}
        {book.status === 'bitti' && (
          <div className="card row" style={{ padding: 12 }}>
            <span className="check done">✓</span>
            <span className="grow">
              Bitirdin{book.finishedAt ? `: ${formatShortDate(book.finishedAt)} ${book.finishedAt.slice(0, 4)}` : ''}
              {book.startedAt && book.finishedAt && (
                <span className="muted small"> · {daysBetween(book.startedAt, book.finishedAt)} günde</span>
              )}
            </span>
          </div>
        )}
      </div>
      {finishing && <FinishSheet book={book} onClose={() => setFinishing(false)} />}

      <h2>Notlar ({notes.length})</h2>
      <div className="chips">
        {(
          [
            ['all', 'Tümü'],
            ['not', 'Notlar'],
            ['alinti', 'Alıntılar'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>
            {l}
          </button>
        ))}
        {tags.map((t) => (
          <button key={t} className={`chip ${tag === t ? 'on' : ''}`} onClick={() => setTag(tag === t ? null : t)}>
            #{t}
          </button>
        ))}
      </div>

      <div className="list" style={{ marginTop: 12 }}>
        {shown.length === 0 && <div className="empty">Henüz not yok. + ile not veya alıntı ekle.</div>}
        {shown.map((n) => (
          <button key={n.id} className="list-item" style={{ display: 'block' }} onClick={() => setNoteSheet(n)}>
            {n.kind === 'alinti' ? (
              <blockquote className="quote note-text">{n.text}</blockquote>
            ) : (
              <div className="note-text">{n.text}</div>
            )}
            <div className="row wrap small muted" style={{ marginTop: 8, gap: 6 }}>
              {n.page ? <span>s. {n.page}</span> : null}
              {n.tags.map((t) => (
                <span key={t} className="tag">#{t}</span>
              ))}
              <span style={{ marginLeft: 'auto' }}>{formatShortDate(toISODate(new Date(n.createdAt)))}</span>
            </div>
          </button>
        ))}
      </div>

      <button className="fab" onClick={() => setNoteSheet('new')} aria-label="Not ekle">
        +
      </button>
      {noteSheet && (
        <NoteSheet bookId={book.id} note={noteSheet === 'new' ? undefined : noteSheet} onClose={() => setNoteSheet(null)} />
      )}
      {editing && <EditBookSheet book={book} onClose={() => setEditing(false)} onDeleted={onBack} />}
    </>
  )
}

function NoteSheet({ bookId, note, onClose }: { bookId: string; note?: Note; onClose: () => void }) {
  const [kind, setKind] = useState<Note['kind']>(note?.kind ?? 'not')
  const [text, setText] = useState(note?.text ?? '')
  const [page, setPage] = useState(note?.page?.toString() ?? '')
  const [tags, setTags] = useState(note?.tags.join(', ') ?? '')

  const save = () => {
    const p = parseInt(page, 10)
    upsert('notes', {
      id: note?.id ?? newId('note-'),
      bookId,
      kind,
      text: text.trim(),
      page: Number.isFinite(p) && p > 0 ? p : undefined,
      tags: [
        ...new Set(
          tags
            .split(/[,#]/)
            .map((t) => t.trim().toLocaleLowerCase('tr-TR'))
            .filter(Boolean),
        ),
      ],
      createdAt: note?.createdAt ?? Date.now(),
    })
    onClose()
  }

  return (
    <Sheet title={note ? 'Notu düzenle' : 'Yeni not'} onClose={onClose}>
      <div className="stack">
        <div className="seg">
          <button className={kind === 'not' ? 'on' : ''} onClick={() => setKind('not')}>
            Not
          </button>
          <button className={kind === 'alinti' ? 'on' : ''} onClick={() => setKind('alinti')}>
            Alıntı
          </button>
        </div>
        <textarea
          autoFocus
          placeholder={kind === 'alinti' ? 'Kitaptaki cümle…' : 'Düşüncen…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
        <div className="row">
          <label className="field" style={{ width: 100 }}>
            Sayfa
            <input inputMode="numeric" value={page} onChange={(e) => setPage(e.target.value)} />
          </label>
          <label className="field grow">
            Etiketler (virgülle)
            <input placeholder="ör. liderlik, tarih" value={tags} onChange={(e) => setTags(e.target.value)} />
          </label>
        </div>
        <button className="btn primary block" disabled={!text.trim()} onClick={save}>
          Kaydet
        </button>
        {note && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm('Bu not silinsin mi?')) {
                remove('notes', note.id)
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

function EditBookSheet({ book, onClose, onDeleted }: { book: Book; onClose: () => void; onDeleted: () => void }) {
  const [title, setTitle] = useState(book.title)
  const [author, setAuthor] = useState(book.author ?? '')
  const [startedAt, setStartedAt] = useState(book.startedAt ?? '')
  const [finishedAt, setFinishedAt] = useState(book.finishedAt ?? '')
  const [status, setStatus] = useState<BookStatus>(book.status)
  const [pages, setPages] = useState(book.pageCount?.toString() ?? '')
  const [genres, setGenres] = useState<string[]>(book.genres ?? [])
  return (
    <Sheet title="Kitabı düzenle" onClose={onClose}>
      <div className="stack">
        <label className="field">
          Kitap adı
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          Yazar
          <input value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <div className="field">
          Durum
          <div className="seg">
            {STATUS.map((s) => (
              <button key={s.key} className={status === s.key ? 'on' : ''} onClick={() => setStatus(s.key)}>
                {s.label}
              </button>
            ))}
          </div>
        </div>
        <GenrePicker value={genres} onChange={setGenres} />
        <label className="field">
          Sayfa sayısı
          <input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} />
        </label>
        <div className="row">
          <label className="field grow">
            Başlangıç
            <input type="date" value={startedAt} onChange={(e) => setStartedAt(e.target.value)} />
          </label>
          <label className="field grow">
            Bitiş
            <input type="date" value={finishedAt} onChange={(e) => setFinishedAt(e.target.value)} />
          </label>
        </div>
        <button
          className="btn primary block"
          disabled={!title.trim()}
          onClick={() => {
            upsert('books', {
              ...book,
              title: title.trim(),
              author: author.trim() || undefined,
              status,
              genres: genres.length ? genres : undefined,
              pageCount: parseInt(pages, 10) > 0 ? parseInt(pages, 10) : undefined,
              startedAt: startedAt || (status !== 'okunacak' ? todayISO() : undefined),
              finishedAt: status === 'bitti' ? finishedAt || todayISO() : undefined,
            })
            onClose()
          }}
        >
          Kaydet
        </button>
        <button
          className="btn danger block"
          onClick={() => {
            if (confirm(`"${book.title}" ve tüm notları silinsin mi?`)) {
              remove('books', book.id)
              onClose()
              onDeleted()
            }
          }}
        >
          Kitabı sil
        </button>
      </div>
    </Sheet>
  )
}

// ---------- Okuma akışı ----------

function startReading(book: Book) {
  upsert('books', { ...book, status: 'okunuyor', startedAt: todayISO(), finishedAt: undefined })
}

function daysBetween(a: string, b: string): number {
  return Math.max(1, Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86400000) + 1)
}

function FinishSheet({ book, onClose }: { book: Book; onClose: () => void }) {
  const [date, setDate] = useState(todayISO())
  const [rating, setRating] = useState(book.rating ?? 0)
  const [pages, setPages] = useState(book.pageCount?.toString() ?? '')
  return (
    <Sheet title="Tebrikler, bitirdin! 🎉" onClose={onClose}>
      <div className="stack">
        <div style={{ fontWeight: 600 }}>{book.title}</div>
        <label className="field">
          Bitiş tarihi
          <input type="date" value={date} onChange={(e) => setDate(e.target.value || todayISO())} />
        </label>
        <div className="field">
          Puanın
          <div className="row" style={{ gap: 2 }}>
            {[1, 2, 3, 4, 5].map((r) => (
              <button
                key={r}
                className="icon-btn"
                style={{ fontSize: 28, color: rating >= r ? 'var(--accent)' : 'var(--border)' }}
                aria-label={`${r} yıldız`}
                onClick={() => setRating(rating === r ? 0 : r)}
              >
                ★
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          Sayfa sayısı (istatistik için, opsiyonel)
          <input inputMode="numeric" value={pages} onChange={(e) => setPages(e.target.value)} />
        </label>
        <button
          className="btn primary block"
          onClick={() => {
            const p = parseInt(pages, 10)
            upsert('books', {
              ...book,
              status: 'bitti',
              finishedAt: date,
              startedAt: book.startedAt ?? date,
              rating: rating || undefined,
              pageCount: p > 0 ? p : book.pageCount,
            })
            onClose()
          }}
        >
          Bitti olarak kaydet
        </button>
      </div>
    </Sheet>
  )
}

// ---------- İstatistik ----------

const MONTHS_SHORT_TR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara']
const MONTHS_TR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık']

function ReadingStats({ onOpen }: { onOpen: (id: string) => void }) {
  const data = useData()
  const [year, setYear] = useState(new Date().getFullYear())
  const [editGoal, setEditGoal] = useState(false)
  const goalId = `reading-goal-${year}`
  const goalPref = live(data.prefs).find((p) => p.id === goalId)
  const goal = typeof goalPref?.value === 'number' ? goalPref.value : 0
  const [goalInput, setGoalInput] = useState('')

  const books = live(data.books)
  const done = books
    .filter((b) => b.status === 'bitti' && b.finishedAt?.startsWith(`${year}-`))
    .sort((a, b) => (a.finishedAt! < b.finishedAt! ? 1 : -1))
  const perMonth = MONTHS_TR.map((_, i) => done.filter((b) => Number(b.finishedAt!.slice(5, 7)) === i + 1).length)
  const pages = done.reduce((s, b) => s + (b.pageCount ?? 0), 0)
  const rated = done.filter((b) => b.rating)
  const avgRating = rated.length ? rated.reduce((s, b) => s + b.rating!, 0) / rated.length : 0
  const durations = done.filter((b) => b.startedAt).map((b) => daysBetween(b.startedAt!, b.finishedAt!))
  const avgDays = durations.length ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length) : 0
  const allYears = [...new Set(books.filter((b) => b.finishedAt).map((b) => Number(b.finishedAt!.slice(0, 4))))].sort()
  const pct = goal ? Math.min(100, Math.round((done.length / goal) * 100)) : 0

  return (
    <div className="stack" style={{ marginTop: 14 }}>
      <div className="row between card" style={{ padding: '6px 8px' }}>
        <button className="icon-btn" aria-label="Önceki yıl" onClick={() => setYear(year - 1)}>
          ‹
        </button>
        <strong>{year}</strong>
        <button className="icon-btn" aria-label="Sonraki yıl" onClick={() => setYear(year + 1)}>
          ›
        </button>
      </div>

      <div className="card stack" style={{ gap: 8 }}>
        <div className="row between">
          <div className="stat">
            <span className="muted small">{year} yılında bitirdiğin</span>
            <span className="num">
              {done.length}
              {goal ? <span className="muted" style={{ fontSize: 18 }}> / {goal}</span> : null} kitap
            </span>
          </div>
          <button
            className="btn ghost small"
            onClick={() => {
              setGoalInput(goal ? String(goal) : '')
              setEditGoal(!editGoal)
            }}
          >
            {goal ? 'Hedefi değiştir' : '🎯 Hedef koy'}
          </button>
        </div>
        {goal > 0 && (
          <>
            <div style={{ height: 10, background: 'var(--surface-2)', borderRadius: 5, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: 'var(--good)', borderRadius: 5 }} />
            </div>
            <div className="muted small">
              %{pct}
              {done.length < goal ? ` · hedefe ${goal - done.length} kitap kaldı` : ' · hedefe ulaştın 🎉'}
            </div>
          </>
        )}
        {editGoal && (
          <div className="row">
            <input inputMode="numeric" placeholder="ör. 24" value={goalInput} onChange={(e) => setGoalInput(e.target.value)} />
            <button
              className="btn primary"
              onClick={() => {
                const n = parseInt(goalInput, 10)
                if (n > 0) upsert('prefs', { id: goalId, value: n })
                else if (goalPref) remove('prefs', goalId)
                setEditGoal(false)
              }}
            >
              Kaydet
            </button>
          </div>
        )}
      </div>

      <div className="stats">
        <div className="card stat">
          <span className="muted small">Sayfa</span>
          <span className="num" style={{ fontSize: 22 }}>{pages.toLocaleString('tr-TR')}</span>
        </div>
        <div className="card stat">
          <span className="muted small">Ort. puan</span>
          <span className="num" style={{ fontSize: 22 }}>{avgRating ? avgRating.toLocaleString('tr-TR', { maximumFractionDigits: 1 }) : '–'}</span>
        </div>
        <div className="card stat">
          <span className="muted small">Ort. süre</span>
          <span className="num" style={{ fontSize: 22 }}>{avgDays || '–'}</span>
          <span className="muted small">gün</span>
        </div>
      </div>

      <div className="card">
        <Bars
          data={perMonth.map((v, i) => ({ key: String(i), label: MONTHS_SHORT_TR[i], title: `${MONTHS_TR[i]} ${year}`, value: v }))}
          format={(n) => `${n} kitap`}
          axisFormat={(n) => (Number.isInteger(n) ? String(n) : '')}
          color="var(--series-spor)"
          valueHeader="Kitap"
          highlightKey={year === new Date().getFullYear() ? String(new Date().getMonth()) : undefined}
        />
      </div>

      {done.some((b) => b.genres?.length) && (
        <div className="card">
          <h3>Türlere göre</h3>
          {[...new Set(done.flatMap((b) => b.genres ?? []))]
            .map((g) => [g, done.filter((b) => b.genres?.includes(g)).length] as const)
            .sort((a, b) => b[1] - a[1])
            .map(([g, n]) => (
              <div key={g} className="row" style={{ padding: '3px 0' }}>
                <span style={{ width: 120 }} className="small">
                  {g}
                </span>
                <span className="grow" style={{ height: 8, background: 'var(--surface-2)', borderRadius: 4, overflow: 'hidden' }}>
                  <span style={{ display: 'block', height: '100%', width: `${(n / done.length) * 100}%`, background: 'var(--series-spor)', borderRadius: 4 }} />
                </span>
                <span className="small" style={{ width: 54, textAlign: 'right' }}>
                  {n} kitap
                </span>
              </div>
            ))}
          {done.some((b) => !b.genres?.length) && (
            <div className="muted small" style={{ marginTop: 4 }}>
              {done.filter((b) => !b.genres?.length).length} kitabın türü girilmemiş.
            </div>
          )}
        </div>
      )}

      <h2 style={{ marginBottom: 0 }}>{year} yılında okuduklarım</h2>
      {done.length === 0 && <div className="empty">Bu yıl bitirilen kitap yok.</div>}
      <div className="list">
        {done.map((b) => (
          <button key={b.id} className="list-item" onClick={() => onOpen(b.id)}>
            <Cover book={b} />
            <span className="grow">
              <div style={{ fontWeight: 600 }}>{b.title}</div>
              {b.author && <div className="muted small">{b.author}</div>}
              <div className="muted small">
                {formatShortDate(b.finishedAt!)}
                {b.rating ? ` · ${'★'.repeat(b.rating)}` : ''}
                {b.pageCount ? ` · ${b.pageCount} s.` : ''}
              </div>
            </span>
          </button>
        ))}
      </div>

      {allYears.length > 1 && (
        <div className="card">
          <h3>Yıllara göre</h3>
          {allYears.map((y) => (
            <div key={y} className="row between" style={{ padding: '3px 0' }}>
              <span className="muted">{y}</span>
              <span>{books.filter((b) => b.status === 'bitti' && b.finishedAt?.startsWith(`${y}-`)).length} kitap</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
