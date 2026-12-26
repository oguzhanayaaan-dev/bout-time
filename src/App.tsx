import { useEffect, useState } from 'react'
import { Splash } from './components/Splash'
import { Books } from './pages/Books'
import { Finance } from './pages/Finance'
import { Journal } from './pages/Journal'
import { Feed } from './pages/Feed'
import { Settings } from './pages/Settings'
import { Today } from './pages/Today'
import { Tracker } from './pages/Tracker'

export type Tab = 'today' | 'tracker' | 'finance' | 'feed' | 'books' | 'journal' | 'settings'

// Ayarlar ve Günlük menüde yok; Bugün sayfasından açılır.
const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Bugün', icon: '☀️' },
  { key: 'tracker', label: 'Tracker', icon: '📈' },
  { key: 'finance', label: 'Mali', icon: '💰' },
  { key: 'feed', label: 'Akış', icon: '📰' },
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
      <main className="app" key={tab}>
        {tab === 'today' && <Today go={go} />}
        {tab === 'tracker' && <Tracker />}
        {tab === 'finance' && <Finance />}
        {tab === 'feed' && <Feed />}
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
