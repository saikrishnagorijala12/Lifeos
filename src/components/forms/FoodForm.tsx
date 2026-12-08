import { useMemo, useState, type FormEvent } from 'react'
import { byMoment } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { DRINKS, MEALS, SOFT_DRINK, type FoodEntry, type FoodItem, type Meal } from '../../types.ts'
import { nowTime, today, uid } from '../../utils/date.ts'
import { cap, fd, Field, FormFooter } from '../ui.tsx'

const NUTRIENTS = [['calories', 'Calories (kcal)'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)'], ['fiber', 'Fiber (g)']] as const
const strings = (o: object) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v == null ? '' : String(v)]))

export const mealForTime = (t: string): Meal => {
  const h = +t.slice(0, 2)
  return h < 5 ? 'late-night-snack' : h < 11 ? 'breakfast' : h < 12 ? 'morning-snack' : h < 15 ? 'lunch' : h < 18 ? 'evening-snack' : h < 22 ? 'dinner' : 'late-night-snack'
}

/** Logs a food/drink entry, or edits a saved food when `item` is set. Picking a saved food fills the form; changing the quantity then rescales its nutrients. */
export function FoodForm({ init, done, item }: { init: Partial<FoodEntry & FoodItem>; done: () => void; item?: boolean }) {
  const { db, put, del } = useStore()
  const isDrink = init.drink != null
  const [v, setV] = useState<Record<string, string>>(() => strings({ ...init, unit: init.unit ?? (isDrink ? 'ml' : undefined) }))
  const [base, setBase] = useState<Partial<FoodItem>>(init)
  const [typePicked, setTypePicked] = useState(false) // once the type is chosen by hand, the name no longer changes it
  const set = (k: string) => (e: { target: { value: string } }) => setV(x => ({ ...x, [k]: e.target.value }))

  const saved = db.foodItems.filter(i => (i.drink != null) === isDrink).sort((a, b) => +!!b.favorite - +!!a.favorite || a.name.localeCompare(b.name))
  const recent = useMemo(() => {
    const seen = new Set<string>()
    return [...db.foods].sort(byMoment).reverse()
      .filter(f => (f.drink != null) === isDrink && !seen.has(f.name.toLowerCase()) && seen.add(f.name.toLowerCase())).slice(0, 15)
  }, [db.foods, isDrink])

  function pick(key: string) {
    const [kind, id] = key.split(':')
    const src = kind === 'item' ? saved.find(i => i.id === id) : recent.find(f => f.id === id)
    if (!src) return
    const { name, drink, quantity, unit, calories, protein, carbs, fat, fiber, estimated } = src
    setBase(src)
    setV(x => ({ ...x, ...strings({ name, drink, quantity, unit, calories, protein, carbs, fat, fiber }), estimated: estimated ? 'true' : '' }))
  }
  function setQuantity(q: string) {
    const next: Record<string, string> = { ...v, quantity: q }
    if (base.quantity && Number(q) > 0)
      for (const [k] of NUTRIENTS) if (base[k] != null) next[k] = String(Math.round((base[k]! * Number(q) / base.quantity) * 10) / 10)
    setV(next)
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const { s, n } = fd(e.currentTarget)
    const name = s('name')!
    const common = {
      name, drink: isDrink ? s('drink') ?? 'Other' : SOFT_DRINK.test(name) ? 'Soft drink' : undefined, quantity: n('quantity'), unit: s('unit'),
      calories: n('calories'), protein: n('protein'), carbs: n('carbs'), fat: n('fat'), fiber: n('fiber'), estimated: v.estimated === 'true' || undefined,
    }
    if (item) {
      put('foodItems', { id: init.id ?? uid(), ...common, favorite: v.favorite === 'true' || undefined })
      return done()
    }
    put('foods', { id: init.id ?? uid(), ...common, date: s('date')!, time: s('time'), meal: s('meal') as Meal, notes: s('notes') })
    if (v.save === 'true' && !db.foodItems.some(i => i.name.toLowerCase() === common.name.toLowerCase())) put('foodItems', { id: uid(), ...common })
    done()
  }
  const check = (k: string, label: string) => (
    <label className="flex items-center gap-2 text-sm">
      <input type="checkbox" checked={v[k] === 'true'} onChange={e => setV(x => ({ ...x, [k]: e.target.checked ? 'true' : '' }))} />{label}
    </label>
  )

  return (
    <form onSubmit={submit} className="space-y-3">
      {!item && (saved.length > 0 || recent.length > 0) && (
        <select aria-label="Fill from a saved or recent item" value="" onChange={e => pick(e.target.value)}>
          <option value="">Fill from my {isDrink ? 'drinks' : 'foods'} or recent…</option>
          {saved.length > 0 && <optgroup label="Saved">{saved.map(i => <option key={i.id} value={`item:${i.id}`}>{i.favorite ? '★ ' : ''}{i.name}</option>)}</optgroup>}
          {recent.length > 0 && <optgroup label="Recent">{recent.map(f => <option key={f.id} value={`recent:${f.id}`}>{f.name}</option>)}</optgroup>}
        </select>
      )}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label={isDrink ? 'Drink *' : 'Food *'} className="col-span-2"><input name="name" required value={v.name ?? ''} autoFocus onChange={e => {
          const name = e.target.value
          setV(x => ({ ...x, name, ...(isDrink && !typePicked && { drink: SOFT_DRINK.test(name) ? 'Soft drink' : init.drink ?? '' }) }))
        }} /></Field>
        {isDrink && (
          <Field label="Type" className="col-span-2 sm:col-span-1">
            <select name="drink" value={v.drink || 'Other'} onChange={e => { setTypePicked(true); set('drink')(e) }}>{DRINKS.map(d => <option key={d}>{d}</option>)}</select>
          </Field>
        )}
        <Field label="Quantity"><input type="number" name="quantity" min={0} step="any" value={v.quantity ?? ''} onChange={e => setQuantity(e.target.value)} /></Field>
        <Field label="Unit"><input name="unit" value={v.unit ?? ''} onChange={set('unit')} placeholder={isDrink ? 'ml' : 'g, cup, piece'} list="units" /></Field>
        <datalist id="units">{['g', 'ml', 'cup', 'piece', 'slice', 'bowl', 'tbsp', 'serving'].map(u => <option key={u} value={u} />)}</datalist>
        {!item && <>
          <Field label="Meal"><select name="meal" defaultValue={init.meal ?? mealForTime(init.time ?? nowTime())}>{MEALS.map(m => <option key={m} value={m}>{cap(m)}</option>)}</select></Field>
          <Field label="Date *"><input type="date" name="date" required defaultValue={init.date ?? today()} /></Field>
          <Field label="Time"><input type="time" name="time" defaultValue={init.time ?? nowTime()} /></Field>
        </>}
      </div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
        {NUTRIENTS.map(([k, label]) => <Field key={k} label={label}><input type="number" name={k} min={0} step="any" value={v[k] ?? ''} onChange={set(k)} /></Field>)}
      </div>
      <p className="text-xs text-slate-500">Leave a value blank when you don't know it. Nothing is filled in for you.</p>
      {!isDrink && SOFT_DRINK.test(v.name ?? '') && <p className="text-xs text-slate-500">This will be saved as a soft drink, so it counts toward drink goals.</p>}
      <div className="flex flex-wrap gap-4">
        {check('estimated', 'Values are estimates')}
        {item ? check('favorite', 'Favourite') : !init.id && check('save', `Save to my ${isDrink ? 'drinks' : 'foods'}`)}
      </div>
      {!item && <Field label="Notes"><input name="notes" defaultValue={init.notes} /></Field>}
      <FormFooter onCancel={done} onDelete={init.id ? () => del(item ? 'foodItems' : 'foods', init.id!, `"${init.name}"`) && done() : undefined} />
    </form>
  )
}
