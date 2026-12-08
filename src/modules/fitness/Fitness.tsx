import { Dumbbell, Pencil, Plus, Ruler, Scale, Settings2 } from 'lucide-react'
import { useState } from 'react'
import { Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { axis, Badge, Card, ChartBox, Empty, PageHeader, Stat, tip } from '../../components/ui.tsx'
import { actualMin, avg, byMoment, fmtW, kindOf, startWeight, sum, toUnit, weightChange } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { addDays, fmtDate, fmtMin, nowTime, parse, today, weekStart } from '../../utils/date.ts'
import { MetricPanel } from '../trackers/MetricPanel.tsx'

const VIEWS = { daily: (d: string) => d, weekly: weekStart, monthly: (d: string) => d.slice(0, 7), yearly: (d: string) => d.slice(0, 4) }

export default function Fitness() {
  const { db, open } = useStore()
  const [view, setView] = useState<keyof typeof VIEWS>('daily')
  const ws = [...db.weights].sort(byMoment)
  const cur = ws.at(-1)?.kg, start = startWeight(db)
  const goal = db.goals.find(g => g.source === 'weight' && g.status !== 'archived')
  const remaining = cur != null && goal ? cur - goal.target : undefined
  const weeksLeft = goal?.endDate ? (parse(goal.endDate).getTime() - Date.now()) / (7 * 864e5) : undefined
  const lose = goal?.direction !== 'atLeast'
  const toGo = remaining == null ? undefined : lose ? remaining : -remaining // > 0 while the target is still ahead
  const pace = toGo != null && toGo > 0 && weeksLeft && weeksLeft > 0 ? toGo / weeksLeft : undefined // kg per week needed

  const groups = new Map<string, number[]>()
  for (const w of ws) { const k = VIEWS[view](w.date); groups.set(k, [...(groups.get(k) ?? []), w.kg]) }
  const chart = [...groups].map(([label, kgs]) => ({ label, weight: Math.round(toUnit(db, avg(kgs)!) * 10) / 10 }))

  const kind = kindOf(db)
  const since = addDays(today(), -29)
  const ex = db.activities.filter(a => kind(a) === 'exercise' && a.date >= since).sort((a, b) => b.date.localeCompare(a.date))
  const cats = new Map(db.categories.map(c => [c.id, c.name]))
  const km = sum(ex.map(a => a.distanceKm))
  const body = db.metrics.filter(m => m.category.toLowerCase() === 'body measurements')

  return (
    <div className="space-y-4">
      <PageHeader title="Weight & Fitness">
        <button className="btn btn-primary" onClick={() => open({ kind: 'weight', init: { date: today(), time: nowTime() } })}><Scale size={16} />Record weight</button>
        <button className="btn" onClick={() => open({ kind: 'weightTargets', init: {} })}><Settings2 size={16} />Targets & unit</button>
      </PageHeader>

      <Card title="Weight" icon={Scale}>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Stat label="Current" value={fmtW(db, cur)} sub={ws.at(-1) && fmtDate(ws.at(-1)!.date)} />
          <Stat label="Starting" value={fmtW(db, start)} />
          <Stat label="Target" value={fmtW(db, goal?.target)} sub={goal?.endDate && `by ${fmtDate(goal.endDate)}`} />
          <Stat label={goal && goal.direction === 'atLeast' ? 'Gained' : 'Lost'} value={cur != null && start != null ? fmtW(db, Math.abs(start - cur)) : '—'} />
          <Stat label="Remaining" value={remaining == null ? '—' : fmtW(db, Math.abs(remaining))} />
          <Stat label="Last 7 days" value={fmtW(db, weightChange(db, 7), true)} />
          <Stat label="Last 30 days" value={fmtW(db, weightChange(db, 30), true)} />
          <Stat label="Weigh-ins" value={ws.length} />
        </div>
        {pace != null && (
          <p className="mt-3 text-sm">
            To reach {fmtW(db, goal!.target)} by {fmtDate(goal!.endDate!)}: about {fmtW(db, pace)} a week, roughly{' '}
            {Math.round((pace * 1100) / 10) * 10} kcal a day {lose ? 'less' : 'more'} than you burn.{/* ~7,700 kcal per kg of body weight */}
          </p>
        )}
        {pace != null && pace > 1 && (
          <p className="mt-3 rounded-lg bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            Reaching the target by this date needs about {fmtW(db, pace)} per week. A gradual pace of 0.5–1 kg (1–2 lb) a week is generally easier to sustain; consider a later target date.
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-1" role="group" aria-label="Chart view">
          {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map(v => (
            <button key={v} className={`btn ${view === v ? 'btn-primary' : ''}`} aria-pressed={view === v} onClick={() => setView(v)}>{v[0].toUpperCase() + v.slice(1)}</button>
          ))}
        </div>
        {chart.length ? (
          <div className="mt-2"><ChartBox height={240}>
            <LineChart data={chart}>
              <XAxis dataKey="label" {...axis} /><YAxis {...axis} width={45} domain={['auto', 'auto']} />
              <Tooltip {...tip} />
              {goal && <ReferenceLine ifOverflow="extendDomain" y={Math.round(toUnit(db, goal.target) * 10) / 10} stroke="#16a34a" strokeDasharray="4 4" label={{ value: 'target', fill: 'currentColor', fontSize: 11 }} />}
              <Line dataKey="weight" name={`Weight (${db.settings.weightUnit}${view === 'daily' ? '' : ', average'})`} stroke="#6366f1" strokeWidth={2} />
            </LineChart>
          </ChartBox></div>
        ) : <Empty>Record your weight to see the trend.</Empty>}
        {ws.length > 0 && (
          <details className="mt-2">
            <summary>All weigh-ins ({ws.length})</summary>
            <ul className="mt-1 max-h-56 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
              {[...ws].reverse().map(w => (
                <li key={w.id}>
                  <button className="flex w-full justify-between py-1 text-left hover:text-indigo-600" onClick={() => open({ kind: 'weight', init: w })}>
                    <span>{fmtDate(w.date)} {w.time} {w.notes && <span className="text-slate-500">· {w.notes}</span>}</span><span className="tabular-nums">{fmtW(db, w.kg)}</span>
                  </button>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Card>

      <section>
        <div className="mb-2 flex items-center justify-between">
          <h2 className="flex items-center gap-2 font-semibold"><Ruler size={18} className="text-indigo-500" />Body measurements</h2>
          <a className="btn" href="#trackers">Add or change measurements</a>
        </div>
        {body.length ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{body.map(m => <MetricPanel key={m.id} m={m} />)}</div>
          : <Empty>No trackers in the "Body measurements" group.</Empty>}
      </section>

      <Card title="Exercise — last 30 days" icon={Dumbbell} action={
        <button className="btn" onClick={() => open({ kind: 'activity', init: { date: today(), categoryId: db.categories.find(c => c.kind === 'exercise' && !c.archived)?.id, status: 'completed' } })}>
          <Plus size={16} />Add exercise
        </button>
      }>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <Stat label="Sessions" value={ex.length} />
          <Stat label="Active days" value={new Set(ex.filter(a => actualMin(a)).map(a => a.date)).size} />
          <Stat label="Total time" value={fmtMin(sum(ex.map(actualMin)))} />
          <Stat label="Distance" value={km == null ? '—' : `${Math.round(km * 10) / 10} km`} />
          <Stat label="Steps" value={sum(ex.map(a => a.steps))?.toLocaleString() ?? '—'} />
        </div>
        {ex.length ? (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th>Date</th><th>Activity</th><th>Duration</th><th>Distance</th><th>Steps</th><th>Calories (est.)</th><th>Intensity</th><th><span className="sr-only">Edit</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {ex.map(a => (
                  <tr key={a.id}>
                    <td className="whitespace-nowrap">{fmtDate(a.date)}</td>
                    <td>{a.name} <span className="text-slate-500">· {cats.get(a.categoryId ?? '')}</span></td>
                    <td className="tabular-nums">{fmtMin(actualMin(a))}</td>
                    <td className="tabular-nums">{a.distanceKm != null ? `${a.distanceKm} km` : '—'}</td>
                    <td className="tabular-nums">{a.steps?.toLocaleString() ?? '—'}</td>
                    <td className="tabular-nums">{a.caloriesBurned != null ? `~${a.caloriesBurned}` : '—'}</td>
                    <td>{a.intensity ? <Badge>{a.intensity}</Badge> : '—'}</td>
                    <td><button className="btn-icon" aria-label={`Edit ${a.name}`} onClick={() => open({ kind: 'activity', init: a })}><Pencil size={14} /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <Empty>No exercise in the last 30 days. Exercise is any activity in a category that counts as exercise.</Empty>}
      </Card>
    </div>
  )
}

