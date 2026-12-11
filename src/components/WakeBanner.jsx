import { useEffect, useState } from 'react'
import { API_URL, IS_ONLINE } from '../api.js'

// The online backend runs on a free plan that sleeps when nobody visits.
// If it doesn't answer quickly, tell the visitor it's waking up instead of looking broken.
export default function WakeBanner({ onWoke }) {
  const [state, setState] = useState('checking') // checking | waking | awake | down
  const [seconds, setSeconds] = useState(0)

  useEffect(() => {
    if (!IS_ONLINE) return
    let stopped = false
    const started = Date.now()
    const slow = setTimeout(() => !stopped && setState((s) => (s === 'checking' ? 'waking' : s)), 2500)
    const clock = setInterval(() => setSeconds(Math.round((Date.now() - started) / 1000)), 1000)
    ;(async () => {
      while (!stopped && Date.now() - started < 120000) {
        try {
          const res = await fetch(`${API_URL}/health`, { cache: 'no-store' })
          if (res.ok) {
            if (!stopped) {
              // If it had to wake up, the page's first requests may have failed: load them again.
              if (Date.now() - started > 2500) onWoke?.()
              setState('awake')
            }
            return
          }
        } catch {
          /* still asleep: try again */
        }
        await new Promise((r) => setTimeout(r, 3000))
      }
      if (!stopped) setState('down')
    })()
    return () => {
      stopped = true
      clearTimeout(slow)
      clearInterval(clock)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (state === 'awake') {
      const t = setTimeout(() => setState('gone'), 2500)
      return () => clearTimeout(t)
    }
  }, [state])

  if (!IS_ONLINE || state === 'checking' || state === 'gone') return null
  return (
    <div className={`wake wake--${state}`} role="status">
      <span className="wake__dot" aria-hidden="true" />
      {state === 'waking' && (
        <>
          Waking up the server… <span className="muted">The free host sleeps when nobody visits. This can take up to a minute ({seconds}s).</span>
        </>
      )}
      {state === 'awake' && 'Server is awake. Enjoy the library!'}
      {state === 'down' && (
        <>
          The server isn't answering. <span className="muted">Try refreshing in a minute.</span>
        </>
      )}
    </div>
  )
}
