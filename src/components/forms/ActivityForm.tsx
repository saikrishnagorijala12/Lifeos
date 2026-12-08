import { useMemo, useState, type FormEvent } from 'react'
import { overlaps } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { Activity, Status } from '../../types.ts'
import { today, uid } from '../../utils/date.ts'
import { cap, fd, Field, FormFooter, STATUSES } from '../ui.tsx'

const timeError = (start?: string, end?: string, label = '') =>
  end && !start ? `${label} time: add a start time.` : start && start === end ? `${label} time: start and end cannot be the same.` : ''

export function ActivityForm({ init, done }: { init: Partial<Activity>; done: () => void }) {
  const { db, put, del } = useStore()
  const [catId, setCatId] = useState(init.categoryId ?? '')
  const [msg, setMsg] = useState<{ text: string; warn?: boolean }>()
  const kind = db.categories.find(c => c.id === catId)?.kind
  const names = useMemo(() => [...new Set(db.activities.map(a => a.name))].slice(-60), [db.activities])

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    const a: Activity = {
      id: init.id ?? uid(), date: s('date')!, name: s('name')!, categoryId: catId || undefined,
      plannedStart: s('plannedStart'), plannedEnd: s('plannedEnd'),
      actualName: s('actualName'), actualStart: s('actualStart'), actualEnd: s('actualEnd'), durationMin: n('durationMin'),
      status: s('status') as Status, priority: s('priority') as Activity['priority'],
      description: s('description'), notes: s('notes'), tags: s('tags')?.split(',').map(t => t.trim()).filter(Boolean),
      distanceKm: n('distanceKm'), steps: n('steps'), caloriesBurned: n('caloriesBurned'), intensity: s('intensity') as Activity['intensity'],
    }
    const bad = timeError(a.plannedStart, a.plannedEnd, 'Planned') || timeError(a.actualStart, a.actualEnd, 'Actual')
    if (bad) return setMsg({ text: bad })
    if (a.status === 'pending' && (a.actualStart || a.durationMin)) a.status = 'completed' // recording what happened implies it happened
    const clash = overlaps(db.activities, a)
    if (clash.length && !msg?.warn)
      return setMsg({ warn: true, text: `Overlaps with ${clash.map(c => c.name).join(', ')}. Both will be kept. Press Save again to confirm.` })
    put('activities', a)
    done()
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Activity *" className="col-span-2 sm:col-span-1">
          <input name="name" required defaultValue={init.name} list="activity-names" autoFocus />
        </Field>
        <datalist id="activity-names">{names.map(n => <option key={n} value={n} />)}</datalist>
        <Field label="Category" className="col-span-2 sm:col-span-1">
          <select value={catId} onChange={e => setCatId(e.target.value)}>
            <option value="">No category</option>
            {db.categories.filter(c => !c.archived || c.id === catId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Date *"><input type="date" name="date" required defaultValue={init.date ?? today()} /></Field>
        <Field label="Status">
          <select name="status" defaultValue={init.status ?? 'pending'}>{STATUSES.map(s => <option key={s} value={s}>{cap(s)}</option>)}</select>
        </Field>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Planned start"><input type="time" name="plannedStart" defaultValue={init.plannedStart} /></Field>
        <Field label="Planned end"><input type="time" name="plannedEnd" defaultValue={init.plannedEnd} /></Field>
        <span className="hidden sm:block" />
        <Field label="Actual start"><input type="time" name="actualStart" defaultValue={init.actualStart} /></Field>
        <Field label="Actual end"><input type="time" name="actualEnd" defaultValue={init.actualEnd} /></Field>
        <Field label="Or duration (min)"><input type="number" name="durationMin" min={1} step={1} defaultValue={init.durationMin} /></Field>
      </div>
      <p className="text-xs text-slate-500">An end time earlier than the start time means it ends the next day.</p>

      {kind === 'exercise' && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Distance (km)"><input type="number" name="distanceKm" min={0} step="any" defaultValue={init.distanceKm} /></Field>
          <Field label="Steps"><input type="number" name="steps" min={0} step={1} defaultValue={init.steps} /></Field>
          <Field label="Calories burned (est.)"><input type="number" name="caloriesBurned" min={0} step={1} defaultValue={init.caloriesBurned} /></Field>
          <Field label="Intensity">
            <select name="intensity" defaultValue={init.intensity ?? ''}>
              <option value="">—</option><option value="low">Low</option><option value="moderate">Moderate</option><option value="high">High</option>
            </select>
          </Field>
        </div>
      )}

      <details open={!!(init.actualName || init.description || init.notes || init.tags?.length || init.priority)}>
        <summary>More details</summary>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <Field label="What actually happened (if different)" className="col-span-2 sm:col-span-1">
            <input name="actualName" defaultValue={init.actualName} list="activity-names" />
          </Field>
          <Field label="Priority" className="col-span-2 sm:col-span-1">
            <select name="priority" defaultValue={init.priority ?? ''}>
              <option value="">—</option><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option>
            </select>
          </Field>
          <Field label="Description" className="col-span-2"><input name="description" defaultValue={init.description} /></Field>
          <Field label="Notes" className="col-span-2"><textarea name="notes" rows={2} defaultValue={init.notes} /></Field>
          <Field label="Tags (comma separated)" className="col-span-2"><input name="tags" defaultValue={init.tags?.join(', ')} /></Field>
        </div>
      </details>

      {msg && <p role="alert" className={`text-sm ${msg.warn ? 'text-amber-700 dark:text-amber-400' : 'text-red-600 dark:text-red-400'}`}>{msg.text}</p>}
      <FormFooter onCancel={done} onDelete={init.id ? () => del('activities', init.id!, `"${init.name}"`) && done() : undefined} />
    </form>
  )
}
