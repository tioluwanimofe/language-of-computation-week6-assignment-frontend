// Load test engine: simulates many virtual users using the library at once.
//
// Each virtual user loops: pick an action (browse, search, open a book...), send the
// request(s) to the backend, then "think" for a few seconds like a real person would.
// A browser can only keep a handful of connections open to one server, so requests
// wait in a queue; we measure both the time in the queue and the backend's own time.

import { API_URL } from '../api.js'

const WORDS = ['harry', 'love', 'war', 'night', 'king', 'girl', 'dark', 'game', 'moon', 'house', 'time', 'world', 'secret', 'city', 'star']
const pick = (a) => a[Math.floor(Math.random() * a.length)]
const rand = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1))
const sleep = (ms, signal) =>
  new Promise((resolve) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => (clearTimeout(t), resolve()), { once: true })
  })

// What a visitor does, and how often (weights add up to 100).
export const ACTIONS = [
  { id: 'browse', label: 'Browse popular books', weight: 30, run: () => [['GET', `/books?sort=popularity&limit=20&offset=${rand(0, 50) * 20}`]] },
  { id: 'search', label: 'Search for a book', weight: 22, run: () => [['GET', `/books?q=${pick(WORDS)}&limit=20`]] },
  { id: 'filter', label: 'Filter available, by rating', weight: 12, run: () => [['GET', '/books?available=true&sort=rating&limit=20']] },
  { id: 'book', label: 'Open one book', weight: 14, run: () => [['GET', `/books/${rand(1, 10000)}`]] },
  { id: 'members', label: 'Look at members', weight: 10, run: () => [['GET', '/members?limit=20']] },
  { id: 'loans', label: 'Check loans out', weight: 12, run: () => [['GET', `/loans?status=${pick(['active', 'overdue', 'returned'])}&limit=20`]] },
]
// Optional writes: lend a book, then return it right away, so the data ends where it started.
export const WRITE_ACTION = { id: 'lend', label: 'Lend and return a book', weight: 8 }

// Turn "/books/123?q=x" into "/books/{id}" so the per-endpoint table groups requests.
export function endpointOf(method, path) {
  const p = path.split('?')[0].replace(/\/\d+/g, '/{id}')
  return `${method} ${p}`
}

export class LoadTest {
  constructor({ users, durationSec, rampSec, thinkMs, maxConnections, writes, memberIds }) {
    Object.assign(this, { users, durationSec, rampSec, thinkMs, maxConnections, writes, memberIds })
    this.controller = new AbortController()
    this.state = new Uint8Array(users) // 0 not started, 1 thinking, 2 queued, 3 in flight, 4 error flash
    this.inFlight = 0
    this.queue = []
    this.started = 0
    this.finished = false
    this.active = 0
    // Rolling stats
    this.total = 0
    this.errors = 0
    this.conflicts = 0
    this.latencies = [] // backend time of recent requests
    this.waits = [] // queue time of recent requests
    this.perEndpoint = new Map()
    this.perAction = new Map()
    this.feed = [] // newest first, capped
    this.openLoans = new Set() // loans this test made and hasn't returned yet
    this.pendingLends = new Set() // lend requests still on their way
    this.timeline = [] // one point per second
    this.secCount = 0
    this.secErrors = 0
    this.secLat = []
  }

  get elapsed() {
    return this.started ? (performance.now() - this.started) / 1000 : 0
  }

  start(onDone) {
    this.started = performance.now()
    this.onDone = onDone
    this.ticker = setInterval(() => this.#tickSecond(), 1000)
    for (let i = 0; i < this.users; i++) this.#runUser(i)
    this.stopTimer = setTimeout(() => this.stop(), this.durationSec * 1000)
  }

  stop() {
    if (this.finished) return
    this.finished = true
    this.controller.abort()
    clearInterval(this.ticker)
    clearTimeout(this.stopTimer)
    this.#tickSecond()
    this.queue.forEach((q) => q.resolve(false))
    this.queue = []
    this.state.fill(0) // everyone has left
    this.#cleanUp()
    this.active = 0
    this.onDone?.()
  }

  // A test stopped mid-lend leaves books on loan: return them so the library ends as it started.
  async #cleanUp() {
    await Promise.all([...this.pendingLends]) // let lends already sent finish, so we know their ids
    const ids = [...this.openLoans]
    this.openLoans.clear()
    await Promise.all(ids.map((id) => fetch(`${API_URL}/loans/${id}/return`, { method: 'POST' }).catch(() => {})))
  }

  // Limit how many requests are open at once, like a browser does.
  #acquire() {
    if (this.inFlight < this.maxConnections) {
      this.inFlight++
      return Promise.resolve(true)
    }
    return new Promise((resolve) => this.queue.push({ resolve }))
  }
  #release() {
    const next = this.queue.shift()
    if (next) next.resolve(true)
    else this.inFlight--
  }

  async #runUser(i) {
    const signal = this.controller.signal
    // Ramp up: users join spread over rampSec, not all in the first millisecond.
    await sleep((i / this.users) * this.rampSec * 1000 + Math.random() * 300, signal)
    if (signal.aborted) return
    this.active++
    while (!signal.aborted) {
      const action = this.#chooseAction()
      const steps = action.id === 'lend' ? null : action.run()
      if (steps) {
        for (const [method, path] of steps) await this.#request(i, action, method, path)
      } else {
        await this.#lendAndReturn(i, action)
      }
      if (signal.aborted) break
      if (this.state[i] !== 4) this.state[i] = 1 // an error stays red while the user "thinks"
      await sleep(this.thinkMs * (0.5 + Math.random()), signal)
    }
    if (!this.finished) this.active--
  }

  #chooseAction() {
    const list = this.writes && this.memberIds.length ? [...ACTIONS, WRITE_ACTION] : ACTIONS
    let r = Math.random() * list.reduce((s, a) => s + a.weight, 0)
    for (const a of list) if ((r -= a.weight) < 0) return a
    return list[0]
  }

  async #lendAndReturn(i, action) {
    const res = await this.#request(i, action, 'GET', `/books?available=true&offset=${rand(0, 400)}&limit=1`)
    const book = res?.items?.[0]
    if (!book) return
    const lend = this.#request(i, action, 'POST', '/loans', { book_id: book.id, member_id: pick(this.memberIds), days: 7 }).then((loan) => {
      if (loan?.id) this.openLoans.add(loan.id)
      return loan
    })
    this.pendingLends.add(lend)
    const loan = await lend
    this.pendingLends.delete(lend)
    if (!loan?.id || this.finished) return
    const back = await this.#request(i, action, 'POST', `/loans/${loan.id}/return`)
    if (back) this.openLoans.delete(loan.id)
  }

  async #request(i, action, method, path, body) {
    this.state[i] = 2
    const queuedAt = performance.now()
    const ok = await this.#acquire()
    if (!ok || this.controller.signal.aborted) {
      if (ok) this.#release()
      return null
    }
    this.state[i] = 3
    const sentAt = performance.now()
    let status = 0
    let data = null
    try {
      const res = await fetch(`${API_URL}${path}`, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: method === 'GET' ? this.controller.signal : undefined,
      })
      status = res.status
      data = await res.json().catch(() => null)
    } catch (e) {
      if (e.name === 'AbortError') {
        this.#release()
        return null
      }
      status = 0
    }
    const ms = performance.now() - sentAt
    this.#release()
    this.#record(i, action, method, path, status, ms, sentAt - queuedAt)
    return status >= 200 && status < 300 ? data : null
  }

  #record(i, action, method, path, status, ms, waitMs) {
    const isConflict = status === 409
    const isError = !isConflict && (status === 0 || status >= 400)
    this.total++
    this.secCount++
    this.secLat.push(ms)
    if (isError) {
      this.errors++
      this.secErrors++
      this.state[i] = 4
    }
    if (isConflict) this.conflicts++
    push(this.latencies, ms, 4000)
    push(this.waits, waitMs, 4000)

    const key = endpointOf(method, path)
    const e = this.perEndpoint.get(key) ?? { key, count: 0, errors: 0, totalMs: 0, maxMs: 0 }
    e.count++
    e.totalMs += ms
    e.maxMs = Math.max(e.maxMs, ms)
    if (isError) e.errors++
    this.perEndpoint.set(key, e)
    this.perAction.set(action.id, (this.perAction.get(action.id) ?? 0) + 1)

    this.feed.unshift({ id: this.total, t: this.elapsed, user: i + 1, method, path, status, ms, action: action.label })
    if (this.feed.length > 60) this.feed.length = 60
  }

  #tickSecond() {
    const sorted = [...this.secLat].sort((a, b) => a - b)
    this.timeline.push({
      t: Math.round(this.elapsed),
      rps: this.secCount,
      p95: sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : 0,
      errors: this.secErrors,
      active: this.active,
    })
    if (this.timeline.length > 300) this.timeline.shift()
    this.secCount = 0
    this.secErrors = 0
    this.secLat = []
  }

  snapshot() {
    const lat = [...this.latencies].sort((a, b) => a - b)
    const wait = [...this.waits].sort((a, b) => a - b)
    const q = (arr, p) => (arr.length ? arr[Math.min(arr.length - 1, Math.floor(arr.length * p))] : 0)
    const counts = [0, 0, 0, 0, 0]
    for (const s of this.state) counts[s]++
    return {
      elapsed: this.elapsed,
      active: this.active,
      total: this.total,
      errors: this.errors,
      conflicts: this.conflicts,
      rps: this.finished ? Math.round(this.total / Math.max(1, this.elapsed)) : Math.round(this.timeline.slice(-3).reduce((a, p) => a + p.rps, 0) / Math.max(1, Math.min(3, this.timeline.length))),
      p50: q(lat, 0.5),
      p95: q(lat, 0.95),
      p99: q(lat, 0.99),
      waitP95: q(wait, 0.95),
      queued: this.queue.length,
      inFlight: this.inFlight,
      counts,
      timeline: [...this.timeline],
      endpoints: [...this.perEndpoint.values()].sort((a, b) => b.count - a.count),
      actions: new Map(this.perAction),
      feed: this.feed.slice(0, 40),
      finished: this.finished,
    }
  }
}

function push(arr, v, cap) {
  arr.push(v)
  if (arr.length > cap) arr.shift()
}
