import { useEffect, useState } from 'react'
import { Sheet } from '../components/Sheet'
import { CARD_RATES_ID, cardMonthId, cardRows, cardTiers, type CardRow } from '../lib/cards'
import { addMonths, currentYM, money, moneyInput, monthLabel, parseMoney } from '../lib/finance'
import { getData, live, newId, remove, upsert, useData } from '../lib/store'
import type { Card } from '../lib/types'

const nf = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const num = (n: number) => nf.format(n)
type Field = 'installment' | 'other' | 'payment'

export function Cards() {
  const data = useData()
  const cards = live(data.cards).sort((a, b) => a.createdAt - b.createdAt)
  const [editing, setEditing] = useState<Card | 'new' | null>(null)
  const [rates, setRates] = useState(false)

  return (
    <>
      <div className="row between">
        <h1>Kartlar</h1>
        <button className="icon-btn" aria-label="Faiz oranları" onClick={() => setRates(true)}>
          ⚙️
        </button>
      </div>
      {cards.length === 0 && <div className="empty">Henüz kart yok. Kartını ekle, sonra her ay borcunu ve ödemeni tabloya yaz.</div>}
      {cards.map((c) => (
        <CardBook key={c.id} card={c} onEdit={() => setEditing(c)} />
      ))}
      <button className="btn block" style={{ marginTop: 16 }} onClick={() => setEditing('new')}>
        + Kart ekle
      </button>
      {cards.length > 0 && (
        <div className="muted small" style={{ marginTop: 12 }}>
          Sarı hücrelere sen yazarsın, diğerleri kendiliğinden hesaplanır. Ödemeni boş bırakırsan borcun tamamı ödenecek sayılır. Bir ayı silmek için ayın
          adına dokun. Bu tablo Harcamalar'ı etkilemez.
        </div>
      )}
      {editing && <CardSheet card={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {rates && <RatesSheet onClose={() => setRates(false)} />}
    </>
  )
}

function saveCell(cardId: string, month: string, patch: Partial<Record<Field, number | undefined>>) {
  const id = cardMonthId(cardId, month)
  const old = live(getData().cardMonths).find((c) => c.id === id)
  upsert('cardMonths', { id, cardId, month, installment: old?.installment, other: old?.other, payment: old?.payment, ...patch })
}

function CardBook({ card, onEdit }: { card: Card; onEdit: () => void }) {
  const data = useData()
  const rows = cardRows(data, card)
  const cur = currentYM()
  const now = rows.find((r) => r.month === cur)
  const interest = rows.reduce((s, r) => s + r.interest, 0)

  const removeMonth = (r: CardRow) => {
    const id = cardMonthId(card.id, r.month)
    if (!live(getData().cardMonths).some((c) => c.id === id)) return
    if (confirm(`${monthLabel(r.month)} için yazdıkların silinsin mi?`)) remove('cardMonths', id)
  }

  return (
    <section style={{ marginTop: 20 }}>
      <div className="row between">
        <h2 style={{ margin: 0 }}>💳 {card.name}</h2>
        <button className="btn ghost small" onClick={onEdit} aria-label={`${card.name} ayarları`}>
          Düzenle
        </button>
      </div>
      <div className="muted small" style={{ marginBottom: 10 }}>
        Asgari ödeme oranı %{Math.round(card.minPayRate * 100)}
      </div>

      {now && (
        <div className="card card-now">
          <div>
            <span className="muted small">{monthLabel(cur)} borcu</span>
            <b>{money(now.total)}</b>
          </div>
          <div>
            <span className="muted small">Asgari ödeme</span>
            <b>{money(now.minPay)}</b>
          </div>
          <div>
            <span className="muted small">Sonraki aya devreden</span>
            <b>{money(now.remaining + now.interest)}</b>
          </div>
          <div>
            <span className="muted small">Tablodaki toplam faiz</span>
            <b>{money(interest)}</b>
          </div>
        </div>
      )}

      <button className="btn ghost small" onClick={() => saveCell(card.id, addMonths(rows[0].month, -1), {})}>
        + Önceki ay
      </button>
      <div className="xl-wrap">
        <table className="xl">
          <thead>
            <tr>
              <th>Ay</th>
              <th>Ay Borcu (Taksit)</th>
              <th>Diğer Giderler</th>
              <th>Devreden Bakiye</th>
              <th>Toplam Dönem Borcu</th>
              <th>Akdi Faiz Oranı</th>
              <th>Asgari Ödeme</th>
              <th>Ödemeniz</th>
              <th>Kalan / Devreden</th>
              <th>Faiz Tutarı</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              const cell = (f: Field, label: string, placeholder = '0,00') => (
                <td className={`in${f === 'payment' && r.belowMin ? ' low' : ''}`}>
                  <MoneyCell
                    value={r[f]}
                    label={`${monthLabel(r.month)} ${label}`}
                    placeholder={placeholder}
                    onSave={(v) => saveCell(card.id, r.month, { [f]: v })}
                  />
                </td>
              )
              return (
                <tr key={r.month} className={r.month === cur ? 'cur' : ''}>
                  <th scope="row">
                    <button onClick={() => removeMonth(r)}>{monthLabel(r.month)}</button>
                  </th>
                  {cell('installment', 'taksit')}
                  {cell('other', 'diğer giderler')}
                  <td className="carry">{num(r.carried)}</td>
                  <td>
                    <b>{num(r.total)}</b>
                  </td>
                  <td>%{num(r.rate)}</td>
                  <td>{num(r.minPay)}</td>
                  {cell('payment', 'ödeme', 'tamamı')}
                  <td>{num(r.remaining)}</td>
                  <td>{num(r.interest)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rows.some((r) => r.belowMin) && (
        <div className="small" style={{ color: 'var(--danger)', marginTop: 6 }}>
          ⚠️ Asgarinin altında ödeme: {rows.filter((r) => r.belowMin).map((r) => monthLabel(r.month)).join(', ')}
        </div>
      )}
      <button className="btn ghost small" onClick={() => saveCell(card.id, addMonths(rows[rows.length - 1].month, 1), {})}>
        + Sonraki ay
      </button>
    </section>
  )
}

/** Excel hücresi gibi: yaz, çıkınca kaydedilir. Okunamayan değer eski haline döner. */
function MoneyCell({ value, label, placeholder, onSave }: { value?: number; label: string; placeholder: string; onSave: (v?: number) => void }) {
  const shown = value === undefined ? '' : num(value)
  const [text, setText] = useState(shown)
  const [focus, setFocus] = useState(false)
  useEffect(() => {
    if (!focus) setText(shown)
  }, [shown, focus])
  return (
    <input
      inputMode="decimal"
      enterKeyHint="done"
      aria-label={label}
      placeholder={placeholder}
      value={text}
      onFocus={(e) => {
        setFocus(true)
        // Excel gibi: yazılan değer eskisinin yerine geçsin (tıklama imleci koyduktan sonra seç)
        const el = e.currentTarget
        setTimeout(() => document.activeElement === el && el.select(), 0)
      }}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        setFocus(false)
        const v = parseMoney(text)
        const ok = !text.trim() || (v !== undefined && v >= 0)
        if (ok && v !== value && moneyInput(v) !== moneyInput(value)) onSave(v)
        else setText(shown)
      }}
    />
  )
}

function CardSheet({ card, onClose }: { card?: Card; onClose: () => void }) {
  const [name, setName] = useState(card?.name ?? '')
  const [rate, setRate] = useState(String(Math.round((card?.minPayRate ?? 0.4) * 100)))
  return (
    <Sheet title={card ? 'Kartı düzenle' : 'Yeni kart'} onClose={onClose}>
      <div className="stack">
        <label className="field">
          Kart adı
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="ör. Garanti BBVA" />
        </label>
        <div className="muted small">Asgari ödeme oranı</div>
        <div className="seg">
          {['40', '20'].map((v) => (
            <button key={v} className={rate === v ? 'on' : ''} onClick={() => setRate(v)}>
              %{v}
            </button>
          ))}
        </div>
        <div className="muted small">Kart limiti 50.000 TL altındaysa %20 seç.</div>
        <button
          className="btn primary block"
          disabled={!name.trim()}
          onClick={() => {
            upsert('cards', { ...card, id: card?.id ?? newId('card-'), name: name.trim(), minPayRate: Number(rate) / 100, createdAt: card?.createdAt ?? Date.now() })
            onClose()
          }}
        >
          Kaydet
        </button>
        {card && (
          <button
            className="btn danger block"
            onClick={() => {
              if (confirm(`"${card.name}" ve tablosu silinsin mi?`)) {
                remove('cards', card.id)
                onClose()
              }
            }}
          >
            Kartı sil
          </button>
        )}
      </div>
    </Sheet>
  )
}

function RatesSheet({ onClose }: { onClose: () => void }) {
  const data = useData()
  const [rows, setRows] = useState(() => cardTiers(data).map((t) => ({ upTo: t.upTo === null ? '' : moneyInput(t.upTo), rate: String(t.rate).replace('.', ',') })))
  const tiers = rows.map((r, i) => ({ upTo: i === rows.length - 1 ? null : parseMoney(r.upTo), rate: parseMoney(r.rate) }))
  const valid = tiers.every((t, i) => {
    const prev = i ? (tiers[i - 1].upTo ?? 0) : 0
    return t.rate !== undefined && t.rate >= 0 && (t.upTo === null || (t.upTo !== undefined && t.upTo > prev))
  })
  const set = (i: number, patch: { upTo?: string; rate?: string }) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  return (
    <Sheet title="Faiz oranları" onClose={onClose}>
      <div className="stack">
        <div className="muted small">Dönem borcuna göre aylık akdi faiz, tüm kartlar için ortak. Hazır değerler Excel'indeki TCMB azami oranları.</div>
        {rows.map((r, i) => (
          <div key={i} className="row">
            <label className="field grow">
              {i === rows.length - 1 ? 'Daha yüksek borç' : 'Üst sınır (₺)'}
              <input
                inputMode="decimal"
                disabled={i === rows.length - 1}
                value={i === rows.length - 1 ? 'sınırsız' : r.upTo}
                onChange={(e) => set(i, { upTo: e.target.value })}
              />
            </label>
            <label className="field" style={{ width: 110 }}>
              Aylık faiz %
              <input inputMode="decimal" value={r.rate} onChange={(e) => set(i, { rate: e.target.value })} />
            </label>
          </div>
        ))}
        <button
          className="btn primary block"
          disabled={!valid}
          onClick={() => {
            upsert('prefs', { id: CARD_RATES_ID, value: { tiers } })
            onClose()
          }}
        >
          Kaydet
        </button>
      </div>
    </Sheet>
  )
}
