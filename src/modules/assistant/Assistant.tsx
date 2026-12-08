import { Bot, Send } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Card } from '../../components/ui.tsx'
import { byMoment, dailyTarget, dayStats, effStatus, fmtGoal, fmtW, goalProgress, periodStats, sum, actualMin } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { DB } from '../../types.ts'
import { addDays, fmtDate, fmtMin, monthEnd, monthStart, parse, today, weekStart } from '../../utils/date.ts'

const week = () => [weekStart(today()), addDays(weekStart(today()), 6)] as const

/** Predefined questions answered with local calculations only. Free text is matched to the closest question by keywords. */
const QUESTIONS: { q: string; keys: string[]; answer: (db: DB) => string }[] = [
  {
    q: 'What did I do yesterday?', keys: ['yesterday'],
    answer: db => {
      const y = addDays(today(), -1)
      const acts = db.activities.filter(a => a.date === y)
      if (!acts.length) return `No activities recorded for ${fmtDate(y)}.`
      const s = dayStats(db, y)
      return `${fmtDate(y)}: ${acts.map(a => `${a.actualName ?? a.name} (${effStatus(a)}${actualMin(a) ? `, ${fmtMin(actualMin(a))}` : ''})`).join('; ')}. ` +
        `Completed ${s.completed} of ${s.planned} planned items.`
    },
  },
  {
    q: 'How much water have I had today?', keys: ['water', 'hydrat'],
    answer: db => {
      const ml = dayStats(db, today()).waterMl, t = dailyTarget(db, 'water')?.target
      if (ml == null) return 'No water logged today yet.'
      return `${ml} ml so far today${t ? `, ${Math.round((ml / t) * 100)}% of your ${t} ml target (${Math.max(0, t - ml)} ml to go)` : ''}.`
    },
  },
  {
    q: 'What did I eat today?', keys: ['eat', 'ate', 'food', 'meal'],
    answer: db => {
      const f = db.foods.filter(x => x.date === today())
      return f.length ? `Today: ${f.map(x => `${x.name}${x.calories != null ? ` (${x.estimated ? '~' : ''}${x.calories} kcal)` : ''}`).join(', ')}.` : 'Nothing logged today yet.'
    },
  },
  {
    q: 'How many calories have I had today?', keys: ['calorie', 'kcal'],
    answer: db => {
      const s = dayStats(db, today()), t = dailyTarget(db, 'calories')?.target
      if (s.calories == null) return 'No calories logged today.'
      return `${Math.round(s.calories)} kcal${t ? ` of your ${t} kcal target (${Math.round(t - s.calories)} remaining)` : ''}${s.estimated ? '. Some values are estimates.' : '.'}`
    },
  },
  {
    q: 'How much time did I spend working?', keys: ['work'],
    answer: db => {
      const ids = new Set(db.categories.filter(c => /work/i.test(c.name) && !/household/i.test(c.name)).map(c => c.id))
      const mins = (from: string, to: string) => sum(db.activities.filter(a => ids.has(a.categoryId ?? '') && a.date >= from && a.date <= to).map(actualMin))
      const [f, t] = week()
      return `Work today: ${fmtMin(mins(today(), today()))}. This week: ${fmtMin(mins(f, t))}.`
    },
  },
  {
    q: 'Did I complete my exercise target?', keys: ['exercise', 'workout', 'gym'],
    answer: db => {
      const kind = new Map(db.categories.map(c => [c.id, c.kind]))
      const goals = db.goals.filter(g => g.status === 'active' && (g.source === 'exerciseDays' || kind.get(g.source.split(':')[1]) === 'exercise'))
      const s = dayStats(db, today())
      if (!goals.length) return `You have no exercise goal. Exercise today: ${fmtMin(s.exerciseMin)}.`
      return goals.map(g => { const p = goalProgress(db, g); return `${g.name}: ${fmtGoal(db, g, p.value)} of ${fmtGoal(db, g, g.target)} — ${p.met ? 'met' : 'not met yet'}.` }).join(' ')
    },
  },
  {
    q: 'How much weight have I lost this month?', keys: ['weight', 'lost', 'lose', 'kg', 'lb'],
    answer: db => {
      const w = db.weights.filter(x => x.date >= monthStart(today()) && x.date <= monthEnd(today())).sort((a, b) => a.date.localeCompare(b.date))
      if (w.length < 2) return 'At least two weigh-ins this month are needed to measure a change.'
      const d = w.at(-1)!.kg - w[0].kg
      return `From ${fmtW(db, w[0].kg)} on ${fmtDate(w[0].date)} to ${fmtW(db, w.at(-1)!.kg)} on ${fmtDate(w.at(-1)!.date)}: ${d < 0 ? 'lost' : 'gained'} ${fmtW(db, Math.abs(d))}.`
    },
  },
  {
    q: 'Which activities did I miss this week?', keys: ['miss', 'skip'],
    answer: db => {
      const m = periodStats(db, ...week()).missed
      return m.length ? `Missed this week: ${m.map(a => `${a.name} (${fmtDate(a.date)})`).join(', ')}.` : 'Nothing missed this week.'
    },
  },
  {
    q: 'How consistent was I this week?', keys: ['consistent', 'consisten', 'streak', 'habit'],
    answer: db => {
      const p = periodStats(db, ...week())
      return `${p.days.length} day(s) so far: daily goals met ${p.goalRate ?? '—'}% of the time, exercise on ${p.exerciseDays} day(s), sleep logged on ${p.sleepDays} night(s)` +
        `${p.productivity != null ? `, average productivity ${Math.round(p.productivity)}%` : ''}.`
    },
  },
  {
    q: 'How many soft drinks did I have this week?', keys: ['soft', 'cool', 'soda', 'coke', 'pepsi', 'sugary'],
    answer: db => {
      const all = db.foods.filter(f => f.drink === 'Soft drink').sort(byMoment)
      const [f, t] = week()
      const n = all.filter(x => x.date >= f && x.date <= t).length
      const last = all.filter(x => x.date <= today()).at(-1)?.date
      const since = last && Math.round((parse(today()).getTime() - parse(last).getTime()) / 864e5)
      return `${n} soft drink${n === 1 ? '' : 's'} this week. ` +
        (last == null ? 'None logged so far.' : since ? `Last one on ${fmtDate(last)}: ${since} day${since === 1 ? '' : 's'} without one.` : 'You had one today.')
    },
  },
  {
    q: 'How much did I sleep last night?', keys: ['sleep', 'slept', 'night'],
    answer: db => {
      const m = dayStats(db, today()).sleepMin
      return m == null ? 'No sleep recorded for last night.' : `You slept ${fmtMin(m)}.`
    },
  },
]

export default function Assistant() {
  const { db } = useStore()
  const [log, setLog] = useState<{ q: string; a: string }[]>([])

  function ask(q: string) {
    const text = q.toLowerCase()
    const best = QUESTIONS.map(x => ({ x, score: x.keys.filter(k => text.includes(k)).length })).sort((a, b) => b.score - a.score)[0]
    const a = best.score ? best.x.answer(db) : `I can only answer questions about your recorded data, such as: ${QUESTIONS.map(x => `"${x.q}"`).join(', ')}`
    setLog(l => [...l, { q, a }])
  }
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const input = e.currentTarget.elements.namedItem('q') as HTMLInputElement
    if (input.value.trim()) ask(input.value.trim())
    input.value = ''
  }

  return (
    <Card title="Ask about your data" icon={Bot}>
      <p className="muted mb-3">Answers are calculated in your browser from your own entries. Nothing is sent anywhere.</p>
      <div className="mb-3 flex flex-wrap gap-2">{QUESTIONS.map(x => <button key={x.q} className="btn text-xs" onClick={() => ask(x.q)}>{x.q}</button>)}</div>
      <div className="space-y-3" aria-live="polite">
        {log.map((m, i) => (
          <div key={i} className="space-y-1 text-sm">
            <p className="ml-auto w-fit max-w-[85%] rounded-lg bg-indigo-600 px-3 py-1.5 text-white">{m.q}</p>
            <p className="w-fit max-w-[85%] rounded-lg bg-slate-100 px-3 py-1.5 dark:bg-slate-800">{m.a}</p>
          </div>
        ))}
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input name="q" placeholder="e.g. how much water today?" aria-label="Your question" />
        <button className="btn btn-primary" aria-label="Ask"><Send size={16} /></button>
      </form>
    </Card>
  )
}
