import { createContext, useContext, useEffect, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react'
import { api } from './services/api.ts'
import type { Activity, Category, Coll, DB, FoodEntry, FoodItem, Goal, Metric, MetricEntry, Settings, WaterEntry, WeightEntry } from './types.ts'

/** A signed-in account and its data as loaded from the server. */
export interface Session { user: string; db: DB; rev: number }

/** Any page can open any entry form; FormHost renders it in one shared dialog. */
export type FormReq =
  | { kind: 'activity'; init: Partial<Activity> }
  | { kind: 'food'; init: Partial<FoodEntry> }
  | { kind: 'foodItem'; init: Partial<FoodItem> }
  | { kind: 'water'; init: Partial<WaterEntry> }
  | { kind: 'weight'; init: Partial<WeightEntry> }
  | { kind: 'weightTargets'; init: object }
  | { kind: 'metric'; init: Partial<Metric> }
  | { kind: 'metricEntry'; init: Partial<MetricEntry> }
  | { kind: 'goal'; init: Partial<Goal> }
  | { kind: 'category'; init: Partial<Category> }

type Item<K extends Coll> = DB[K][number]
interface Store {
  db: DB
  setDb: Dispatch<SetStateAction<DB>>
  put: <K extends Coll>(k: K, item: Item<K>) => void
  /** asks for confirmation; returns true when deleted */
  del: (k: Coll, id: string, what?: string) => boolean
  setSettings: (p: Partial<Settings>) => void
  form: FormReq | null
  open: (r: FormReq | null) => void
  error?: string
  setError: (e?: string) => void
  user: string
}

const Ctx = createContext<Store>(null!)
export const useStore = () => useContext(Ctx)

export function StoreProvider({ session, children }: { session: Session; children: ReactNode }) {
  const [db, setDb] = useState(session.db)
  const [error, setError] = useState<string>()
  const [form, open] = useState<FormReq | null>(null)
  const saving = useRef({ rev: session.rev, queue: Promise.resolve(), failed: false })

  useEffect(() => {
    if (db === session.db) return
    const s = saving.current
    // One save at a time: each needs the revision the previous one returned. Each sends the whole db, so a later success also saves earlier failed changes.
    s.queue = s.queue.then(async () => {
      try {
        s.rev = await api.putData(s.rev, db)
        if (s.failed) { s.failed = false; setError(undefined) }
      } catch (e) {
        s.failed = true
        setError(`Your latest changes are NOT saved. ${(e as Error).message} To keep them, export a backup from Settings first.`)
      }
    })
  }, [db, session.db])

  // Warn before closing the tab while changes are unsaved.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (saving.current.failed) e.preventDefault() }
    addEventListener('beforeunload', warn)
    return () => removeEventListener('beforeunload', warn)
  }, [])

  const put = <K extends Coll>(k: K, item: Item<K>) =>
    setDb(d => {
      const list = d[k] as Item<K>[]
      return { ...d, [k]: list.some(x => x.id === item.id) ? list.map(x => (x.id === item.id ? item : x)) : [...list, item] }
    })
  const del = (k: Coll, id: string, what = 'this entry') => {
    if (!confirm(`Delete ${what}? This cannot be undone.`)) return false
    setDb(d => ({ ...d, [k]: (d[k] as { id: string }[]).filter(x => x.id !== id) }))
    return true
  }
  const setSettings = (p: Partial<Settings>) => setDb(d => ({ ...d, settings: { ...d.settings, ...p } }))

  return <Ctx.Provider value={{ db, setDb, put, del, setSettings, form, open, error, setError, user: session.user }}>{children}</Ctx.Provider>
}
