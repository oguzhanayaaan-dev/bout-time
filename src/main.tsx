import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { registerSW } from 'virtual:pwa-register'
import { App } from './App'
import { initStore } from './lib/store'
import { initSync } from './lib/sync'
import './styles.css'

registerSW({ immediate: true })

initStore()
  .catch((e) => console.error('Veri yüklenemedi', e))
  .finally(() => {
    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    )
    void initSync()
  })
