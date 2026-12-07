// Previous / next buttons for the backend's paged lists:
// {"items": [...], "total": 123, "limit": 20, "offset": 0}
export default function Pager({ page, onOffset }) {
  if (!page || page.total <= page.limit) return null
  const { total, limit, offset } = page
  const last = Math.min(offset + limit, total)
  return (
    <div className="pager">
      <button disabled={offset === 0} onClick={() => onOffset(Math.max(0, offset - limit))}>
        ← Previous
      </button>
      <span>
        {offset + 1}–{last} of {total.toLocaleString()}
      </span>
      <button disabled={last >= total} onClick={() => onOffset(offset + limit)}>
        Next →
      </button>
    </div>
  )
}
