import { useState, type FormEvent } from 'react'
import { fromUnit, latestWeight, startWeight, toUnit } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { Category, Metric, MetricEntry, MetricType, Settings, WaterEntry, WeightEntry } from '../../types.ts'
import { nowTime, today, uid } from '../../utils/date.ts'
import { fd, Field, FormFooter } from '../ui.tsx'

type Props<T> = { init: Partial<T>; done: () => void }
const round1 = (v?: number) => (v == null ? undefined : Math.round(v * 10) / 10)

export function WaterForm({ init, done }: Props<WaterEntry>) {
  const { put, del } = useStore()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    put('water', { id: init.id ?? uid(), date: s('date')!, time: s('time')!, ml: n('ml')! })
    done()
  }
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Amount (ml) *"><input type="number" name="ml" required min={1} max={5000} step={1} defaultValue={init.ml} autoFocus /></Field>
        <Field label="Date *"><input type="date" name="date" required defaultValue={init.date ?? today()} /></Field>
        <Field label="Time *"><input type="time" name="time" required defaultValue={init.time ?? nowTime()} /></Field>
      </div>
      <FormFooter onCancel={done} onDelete={init.id ? () => del('water', init.id!, `${init.ml} ml`) && done() : undefined} />
    </form>
  )
}

export function WeightForm({ init, done }: Props<WeightEntry>) {
  const { db, put, del } = useStore()
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    put('weights', { id: init.id ?? uid(), date: s('date')!, time: s('time'), kg: fromUnit(db, n('value')!), notes: s('notes') })
    done()
  }
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-3 gap-3">
        <Field label={`Weight (${db.settings.weightUnit}) *`}>
          <input type="number" name="value" required min={10} max={700} step="0.1" defaultValue={round1(init.kg && toUnit(db, init.kg))} autoFocus />
        </Field>
        <Field label="Date *"><input type="date" name="date" required defaultValue={init.date ?? today()} /></Field>
        <Field label="Time"><input type="time" name="time" defaultValue={init.time} /></Field>
        <Field label="Notes" className="col-span-3"><input name="notes" defaultValue={init.notes} /></Field>
      </div>
      <FormFooter onCancel={done} onDelete={init.id ? () => del('weights', init.id!, 'this weigh-in') && done() : undefined} />
    </form>
  )
}

/** Unit, starting weight, and the weight goal (target + target date) live in one form because they are set together. */
export function WeightTargetsForm({ done }: { done: () => void }) {
  const { db, put, setSettings } = useStore()
  const goal = db.goals.find(g => g.source === 'weight' && g.status !== 'archived')
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    const weightUnit = s('unit') as Settings['weightUnit']
    const kg = (v?: number) => (v == null ? undefined : fromUnit({ ...db, settings: { ...db.settings, weightUnit } }, v))
    const start = kg(n('start')), target = kg(n('target'))
    setSettings({ weightUnit, startWeightKg: start })
    if (target != null) {
      const ref = latestWeight(db)?.kg ?? start ?? target
      put('goals', {
        id: goal?.id ?? uid(), name: goal?.name ?? 'Reach target weight', category: goal?.category ?? 'Health', source: 'weight',
        target, unit: 'kg', frequency: 'long-term', direction: target < ref ? 'atMost' : 'atLeast',
        startDate: goal?.startDate ?? today(), endDate: s('date'), status: 'active',
      })
    }
    done()
  }
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Weight unit">
          <select name="unit" defaultValue={db.settings.weightUnit}><option value="kg">Kilograms (kg)</option><option value="lb">Pounds (lb)</option></select>
        </Field>
        <Field label="Starting weight (blank = first weigh-in)">
          <input type="number" name="start" min={10} max={700} step="0.1" defaultValue={round1(db.settings.startWeightKg && toUnit(db, db.settings.startWeightKg))} />
        </Field>
        <Field label="Target weight"><input type="number" name="target" min={10} max={700} step="0.1" defaultValue={round1(goal && toUnit(db, goal.target))} /></Field>
        <Field label="Target date"><input type="date" name="date" defaultValue={goal?.endDate} /></Field>
      </div>
      <p className="mt-2 text-xs text-slate-500">Values are read in the unit selected above. A gradual pace of about 0.5–1 kg (1–2 lb) per week is generally considered sustainable.</p>
      {startWeight(db) == null && <p className="mt-1 text-xs text-slate-500">Tip: record a weigh-in so progress can be calculated.</p>}
      <FormFooter onCancel={done} />
    </form>
  )
}

export function CategoryForm({ init, done }: Props<Category>) {
  const { db, put, del } = useStore()
  const [err, setErr] = useState('')
  const used = init.id ? db.activities.filter(a => a.categoryId === init.id).length + db.goals.filter(g => g.source === `category:${init.id}`).length : 0
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { s } = fd(e.currentTarget)
    const name = s('name')!
    if (db.categories.some(c => c.id !== init.id && c.name.toLowerCase() === name.toLowerCase())) return setErr('A category with this name already exists.')
    put('categories', { id: init.id ?? uid(), name, color: s('color')!, kind: s('kind') as Category['kind'], archived: init.archived })
    done()
  }
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Field label="Name *"><input name="name" required defaultValue={init.name} autoFocus /></Field>
        <Field label="Counts as">
          <select name="kind" defaultValue={init.kind ?? 'general'}>
            <option value="general">General activity</option><option value="exercise">Exercise</option><option value="sleep">Sleep / rest</option>
          </select>
        </Field>
        <Field label="Colour"><input type="color" name="color" defaultValue={init.color ?? '#6366f1'} className="h-9 w-14 cursor-pointer" /></Field>
      </div>
      <p className="mt-2 text-xs text-slate-500">"Exercise" categories add to exercise time and show distance and steps fields. "Sleep" categories add to sleep time.</p>
      {err && <p role="alert" className="mt-2 text-sm text-red-600">{err}</p>}
      <FormFooter onCancel={done} note={used ? `Used by ${used} entries or goals, so it can only be archived.` : undefined}
        onDelete={init.id && !used ? () => del('categories', init.id!, `category "${init.name}"`) && done() : undefined} />
    </form>
  )
}

const TYPES: [MetricType, string][] = [['number', 'Number (reading, averaged)'], ['quantity', 'Quantity (adds up)'], ['duration', 'Duration in minutes (adds up)'], ['boolean', 'Yes / No'], ['text', 'Text']]

export function MetricForm({ init, done }: Props<Metric>) {
  const { db, put, del } = useStore()
  const used = init.id ? db.metricEntries.filter(e => e.metricId === init.id).length + db.goals.filter(g => g.source === `metric:${init.id}`).length : 0
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    put('metrics', {
      id: init.id ?? uid(), name: s('name')!, description: s('description'), category: s('category') ?? 'General', type: s('type') as MetricType,
      unit: s('unit'), target: n('target'), frequency: s('frequency') as Metric['frequency'], active: (e.currentTarget.elements.namedItem('active') as HTMLInputElement).checked,
    })
    done()
  }
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Name *"><input name="name" required defaultValue={init.name} autoFocus placeholder="e.g. Resting heart rate" /></Field>
        <Field label="Group"><input name="category" defaultValue={init.category} list="metric-groups" placeholder="e.g. Health" /></Field>
        <datalist id="metric-groups">{[...new Set(db.metrics.map(m => m.category))].map(c => <option key={c} value={c} />)}</datalist>
        <Field label="Type">
          <select name="type" defaultValue={init.type ?? 'number'} disabled={used > 0}>{TYPES.map(([t, l]) => <option key={t} value={t}>{l}</option>)}</select>
        </Field>
        <Field label="Unit"><input name="unit" defaultValue={init.unit} placeholder="bpm, pages, cm…" /></Field>
        <Field label="Target (optional)"><input type="number" name="target" step="any" defaultValue={init.target} /></Field>
        <Field label="Tracked">
          <select name="frequency" defaultValue={init.frequency ?? 'daily'}><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option></select>
        </Field>
        <Field label="Description" className="col-span-2"><input name="description" defaultValue={init.description} /></Field>
      </div>
      {/* a disabled select is not submitted, so keep its value */}
      {used > 0 && <input type="hidden" name="type" value={init.type} />}
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={init.active ?? true} />Active (shown for logging)</label>
      <FormFooter onCancel={done} note={used ? `Has ${used} entries or goals: deactivate it instead of deleting.` : undefined}
        onDelete={init.id && !used ? () => del('metrics', init.id!, `tracker "${init.name}"`) && done() : undefined} />
    </form>
  )
}

export function MetricEntryForm({ init, done }: Props<MetricEntry>) {
  const { db, put, del } = useStore()
  const choices = db.metrics.filter(m => m.active || m.id === init.metricId)
  const [metricId, setMetricId] = useState(init.metricId ?? choices[0]?.id)
  const m = db.metrics.find(x => x.id === metricId)
  if (!m) return <p className="muted">No custom trackers yet. Create one under <a className="underline" href="#trackers" onClick={done}>Custom Trackers</a>.</p>

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const { s } = fd(e.currentTarget)
    const raw = s('value')!
    const value = m.type === 'boolean' ? raw === 'true' : m.type === 'text' ? raw : Number(raw)
    put('metricEntries', { id: init.id ?? uid(), metricId: m.id, date: s('date')!, time: s('time'), value, notes: s('notes') })
    done()
  }
  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Tracker" className="col-span-2">
          <select value={metricId} onChange={e => setMetricId(e.target.value)} disabled={!!init.id}>{choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field label={`Value${m.type === 'duration' ? ' (min)' : m.unit ? ` (${m.unit})` : ''} *`} className="col-span-2">
          {m.type === 'boolean'
            ? <select name="value" defaultValue={String(init.value ?? true)}><option value="true">Yes</option><option value="false">No</option></select>
            : <input key={m.id} name="value" required type={m.type === 'text' ? 'text' : 'number'} step="any" min={m.type === 'number' ? undefined : 0} defaultValue={init.value as string} autoFocus />}
        </Field>
        <Field label="Date *" className="col-span-1"><input type="date" name="date" required defaultValue={init.date ?? today()} /></Field>
        <Field label="Time"><input type="time" name="time" defaultValue={init.time ?? nowTime()} /></Field>
        <Field label="Notes" className="col-span-2"><input name="notes" defaultValue={init.notes} /></Field>
      </div>
      {m.description && <p className="mt-2 text-xs text-slate-500">{m.description}</p>}
      <FormFooter onCancel={done} onDelete={init.id ? () => del('metricEntries', init.id!, 'this entry') && done() : undefined} />
    </form>
  )
}

