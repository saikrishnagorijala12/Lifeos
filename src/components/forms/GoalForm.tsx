import { useState, type FormEvent } from 'react'
import { fromUnit, latestWeight, toUnit } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { DRINKS, type Goal } from '../../types.ts'
import { today, uid } from '../../utils/date.ts'
import { fd, Field, FormFooter } from '../ui.tsx'

export function GoalForm({ init, done }: { init: Partial<Goal>; done: () => void }) {
  const { db, put, del } = useStore()
  const [source, setSource] = useState(init.source ?? 'water')
  const [dir, setDir] = useState(init.direction ?? 'atLeast')
  const [type, id] = source.split(':')
  const isWeight = type === 'weight'
  const fixedUnit: string | undefined = ({ water: 'ml', calories: 'kcal', protein: 'g', exerciseDays: 'days', drink: 'drinks', weight: db.settings.weightUnit } as Record<string, string>)[type]
    ?? (type === 'metric' ? db.metrics.find(m => m.id === id)?.unit ?? '' : undefined)
  const sources: [string, string][] = [
    ['water', 'Water'], ['calories', 'Calories'], ['protein', 'Protein'], ['weight', 'Body weight'], ['exerciseDays', 'Days with exercise'],
    ...db.categories.filter(c => !c.archived || source === `category:${c.id}`).map(c => [`category:${c.id}`, `Time on: ${c.name}`] as [string, string]),
    ...db.metrics.filter(m => m.active || source === `metric:${m.id}`).map(m => [`metric:${m.id}`, `Tracker: ${m.name}`] as [string, string]),
    ...DRINKS.map(d => [`drink:${d}`, `Drinks: ${d}`] as [string, string]),
  ]

  function changeSource(s: string) {
    setSource(s)
    if (s === 'calories' || s.startsWith('drink:')) setDir('atMost')
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    let target = n('target')!
    let direction = dir
    if (isWeight) {
      target = fromUnit(db, target)
      direction = target < (latestWeight(db)?.kg ?? target) ? 'atMost' : 'atLeast'
    }
    put('goals', {
      id: init.id ?? uid(), name: s('name')!, category: s('category') ?? 'General', source, target,
      unit: isWeight ? 'kg' : fixedUnit ?? s('unit') ?? 'min', frequency: isWeight ? 'long-term' : (s('frequency') as Goal['frequency']),
      direction, startDate: s('startDate')!, endDate: s('endDate'), status: (s('status') as Goal['status']) ?? 'active',
    })
    done()
  }

  return (
    <form onSubmit={submit}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Goal name *"><input name="name" required defaultValue={init.name} autoFocus placeholder="e.g. Walk every day" /></Field>
        <Field label="Category"><input name="category" defaultValue={init.category} list="goal-cats" placeholder="Health, Fitness, Growth…" /></Field>
        <datalist id="goal-cats">{[...new Set(db.goals.map(g => g.category))].map(c => <option key={c} value={c} />)}</datalist>
        <Field label="Measured by" className="col-span-2">
          <select value={source} onChange={e => changeSource(e.target.value)}>{sources.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </Field>
        {!isWeight && (
          <Field label="Direction">
            <select value={dir} onChange={e => setDir(e.target.value as Goal['direction'])}>
              <option value="atLeast">At least</option><option value="atMost">At most</option>
            </select>
          </Field>
        )}
        <div className="grid grid-cols-[1fr_5rem] gap-2">
          <Field label="Target *">
            <input type="number" name="target" required min={0} step="any"
              defaultValue={init.target == null ? undefined : isWeight ? Math.round(toUnit(db, init.target) * 10) / 10 : init.target} />
          </Field>
          <Field label="Unit">
            {fixedUnit != null
              ? <input value={fixedUnit} readOnly aria-readonly tabIndex={-1} className="bg-slate-50 dark:bg-slate-800" />
              : <select name="unit" defaultValue={init.unit ?? 'min'}><option value="min">min</option><option value="h">hours</option></select>}
          </Field>
        </div>
        {!isWeight && (
          <Field label="Every">
            <select name="frequency" defaultValue={init.frequency ?? 'daily'}>
              <option value="daily">Day</option><option value="weekly">Week</option><option value="monthly">Month</option><option value="long-term">Whole goal period</option>
            </select>
          </Field>
        )}
        <Field label="Status">
          <select name="status" defaultValue={init.status ?? 'active'}><option value="active">Active</option><option value="paused">Paused</option><option value="archived">Archived</option></select>
        </Field>
        <Field label="Start date *"><input type="date" name="startDate" required defaultValue={init.startDate ?? today()} /></Field>
        <Field label={isWeight ? 'Target date' : 'End date'}><input type="date" name="endDate" defaultValue={init.endDate} /></Field>
      </div>
      {type === 'calories' && (
        <p className="mt-2 text-xs text-slate-500">Calorie needs are personal. Very low targets (below about 1,200 kcal a day) should be discussed with a health professional.</p>
      )}
      <FormFooter onCancel={done} onDelete={init.id ? () => del('goals', init.id!, `goal "${init.name}"`) && done() : undefined} />
    </form>
  )
}
