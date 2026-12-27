import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { addDays, formatShortDate, toISODate, todayISO } from '../lib/dates'
import { TRACKS } from '../lib/learning'
import { FEED_MODULES, KIND_LABEL, refreshSap, sapStateId, useSap, type SapItem } from '../lib/sap'
import { live, newId, remove, upsert, useData } from '../lib/store'
import type { LearnItem, LearnStatus, LearnTrack, SapState } from '../lib/types'

type View = 'akis' | 'liste' | 'plan'

export function Feed() {
  const [view, setView] = useState<View>(() => (sessionStorage.getItem('bt-sap-view') as View) || 'akis')
  const choose = (v: View) => {
    sessionStorage.setItem('bt-sap-view', v)
    setView(v)
  }
  const sap = useSap()
  useEffect(() => {
    void refreshSap()
  }, [])
  const saved = live(useData().sapState).filter((s) => s.saved).length

  return (
    <>
      <div className="row between">
        <h1>SAP</h1>
        <button className="icon-btn" onClick={() => void refreshSap(true)} aria-label="Yenile" disabled={sap.loading}>
          {sap.loading ? '…' : '↻'}
        </button>
      </div>
      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={view === 'akis' ? 'on' : ''} onClick={() => choose('akis')}>
          Akış
        </button>
        <button className={view === 'liste' ? 'on' : ''} onClick={() => choose('liste')}>
          Listem{saved ? ` (${saved})` : ''}
        </button>
        <button className={view === 'plan' ? 'on' : ''} onClick={() => choose('plan')}>
          Öğrenme planı
        </button>
      </div>
      {view === 'akis' && <FeedView />}
      {view === 'liste' && <SavedView />}
      {view === 'plan' && <PlanView />}
    </>
  )
}

// ---------- ortak ----------

function useSapStates() {
  const states = live(useData().sapState)
  return new Map(states.map((s) => [s.itemId, s]))
}

type ItemRef = Pick<SapItem, 'id' | 'title' | 'link' | 'source' | 'date' | 'summary'>

function setSapState(item: ItemRef, cur: SapState | undefined, patch: Partial<SapState>) {
  const next = { ...cur, ...patch }
  upsert('sapState', {
    id: sapStateId(item.id),
    itemId: item.id,
    read: next.read || undefined,
    saved: next.saved || undefined,
    savedAt: next.saved ? (cur?.savedAt ?? Date.now()) : undefined,
    // Kaydedilen yazı 60 gün sonra akıştan düşse de listede kalsın
    ...(next.saved ? { title: item.title, link: item.link, source: item.source, date: item.date, summary: item.summary } : {}),
  })
}

function dayLabel(iso: string) {
  const d = toISODate(new Date(iso))
  const t = todayISO()
  if (d === t) return 'Bugün'
  if (d === addDays(t, -1)) return 'Dün'
  return formatShortDate(d)
}

function ItemCard({ item, st, compact }: { item: SapItem; st?: SapState; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const summary = item.summary || item.text || ''
  const markRead = () => {
    if (!st?.read) setSapState(item, st, { read: true })
  }
  return (
    <div className="card sap-item" style={{ opacity: st?.read ? 0.62 : 1 }}>
      {(item.modules.length > 0 || item.kind) && (
        <div className="row wrap" style={{ gap: 6, marginBottom: 6 }}>
          {item.modules.map((m) => (
            <span key={m} className="tag">
              {m}
            </span>
          ))}
          {item.kind && KIND_LABEL[item.kind] && <span className="tag outline">{KIND_LABEL[item.kind]}</span>}
          {item.ai && (
            <span className="sap-score" title={`Önem ${item.score}/5`} aria-label={`Önem ${item.score}/5`}>
              {'●'.repeat(item.score)}
              <span>{'●'.repeat(5 - item.score)}</span>
            </span>
          )}
        </div>
      )}
      <a className="sap-title" href={item.link} target="_blank" rel="noreferrer" onClick={markRead}>
        {item.title}
      </a>
      <div className="muted small" style={{ marginTop: 2 }}>
        {item.source.replace('SAP Community · ', 'Community · ')}
        {item.source ? ' · ' : ''}
        {dayLabel(item.date)}
      </div>
      {!compact && summary && (
        <div className={`sap-summary${open || item.ai ? '' : ' clamp'}`} onClick={() => setOpen(!open)}>
          {summary}
        </div>
      )}
      {!compact && item.why && <div className="sap-why">💡 {item.why}</div>}
      <div className="row" style={{ gap: 4, marginTop: 6, marginLeft: -8 }}>
        <a className="btn ghost" href={item.link} target="_blank" rel="noreferrer" onClick={markRead}>
          Aç ↗
        </a>
        <button className="btn ghost" onClick={() => setSapState(item, st, { saved: !st?.saved })}>
          {st?.saved ? '★ Kayıtlı' : '☆ Kaydet'}
        </button>
        <button className="btn ghost" onClick={() => setSapState(item, st, { read: !st?.read })}>
          {st?.read ? '↺ Okunmadı' : '✓ Okundu'}
        </button>
      </div>
    </div>
  )
}

// ---------- Akış ----------

function FeedView() {
  const sap = useSap()
  const states = useSapStates()
  const [mode, setMode] = useState<'hepsi' | 'is' | 'gelisim'>('hepsi')
  const [mod, setMod] = useState<string | null>(null)
  const [showRead, setShowRead] = useState(false)
  const [limit, setLimit] = useState(40)
  if (!sap.feed) {
    if (sap.error) return <div className="card muted small">{sap.error}</div>
    return <div className="empty">{sap.loading ? 'Yükleniyor…' : 'Henüz veri yok.'}</div>
  }

  const isRead = (i: SapItem) => !!states.get(i.id)?.read
  const all = sap.feed.items
  const byMode = all.filter((i) => mode === 'hepsi' || i.mode === mode)
  const shown = byMode.filter((i) => (!mod || i.modules.includes(mod)) && (showRead || !isRead(i)))
  const counts = new Map(FEED_MODULES.map((m) => [m, byMode.filter((i) => i.modules.includes(m) && (showRead || !isRead(i))).length]))
  const filtered = mode !== 'hepsi' || !!mod
  // Öne çıkanlar: son 3 günün okunmamış, en yüksek puanlı 5 yazısı
  const since = addDays(todayISO(), -3)
  const top = filtered
    ? []
    : all
        .filter((i) => i.ai && i.score >= 4 && !isRead(i) && toISODate(new Date(i.date)) >= since)
        .sort((a, b) => b.score - a.score || (a.date < b.date ? 1 : -1))
        .slice(0, 5)
  const topIds = new Set(top.map((i) => i.id))
  const rest = shown.filter((i) => !topIds.has(i.id))
  const groups: { label: string; items: SapItem[] }[] = []
  for (const i of rest.slice(0, limit)) {
    const label = dayLabel(i.date)
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] })
    groups.at(-1)!.items.push(i)
  }
  const noAi = all.length > 0 && !all.some((i) => i.ai)
  const updated = new Date(sap.feed.updatedAt)

  return (
    <>
      <div className="muted small" style={{ marginBottom: 8 }}>
        Son tarama: {updated.toLocaleString('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}
        {sap.error ? ` · ${sap.error}` : ''}
      </div>
      {noAi && (
        <div className="card small" style={{ marginBottom: 10 }}>
          <b>Türkçe özet henüz kapalı.</b>
          <div className="muted">Yazılar şimdilik İngilizce kısa metinle geliyor. Gemini anahtarı eklenince sabah taramasında Türkçeye çevrilecek.</div>
        </div>
      )}
      <div className="chips" style={{ marginBottom: 8 }}>
        {(
          [
            ['hepsi', 'Hepsi'],
            ['is', '💼 İş'],
            ['gelisim', '🌱 Gelişim'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} className={`chip${mode === k ? ' on' : ''}`} onClick={() => setMode(k)}>
            {l}
          </button>
        ))}
        <button className={`chip${showRead ? ' on' : ''}`} onClick={() => setShowRead(!showRead)}>
          Okunanlar
        </button>
      </div>
      <div className="chips" style={{ marginBottom: 12 }}>
        <button className={`chip${!mod ? ' on' : ''}`} onClick={() => setMod(null)}>
          Tüm modüller
        </button>
        {FEED_MODULES.filter((m) => counts.get(m) || m === mod).map((m) => (
          <button key={m} className={`chip${mod === m ? ' on' : ''}`} onClick={() => setMod(mod === m ? null : m)}>
            {m} <span className="chip-n">{counts.get(m)}</span>
          </button>
        ))}
      </div>

      {top.length > 0 && (
        <>
          <h3 className="sap-h">⭐ Öne çıkanlar</h3>
          <div className="list">
            {top.map((i) => (
              <ItemCard key={i.id} item={i} st={states.get(i.id)} />
            ))}
          </div>
        </>
      )}
      {groups.map((g) => (
        <div key={g.label}>
          <h3 className="sap-h">{g.label}</h3>
          <div className="list">
            {g.items.map((i) => (
              <ItemCard key={i.id} item={i} st={states.get(i.id)} />
            ))}
          </div>
        </div>
      ))}
      {rest.length > limit && (
        <button className="btn block" style={{ marginTop: 12 }} onClick={() => setLimit(limit + 40)}>
          Daha fazla ({rest.length - limit})
        </button>
      )}
      {!top.length && !rest.length && (
        <div className="empty">{showRead ? 'Bu filtrede yazı yok.' : 'Hepsini okudun 👏 Okunanları görmek için “Okunanlar”a dokun.'}</div>
      )}
    </>
  )
}

// ---------- Listem ----------

function SavedView() {
  const sap = useSap()
  const states = useSapStates()
  const byId = new Map((sap.feed?.items ?? []).map((i) => [i.id, i]))
  const saved = [...states.values()].filter((s) => s.saved).sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
  if (!saved.length) return <div className="empty">Kaydettiğin yazılar burada birikir. Akışta ☆ Kaydet’e dokun.</div>
  const unread = saved.filter((s) => !s.read).length
  return (
    <>
      <div className="muted small" style={{ marginBottom: 10 }}>
        {saved.length} yazı · {unread} okunmadı
      </div>
      <div className="list">
        {saved.map((s) => {
          const item: SapItem = byId.get(s.itemId) ?? {
            id: s.itemId,
            title: s.title ?? '(başlıksız)',
            link: s.link ?? '#',
            source: s.source ?? '',
            date: s.date ?? new Date(s.savedAt ?? 0).toISOString(),
            modules: [],
            mode: 'is',
            score: 0,
            summary: s.summary ?? '',
            ai: false,
          }
          return <ItemCard key={s.id} item={item} st={s} />
        })}
      </div>
    </>
  )
}

// ---------- Öğrenme planı ----------

const STATUS_NEXT: Record<LearnStatus, LearnStatus> = { yok: 'devam', devam: 'bitti', bitti: 'yok' }
const STATUS_ICON: Record<LearnStatus, string> = { yok: '', devam: '◐', bitti: '✓' }
const STATUS_LABEL: Record<LearnStatus, string> = { yok: 'Başlanmadı', devam: 'Devam ediyor', bitti: 'Bitti' }

function setLearnStatus(it: LearnItem, status: LearnStatus) {
  upsert('learning', { ...it, status, doneAt: status === 'bitti' ? todayISO() : undefined })
}

function PlanView() {
  const data = useData()
  const sap = useSap()
  const states = useSapStates()
  const items = live(data.learning)
  const [track, setTrack] = useState<LearnTrack>(() => (sessionStorage.getItem('bt-sap-track') as LearnTrack) || 'fiori')
  const [editing, setEditing] = useState<LearnItem | 'new' | null>(null)
  const pick = (t: LearnTrack) => {
    sessionStorage.setItem('bt-sap-track', t)
    setTrack(t)
  }
  const tr = TRACKS.find((t) => t.key === track) ?? TRACKS[0]
  const list = items.filter((i) => i.track === tr.key).sort((a, b) => a.order - b.order)
  const current = list.find((i) => i.status === 'devam') ?? list.find((i) => i.status === 'yok')
  const related = (sap.feed?.items ?? [])
    .filter((i) => i.modules.includes(tr.module) && !states.get(i.id)?.read)
    .sort((a, b) => Number(b.kind === 'ogretici') - Number(a.kind === 'ogretici') || b.score - a.score || (a.date < b.date ? 1 : -1))
    .slice(0, 3)

  return (
    <>
      <div className="stack" style={{ gap: 8, marginBottom: 14 }}>
        {TRACKS.map((t) => {
          const l = items.filter((i) => i.track === t.key)
          const done = l.filter((i) => i.status === 'bitti').length
          const pct = l.length ? Math.round((done / l.length) * 100) : 0
          return (
            <button key={t.key} className={`card track${t.key === tr.key ? ' on' : ''}`} onClick={() => pick(t.key)}>
              <div className="row between">
                <b>
                  {t.icon} {t.label}
                </b>
                <span className="muted small">
                  {done}/{l.length}
                </span>
              </div>
              <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
                <div style={{ width: `${pct}%` }} />
              </div>
            </button>
          )
        })}
      </div>

      {current && (
        <div className="card" style={{ marginBottom: 12 }}>
          <div className="muted small">Sıradaki konu · {tr.label}</div>
          <div style={{ fontWeight: 600, margin: '2px 0 10px' }}>{current.title}</div>
          <div className="row" style={{ gap: 8 }}>
            {current.status === 'yok' ? (
              <button className="btn primary" onClick={() => setLearnStatus(current, 'devam')}>
                Başla
              </button>
            ) : (
              <button className="btn primary" onClick={() => setLearnStatus(current, 'bitti')}>
                Bitirdim ✓
              </button>
            )}
            {current.link ? (
              <a className="btn" href={current.link} target="_blank" rel="noreferrer">
                Kaynağı aç ↗
              </a>
            ) : (
              <a className="btn" href={`https://www.google.com/search?q=${encodeURIComponent('SAP ' + current.title)}`} target="_blank" rel="noreferrer">
                Kaynak ara ↗
              </a>
            )}
          </div>
        </div>
      )}

      <h3 className="sap-h">Konular</h3>
      <div className="list">
        {list.map((it) => (
          <div key={it.id} className="list-item">
            <button
              className={`check${it.status === 'bitti' ? ' done' : ''}${it.status === 'devam' ? ' half' : ''}`}
              onClick={() => setLearnStatus(it, STATUS_NEXT[it.status])}
              aria-label={`${it.title}: ${STATUS_LABEL[it.status]}`}
            >
              {STATUS_ICON[it.status]}
            </button>
            <div className="grow" onClick={() => setEditing(it)} style={{ cursor: 'pointer' }}>
              <div className={it.status === 'bitti' ? 'muted' : undefined}>{it.title}</div>
              {(it.note || it.link || it.status === 'devam') && (
                <div className="muted small" style={{ marginTop: 2 }}>
                  {it.status === 'devam' ? 'Devam ediyor' : ''}
                  {it.status === 'devam' && (it.link || it.note) ? ' · ' : ''}
                  {it.link ? '🔗 ' : ''}
                  {it.note}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      <button className="btn block" style={{ marginTop: 10 }} onClick={() => setEditing('new')}>
        + Konu ekle
      </button>

      {related.length > 0 && (
        <>
          <h3 className="sap-h">{tr.label} için son yazılar</h3>
          <div className="list">
            {related.map((i) => (
              <ItemCard key={i.id} item={i} st={states.get(i.id)} compact />
            ))}
          </div>
        </>
      )}

      {editing && (
        <LearnSheet item={editing === 'new' ? null : editing} track={tr.key} nextOrder={(list.at(-1)?.order ?? 0) + 1} onClose={() => setEditing(null)} />
      )}
    </>
  )
}

function LearnSheet({ item, track, nextOrder, onClose }: { item: LearnItem | null; track: LearnTrack; nextOrder: number; onClose: () => void }) {
  const [title, setTitle] = useState(item?.title ?? '')
  const [note, setNote] = useState(item?.note ?? '')
  const [link, setLink] = useState(item?.link ?? '')
  const [status, setStatus] = useState<LearnStatus>(item?.status ?? 'yok')
  const save = () => {
    if (!title.trim()) return
    upsert('learning', {
      id: item?.id ?? newId('lp-'),
      track: item?.track ?? track,
      order: item?.order ?? nextOrder,
      title: title.trim(),
      note: note.trim() || undefined,
      link: link.trim() || undefined,
      status,
      doneAt: status === 'bitti' ? (item?.doneAt ?? todayISO()) : undefined,
    })
    onClose()
  }
  return (
    <Sheet title={item ? 'Konuyu düzenle' : 'Yeni konu'} onClose={onClose}>
      <div className="stack">
        <label>
          Konu
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!item} />
        </label>
        <div className="seg">
          {(['yok', 'devam', 'bitti'] as const).map((k) => (
            <button key={k} className={status === k ? 'on' : ''} onClick={() => setStatus(k)}>
              {STATUS_LABEL[k]}
            </button>
          ))}
        </div>
        <label>
          Kaynak bağlantısı
          <input type="url" inputMode="url" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} />
        </label>
        <label>
          Not
          <textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button className="btn primary block" onClick={save} disabled={!title.trim()}>
          Kaydet
        </button>
        {item && (
          <button
            className="btn danger block"
            onClick={() => {
              remove('learning', item.id)
              onClose()
            }}
          >
            Konuyu sil
          </button>
        )}
      </div>
    </Sheet>
  )
}
