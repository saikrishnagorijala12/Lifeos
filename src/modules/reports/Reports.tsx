import { ChevronLeft, ChevronRight, Eye, Lightbulb } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Bar, BarChart, Cell, Line, LineChart, Pie, PieChart, Tooltip, XAxis, YAxis } from 'recharts'
import { axis, Card, cap, ChartBox, DateNav, Empty, Stat, StatusBadge, tip } from '../../components/ui.tsx'
import { actualMin, byMoment, dayStats, effStatus, fmtW, insights, metricValue, periodStats, plannedMin, toUnit, type DayStats, type PeriodStats } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { DB } from '../../types.ts'
import { addDays, addMonths, fmtDate, fmtMin, monthEnd, monthStart, today, toMin, weekStart } from '../../utils/date.ts'
import Assistant from '../assistant/Assistant.tsx'
import { GoalBar } from '../goals/GoalBar.tsx'

const TABS = ['daily', 'weekly', 'monthly', 'ask'] as const

export default function Reports() {
  const [tab, setTab] = useState<(typeof TABS)[number]>('daily')
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Reports & Insights</h1>
      <div role="tablist" className="flex flex-wrap gap-1">
        {TABS.map(t => (
          <button key={t} role="tab" aria-selected={tab === t} className={`btn ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>
            {t === 'ask' ? 'Ask a question' : cap(t)}
          </button>
        ))}
      </div>
      {tab === 'daily' && <DailyReport />}
      {tab === 'weekly' && <PeriodReport kind="week" />}
      {tab === 'monthly' && <PeriodReport kind="month" />}
      {tab === 'ask' && <Assistant />}
    </div>
  )
}

function categorySlices(db: DB, byCategory: Record<string, number>) {
  const cats = new Map(db.categories.map(c => [c.id, c]))
  return Object.entries(byCategory).map(([id, min]) => ({ name: cats.get(id)?.name ?? 'No category', value: Math.round(min), color: cats.get(id)?.color ?? '#94a3b8' }))
    .sort((a, b) => b.value - a.value)
}

function DailyReport() {
  const { db } = useStore()
  const [date, setDate] = useState(today())
  const s = dayStats(db, date)
  const acts = db.activities.filter(a => a.date === date).sort((a, b) => (a.plannedStart ?? a.actualStart ?? '').localeCompare(b.plannedStart ?? b.actualStart ?? ''))
  const foods = db.foods.filter(f => f.date === date).sort(byMoment)
  const slices = categorySlices(db, s.byCategory)
  const goals = db.goals.filter(g => g.status === 'active' && g.frequency === 'daily')

  return (
    <div className="space-y-4">
      <DateNav value={date} onChange={setDate} />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        <Stat label="Completed / planned" value={`${s.completed} / ${s.planned}`} sub={s.productivity != null ? `${s.productivity}% productivity` : undefined} />
        <Stat label="Missed" value={s.missed} /><Stat label="Active time" value={fmtMin(s.activeMin)} />
        <Stat label="Sleep" value={fmtMin(s.sleepMin)} /><Stat label="Exercise" value={fmtMin(s.exerciseMin)} />
        <Stat label="Calories" value={s.calories != null ? `${Math.round(s.calories)} kcal` : '—'} sub={s.estimated ? 'includes estimates' : undefined} />
        <Stat label="Protein" value={s.protein != null ? `${Math.round(s.protein)} g` : '—'} />
        <Stat label="Water" value={s.waterMl != null ? `${s.waterMl} ml` : '—'} />
        <Stat label="Steps" value={s.steps?.toLocaleString() ?? '—'} />
        <Stat label="Unplanned time" value={fmtMin(s.unplannedMin)} />
      </div>

      <Card title="Planned vs actual">
        {acts.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th>Planned time</th><th>Planned</th><th>Actual</th><th>Actual time</th><th>Plan / actual</th><th>Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {acts.map(a => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap tabular-nums">{a.plannedStart ? `${a.plannedStart}–${a.plannedEnd ?? ''}` : '—'}</td>
                    <td>{a.plannedStart ? a.name : <span className="text-slate-400">unplanned</span>}</td>
                    <td>{a.status === 'completed' || a.status === 'partial' || a.actualStart ? (a.actualName ?? a.name) : '—'}</td>
                    <td className="whitespace-nowrap tabular-nums">{a.actualStart ? `${a.actualStart}–${a.actualEnd ?? ''}` : '—'}</td>
                    <td className="whitespace-nowrap tabular-nums">{fmtMin(plannedMin(a))} / {fmtMin(actualMin(a))}</td>
                    <td><StatusBadge status={effStatus(a)} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No activities on this day.</Empty>}
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Time distribution">
          {slices.length ? (
            <div className="flex flex-wrap items-center gap-4">
              <div className="w-48"><ChartBox height={180}>
                <PieChart><Pie data={slices} dataKey="value" nameKey="name" innerRadius={45} outerRadius={80}>{slices.map(x => <Cell key={x.name} fill={x.color} />)}</Pie><Tooltip {...tip} /></PieChart>
              </ChartBox></div>
              <ul className="space-y-1 text-sm">
                {slices.map(x => <li key={x.name} className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} />{x.name}<span className="text-slate-500">{fmtMin(x.value)}</span></li>)}
              </ul>
            </div>
          ) : <Empty>No recorded time on this day.</Empty>}
        </Card>
        <Card title="Food & drinks">
          {foods.length ? (
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {foods.map(f => (
                <li key={f.id} className="flex justify-between gap-2 py-1">
                  <span>{f.time} {f.name} <span className="text-slate-500">· {cap(f.meal)}</span></span>
                  <span className="tabular-nums">{f.estimated && '~'}{f.calories ?? '—'} kcal · {f.protein ?? '—'} g</span>
                </li>
              ))}
            </ul>
          ) : <Empty>Nothing logged.</Empty>}
        </Card>
      </div>

      {goals.length > 0 && <Card title="Daily goals"><div className="grid gap-3 sm:grid-cols-2">{goals.map(g => <GoalBar key={g.id} g={g} date={date} />)}</div></Card>}
    </div>
  )
}

const TRENDS: [keyof DayStats, string, (v: number) => string][] = [
  ['waterMl', 'Water (ml)', v => `${Math.round(v)} ml`], ['calories', 'Calories', v => `${Math.round(v)} kcal`],
  ['protein', 'Protein (g)', v => `${Math.round(v)} g`], ['sleepMin', 'Sleep', fmtMin], ['exerciseMin', 'Exercise', fmtMin],
  ['activeMin', 'Active time', fmtMin], ['productivity', 'Productivity (%)', v => `${Math.round(v)}%`],
]

function PeriodReport({ kind }: { kind: 'week' | 'month' }) {
  const { db } = useStore()
  const [anchor, setAnchor] = useState(today())
  const [trend, setTrend] = useState(0)
  const bounds = (d: string) => (kind === 'week' ? [weekStart(d), addDays(weekStart(d), 6)] : [monthStart(d), monthEnd(d)]) as [string, string]
  const [from, to] = bounds(anchor)
  const prevAnchor = kind === 'week' ? addDays(from, -7) : addMonths(from, -1)
  const cur = useMemo(() => periodStats(db, from, to), [db, from, to])
  const prev = useMemo(() => periodStats(db, ...bounds(prevAnchor)), [db, prevAnchor])
  const { obs, rec } = insights(db, cur, prev, kind)
  const step = (n: number) => setAnchor(kind === 'week' ? addDays(from, 7 * n) : addMonths(from, n))
  const label = kind === 'week' ? `${fmtDate(from, { day: 'numeric', month: 'short' })} – ${fmtDate(to, { day: 'numeric', month: 'short', year: 'numeric' })}` : fmtDate(from, { month: 'long', year: 'numeric' })
  const [key, trendLabel, trendFmt] = TRENDS[trend]
  const slices = categorySlices(db, cur.byCategory).slice(0, 10)
  const weights = db.weights.filter(w => w.date >= from && w.date <= to).sort(byMoment)
  const periodGoals = db.goals.filter(g => g.status === 'active' && g.frequency === (kind === 'week' ? 'weekly' : 'monthly'))
  const metrics = db.metrics.filter(m => m.active && m.type !== 'text')

  const rows: [string, PeriodStats[keyof PeriodStats], PeriodStats[keyof PeriodStats], (v: number) => string][] = [
    ['Average water / day', cur.avgWater, prev.avgWater, v => `${Math.round(v)} ml`],
    ['Average calories / day', cur.avgCalories, prev.avgCalories, v => `${Math.round(v)} kcal`],
    ['Average protein / day', cur.avgProtein, prev.avgProtein, v => `${Math.round(v)} g`],
    ['Average sleep / night', cur.avgSleep, prev.avgSleep, fmtMin],
    ['Nights with sleep logged', cur.sleepDays, prev.sleepDays, v => `${v}`],
    ['Total exercise', cur.totalExercise, prev.totalExercise, fmtMin],
    ['Days with exercise', cur.exerciseDays, prev.exerciseDays, v => `${v}`],
    ['Total active time', cur.totalActive, prev.totalActive, fmtMin],
    ['Unplanned time', cur.unplannedMin, prev.unplannedMin, fmtMin],
    ['Average productivity', cur.productivity, prev.productivity, v => `${Math.round(v)}%`],
    ['Daily goals met', cur.goalRate, prev.goalRate, v => `${v}%`],
    ['Weight change', cur.weightChange, prev.weightChange, v => fmtW(db, v, true)],
  ]
  const fmt = (f: (v: number) => string, v: unknown) => (typeof v === 'number' ? f(v) : '—')
  const delta = (f: (v: number) => string, a: unknown, b: unknown) =>
    typeof a === 'number' && typeof b === 'number' && Math.round((a - b) * 10) ? `${a > b ? '+' : '−'}${f(Math.abs(a - b)).replace(/^\+/, '')}` : ''

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button className="btn-icon" aria-label={`Previous ${kind}`} onClick={() => step(-1)}><ChevronLeft size={18} /></button>
        <span className="min-w-48 text-center font-medium">{label}</span>
        <button className="btn-icon" aria-label={`Next ${kind}`} onClick={() => step(1)}><ChevronRight size={18} /></button>
        {anchor !== today() && <button className="btn" onClick={() => setAnchor(today())}>This {kind}</button>}
      </div>
      {!cur.days.length && <Empty>This {kind} has not started yet.</Empty>}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Insights`} icon={Eye}>
          <h3 className="mb-1 text-sm font-semibold">Observations <span className="font-normal text-slate-500">(from your records)</span></h3>
          {obs.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{obs.map(o => <li key={o}>{o}</li>)}</ul> : <p className="muted">Not enough data yet.</p>}
          <h3 className="mb-1 mt-4 flex items-center gap-1 text-sm font-semibold"><Lightbulb size={14} className="text-amber-500" />Suggestions <span className="font-normal text-slate-500">(general, not medical advice)</span></h3>
          {rec.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{rec.map(r => <li key={r}>{r}</li>)}</ul> : <p className="muted">None right now.</p>}
        </Card>
        <Card title={`Compared with previous ${kind}`}>
          <table className="w-full text-sm">
            <thead><tr><th></th><th className="text-right">This {kind}</th><th className="text-right">Previous</th><th className="text-right">Change</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map(([name, a, b, f]) => (
                <tr key={name}><td>{name}</td><td className="text-right tabular-nums">{fmt(f, a)}</td><td className="text-right tabular-nums text-slate-500">{fmt(f, b)}</td><td className="text-right tabular-nums">{delta(f, a, b)}</td></tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-slate-500">Averages use only days with entries ({cur.days.length} days so far). "—" means nothing was recorded.</p>
        </Card>
      </div>

      <Card title="Daily trend" action={
        <select aria-label="Trend to show" value={trend} onChange={e => setTrend(+e.target.value)} className="w-auto">{TRENDS.map(([, l], i) => <option key={l} value={i}>{l}</option>)}</select>
      }>
        <ChartBox>
          <BarChart data={cur.days.map(d => ({ day: fmtDate(d.date, kind === 'week' ? { weekday: 'short' } : { day: 'numeric' }), value: d[key] }))}>
            <XAxis dataKey="day" {...axis} /><YAxis {...axis} width={45} />
            <Tooltip {...tip} cursor={{ fillOpacity: 0.1 }} formatter={v => (typeof v === 'number' ? trendFmt(v) : '—')} />
            <Bar dataKey="value" name={trendLabel} fill="#6366f1" radius={4} maxBarSize={48} />
          </BarChart>
        </ChartBox>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Time by category">
          {slices.length ? (
            <ChartBox height={Math.max(160, slices.length * 28)}>
              <BarChart data={slices.map(s => ({ ...s, hours: Math.round((s.value / 60) * 10) / 10 }))} layout="vertical" margin={{ left: 30 }}>
                <XAxis type="number" {...axis} unit="h" /><YAxis type="category" dataKey="name" {...axis} width={120} />
                <Tooltip {...tip} cursor={{ fillOpacity: 0.1 }} /><Bar dataKey="hours" radius={4} maxBarSize={28}>{slices.map(s => <Cell key={s.name} fill={s.color} />)}</Bar>
              </BarChart>
            </ChartBox>
          ) : <Empty>No recorded time.</Empty>}
        </Card>
        <Card title="Weight">
          {weights.length > 1 ? (
            <ChartBox>
              <LineChart data={weights.map(w => ({ day: fmtDate(w.date, { day: 'numeric', month: 'short' }), weight: Math.round(toUnit(db, w.kg) * 10) / 10 }))}>
                <XAxis dataKey="day" {...axis} /><YAxis {...axis} width={45} domain={['auto', 'auto']} />
                <Tooltip {...tip} /><Line dataKey="weight" name={`Weight (${db.settings.weightUnit})`} stroke="#6366f1" strokeWidth={2} />
              </LineChart>
            </ChartBox>
          ) : <Empty>Two or more weigh-ins are needed for a trend.</Empty>}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Most completed">
          {cur.topCompleted.length ? <ol className="list-decimal space-y-1 pl-5 text-sm">{cur.topCompleted.map(([n, c]) => <li key={n}>{n} <span className="text-slate-500">×{c}</span></li>)}</ol> : <p className="muted">None yet.</p>}
        </Card>
        <Card title={`Missed (${cur.missed.length})`}>
          {cur.missed.length ? (
            <ul className="max-h-56 space-y-1 overflow-y-auto text-sm">
              {[...cur.missed].sort((a, b) => a.date.localeCompare(b.date) || toMin(a.plannedStart ?? '00:00') - toMin(b.plannedStart ?? '00:00'))
                .map(a => <li key={a.id}>{fmtDate(a.date)} {a.plannedStart} · {a.name}</li>)}
            </ul>
          ) : <p className="muted">Nothing missed.</p>}
        </Card>
        <Card title={`${kind === 'week' ? 'Weekly' : 'Monthly'} goals`}>
          {periodGoals.length ? <div className="space-y-3">{periodGoals.map(g => <GoalBar key={g.id} g={g} date={from} />)}</div> : <p className="muted">No {kind === 'week' ? 'weekly' : 'monthly'} goals.</p>}
        </Card>
      </div>

      {metrics.length > 0 && (
        <Card title="Custom trackers">
          <table className="w-full text-sm">
            <thead><tr><th>Tracker</th><th className="text-right">This {kind}</th><th className="text-right">Previous</th></tr></thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {metrics.map(m => {
                const show = (v?: number) => (v == null ? '—' : m.type === 'boolean' ? `${v} days yes` : `${Math.round(v * 10) / 10}${m.type === 'duration' ? ' min' : m.unit ? ` ${m.unit}` : ''}`)
                return <tr key={m.id}><td>{m.name} <span className="text-slate-500">({m.type === 'number' ? 'average' : m.type === 'boolean' ? 'days' : 'total'})</span></td><td className="text-right tabular-nums">{show(metricValue(db, m, from, to))}</td><td className="text-right tabular-nums text-slate-500">{show(metricValue(db, m, ...bounds(prevAnchor)))}</td></tr>
              })}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
