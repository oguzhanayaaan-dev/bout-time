import { useRef, useState } from 'react'
import { canonical, getData, importData } from '../lib/store'
import { saveConfig, syncNow, useSyncStatus, type SyncConfig } from '../lib/sync'
import type { Tab } from '../App'

export function Settings({ go }: { go: (t: Tab) => void }) {
  const sync = useSyncStatus()
  const [form, setForm] = useState<SyncConfig>(
    sync.config ?? { owner: '', repo: 'bout-time-data', token: '', branch: 'main', path: 'data/app.json' },
  )
  const [editing, setEditing] = useState(!sync.config)
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')

  const set = (k: keyof SyncConfig) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value.trim() })

  const exportBackup = () => {
    const blob = new Blob([canonical(getData())], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `bout-time-yedek-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const importBackup = async (f: File) => {
    try {
      importData(JSON.parse(await f.text()))
      setMsg('Yedek içe aktarıldı (mevcut verilerle birleştirildi).')
    } catch {
      setMsg('Dosya okunamadı. Geçerli bir yedek mi?')
    }
  }

  return (
    <>
      <button className="btn ghost" style={{ marginLeft: -8 }} onClick={() => go('today')}>
        ‹ Bugün
      </button>
      <h1>Ayarlar</h1>

      <h2>GitHub senkronizasyonu</h2>
      <div className="card stack">
        {sync.config && !editing ? (
          <>
            <div className="row between">
              <div>
                <div style={{ fontWeight: 600 }}>
                  {sync.config.owner}/{sync.config.repo}
                </div>
                <div className="muted small">{sync.config.path}</div>
              </div>
              <StatusBadge state={sync.state} />
            </div>
            {sync.lastSyncAt && (
              <div className="muted small">Son senkron: {new Date(sync.lastSyncAt).toLocaleString('tr-TR')}</div>
            )}
            {sync.error && <div className="small" style={{ color: 'var(--danger)' }}>{sync.error}</div>}
            <div className="row">
              <button className="btn primary grow" onClick={() => void syncNow()} disabled={sync.state === 'syncing'}>
                {sync.state === 'syncing' ? 'Senkronize ediliyor…' : 'Şimdi senkronize et'}
              </button>
              <button className="btn" onClick={() => setEditing(true)}>
                Düzenle
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="muted small">
              Veriler private bir GitHub reposunda <code>{form.path}</code> dosyasına kaydedilir. Token sadece bu cihazda
              saklanır.
            </div>
            <label className="field">
              GitHub kullanıcı adı
              <input autoCapitalize="none" autoCorrect="off" value={form.owner} onChange={set('owner')} />
            </label>
            <label className="field">
              Veri reposu
              <input autoCapitalize="none" autoCorrect="off" value={form.repo} onChange={set('repo')} />
            </label>
            <label className="field">
              Token (fine-grained, sadece bu repo, Contents: Read and write)
              <input type="password" autoCapitalize="none" autoCorrect="off" value={form.token} onChange={set('token')} />
            </label>
            <div className="row">
              <label className="field grow">
                Branch
                <input autoCapitalize="none" value={form.branch} onChange={set('branch')} />
              </label>
              <label className="field grow">
                Dosya yolu
                <input autoCapitalize="none" value={form.path} onChange={set('path')} />
              </label>
            </div>
            <div className="row">
              <button
                className="btn primary grow"
                disabled={!form.owner || !form.repo || !form.token || !form.branch || !form.path}
                onClick={async () => {
                  await saveConfig(form)
                  setEditing(false)
                }}
              >
                Kaydet ve bağlan
              </button>
              {sync.config && (
                <button className="btn" onClick={() => setEditing(false)}>
                  Vazgeç
                </button>
              )}
            </div>
            {sync.config && (
              <button
                className="btn danger"
                onClick={async () => {
                  if (confirm('GitHub bağlantısı kaldırılsın mı? Telefondaki veriler silinmez.')) {
                    await saveConfig(null)
                    setEditing(true)
                  }
                }}
              >
                Bağlantıyı kaldır
              </button>
            )}
          </>
        )}
      </div>

      <h2>Yedek</h2>
      <div className="card stack">
        <div className="muted small">Tüm verileri JSON dosyası olarak indir ya da bir yedeği geri yükle.</div>
        <div className="row">
          <button className="btn grow" onClick={exportBackup}>
            Dışa aktar
          </button>
          <button className="btn grow" onClick={() => fileRef.current?.click()}>
            İçe aktar
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) void importBackup(f)
            e.target.value = ''
          }}
        />
        {msg && <div className="small muted">{msg}</div>}
      </div>

      <h2>Bildirimler</h2>
      <div className="card muted small">Hatırlatma bildirimleri Faz 2'de eklenecek. Saatleri şimdiden Tracker › Program'dan ayarlayabilirsin.</div>

      <p className="muted small" style={{ textAlign: 'center', marginTop: 28 }}>
        'Bout Time v{__APP_VERSION__}
      </p>
    </>
  )
}

function StatusBadge({ state }: { state: string }) {
  const map: Record<string, [string, string]> = {
    idle: ['Bağlı', 'var(--good)'],
    syncing: ['Senkron…', 'var(--text-secondary)'],
    error: ['Hata', 'var(--danger)'],
    off: ['Kapalı', 'var(--text-secondary)'],
  }
  const [label, color] = map[state] ?? map.off
  return (
    <span className="tag" style={{ color }}>
      ● {label}
    </span>
  )
}
