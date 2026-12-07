import { useEffect, useState } from 'react'
import { api } from '../api.js'
import Pager from '../components/Pager.jsx'

const LIMIT = 20

// List, search, add, edit and remove library members.
export default function Members() {
  const [q, setQ] = useState('')
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [page, setPage] = useState(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState(null)
  const refresh = () => setReload((n) => n + 1)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q.trim())
      setOffset(0)
    }, 300)
    return () => clearTimeout(t)
  }, [q])

  useEffect(() => {
    const params = new URLSearchParams({ limit: LIMIT, offset })
    if (search) params.set('q', search)
    let stale = false
    api(`/members?${params}`)
      .then((data) => !stale && (setPage(data), setError('')))
      .catch((e) => !stale && setError(e.message))
    return () => {
      stale = true
    }
  }, [search, offset, reload])

  async function remove(m) {
    if (!confirm(`Remove ${m.name} and their loan history?`)) return
    try {
      await api(`/members/${m.id}`, { method: 'DELETE' })
      refresh()
    } catch (e) {
      alert(e.message)
    }
  }

  return (
    <section>
      <AddMember onAdded={refresh} />

      <div className="toolbar">
        <input
          type="search"
          placeholder="Search by name or email"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      {!page && !error && <p className="muted">Loading…</p>}
      {error && <p className="error">Couldn't load members: {error}</p>}
      {page && page.items.length === 0 && <p className="muted">No members found.</p>}

      {page?.items.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Email</th>
              <th>Joined</th>
              <th>Books out</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {page.items.map((m) =>
              editing === m.id ? (
                <EditRow
                  key={m.id}
                  member={m}
                  onCancel={() => setEditing(null)}
                  onSaved={() => (setEditing(null), refresh())}
                />
              ) : (
                <tr key={m.id}>
                  <td>{m.name}</td>
                  <td>{m.email}</td>
                  <td>{new Date(m.created_at).toLocaleDateString()}</td>
                  <td>{m.active_loans}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn" onClick={() => setEditing(m.id)}>
                      Edit
                    </button>{' '}
                    <button
                      className="btn danger"
                      disabled={m.active_loans > 0}
                      title={m.active_loans > 0 ? 'They still have a book out' : ''}
                      onClick={() => remove(m)}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              ),
            )}
          </tbody>
        </table>
      )}

      <Pager page={page} onOffset={setOffset} />
    </section>
  )
}

function AddMember({ onAdded }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await api('/members', { method: 'POST', body: JSON.stringify({ name, email }) })
      setName('')
      setEmail('')
      onAdded()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="panel">
      <form onSubmit={submit}>
        <strong>Add a member</strong>
        <input required placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
        <input required type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <button className="btn primary" disabled={busy}>
          {busy ? 'Adding…' : 'Add'}
        </button>
      </form>
      {error && <p className="error">{error}</p>}
    </div>
  )
}

function EditRow({ member, onCancel, onSaved }) {
  const [name, setName] = useState(member.name)
  const [email, setEmail] = useState(member.email)
  const [error, setError] = useState('')

  async function save() {
    const changes = {}
    if (name !== member.name) changes.name = name
    if (email !== member.email) changes.email = email
    if (Object.keys(changes).length === 0) return onCancel()
    try {
      await api(`/members/${member.id}`, { method: 'PATCH', body: JSON.stringify(changes) })
      onSaved()
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <tr>
      <td>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </td>
      <td>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        {error && <div className="error">{error}</div>}
      </td>
      <td>{new Date(member.created_at).toLocaleDateString()}</td>
      <td>{member.active_loans}</td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <button className="btn primary" onClick={save}>
          Save
        </button>{' '}
        <button className="btn" onClick={onCancel}>
          Cancel
        </button>
      </td>
    </tr>
  )
}
