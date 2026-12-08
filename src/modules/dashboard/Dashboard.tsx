import { Activity, CalendarCheck, ClipboardPlus, Coffee, Dumbbell, GlassWater, HeartPulse, ListChecks, Moon, Plus, Scale, Target, Utensils } from 'lucide-react'
import { HourlyTimeline } from '../../components/HourlyTimeline.tsx'
import { Card, Meter, Stat } from '../../components/ui.tsx'
import { dailyTarget, dayStats, fmtW, latestWeight, metricValue } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { addDays, fmtDate, fmtMin, nowTime, today, uid } from '../../utils/date.ts'
import { GoalBar } from '../goals/GoalBar.tsx'
import { fmtMetric } from '../trackers/MetricPanel.tsx'

export default function Dashboard() {
  const { db, open, put } = useStore()
  const d = today()
  const s = dayStats(db, d)
  const [water, cal, protein] = (['water', 'calories', 'protein'] as const).map(k => dailyTarget(db, k))
  const wGoal = db.goals.find(g => g.source === 'weight' && g.status === 'active')
  const cur = latestWeight(db)?.kg
  const firstOf = (kind: string) => db.categories.find(c => c.kind === kind && !c.archived)?.id
  const goals = db.goals.filter(g => g.status === 'active' && g.frequency !== 'long-term')
  const metrics = db.metrics.filter(m => m.active && m.frequency === 'daily')

  const actions = [
    ['Add activity', Plus, () => open({ kind: 'activity', init: { date: d } })],
    ['Log food', Utensils, () => open({ kind: 'food', init: { date: d } })],
    ['Log drink', Coffee, () => open({ kind: 'food', init: { date: d, drink: 'Tea' } })],
    ['Add water', GlassWater, () => open({ kind: 'water', init: { date: d, ml: 250 } })],
    ['Record weight', Scale, () => open({ kind: 'weight', init: { date: d, time: nowTime() } })],
    ['Add exercise', Dumbbell, () => open({ kind: 'activity', init: { date: d, categoryId: firstOf('exercise'), status: 'completed' } })],
    // before 6 pm you are most likely recording last night
    ['Add sleep', Moon, () => open({ kind: 'activity', init: { date: new Date().getHours() < 18 ? addDays(d, -1) : d, name: 'Sleep', categoryId: firstOf('sleep'), actualStart: '23:00', actualEnd: '07:00', status: 'completed' } })],
    ['Custom entry', ClipboardPlus, () => open({ kind: 'metricEntry', init: { date: d, time: nowTime() } })],
  ] as const

  return (
    <div className="space-y-4">
      <div>
        <p className="muted">{fmtDate(d, { weekday: 'long' })}</p>
        <h1 className="text-2xl font-bold">{fmtDate(d, { day: 'numeric', month: 'long', year: 'numeric' })}</h1>
      </div>

      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
        {actions.map(([label, Icon, fn]) => (
          <button key={label} onClick={fn} className="btn flex-col gap-1 bg-white py-3 dark:bg-slate-900"><Icon size={18} className="text-indigo-500" aria-hidden />{label}</button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Daily progress" icon={CalendarCheck}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Planned" value={s.planned} />
            <Stat label="Completed" value={s.completed + (s.partial ? ` (+${s.partial} partial)` : '')} />
            <Stat label="Pending" value={s.pending} />
            <Stat label="Missed" value={s.missed} />
            <Stat label="Active time" value={fmtMin(s.activeMin)} />
            <Stat label="Sleep" value={fmtMin(s.sleepMin)} sub="last night" />
            <Stat label="Productivity" value={s.productivity == null ? '—' : `${s.productivity}%`} sub="of items due so far" />
            <Stat label="Unplanned" value={s.unplanned} />
          </div>
        </Card>

        <Card title="Health overview" icon={HeartPulse}>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              <Stat label="Weight" value={fmtW(db, cur)} />
              <Stat label="Target" value={fmtW(db, wGoal?.target)} />
              <Stat label="To go" value={cur != null && wGoal ? fmtW(db, Math.abs(cur - wGoal.target)) : '—'} />
            </div>
            <Meter label="Calories" value={s.calories} target={cal?.target} unit="kcal" limit={cal?.direction === 'atMost'} />
            <Meter label="Water" value={s.waterMl} target={water?.target} unit="ml">
              <div className="flex gap-1 pt-1">
                {[250, 500].map(ml => (
                  <button key={ml} className="btn px-2 py-0.5 text-xs" onClick={() => put('water', { id: uid(), date: d, time: nowTime(), ml })}>+{ml} ml</button>
                ))}
              </div>
            </Meter>
            <Meter label="Protein" value={s.protein} target={protein?.target} unit="g" />
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Steps" value={s.steps?.toLocaleString() ?? '—'} />
              <Stat label="Exercise" value={fmtMin(s.exerciseMin)} />
            </div>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Today, hour by hour" icon={ListChecks} className="lg:col-span-2" action={<a className="btn" href="#planner">Open planner</a>}>
          <HourlyTimeline date={d} scroll />
        </Card>
        <div className="space-y-4">
          <Card title="Goals" icon={Target} action={<a className="btn" href="#goals">Manage</a>}>
            {goals.length ? <div className="space-y-3">{goals.map(g => <GoalBar key={g.id} g={g} />)}</div> : <p className="muted">No active goals.</p>}
          </Card>
          {metrics.length > 0 && (
            <Card title="Custom trackers today" icon={Activity}>
              <ul className="space-y-2 text-sm">
                {metrics.map(m => (
                  <li key={m.id} className="flex items-center justify-between gap-2">
                    <span>{m.name}</span>
                    <span className="flex items-center gap-2">
                      <span className="tabular-nums">{fmtMetric(m, metricValue(db, m, d, d))}</span>
                      <button className="btn-icon" aria-label={`Log ${m.name}`} onClick={() => open({ kind: 'metricEntry', init: { metricId: m.id, date: d, time: nowTime() } })}><Plus size={16} /></button>
                    </span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
