import type { DB } from '../types.ts'

/** Calls the LifeOS server. Throws an Error with a readable message; `status` is the HTTP status. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response
  try {
    r = await fetch(`/api/${path}`, { method, headers: { 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
  } catch {
    throw Object.assign(new Error('Cannot reach the LifeOS server. Check that it is running.'), { status: 0 })
  }
  // Without this header the answer came from the dev proxy (server down) or another app on the same port.
  if (!r.headers.has('x-lifeos')) throw Object.assign(new Error('The LifeOS server is not running, or another app is using its port. Start it with "npm start" and check its output.'), { status: 0 })
  const data = r.status === 204 ? undefined : await r.json().catch(() => undefined)
  if (!r.ok) throw Object.assign(new Error(typeof data?.error === 'string' ? data.error : `The LifeOS server answered ${r.status}.`), { status: r.status })
  return data as T
}

export const api = {
  /** the signed-in username, or null when signed out */
  me: () => call<{ username: string }>('GET', 'me').then(u => u.username, (e: Error & { status: number }) => {
    if (e.status === 401) return null
    throw e
  }),
  signIn: (mode: 'login' | 'signup', username: string, password: string) => call('POST', mode, { username, password }),
  signOut: () => call('POST', 'logout'),
  /** db is null for a new account */
  getData: () => call<{ rev: number; db: DB | null }>('GET', 'data'),
  /** saves only if `rev` is still the server's revision; returns the new one */
  putData: (rev: number, db: DB) => call<{ rev: number }>('PUT', 'data', { rev, db }).then(r => r.rev),
}
