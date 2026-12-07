import { useEffect, useState } from 'react'
import { api } from '../api.js'
import Pager from '../components/Pager.jsx'

const LIMIT = 20

// See every loan, filter by status, check books back in, and lend new ones.
export default function Loans() {
  const [status, setStatus] = useState('')
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const refresh = () => setReload((n) => n + 1)

  useEffect(() => {
    const params = new URLSearchParams({ limit: LIMIT, offset })
    if (status) params.set('status', status)
    let stale = false
    api(`/loans?${params}`)
      .then((data) => !stale && (setPage(data), setError('')))
      .catch((e) => !stale && setError(e.message))
    return () => {
      stale = true
    }
  }, [status, offset, reload])

  async function giveBack(loan) {
    try {
      await api(`/loans/${loan.id}/return`, { method: 'POST' })
      refresh()
    } catch (e) {
      alert(e.message)
    }
  }

  return (
    <section>
      <NewLoan onCreated={refresh} />

      <div className="toolbar">
        {[
          ['', 'All'],
          ['active', 'Out'],
          ['overdue', 'Overdue'],
          ['returned', 'Returned'],
        ].map(([value, label]) => (
          <button
            key={value}
            className={`btn ${status === value ? 'primary' : ''}`}
            onClick={() => (setStatus(value), setOffset(0))}
          >
            {label}
          </button>
        ))}
      </div>

      {!page && !error && <p className="muted">Loading…</p>}
      {error && <p className="error">Couldn't load loans: {error}</p>}
      {page && page.items.length === 0 && <p className="muted">No loans here.</p>}

      {page?.items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th></th>
              <th>Book</th>
              <th>Member</th>
              <th>Lent</th>
              <th>Due</th>
              <th>Status</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((l) => (
              <tr key={l.id}>
                <td>
                  {l.book.small_image_url && (
                    <img src={l.book.small_image_url} alt="" width="36" style={{ borderRadius: 3 }} />
                  )}
                </td>
                <td>
                  {l.book.title}
                  <div className="muted">{l.book.authors}</div>
                </td>
                <td>{l.member.name}</td>
                <td>{day(l.loaned_at)}</td>
                <td>{day(l.due_at)}</td>
                <td>
                  {l.returned_at ? (
                    <span className="badge ok">Returned {day(l.returned_at)}</span>
                  ) : l.overdue ? (
                    <span className="badge late">Overdue</span>
                  ) : (
                    <span className="badge out">Out</span>
                  )}
                </td>
                <td>
                  {!l.returned_at && (
                    <button className="btn" onClick={() => giveBack(l)}>
                      Return
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <Pager page={page} onOffset={setOffset} />
    </section>
  )
}

const day = (iso) => new Date(iso).toLocaleDateString()

function NewLoan({ onCreated }) {
  const [members, setMembers] = useState([])
  const [memberId, setMemberId] = useState('')
  const [bookQuery, setBookQuery] = useState('')
  const [books, setBooks] = useState([])
  const [bookId, setBookId] = useState('')
  const [days, setDays] = useState(14)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api('/members?limit=100')
      .then((data) => setMembers(data.items))
      .catch((e) => setError(e.message))
  }, [])

  // Only available books can be lent, so search among those.
  useEffect(() => {
    const t = setTimeout(() => {
      const params = new URLSearchParams({ available: 'true', sort: 'popularity', limit: 20 })
      if (bookQuery.trim()) params.set('q', bookQuery.trim())
      api(`/books?${params}`)
        .then((data) => {
          setBooks(data.items)
          setBookId(data.items[0] ? String(data.items[0].id) : '')
        })
        .catch((e) => setError(e.message))
    }, 300)
    return () => clearTimeout(t)
  }, [bookQuery])

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/loans', {
        method: 'POST',
        body: JSON.stringify({ book_id: Number(bookId), member_id: Number(memberId), days: Number(days) }),
      })
      setBookQuery('')
      onCreated()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel">
      <form onSubmit={submit}>
        <strong>Lend a book</strong>
        <input
          type="search"
          placeholder="Find an available book"
          value={bookQuery}
          onChange={(e) => setBookQuery(e.target.value)}
        />
        <select required value={bookId} onChange={(e) => setBookId(e.target.value)} style={{ maxWidth: 260 }}>
          {books.length === 0 && <option value="">No available books match</option>}
          {books.map((b) => (
            <option key={b.id} value={b.id}>
              {b.title}
            </option>
          ))}
        </select>
        <select required value={memberId} onChange={(e) => setMemberId(e.target.value)}>
          <option value="">Member…</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <input type="number" min="1" max="60" value={days} onChange={(e) => setDays(e.target.value)} style={{ width: 70 }} title="Days" />
        <button className="btn primary" disabled={busy || !bookId || !memberId}>
          {busy ? 'Lending…' : 'Lend'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  )
}
