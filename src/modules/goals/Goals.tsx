import { Archive, ArchiveRestore, Pause, Pencil, Play, Plus } from 'lucide-react'
import { Badge, Card, Empty, PageHeader } from '../../components/ui.tsx'
import { fmtGoal, goalDays, goalProgress, goalStreak, sourceLabel } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { Goal } from '../../types.ts'
import { addDays, fmtDate, range, today } from '../../utils/date.ts'
import { GoalBar } from './GoalBar.tsx'

const PER = { daily: 'day', weekly: 'week', monthly: 'month', 'long-term': 'goal' }

export default function Goals() {
  const { db, open } = useStore()
  const by = (s: Goal['status']) => db.goals.filter(g => g.status === s)
  const archived = by('archived')

  return (
    <div className="space-y-6">
      <PageHeader title="Goals & Targets">
        <button className="btn btn-primary" onClick={() => open({ kind: 'goal', init: {} })}><Plus size={16} />New goal</button>
      </PageHeader>
      <p className="muted -mt-2">Progress always comes from what you record: water entries, food logs, time spent in a category, weigh-ins or custom trackers.</p>
      <Section title="Active" goals={by('active')} empty="No active goals. Create one to start tracking progress." />
      {by('paused').length > 0 && <Section title="Paused" goals={by('paused')} />}
      {archived.length > 0 && (
        <details><summary>Archived ({archived.length})</summary><div className="mt-2"><Section goals={archived} /></div></details>
      )}
    </div>
  )
}

function Section({ title, goals, empty }: { title?: string; goals: Goal[]; empty?: string }) {
  return (
    <section>
      {title && <h2 className="mb-2 font-semibold">{title}</h2>}
      {goals.length ? <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{goals.map(g => <GoalCard key={g.id} g={g} />)}</div> : <Empty>{empty}</Empty>}
    </section>
  )
}

function GoalCard({ g }: { g: Goal }) {
  const { db, put, open } = useStore()
  const p = goalProgress(db, g)
  const streak = g.frequency === 'daily' && g.status === 'active' ? goalStreak(db, g) : 0
  const week = g.frequency === 'daily' ? goalDays(db, { ...g, status: 'active' }, range(addDays(today(), -6), today())) : []
  const period = { daily: 'Today', weekly: 'This week', monthly: 'This month', 'long-term': 'Overall' }[g.frequency]
  const status = (s: Goal['status']) => put('goals', { ...g, status: s })

  return (
    <Card title={g.name} action={
      <div className="flex">
        {g.status === 'active' && <button className="btn-icon" title="Pause" aria-label={`Pause ${g.name}`} onClick={() => status('paused')}><Pause size={16} /></button>}
        {g.status === 'paused' && <button className="btn-icon" title="Resume" aria-label={`Resume ${g.name}`} onClick={() => status('active')}><Play size={16} /></button>}
        {g.status === 'archived'
          ? <button className="btn-icon" title="Restore" aria-label={`Restore ${g.name}`} onClick={() => status('active')}><ArchiveRestore size={16} /></button>
          : <button className="btn-icon" title="Archive" aria-label={`Archive ${g.name}`} onClick={() => status('archived')}><Archive size={16} /></button>}
        <button className="btn-icon" title="Edit" aria-label={`Edit ${g.name}`} onClick={() => open({ kind: 'goal', init: g })}><Pencil size={16} /></button>
      </div>
    }>
      <div className="mb-2 flex flex-wrap gap-1">
        <Badge>{g.category}</Badge><Badge>{sourceLabel(db, g.source)}</Badge>
        <Badge tone="blue">{g.direction === 'atMost' ? 'at most' : 'at least'} {fmtGoal(db, g, g.target)} / {PER[g.frequency]}</Badge>
      </div>
      <p className="mb-1 text-xs text-slate-500">{period}</p>
      <GoalBar g={g} />
      <p className="mt-2 text-sm">
        {p.value == null ? <span className="muted">No data recorded yet</span> : p.met ? <span className="text-green-700 dark:text-green-400">Target met</span> : <span>In progress</span>}
      </p>
      {week.length > 0 && (
        <div className="mt-2 flex items-center gap-1" aria-label="Last 7 days">
          {week.map(d => (
            <span key={d.date} title={`${fmtDate(d.date)}: ${d.met ? 'met' : 'not met'}`} aria-label={`${fmtDate(d.date)} ${d.met ? 'met' : 'not met'}`}
              className={`h-3 w-3 rounded-full ${d.met ? 'bg-green-500' : 'bg-slate-200 dark:bg-slate-700'}`} />
          ))}
          <span className="ml-1 text-xs text-slate-500">{week.filter(d => d.met).length}/{week.length} days</span>
          {streak > 1 && <span className="ml-auto text-xs font-medium text-green-700 dark:text-green-400">{streak} days in a row</span>}
        </div>
      )}
      <p className="mt-2 text-xs text-slate-500">From {fmtDate(g.startDate)}{g.endDate && ` to ${fmtDate(g.endDate)}`}</p>
    </Card>
  )
}
