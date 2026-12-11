import { useEffect, useRef, useState } from 'react'
import { api, IS_ONLINE } from '../api.js'
import { LoadTest as Engine, ACTIONS, WRITE_ACTION } from '../loadtest/engine.js'
import './LoadTest.css'

// Online, the backend is a small free server shared with every visitor, so keep tests gentle.
const LIMITS = IS_ONLINE ? { users: 300, duration: 60, conns: 6, writes: false } : { users: 5000, duration: 300, conns: 32, writes: true }

const STATE_LABEL = ['Not on the site', 'Reading / thinking', 'Waiting in line', 'Request in flight', 'Got an error']

// Watch thousands of virtual users use the library, and every request they send to the backend.
export default function LoadTest() {
  const [users, setUsers] = useState(IS_ONLINE ? 200 : 1000)
  const [durationSec, setDuration] = useState(60)
  const [thinkMs, setThink] = useState(3000)
  const [maxConnections, setConns] = useState(6)
  const [writes, setWrites] = useState(false)
  const [snap, setSnap] = useState(null)
  const [running, setRunning] = useState(false)
  const engine = useRef(null)
  const canvas = useRef(null)

  // Stop the test if the person leaves this view.
  useEffect(() => () => engine.current?.stop(), [])

  // Redraw ~5 times a second while running.
  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      const s = engine.current.snapshot()
      setSnap(s)
      drawSwarm(canvas.current, engine.current.state)
      if (s.finished) setRunning(false)
    }, 200)
    return () => clearInterval(id)
  }, [running])

  async function start() {
    let memberIds = []
    if (writes) {
      try {
        memberIds = (await api('/members?limit=100')).items.map((m) => m.id)
      } catch {
        /* no members: the test runs read-only */
      }
    }
    const e = new Engine({
      users,
      durationSec,
      rampSec: Math.min(15, durationSec / 3),
      thinkMs,
      maxConnections,
      writes,
      memberIds,
    })
    engine.current = e
    setSnap(e.snapshot())
    setRunning(true)
    e.start(() => {
      setSnap(e.snapshot())
      drawSwarm(canvas.current, e.state)
    })
  }

  function stop() {
    engine.current?.stop()
    setRunning(false)
  }

  const s = snap
  const errRate = s && s.total ? (s.errors / s.total) * 100 : 0
  const progress = s ? Math.min(1, s.elapsed / durationSec) : 0

  return (
    <section className="lt">
      <div className="panel lt-config">
        <form onSubmit={(e) => (e.preventDefault(), running ? stop() : start())}>
          <label>
            Virtual users <b>{users.toLocaleString()}</b>
            <input type="range" min="10" max={LIMITS.users} step="10" value={users} disabled={running} onChange={(e) => setUsers(+e.target.value)} />
          </label>
          <label>
            Duration <b>{durationSec}s</b>
            <input type="range" min="10" max={LIMITS.duration} step="10" value={durationSec} disabled={running} onChange={(e) => setDuration(+e.target.value)} />
          </label>
          <label>
            Think time <b>{(thinkMs / 1000).toFixed(1)}s</b>
            <input type="range" min="0" max="10000" step="250" value={thinkMs} disabled={running} onChange={(e) => setThink(+e.target.value)} />
          </label>
          <label>
            Open connections <b>{maxConnections}</b>
            <input type="range" min="1" max={LIMITS.conns} value={maxConnections} disabled={running} onChange={(e) => setConns(+e.target.value)} />
          </label>
          {LIMITS.writes && (
          <label className="lt-check">
            <input type="checkbox" checked={writes} disabled={running} onChange={(e) => setWrites(e.target.checked)} />
            Include lending (each lend is returned right away)
          </label>
          )}
          <button className={`btn ${running ? 'danger' : 'primary'} lt-go`}>{running ? 'Stop test' : 'Start load test'}</button>
        </form>
        <div className="lt-progress" aria-hidden="true">
          <span style={{ width: `${progress * 100}%` }} />
        </div>
      </div>

      <div className="lt-kpis">
        <Kpi label="Users active" value={s ? s.active.toLocaleString() : '0'} sub={`of ${users.toLocaleString()}`} />
        <Kpi label={s?.finished ? 'Avg requests / sec' : 'Requests / sec'} value={s ? s.rps : 0} sub={s ? `${s.total.toLocaleString()} total` : 'not started'} accent />
        <Kpi label="Backend time p50" value={fmtMs(s?.p50)} sub={`p95 ${fmtMs(s?.p95)} · p99 ${fmtMs(s?.p99)}`} />
        <Kpi label="Waiting in line" value={s ? s.queued.toLocaleString() : 0} sub={`p95 wait ${fmtMs(s?.waitP95)}`} />
        <Kpi label="Errors" value={`${errRate.toFixed(1)}%`} sub={s ? `${s.errors} errors · ${s.conflicts} conflicts` : '—'} bad={errRate > 1} />
      </div>

      <div className="lt-grid">
        <div className="panel-lite lt-swarm">
          <h3>
            The swarm <span className="muted">one dot per user</span>
          </h3>
          <canvas ref={canvas} width="1000" height="420" />
          <ul className="lt-legend">
            {STATE_LABEL.map((l, i) => (
              <li key={l}>
                <i className={`dot s${i}`} /> {l}
                {s && <b>{s.counts[i].toLocaleString()}</b>}
              </li>
            ))}
          </ul>
        </div>

        <div className="panel-lite lt-chart">
          <h3>
            Over time <span className="muted">requests/sec and p95 backend time</span>
          </h3>
          <Chart points={s?.timeline ?? []} />
        </div>

        <div className="panel-lite lt-endpoints">
          <h3>Backend endpoints</h3>
          <table>
            <thead>
              <tr>
                <th>Endpoint</th>
                <th>Requests</th>
                <th>Avg</th>
                <th>Max</th>
                <th>Errors</th>
              </tr>
            </thead>
            <tbody>
              {(s?.endpoints ?? []).map((e) => (
                <tr key={e.key}>
                  <td>
                    <code>{e.key}</code>
                    <span className="lt-bar" style={{ width: `${(e.count / s.endpoints[0].count) * 100}%` }} />
                  </td>
                  <td>{e.count.toLocaleString()}</td>
                  <td>{fmtMs(e.totalMs / e.count)}</td>
                  <td>{fmtMs(e.maxMs)}</td>
                  <td className={e.errors ? 'bad' : ''}>{e.errors}</td>
                </tr>
              ))}
              {!s?.endpoints.length && (
                <tr>
                  <td colSpan="5" className="muted">
                    Start a test to see which endpoints get hit.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="lt-actions">
            {[...ACTIONS, ...(writes ? [WRITE_ACTION] : [])].map((a) => (
              <span key={a.id} className="lt-chip">
                {a.label} <b>{(s?.actions.get(a.id) ?? 0).toLocaleString()}</b>
              </span>
            ))}
          </div>
        </div>

        <div className="panel-lite lt-feed">
          <h3>
            Live backend feed <span className="muted">newest first</span>
          </h3>
          <ol>
            {(s?.feed ?? []).map((f) => (
              <li key={f.id} className={f.status === 0 || (f.status >= 400 && f.status !== 409) ? 'bad' : f.status === 409 ? 'warn' : ''}>
                <span className="t">{f.t.toFixed(1)}s</span>
                <span className="u">user {f.user}</span>
                <span className={`m ${f.method}`}>{f.method}</span>
                <code className="p">{f.path}</code>
                <span className="st">{f.status || 'ERR'}</span>
                <span className="ms">{fmtMs(f.ms)}</span>
              </li>
            ))}
            {!s?.feed.length && <li className="muted">Requests will stream in here.</li>}
          </ol>
        </div>
      </div>

      <p className="lt-note muted">
        The users run in this browser tab. A browser only keeps a few connections open to one server, so most
        users wait in line, just like real visitors would if the server were busy. "Backend time" is how long the
        server took to answer once a request was sent.
        {IS_ONLINE && ' Online, the backend is a small free server, so tests are capped at 300 users for 60 seconds and only read data.'}
      </p>
    </section>
  )
}

function Kpi({ label, value, sub, accent, bad }) {
  return (
    <div className={`lt-kpi ${accent ? 'accent' : ''} ${bad ? 'bad' : ''}`}>
      <span className="eyebrow">{label}</span>
      <strong>{value}</strong>
      <span className="muted">{sub}</span>
    </div>
  )
}

const fmtMs = (ms) => (ms == null || Number.isNaN(ms) ? '—' : ms >= 1000 ? `${(ms / 1000).toFixed(2)}s` : `${Math.round(ms)}ms`)

// Colors match the legend: idle, thinking, queued, in flight, error.
const COLORS = ['rgba(255,255,255,0.08)', '#4dabf7', '#ffd43b', '#69db7c', '#ff7b8a']

function drawSwarm(el, state) {
  if (!el || !state) return
  const ctx = el.getContext('2d')
  const W = el.width
  const H = el.height
  ctx.clearRect(0, 0, W, H)
  const n = state.length
  const cols = Math.ceil(Math.sqrt((n * W) / H))
  const rows = Math.ceil(n / cols)
  const cell = Math.min(W / cols, H / rows)
  const r = Math.max(1.2, cell * 0.36)
  const ox = (W - cols * cell) / 2
  const oy = (H - rows * cell) / 2
  for (let i = 0; i < n; i++) {
    const s = state[i]
    const x = ox + (i % cols) * cell + cell / 2
    const y = oy + Math.floor(i / cols) * cell + cell / 2
    ctx.fillStyle = COLORS[s]
    ctx.shadowBlur = s === 3 || s === 4 ? 8 : 0
    ctx.shadowColor = COLORS[s]
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.shadowBlur = 0
}

function Chart({ points }) {
  const W = 600
  const H = 220
  const pad = 28
  if (points.length < 2) return <div className="lt-empty muted">The chart starts after two seconds.</div>
  const maxR = Math.max(5, ...points.map((p) => p.rps))
  const maxL = Math.max(50, ...points.map((p) => p.p95))
  const x = (i) => pad + (i / (points.length - 1)) * (W - pad * 2)
  const yR = (v) => H - pad - (v / maxR) * (H - pad * 2)
  const yL = (v) => H - pad - (v / maxL) * (H - pad * 2)
  const line = (fn, key) => points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${fn(p[key]).toFixed(1)}`).join(' ')
  const area = `${line(yR, 'rps')} L${x(points.length - 1)},${H - pad} L${pad},${H - pad} Z`
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="lt-svg" role="img" aria-label="Requests per second and p95 backend time over time">
      <defs>
        <linearGradient id="ltfill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--neon)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--neon)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <line key={f} x1={pad} x2={W - pad} y1={H - pad - f * (H - pad * 2)} y2={H - pad - f * (H - pad * 2)} className="grid" />
      ))}
      <path d={area} fill="url(#ltfill)" />
      <path d={line(yR, 'rps')} className="rps" />
      <path d={line(yL, 'p95')} className="p95" />
      {points.map((p, i) => (p.errors ? <circle key={i} cx={x(i)} cy={yR(p.rps)} r="3.5" className="errdot" /> : null))}
      <text x={pad} y={14} className="lbl rps-l">
        {maxR} req/s
      </text>
      <text x={W - pad} y={14} textAnchor="end" className="lbl p95-l">
        p95 {fmtMs(maxL)}
      </text>
      <text x={pad} y={H - 8} className="lbl">
        {points[0].t}s
      </text>
      <text x={W - pad} y={H - 8} textAnchor="end" className="lbl">
        {points.at(-1).t}s
      </text>
    </svg>
  )
}
