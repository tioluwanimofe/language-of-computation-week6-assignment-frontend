import { useEffect, useState } from 'react'
import { api } from '../api.js'
import Pager from '../components/Pager.jsx'
import './Books.css'

const LIMIT = 20

// Browse the 10,000 books: search, filter by availability, sort, and lend one to a member.
export default function Books() {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [available, setAvailable] = useState('')
  const [sort, setSort] = useState('popularity')
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState(null)
  const [error, setError] = useState('')
  const [lending, setLending] = useState(null)
  const [reload, setReload] = useState(0)

  // Wait until typing pauses before searching.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim())
      setOffset(0)
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const params = new URLSearchParams({ sort, limit: LIMIT, offset })
    if (search) params.set('q', search)
    if (available) params.set('available', available)
    let stale = false
    api(`/books?${params}`)
      .then((data) => !stale && (setPage(data), setError('')))
      .catch((e) => !stale && setError(e.message))
    return () => {
      stale = true
    }
  }, [search, available, sort, offset, reload])

  return (
    <section>
      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by title or author"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={available} onChange={(e) => (setAvailable(e.target.value), setOffset(0))}>
          <option value="">All books</option>
          <option value="true">Available</option>
          <option value="false">On loan</option>
        </select>
        <select value={sort} onChange={(e) => (setSort(e.target.value), setOffset(0))}>
          <option value="popularity">Most popular</option>
          <option value="rating">Highest rated</option>
          <option value="title">Title A–Z</option>
          <option value="year">Newest</option>
          <option value="id">Book number</option>
        </select>
      </div>

      {!page && !error && <p className="muted">Loading…</p>}
      {error && <p className="error">Couldn't load books: {error}</p>}
      {page && page.items.length === 0 && <p className="muted">No books match.</p>}

      <div className="book-grid">
        {page?.items.map((b) => (
          <article key={b.id} className="book-card">
            {b.image_url && !b.image_url.includes('nophoto') ? (
              <img src={b.image_url} alt="" loading="lazy" />
            ) : (
              <div className="no-cover">{b.title.slice(0, 1)}</div>
            )}
            <div className="book-info">
              <h3 title={b.title}>{b.title}</h3>
              <p className="muted">{b.authors}</p>
              <p className="muted small">
                {b.average_rating != null && <>★ {b.average_rating.toFixed(2)} </>}
                {b.original_publication_year != null && <>· {b.original_publication_year}</>}
              </p>
              <div className="book-actions">
                {b.available ? (
                  <span className="badge ok">Available</span>
                ) : (
                  <span className="badge out">On loan</span>
                )}
                {b.available && (
                  <button className="btn" onClick={() => setLending(b)}>
                    Lend
                  </button>
                )}
              </div>
            </div>
          </article>
        ))}
      </div>

      <Pager page={page} onOffset={setOffset} />

      {lending && (
        <LendDialog
          book={lending}
          onClose={() => setLending(null)}
          onDone={() => {
            setLending(null)
            setReload((n) => n + 1)
          }}
        />
      )}
    </section>
  )
}

function LendDialog({ book, onClose, onDone }) {
  const [members, setMembers] = useState([])
  const [memberId, setMemberId] = useState('')
  const [days, setDays] = useState(14)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('/members?limit=100')
      .then((data) => setMembers(data.items))
      .catch((e) => setError(e.message))
  }, [])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/loans', {
        method: 'POST',
        body: JSON.stringify({ book_id: book.id, member_id: Number(memberId), days: Number(days) }),
      })
      onDone()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <form className="dialog" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h2>Lend “{book.title}”</h2>
        <label>
          Member
          <select required value={memberId} onChange={(e) => setMemberId(e.target.value)}>
            <option value="">Choose a member…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} ({m.email})
              </option>
            ))}
          </select>
        </label>
        <label>
          Days
          <input type="number" min="1" max="60" value={days} onChange={(e) => setDays(e.target.value)} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="book-actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy || !memberId}>
            {busy ? 'Lending…' : 'Lend book'}
          </button>
        </div>
      </form>
    </div>
  )
}
