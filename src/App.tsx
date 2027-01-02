import { useEffect, useState } from 'react'
import { Splash } from './components/Splash'
import { Books } from './pages/Books'
import { Cards } from './pages/Cards'
import { Expenses } from './pages/Expenses'
import { Settings } from './pages/Settings'

export type Tab = 'finance' | 'cards' | 'books' | 'settings'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'finance', label: 'Harcamalar', icon: '💸' },
  { key: 'cards', label: 'Kartlar', icon: '💳' },
  { key: 'books', label: 'Kitaplar', icon: '📚' },
  { key: 'settings', label: 'Ayarlar', icon: '⚙️' },
]

const fromHash = (): Tab => {
  const h = location.hash.slice(1) as Tab
  return TABS.some((t) => t.key === h) ? h : 'finance'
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
        {tab === 'finance' && <Expenses />}
        {tab === 'cards' && <Cards />}
        {tab === 'books' && <Books />}
        {tab === 'settings' && <Settings />}
      </main>
      <nav className="nav">
        <div className="nav-inner">
          {TABS.map((t) => (
            <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => go(t.key)}>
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
