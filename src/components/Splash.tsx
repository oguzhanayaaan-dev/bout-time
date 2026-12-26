import { useEffect, useState } from 'react'

const SHOW_MS = 2500
const FADE_MS = 450

/** Uygulama her açıldığında birkaç saniye görünen açılış görseli. Dokununca geçer. */
export function Splash() {
  const [phase, setPhase] = useState<'show' | 'fade' | 'gone'>('show')

  useEffect(() => {
    const t1 = setTimeout(() => setPhase('fade'), SHOW_MS)
    return () => clearTimeout(t1)
  }, [])

  useEffect(() => {
    if (phase !== 'fade') return
    const t2 = setTimeout(() => setPhase('gone'), FADE_MS)
    return () => clearTimeout(t2)
  }, [phase])

  if (phase === 'gone') return null
  return (
    <div
      className="splash"
      style={{ opacity: phase === 'fade' ? 0 : 1, transition: `opacity ${FADE_MS}ms ease` }}
      onClick={() => setPhase('fade')}
      aria-hidden
    >
      <img src="./splash.jpg" alt="" />
    </div>
  )
}
