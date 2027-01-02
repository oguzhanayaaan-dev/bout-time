import { useEffect, useState } from 'react'
import { Splash } from './components/Splash'
import { Books } from './pages/Books'
import { Cards } from './pages/Cards'
import { Expenses } from './pages/Expenses'
import { Journal } from './pages/Journal'
import { Settings } from './pages/Settings'
import { Today } from './pages/Today'

export type Tab = 'today' | 'finance' | 'cards' | 'books' | 'journal' | 'settings'

// Ayarlar ve Günlük menüde yok; Bugün sayfasından açılır.
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Bugün', icon: '☀️' },
  { key: 'finance', label: 'Harcamalar', icon: '💸' },
  { key: 'cards', label: 'Kartlar', icon: '💳' },
  { key: 'books', label: 'Kitaplar', icon: '📚' },
]
const ALL_TABS: Tab[] = [...TABS.map((t) => t.key), 'journal', 'settings']

const fromHash = (): Tab => {
  const h = location.hash.slice(1) as Tab
  return ALL_TABS.includes(h) ? h : 'today'
}

export function App() {
  const [tab, setTab] = useState<Tab>(fromHash)

  useEffect(() => {
    const onHash = () => setTab(fromHash())
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const go = (t: Tab) => {
    history.replaceState(null, '', `#${t}`)
    setTab(t)
    window.scrollTo(0, 0)
  }

  return (
    <>
      <main className={`app${tab === 'cards' ? ' wide' : ''}`} key={tab}>
        {tab === 'today' && <Today go={go} />}
        {tab === 'finance' && <Expenses />}
        {tab === 'cards' && <Cards />}
        {tab === 'books' && <Books />}
        {tab === 'journal' && <Journal go={go} />}
        {tab === 'settings' && <Settings go={go} />}
      </main>
      <nav className="nav">
        <div className="nav-inner">
          {TABS.map((t) => (
            <button key={t.key} className={tab === t.key || (t.key === 'today' && (tab === 'journal' || tab === 'settings')) ? 'on' : ''} onClick={() => go(t.key)}>
              <span className="ico" aria-hidden>
                {t.icon}
              </span>
              {t.label}
            </button>
          ))}
        </div>
      </nav>
      <Splash />
    </>
  )
}
