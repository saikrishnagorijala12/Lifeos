import type { Category, Coll, DB, Goal, Metric, Settings, Users } from '../types.ts'
import { today, uid } from '../utils/date.ts'

// No browser APIs in this file: the server imports it to validate saved data.

export const VERSION = 1
export const KEY = 'lifeos'
const DEFAULT_SETTINGS: Settings = { theme: 'system', weightUnit: 'kg' }

// Profiles saved in this browser before accounts existed. Only read to move their data into an account.
export const LOCAL_USERS = `${KEY}:users`
/** Missing or damaged list: fall back to the original profile. */
export function parseUsers(raw: string | null): Users {
  try {
    const u = JSON.parse(raw ?? '') as Users
    if (u.list.length && u.list.every(x => typeof x.id === 'string' && typeof x.name === 'string'))
      return { list: u.list, active: u.list.some(x => x.id === u.active) ? u.active : u.list[0].id }
  } catch { /* fall through */ }
  return { active: 'default', list: [{ id: 'default', name: 'Me' }] }
}
/** The original profile used the original key. */
export const userKey = (id: string) => (id === 'default' ? KEY : `${KEY}:${id}`)

/** Each entry upgrades data from version N to N+1. Add one whenever the stored shape changes. */
const migrations: Record<number, (d: any) => any> = {}

/** Fields every stored item must have; anything missing them is rejected on import. */
const REQUIRED: Record<Coll, string[]> = {
  categories: ['name', 'kind'], activities: ['date', 'name', 'status'], foods: ['date', 'name', 'meal'],
  foodItems: ['name'], water: ['date', 'ml'], weights: ['date', 'kg'], metrics: ['name', 'type'],
  metricEntries: ['metricId', 'date'], goals: ['name', 'source', 'target', 'frequency'],
}
const COLLECTIONS = Object.keys(REQUIRED) as Coll[]

export function freshDb(): DB {
  const c = (name: string, color: string, kind: Category['kind'] = 'general'): Category => ({ id: uid(), name, color, kind })
  const categories = [
    c('Work', '#2563eb'), c('Personal Development', '#7c3aed'), c('Learning', '#0891b2'), c('Reading', '#0d9488'),
    c('Exercise', '#16a34a', 'exercise'), c('Walking', '#65a30d', 'exercise'), c('Running', '#15803d', 'exercise'),
    c('Gym', '#059669', 'exercise'), c('Cycling', '#4d7c0f', 'exercise'), c('Strength Training', '#047857', 'exercise'),
    c('Cardio', '#22c55e', 'exercise'), c('Sleep', '#4f46e5', 'sleep'), c('Meals', '#ea580c'), c('Relaxation', '#db2777'),
    c('Household Work', '#a16207'), c('Travel', '#0284c7'), c('Entertainment', '#c026d3'), c('Social Activities', '#e11d48'),
    c('Personal Care', '#9333ea'), c('Other', '#64748b'),
  ]
  const id = (name: string) => categories.find(x => x.name === name)!.id
  const g = (name: string, category: string, source: string, target: number, unit: string, frequency: Goal['frequency'] = 'daily'): Goal =>
    ({ id: uid(), name, category, source, target, unit, frequency, direction: 'atLeast', startDate: today(), status: 'active' })
  const m = (name: string): Metric => ({ id: uid(), name, category: 'Body measurements', type: 'number', unit: 'cm', frequency: 'weekly', active: true })
  return {
    version: VERSION, settings: DEFAULT_SETTINGS, categories, activities: [], foods: [], foodItems: [], water: [], weights: [],
    // Example targets from the spec; all editable. Calories, protein and weight have no default on purpose.
    goals: [
      g('Drink water', 'Health', 'water', 3000, 'ml'), g('Walk', 'Fitness', `category:${id('Walking')}`, 45, 'min'),
      g('Sleep', 'Health', `category:${id('Sleep')}`, 8, 'h'), g('Exercise', 'Fitness', 'exerciseDays', 5, 'days', 'weekly'),
      g('Learn', 'Growth', `category:${id('Learning')}`, 1, 'h'), g('Read', 'Growth', `category:${id('Reading')}`, 30, 'min'),
    ],
    metrics: ['Waist', 'Chest', 'Neck', 'Arms', 'Thighs', 'Hips'].map(m), metricEntries: [],
  }
}

/** Validates any stored or imported object and upgrades it to the current version. Throws with a readable reason. */
export function migrate(input: unknown): DB {
  let d = input as any
  if (!d || typeof d !== 'object' || typeof d.version !== 'number') throw new Error('This is not a LifeOS data file.')
  if (d.version > VERSION) throw new Error(`The data is from a newer app version (v${d.version}).`)
  while (d.version < VERSION) d = { ...migrations[d.version](d) }
  for (const k of COLLECTIONS) {
    d[k] ??= []
    if (!Array.isArray(d[k])) throw new Error(`"${k}" must be a list.`)
    const bad = d[k].findIndex((x: any) => !x || typeof x.id !== 'string' || REQUIRED[k].some(f => x[f] == null))
    if (bad >= 0) throw new Error(`Item ${bad + 1} in "${k}" needs all of: ${['id', ...REQUIRED[k]].join(', ')}.`)
  }
  d.settings = { ...DEFAULT_SETTINGS, ...d.settings }
  return d as DB
}

export const countEntries = (db: DB) => COLLECTIONS.reduce((n, k) => n + db[k].length, 0)
