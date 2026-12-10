import { useEffect, useState } from 'react'

const ORDER = ['system', 'light', 'dark']
const LABEL = { system: 'Auto', light: 'Light', dark: 'Dark' }

function read() {
  try {
    const t = localStorage.getItem('theme')
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

// Auto follows the computer's setting; Light and Dark override it and are remembered.
export default function ThemeToggle() {
  const [theme, setTheme] = useState(read)

  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') delete root.dataset.theme
    else root.dataset.theme = theme
    try {
      if (theme === 'system') localStorage.removeItem('theme')
      else localStorage.setItem('theme', theme)
    } catch {
      /* private mode: the choice just isn't remembered */
    }
    const bg = getComputedStyle(root).getPropertyValue('--ground').trim()
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
  }, [theme])

  return (
    <div className="theme-toggle" role="radiogroup" aria-label="Color theme">
      {ORDER.map((t) => (
        <button
          key={t}
          role="radio"
          aria-checked={theme === t}
          className={theme === t ? 'on' : ''}
          onClick={() => setTheme(t)}
        >
          <Icon name={t} />
          <span>{LABEL[t]}</span>
        </button>
      ))}
    </div>
  )
}

function Icon({ name }) {
  const p = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
  if (name === 'light')
    return (
      <svg {...p}>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
      </svg>
    )
  if (name === 'dark')
    return (
      <svg {...p}>
        <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
      </svg>
    )
  return (
    <svg {...p}>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </svg>
  )
}
