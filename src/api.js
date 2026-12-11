// Shared helper for calling the backend.
// The backend runs from its sister folder on http://127.0.0.1:8000 (see README.md).
// To point at another URL, create .env.local with VITE_API_URL=http://127.0.0.1:8001
export const API_URL = (import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:8000').replace(/\/$/, '')

// True when the site talks to the online backend rather than one on this computer.
export const IS_ONLINE = !/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(API_URL)

export async function api(path, options = {}) {
  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
    })
  } catch {
    throw new Error(`can't reach the backend at ${API_URL}. Is it running?`)
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    const detail = body?.detail
    const message = Array.isArray(detail)
      ? detail.map((d) => `${d.loc?.at(-1)}: ${d.msg}`).join(', ')
      : detail ?? `Request failed (${res.status})`
    throw new Error(message)
  }
  return body
}
