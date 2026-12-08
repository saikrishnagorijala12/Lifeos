import { Coffee, Copy, Pencil, Plus, Star, Utensils } from 'lucide-react'
import { useState } from 'react'
import { Bar, BarChart, Tooltip, XAxis, YAxis } from 'recharts'
import { axis, Badge, Card, cap, ChartBox, DateNav, Empty, Meter, PageHeader, Stat, tip } from '../../components/ui.tsx'
import { byMoment, dailyTarget, dayStats, sum } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import { MEALS, type FoodEntry } from '../../types.ts'
import { nowTime, today, uid } from '../../utils/date.ts'

const g = (v?: number) => (v == null ? '—' : `${Math.round(v * 10) / 10} g`)

export default function Nutrition() {
  const { db, open, put } = useStore()
  const [date, setDate] = useState(today())
  const s = dayStats(db, date)
  const entries = db.foods.filter(f => f.date === date).sort(byMoment)
  const cal = dailyTarget(db, 'calories'), protein = dailyTarget(db, 'protein')
  const byMeal = MEALS.map(m => ({ meal: cap(m), kcal: sum(entries.filter(e => e.meal === m).map(e => e.calories)) })).filter(x => x.kcal != null)
  const items = [...db.foodItems].sort((a, b) => +!!b.favorite - +!!a.favorite || a.name.localeCompare(b.name))
  const target = (source: 'calories' | 'protein', existing = source === 'calories' ? cal : protein) =>
    open({ kind: 'goal', init: existing ?? { name: `Daily ${source}`, category: 'Nutrition', source, frequency: 'daily', direction: source === 'calories' ? 'atMost' : 'atLeast' } })
  const logAgain = (e: FoodEntry) => put('foods', { ...e, id: uid(), date: today(), time: nowTime() })

  return (
    <div className="space-y-4">
      <PageHeader title="Food & Nutrition">
        <DateNav value={date} onChange={setDate} />
        <button className="btn btn-primary" onClick={() => open({ kind: 'food', init: { date } })}><Utensils size={16} />Log food</button>
        <button className="btn" onClick={() => open({ kind: 'food', init: { date, drink: 'Tea' } })}><Coffee size={16} />Log drink</button>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Day summary">
          <div className="space-y-3">
            <Meter label="Calories" value={s.calories} target={cal?.target} unit="kcal" limit={cal?.direction === 'atMost'} />
            <Meter label="Protein" value={s.protein} target={protein?.target} unit="g" />
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Stat label="Remaining" value={cal && s.calories != null ? `${Math.round(cal.target - s.calories)} kcal` : '—'} />
              <Stat label="Carbs" value={g(s.carbs)} /><Stat label="Fat" value={g(s.fat)} /><Stat label="Fiber" value={g(s.fiber)} />
            </div>
            {s.estimated && <p className="text-xs text-amber-700 dark:text-amber-400">Includes estimated values (marked ~).</p>}
            <div className="flex gap-2">
              <button className="btn" onClick={() => target('calories')}>{cal ? 'Edit' : 'Set'} calorie target</button>
              <button className="btn" onClick={() => target('protein')}>{protein ? 'Edit' : 'Set'} protein target</button>
            </div>
          </div>
        </Card>
        <Card title="Calories by meal">
          {byMeal.length ? (
            <ChartBox>
              <BarChart data={byMeal} layout="vertical" margin={{ left: 20 }}>
                <XAxis type="number" {...axis} /><YAxis type="category" dataKey="meal" {...axis} width={110} />
                <Tooltip {...tip} cursor={{ fillOpacity: 0.1 }} /><Bar dataKey="kcal" fill="#f97316" radius={4} maxBarSize={28} />
              </BarChart>
            </ChartBox>
          ) : <Empty>No calories logged for this day.</Empty>}
        </Card>
      </div>

      <Card title="What you ate and drank">
        {!entries.length && <Empty>Nothing logged for this day yet.</Empty>}
        {MEALS.filter(m => entries.some(e => e.meal === m)).map(m => (
          <div key={m} className="mb-3">
            <h3 className="mb-1 text-sm font-semibold">{cap(m)}</h3>
            <ul className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
              {entries.filter(e => e.meal === m).map(e => (
                <li key={e.id} className="flex items-center gap-2 py-1.5">
                  <button className="min-w-0 flex-1 text-left hover:text-indigo-600" onClick={() => open({ kind: 'food', init: e })}>
                    <span className="font-medium">{e.name}</span> {e.drink && <Badge tone="blue">{e.drink}</Badge>}
                    <span className="text-slate-500"> {e.quantity != null && `${e.quantity} ${e.unit ?? ''}`} {e.time && `· ${e.time}`}</span>
                  </button>
                  <span className="whitespace-nowrap text-right tabular-nums text-slate-600 dark:text-slate-300">
                    {e.estimated && '~'}{e.calories ?? '—'} kcal · P {g(e.protein)}
                  </span>
                  <button className="btn-icon" title="Log again now" aria-label={`Log ${e.name} again now`} onClick={() => logAgain(e)}><Copy size={14} /></button>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </Card>

      <Card title="My foods & drinks" action={
        <div className="flex gap-1">
          <button className="btn" onClick={() => open({ kind: 'foodItem', init: {} })}><Plus size={14} />Food</button>
          <button className="btn" onClick={() => open({ kind: 'foodItem', init: { drink: 'Tea' } })}><Plus size={14} />Drink</button>
        </div>
      }>
        {items.length ? (
          <ul className="grid gap-2 sm:grid-cols-2">
            {items.map(i => (
              <li key={i.id} className="flex items-center gap-2 rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-800">
                <button className="btn-icon" aria-label={i.favorite ? `Unfavourite ${i.name}` : `Favourite ${i.name}`} onClick={() => put('foodItems', { ...i, favorite: !i.favorite || undefined })}>
                  <Star size={16} className={i.favorite ? 'fill-amber-400 text-amber-500' : ''} />
                </button>
                <span className="min-w-0 flex-1 truncate">{i.name} <span className="text-slate-500">{i.quantity != null && `${i.quantity} ${i.unit ?? ''}`} · {i.estimated && '~'}{i.calories ?? '—'} kcal</span></span>
                <button className="btn px-2 py-0.5 text-xs" onClick={() => {
                  const { id: _id, favorite: _f, ...rest } = i
                  open({ kind: 'food', init: { ...rest, date } })
                }}>Log</button>
                <button className="btn-icon" aria-label={`Edit ${i.name}`} onClick={() => open({ kind: 'foodItem', init: i })}><Pencil size={14} /></button>
              </li>
            ))}
          </ul>
        ) : <Empty>Save foods you eat often here, or tick "Save to my foods" when logging.</Empty>}
      </Card>
    </div>
  )
}
