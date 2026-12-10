import { useEffect, useState } from 'react'

// Play / pause the neon color cycle. The choice is remembered.
export default function ThemeToggle() {
  const [on, setOn] = useState(() => {
    try {
      return localStorage.getItem('cycle') !== 'off'
    } catch {
      return true
    }
  })

  useEffect(() => {
    const root = document.documentElement
    if (on) delete root.dataset.cycle
    else root.dataset.cycle = 'off'
    try {
      localStorage.setItem('cycle', on ? 'on' : 'off')
    } catch {
      /* private mode: not remembered */
    }
  }, [on])

  return (
    <button className="cycle-toggle" aria-pressed={on} onClick={() => setOn((v) => !v)}>
      <span className="cycle-dot" aria-hidden="true" />
      {on ? 'Neon cycling' : 'Neon paused'}
    </button>
  )
}
