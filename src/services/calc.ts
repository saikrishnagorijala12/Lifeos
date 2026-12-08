// Every number the app shows is derived here from raw entries. Nothing is stored pre-computed.
import type { Activity, CategoryKind, DB, Goal, Metric, Nutrients, Status } from '../types.ts'
import { addDays, fmtMin, monthEnd, monthStart, range, span, stamp, toMin, today, weekStart } from '../utils/date.ts'

type N = number | undefined
const nums = (xs: N[]) => xs.filter((x): x is number => x != null && !Number.isNaN(x))
/** undefined when nothing was recorded, so missing data never shows up as zero */
export const sum = (xs: N[]) => { const v = nums(xs); return v.length ? v.reduce((a, b) => a + b, 0) : undefined }
export const avg = (xs: N[]) => { const v = nums(xs); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : undefined }
export const byMoment = (a: { date: string; time?: string }, b: { date: string; time?: string }) =>
  (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? ''))

// ---------- activities ----------
export const plannedMin = (a: Activity) => span(a.plannedStart, a.plannedEnd)
export const actualMin = (a: Activity) =>
  span(a.actualStart, a.actualEnd) ?? a.durationMin ?? (a.status === 'completed' ? plannedMin(a) : undefined)

/** A pending item whose planned end has passed is shown as missed. */
export function effStatus(a: Activity, now = stamp()): Status {
  if (a.status !== 'pending' || !a.plannedStart) return a.status
  const end = a.plannedEnd ?? a.plannedStart
  const endDate = a.plannedEnd && toMin(a.plannedEnd) <= toMin(a.plannedStart) ? addDays(a.date, 1) : a.date
  return `${endDate}T${end}` < now ? 'missed' : 'pending'
}

export const kindOf = (db: DB) => {
  const m = new Map(db.categories.map(c => [c.id, c.kind]))
  return (a: Activity): CategoryKind => m.get(a.categoryId ?? '') ?? 'general'
}
const crosses = (a: Activity) => {
  const s = a.actualStart ?? a.plannedStart, e = a.actualEnd ?? a.plannedEnd
  return !!(s && e && toMin(e) < toMin(s))
}
/** Sleep that crosses midnight counts for the day you wake up; everything else for the day it starts. */
export const reportDate = (a: Activity, kind: CategoryKind) => (kind === 'sleep' && crosses(a) ? addDays(a.date, 1) : a.date)

export function interval(a: Activity): [number, number] | undefined {
  const [s, e] = a.plannedStart ? [a.plannedStart, a.plannedEnd] : [a.actualStart, a.actualEnd]
  const d = span(s, e)
  return s && d ? [toMin(s), toMin(s) + d] : undefined
}
// shortcut: only checks entries starting the same day, not ones spilling over from the night before.
export function overlaps(list: Activity[], a: Activity) {
  const r = interval(a)
  if (!r) return []
  return list.filter(o => {
    const q = o.id !== a.id && o.date === a.date && interval(o)
    return !!q && q[0] < r[1] && r[0] < q[1]
  })
}

// ---------- day and period summaries ----------
export function dayStats(db: DB, date: string, now = stamp()) {
  const kind = kindOf(db)
  const planned = db.activities.filter(a => a.date === date && a.plannedStart).map(a => effStatus(a, now))
  const count = (s: Status) => planned.filter(x => x === s).length
  const due = planned.length - count('pending')
  const timed = db.activities.filter(a => reportDate(a, kind(a)) === date)
  const mins = (f: (a: Activity) => boolean) => sum(timed.filter(f).map(actualMin))
  const foods = db.foods.filter(f => f.date === date)
  const food = (k: keyof Nutrients) => sum(foods.map(f => f[k]))
  const byCategory: Record<string, number> = {}
  for (const a of timed) {
    const m = actualMin(a)
    if (m) byCategory[a.categoryId ?? ''] = (byCategory[a.categoryId ?? ''] ?? 0) + m
  }
  return {
    date,
    planned: planned.length, completed: count('completed'), partial: count('partial'), pending: count('pending'),
    missed: count('missed'), skipped: count('skipped'),
    unplanned: db.activities.filter(a => a.date === date && !a.plannedStart).length,
    /** completed (partial = half) out of planned items that are already due */
    productivity: due ? Math.round(((count('completed') + count('partial') / 2) / due) * 100) : undefined,
    activeMin: mins(a => kind(a) !== 'sleep'),
    sleepMin: mins(a => kind(a) === 'sleep'),
    exerciseMin: mins(a => kind(a) === 'exercise'),
    unplannedMin: mins(a => !a.plannedStart && kind(a) !== 'sleep'),
    steps: sum(timed.map(a => a.steps)),
    calories: food('calories'), protein: food('protein'), carbs: food('carbs'), fat: food('fat'), fiber: food('fiber'),
    estimated: foods.some(f => f.estimated),
    waterMl: sum(db.water.filter(w => w.date === date).map(w => w.ml)),
    byCategory,
  }
}
export type DayStats = ReturnType<typeof dayStats>

export function periodStats(db: DB, from: string, to: string, now = stamp()) {
  const last = to < now.slice(0, 10) ? to : now.slice(0, 10) // future days have no data yet
  const days = from <= last ? range(from, last).map(d => dayStats(db, d, now)) : []
  const pick = (k: keyof DayStats) => days.map(d => d[k] as N)
  const acts = db.activities.filter(a => a.date >= from && a.date <= last)
  const weights = db.weights.filter(w => w.date >= from && w.date <= to).sort(byMoment)
  const freq = new Map<string, number>()
  for (const a of acts) if (a.status === 'completed') freq.set(a.name, (freq.get(a.name) ?? 0) + 1)
  const byCategory: Record<string, number> = {}
  for (const d of days) for (const [k, v] of Object.entries(d.byCategory)) byCategory[k] = (byCategory[k] ?? 0) + v
  return {
    from, to, days, byCategory,
    avgWater: avg(pick('waterMl')), avgCalories: avg(pick('calories')), avgProtein: avg(pick('protein')),
    avgSleep: avg(pick('sleepMin')), totalExercise: sum(pick('exerciseMin')), totalActive: sum(pick('activeMin')),
    exerciseDays: days.filter(d => (d.exerciseMin ?? 0) > 0).length,
    sleepDays: days.filter(d => d.sleepMin != null).length,
    unplannedMin: sum(pick('unplannedMin')), productivity: avg(pick('productivity')),
    weightStart: weights[0]?.kg, weightEnd: weights.at(-1)?.kg,
    weightChange: weights.length > 1 ? weights.at(-1)!.kg - weights[0].kg : undefined,
    topCompleted: [...freq].sort((a, b) => b[1] - a[1]).slice(0, 5),
    missed: acts.filter(a => effStatus(a, now) === 'missed'),
    goalRate: dailyGoalRate(db, days.map(d => d.date)),
  }
}
export type PeriodStats = ReturnType<typeof periodStats>

// ---------- weight ----------
const LB = 2.20462262
export const latestWeight = (db: DB, upTo = '9999') => db.weights.filter(w => w.date <= upTo).sort(byMoment).at(-1)
export const startWeight = (db: DB) => db.settings.startWeightKg ?? [...db.weights].sort(byMoment)[0]?.kg
export const toUnit = (db: DB, kg: number) => (db.settings.weightUnit === 'lb' ? kg * LB : kg)
export const fromUnit = (db: DB, v: number) => (db.settings.weightUnit === 'lb' ? v / LB : v)
export const fmtW = (db: DB, kg?: number, signed = false) =>
  kg == null ? '—' : `${signed && kg > 0 ? '+' : ''}${toUnit(db, kg).toFixed(1)} ${db.settings.weightUnit}`
/** change from the newest weigh-in back to the last one at least `days` earlier */
export function weightChange(db: DB, days: number) {
  const w = [...db.weights].sort(byMoment)
  const last = w.at(-1)
  const ref = last && w.filter(x => x.date <= addDays(last.date, -days)).at(-1)
  return last && ref ? last.kg - ref.kg : undefined
}

// ---------- metrics and goals ----------
export function metricValue(db: DB, m: Metric, from: string, to: string): N {
  const es = db.metricEntries.filter(e => e.metricId === m.id && e.date >= from && e.date <= to)
  if (!es.length) return undefined
  if (m.type === 'boolean') return new Set(es.filter(e => e.value === true).map(e => e.date)).size // days marked yes
  if (m.type === 'text') return es.length
  const v = es.map(e => Number(e.value))
  return m.type === 'number' ? avg(v) : sum(v) // readings are averaged; quantities and durations add up
}

export function periodOf(freq: 'daily' | 'weekly' | 'monthly', date = today()): [string, string] {
  if (freq === 'daily') return [date, date]
  if (freq === 'weekly') return [weekStart(date), addDays(weekStart(date), 6)]
  return [monthStart(date), monthEnd(date)]
}
export const goalPeriod = (g: Goal, date = today()): [string, string] =>
  g.frequency === 'long-term' ? [g.startDate, g.endDate ?? date] : periodOf(g.frequency, date)

export function sourceLabel(db: DB, source: string) {
  const [type, id] = source.split(':')
  if (type === 'category') return `Time on ${db.categories.find(c => c.id === id)?.name ?? 'deleted category'}`
  if (type === 'metric') return `Tracker: ${db.metrics.find(m => m.id === id)?.name ?? 'deleted tracker'}`
  if (type === 'drink') return `Drinks: ${id}`
  return ({ water: 'Water', calories: 'Calories', protein: 'Protein', weight: 'Body weight', exerciseDays: 'Days with exercise' } as Record<string, string>)[type] ?? source
}
export const fmtGoal = (db: DB, g: Goal, v?: number) =>
  v == null ? '—' : g.source === 'weight' ? fmtW(db, v) : `${+v.toFixed(1)} ${g.unit}`

export function goalValue(db: DB, g: Goal, from: string, to: string): N {
  const [type, id] = g.source.split(':')
  const inR = (d: string) => d >= from && d <= to
  const kind = kindOf(db)
  switch (type) {
    case 'water': return sum(db.water.filter(w => inR(w.date)).map(w => w.ml))
    case 'calories': case 'protein': return sum(db.foods.filter(f => inR(f.date)).map(f => f[type]))
    case 'weight': return latestWeight(db, to)?.kg
    case 'exerciseDays':
      return new Set(db.activities.filter(a => kind(a) === 'exercise' && (actualMin(a) ?? 0) > 0).map(a => a.date).filter(inR)).size
    case 'category': {
      const m = sum(db.activities.filter(a => a.categoryId === id && inR(reportDate(a, kind(a)))).map(actualMin))
      return m != null && g.unit === 'h' ? m / 60 : m
    }
    case 'metric': { const m = db.metrics.find(x => x.id === id); return m && metricValue(db, m, from, to) }
    // 0, not undefined: a day without the drink is the success a limit goal tracks, and it can't be logged
    case 'drink': return db.foods.filter(f => f.drink === id && inR(f.date)).length
  }
}

export const isMet = (g: Goal, v: N) => v != null && (g.direction === 'atMost' ? v <= g.target : v >= g.target)

/** Days in a row a daily goal was met, up to `date`. An unmet `date` doesn't break it: the day isn't over yet. */
export function goalStreak(db: DB, g: Goal, date = today()) {
  const met = (d: string) => isMet(g, goalValue(db, g, d, d))
  let n = 0
  for (let d = met(date) ? date : addDays(date, -1); d >= g.startDate && met(d); d = addDays(d, -1)) n++
  return n
}

export function goalProgress(db: DB, g: Goal, date = today()) {
  const [from, to] = goalPeriod(g, date)
  const value = goalValue(db, g, from, to)
  let pct = value == null ? 0 : (value / g.target) * 100
  if (g.source === 'weight') {
    const start = startWeight(db)
    pct = value == null || start == null || start === g.target ? 0 : ((start - value) / (start - g.target)) * 100
  }
  return { value, met: isMet(g, value), pct: Math.max(0, Math.min(100, pct)), from, to }
}

const activeOn = (g: Goal, d: string) => g.status === 'active' && d >= g.startDate && (!g.endDate || d <= g.endDate)
export const goalDays = (db: DB, g: Goal, days: string[]) =>
  days.filter(d => activeOn(g, d)).map(d => ({ date: d, met: isMet(g, goalValue(db, g, d, d)) }))
export function dailyGoalRate(db: DB, days: string[]) {
  const all = db.goals.filter(g => g.frequency === 'daily').flatMap(g => goalDays(db, g, days))
  return all.length ? Math.round((all.filter(x => x.met).length / all.length) * 100) : undefined
}
export const dailyTarget = (db: DB, source: string) =>
  db.goals.find(g => g.status === 'active' && g.frequency === 'daily' && g.source === source)

// ---------- insights: observations come only from recorded data; recommendations are kept separate ----------
export function insights(db: DB, cur: PeriodStats, prev: PeriodStats, label: 'week' | 'month') {
  const obs: string[] = [], rec: string[] = []
  const days = cur.days.map(d => d.date)
  for (const g of db.goals.filter(g => g.status === 'active' && g.frequency === 'daily')) {
    const r = goalDays(db, g, days)
    if (r.length) obs.push(`You met "${g.name}" on ${r.filter(x => x.met).length} of ${r.length} days.`)
  }
  const compare = (what: string, a: N, b: N, fmt: (v: number) => string) => {
    if (a != null && b != null && Math.round(a) !== Math.round(b))
      obs.push(`Your ${what} ${a > b ? 'increased' : 'decreased'} from ${fmt(b)} to ${fmt(a)} compared with last ${label}.`)
  }
  compare('average sleep', cur.avgSleep, prev.avgSleep, fmtMin)
  compare('average protein intake', cur.avgProtein, prev.avgProtein, v => `${Math.round(v)} g`)
  compare('average calories', cur.avgCalories, prev.avgCalories, v => `${Math.round(v)} kcal`)
  compare('total exercise time', cur.totalExercise, prev.totalExercise, fmtMin)
  compare('time on unplanned activities', cur.unplannedMin, prev.unplannedMin, fmtMin)

  const water = dailyTarget(db, 'water')?.target
  if (water && cur.avgWater != null) {
    const below = cur.avgWater < water
    obs.push(`Your average water intake this ${label} was ${Math.round(cur.avgWater)} ml, ${below ? 'below' : 'at or above'} your ${water} ml target.`)
    if (below) rec.push('Use the one-tap water buttons after each meal to close the gap to your water target.')
  }
  const sleepCat = db.categories.find(c => c.kind === 'sleep')
  const sleepGoal = sleepCat && dailyTarget(db, `category:${sleepCat.id}`)
  if (sleepGoal && cur.avgSleep != null && cur.avgSleep < sleepGoal.target * (sleepGoal.unit === 'h' ? 60 : 1) - 30)
    rec.push('Average sleep is more than 30 minutes under your target. A fixed bedtime block in the planner may help.')
  if (cur.weightChange != null) {
    obs.push(`Your weight changed by ${fmtW(db, cur.weightChange, true)} between your first and last weigh-in this ${label}.`)
    if (-cur.weightChange / (label === 'week' ? 1 : 4.3) > 1)
      rec.push('You lost more than 1 kg per week. A gradual pace (about 0.5–1 kg a week) is easier to sustain; consider talking to a health professional if this was not intended.')
  }
  const planned = sum(cur.days.map(d => d.planned)) ?? 0
  if (cur.missed.length) {
    obs.push(`${cur.missed.length} of ${planned} planned activities were missed.`)
    if (cur.missed.length > planned * 0.3) rec.push('Over 30% of planned activities were missed. Planning fewer or shorter blocks may make the plan more realistic.')
  }
  return { obs, rec }
}
