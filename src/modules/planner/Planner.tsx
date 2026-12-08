import { Copy, Plus } from 'lucide-react'
import { useState } from 'react'
import { HourlyTimeline } from '../../components/HourlyTimeline.tsx'
import { Card, DateNav, PageHeader, Stat } from '../../components/ui.tsx'
import { actualMin, dayStats, plannedMin, sum } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { Activity } from '../../types.ts'
import { addDays, fmtDate, fmtMin, hh, today, uid } from '../../utils/date.ts'

export default function Planner() {
  const { db, setDb, open } = useStore()
  const [date, setDate] = useState(today())
  const [from, setFrom] = useState(addDays(today(), -1))
  const [msg, setMsg] = useState('')
  const s = dayStats(db, date)
  const items = db.activities.filter(a => a.date === date)

  function copyPlan() {
    const src = db.activities.filter(a => a.date === from && a.plannedStart)
    const have = new Set(items.map(a => a.name + a.plannedStart))
    const copies: Activity[] = src.filter(a => !have.has(a.name + a.plannedStart)).map(a => ({
      id: uid(), date, name: a.name, categoryId: a.categoryId, plannedStart: a.plannedStart, plannedEnd: a.plannedEnd,
      priority: a.priority, description: a.description, tags: a.tags, status: 'pending',
    }))
    setDb(d => ({ ...d, activities: [...d.activities, ...copies] }))
    setMsg(!src.length ? `No planned items on ${fmtDate(from)}.`
      : `Copied ${copies.length} item(s)${src.length > copies.length ? `; ${src.length - copies.length} were already on this day` : ''}.`)
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Daily Planner"><DateNav value={date} onChange={d => { setDate(d); setMsg('') }} /></PageHeader>

      <Card>
        <div className="flex flex-wrap items-end gap-2">
          <button className="btn btn-primary" onClick={() => open({ kind: 'activity', init: { date, plannedStart: hh(new Date().getHours() + 1), plannedEnd: hh(new Date().getHours() + 2) } })}>
            <Plus size={16} />Plan activity
          </button>
          <span className="flex-1" />
          <label className="text-sm">
            <span className="label">Copy plan from</span>
            <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="w-auto" />
          </label>
          <button className="btn" onClick={copyPlan} disabled={!from || from === date}><Copy size={16} />Copy to {fmtDate(date)}</button>
        </div>
        {msg && <p role="status" className="mt-2 text-sm text-slate-600 dark:text-slate-300">{msg}</p>}
        <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-6">
          <Stat label="Planned" value={s.planned} />
          <Stat label="Completed" value={s.completed} />
          <Stat label="Partial" value={s.partial} />
          <Stat label="Missed / skipped" value={`${s.missed} / ${s.skipped}`} />
          <Stat label="Planned time" value={fmtMin(sum(items.map(plannedMin)))} />
          <Stat label="Actual time" value={fmtMin(sum(items.map(actualMin)))} />
        </div>
      </Card>

      <Card title={fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })}>
        <HourlyTimeline date={date} />
      </Card>
    </div>
  )
}
