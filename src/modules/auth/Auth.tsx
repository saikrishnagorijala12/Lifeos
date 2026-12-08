import { useEffect, useState, type FormEvent } from 'react'
import App from '../../App.tsx'
import { Field } from '../../components/ui.tsx'
import { api } from '../../services/api.ts'
import { freshDb, LOCAL_USERS, migrate, parseUsers, userKey } from '../../services/storage.ts'
import { StoreProvider, type Session } from '../../store.tsx'

/** Data saved in this browser before accounts existed. Offered to an account that has no data yet. */
function fromBrowser() {
  for (const u of parseUsers(localStorage.getItem(LOCAL_USERS)).list) {
    const key = userKey(u.id), raw = localStorage.getItem(key)
    if (!raw || !confirm(`This browser has LifeOS data saved for "${u.name}" from before sign-in existed.\n\nMove it into your account? It is then removed from this browser.`)) continue
    try { return { key, db: migrate(JSON.parse(raw)) } } catch { /* unreadable: leave it in the browser */ }
  }
}

async function start(): Promise<Session | null> {
  const user = await api.me()
  if (!user) return null
  const { rev, db } = await api.getData()
  // A failed migrate throws here, so the app never opens with empty data that would overwrite the saved copy.
  if (db) return { user, rev, db: migrate(db) }
  const local = fromBrowser()
  if (!local) return { user, rev, db: freshDb() }
  const next = await api.putData(rev, local.db)
  localStorage.removeItem(local.key) // only once the server has it
  return { user, rev: next, db: local.db }
}
const boot = start()

export default function Auth() {
  const [session, setSession] = useState<Session | null>() // undefined while checking
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => { boot.then(setSession, (e: Error) => { setSession(null); setError(e.message) }) }, [])

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await api.signIn(mode, String(f.get('username')), String(f.get('password')))
      setSession(await start())
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(false)
  }

  if (session) return <StoreProvider session={session}><App /></StoreProvider>
  if (session === undefined) return null
  const signup = mode === 'signup'
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-3">
        <div className="text-lg font-bold">Life<span className="text-indigo-500">OS</span></div>
        <h1 className="text-xl font-semibold">{signup ? 'Create an account' : 'Sign in'}</h1>
        <Field label="Username">
          <input name="username" required minLength={3} maxLength={32} pattern="[A-Za-z0-9._\-]+" autoComplete="username" autoFocus />
        </Field>
        <Field label="Password">
          <input name="password" type="password" required minLength={signup ? 8 : 1} maxLength={200} autoComplete={signup ? 'new-password' : 'current-password'} />
        </Field>
        {signup && <p className="muted">At least 8 characters. There is no password reset, so keep it somewhere safe.</p>}
        {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}
        <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Please wait…' : signup ? 'Create account' : 'Sign in'}</button>
        <button type="button" className="btn w-full" onClick={() => { setMode(signup ? 'login' : 'signup'); setError('') }}>
          {signup ? 'I already have an account' : 'Create an account'}
        </button>
      </form>
    </main>
  )
}
