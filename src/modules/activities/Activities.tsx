import { Archive, ArchiveRestore, Pencil, Plus, Tags } from 'lucide-react'
import { useState } from 'react'
import { Badge, Card, cap, Empty, Field, PageHeader, StatusBadge, STATUSES } from '../../components/ui.tsx'
import { actualMin, effStatus, plannedMin, sum } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { addDays, fmtDate, fmtMin, today } from '../../utils/date.ts'

export default function Activities() {
  const { db, open, put } = useStore()
  const [f, setF] = useState({ from: addDays(today(), -6), to: today(), cat: '', status: '', q: '' })
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF({ ...f, [k]: e.target.value })
  const cats = new Map(db.categories.map(c => [c.id, c]))
  const q = f.q.toLowerCase()
  const start = (a: { plannedStart?: string; actualStart?: string }) => a.plannedStart ?? a.actualStart ?? ''
  const rows = db.activities
    .filter(a => a.date >= f.from && a.date <= f.to && (!f.cat || a.categoryId === f.cat) && (!f.status || effStatus(a) === f.status)
      && (!q || [a.name, a.actualName, a.notes, a.description, ...(a.tags ?? [])].join(' ').toLowerCase().includes(q)))
    .sort((a, b) => b.date.localeCompare(a.date) || start(a).localeCompare(start(b)))
  const usage = (id: string) => db.activities.filter(a => a.categoryId === id).length

  return (
    <div className="space-y-4">
      <PageHeader title="Activity Tracker">
        <button className="btn btn-primary" onClick={() => open({ kind: 'activity', init: { date: today() } })}><Plus size={16} />Add activity</button>
      </PageHeader>

      <Card>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Field label="From"><input type="date" value={f.from} onChange={set('from')} /></Field>
          <Field label="To"><input type="date" value={f.to} onChange={set('to')} /></Field>
          <Field label="Category">
            <select value={f.cat} onChange={set('cat')}><option value="">All</option>{db.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          </Field>
          <Field label="Status">
            <select value={f.status} onChange={set('status')}><option value="">All</option>{STATUSES.map(s => <option key={s} value={s}>{cap(s)}</option>)}</select>
          </Field>
          <Field label="Search" className="col-span-2 sm:col-span-1"><input type="search" value={f.q} onChange={set('q')} placeholder="Name, notes, tag" /></Field>
        </div>
        <p className="muted mt-3">{rows.length} activities · {fmtMin(sum(rows.map(actualMin)))} recorded</p>
        {rows.length ? (
          <div className="mt-2 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr><th>Date</th><th>Time</th><th>Activity</th><th>Category</th><th>Planned</th><th>Actual</th><th>Status</th><th><span className="sr-only">Edit</span></th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {rows.map(a => {
                  const c = cats.get(a.categoryId ?? '')
                  return (
                    <tr key={a.id}>
                      <td className="whitespace-nowrap">{fmtDate(a.date)}</td>
                      <td className="whitespace-nowrap tabular-nums">{start(a) || '—'}</td>
                      <td>
                        {a.name}{a.actualName && a.actualName !== a.name && <span className="text-slate-500"> → {a.actualName}</span>}
                        {a.tags?.map(t => <span key={t} className="ml-1"><Badge>{t}</Badge></span>)}
                      </td>
                      <td className="whitespace-nowrap">{c && <span className="mr-1 inline-block h-2 w-2 rounded-full" style={{ background: c.color }} />}{c?.name ?? '—'}</td>
                      <td className="tabular-nums">{fmtMin(plannedMin(a))}</td>
                      <td className="tabular-nums">{fmtMin(actualMin(a))}</td>
                      <td>{a.plannedStart ? <StatusBadge status={effStatus(a)} /> : <Badge tone="violet">Unplanned</Badge>}</td>
                      <td><button className="btn-icon" aria-label={`Edit ${a.name}`} onClick={() => open({ kind: 'activity', init: a })}><Pencil size={16} /></button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : <Empty>No activities match these filters.</Empty>}
      </Card>

      <Card title="Categories" icon={Tags} action={<button className="btn" onClick={() => open({ kind: 'category', init: {} })}><Plus size={16} />New category</button>}>
        <p className="muted mb-3">New categories appear right away in forms, the planner, goals and reports. Archived ones are hidden from forms but keep their history.</p>
        <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...db.categories].sort((a, b) => +!!a.archived - +!!b.archived).map(c => (
            <li key={c.id} className={`flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-800 ${c.archived ? 'opacity-50' : ''}`}>
              <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: c.color }} />
              <span className="flex-1 truncate">{c.name}</span>
              {c.kind !== 'general' && <Badge tone={c.kind === 'sleep' ? 'blue' : 'green'}>{c.kind}</Badge>}
              <span className="text-xs text-slate-500">{usage(c.id)}</span>
              <button className="btn-icon" aria-label={`Edit ${c.name}`} onClick={() => open({ kind: 'category', init: c })}><Pencil size={14} /></button>
              <button className="btn-icon" aria-label={`${c.archived ? 'Restore' : 'Archive'} ${c.name}`} title={c.archived ? 'Restore' : 'Archive'}
                onClick={() => put('categories', { ...c, archived: !c.archived || undefined })}>
                {c.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
