import { CheckCircle2 } from 'lucide-react'
import { Progress } from '../../components/ui.tsx'
import { fmtGoal, goalProgress } from '../../services/calc.ts'
import { useStore } from '../../store.tsx'
import type { Goal } from '../../types.ts'
import { today } from '../../utils/date.ts'

/** Compact goal progress row used on the dashboard and in reports. */
export function GoalBar({ g, date = today() }: { g: Goal; date?: string }) {
  const { db } = useStore()
  const p = goalProgress(db, g, date)
  const limit = g.direction === 'atMost' && g.source !== 'weight'
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-1">
          {p.met && <CheckCircle2 size={14} className="text-green-600" aria-label="Met" />}{g.name}
        </span>
        <span className="tabular-nums text-slate-600 dark:text-slate-300">{fmtGoal(db, g, p.value)} / {fmtGoal(db, g, g.target)}</span>
      </div>
      <Progress value={limit ? (p.value ?? 0) : p.pct} max={limit ? g.target : 100} label={g.name}
        tone={limit && !p.met && p.value != null ? 'bg-red-500' : p.met ? 'bg-green-500' : 'bg-indigo-500'} />
    </div>
  )
}
