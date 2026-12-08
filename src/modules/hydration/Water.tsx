import { GlassWater, Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Bar, BarChart, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { axis, Card, ChartBox, DateNav, Empty, PageHeader, Progress, tip } from '../../components/ui.tsx'
import { byMoment, dailyTarget, sum } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { addDays, fmtDate, nowTime, range, today, uid } from '../../utils/date.ts'

export default function Water() {
  const { db, put, open } = useStore()
  const [date, setDate] = useState(today())
  const goal = dailyTarget(db, 'water')
  const entries = db.water.filter(w => w.date === date).sort(byMoment)
  const total = sum(entries.map(e => e.ml)) ?? 0
  const add = (ml: number) => put('water', { id: uid(), date, time: date === today() ? nowTime() : '12:00', ml })
  const curve = entries.map((e, i) => ({ time: e.time, total: sum(entries.slice(0, i + 1).map(x => x.ml)) }))
  const history = range(addDays(date, -13), date).map(d => ({ date: fmtDate(d, { day: 'numeric', month: 'short' }), ml: sum(db.water.filter(w => w.date === d).map(w => w.ml)) }))
  const custom = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const input = e.currentTarget.elements.namedItem('ml') as HTMLInputElement
    add(Number(input.value))
    input.value = ''
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Water Tracker"><DateNav value={date} onChange={setDate} /></PageHeader>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="muted">Water on {fmtDate(date)}</p>
            <p className="text-3xl font-bold tabular-nums">{total.toLocaleString()} <span className="text-lg font-normal text-slate-500">/ {goal ? `${goal.target.toLocaleString()} ml` : 'no target'}</span></p>
            {goal && <p className="muted">{Math.round((total / goal.target) * 100)}% · {Math.max(0, goal.target - total).toLocaleString()} ml to go</p>}
          </div>
          <button className="btn" onClick={() => open({ kind: 'goal', init: goal ?? { name: 'Drink water', category: 'Health', source: 'water', frequency: 'daily', direction: 'atLeast' } })}>
            {goal ? 'Edit' : 'Set'} daily target
          </button>
        </div>
        {goal && <div className="mt-3"><Progress value={total} max={goal.target} tone="bg-sky-500" label="Water progress" /></div>}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {[150, 250, 500, 750].map(ml => <button key={ml} className="btn" onClick={() => add(ml)}><GlassWater size={16} className="text-sky-500" />+{ml} ml</button>)}
          <form onSubmit={custom} className="flex items-center gap-1">
            <input name="ml" type="number" min={1} max={5000} required placeholder="ml" aria-label="Custom amount in ml" className="w-24" />
            <button className="btn">Add</button>
          </form>
          <button className="btn" onClick={() => open({ kind: 'water', init: { date } })}>Add at a specific time…</button>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Entries">
          {entries.length ? (
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {entries.map(e => (
                <li key={e.id} className="flex items-center justify-between py-1.5">
                  <span className="tabular-nums">{e.time}</span>
                  <span className="flex items-center gap-2 tabular-nums">{e.ml} ml
                    <button className="btn-icon" aria-label={`Edit ${e.ml} ml at ${e.time}`} onClick={() => open({ kind: 'water', init: e })}><Pencil size={14} /></button>
                  </span>
                </li>
              ))}
            </ul>
          ) : <Empty>No water logged for this day.</Empty>}
        </Card>
        <Card title="Through the day">
          {curve.length ? (
            <ChartBox>
              <LineChart data={curve}>
                <XAxis dataKey="time" {...axis} /><YAxis {...axis} width={45} />
                <Tooltip {...tip} />
                {goal && <ReferenceLine ifOverflow="extendDomain" y={goal.target} stroke="#16a34a" strokeDasharray="4 4" />}
                <Line type="stepAfter" dataKey="total" name="Total ml" stroke="#0ea5e9" strokeWidth={2} />
              </LineChart>
            </ChartBox>
          ) : <Empty>Add water to see your day.</Empty>}
        </Card>
      </div>

      <Card title="Last 14 days">
        <ChartBox>
          <BarChart data={history}>
            <XAxis dataKey="date" {...axis} /><YAxis {...axis} width={45} />
            <Tooltip {...tip} cursor={{ fillOpacity: 0.1 }} />
            {goal && <ReferenceLine ifOverflow="extendDomain" y={goal.target} stroke="#16a34a" strokeDasharray="4 4" />}
            <Bar dataKey="ml" name="ml" fill="#0ea5e9" radius={4} />
          </BarChart>
        </ChartBox>
      </Card>
    </div>
  )
}
