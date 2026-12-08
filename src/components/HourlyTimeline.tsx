import { Check, CircleDashed, Moon, Plus, SkipForward } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { actualMin, effStatus, interval, plannedMin } from '../services/calc.ts'
import { useStore } from '../store.tsx'
import type { Activity } from '../types.ts'
import { fmtMin, hh, stamp, today } from '../utils/date.ts'
import { Badge, StatusBadge } from './ui.tsx'

const startOf = (a: Activity) => a.plannedStart ?? a.actualStart

/** 24 rows, 00:00–23:00. Items show in the hour they start; longer items leave a "continues" marker in later hours. */
export function HourlyTimeline({ date, scroll }: { date: string; scroll?: boolean }) {
  const { db, open } = useStore()
  const box = useRef<HTMLDivElement>(null)
  const items = db.activities.filter(a => a.date === date).sort((a, b) => (startOf(a) ?? '').localeCompare(startOf(b) ?? ''))
  const nowHour = date === today() ? new Date().getHours() : -1
  const now = stamp()

  useEffect(() => {
    const row = box.current?.querySelector<HTMLElement>('[data-now]')
    if (scroll && box.current && row) box.current.scrollTop = row.offsetTop - 8
  }, [scroll])

  function addAt(h: number) {
    const [s, e] = [hh(h), hh(h + 1)]
    const past = `${date}T${s.slice(0, 2)}:59` < now // a past hour is most likely being recorded, not planned
    open({ kind: 'activity', init: past ? { date, actualStart: s, actualEnd: e, status: 'completed' } : { date, plannedStart: s, plannedEnd: e, status: 'pending' } })
  }

  const unscheduled = items.filter(a => !startOf(a))
  return (
    <div ref={box} className={`relative divide-y divide-slate-100 dark:divide-slate-800 ${scroll ? 'max-h-[36rem] overflow-y-auto pr-1' : ''}`}>
      {unscheduled.length > 0 && (
        <div className="flex gap-3 py-1.5">
          <div className="w-12 shrink-0 pt-1 text-xs text-slate-500">Any time</div>
          <div className="min-w-0 flex-1 space-y-1">{unscheduled.map(a => <Chip key={a.id} a={a} />)}</div>
        </div>
      )}
      {Array.from({ length: 24 }, (_, h) => {
        const here = items.filter(a => startOf(a) && +startOf(a)!.slice(0, 2) === h)
        const cont = items.filter(a => { const r = interval(a); return r && r[0] < h * 60 && r[1] > h * 60 && Math.floor(r[0] / 60) !== h })
        return (
          <div key={h} data-now={h === nowHour || undefined} className={`flex gap-3 py-1.5 ${h === nowHour ? 'bg-indigo-50/70 dark:bg-indigo-950/30' : ''}`}>
            <div className="w-12 shrink-0 pt-1 text-xs tabular-nums text-slate-500">{hh(h)}</div>
            <div className="min-w-0 flex-1 space-y-1">
              {here.map(a => <Chip key={a.id} a={a} />)}
              {cont.map(a => (
                <button key={a.id} onClick={() => open({ kind: 'activity', init: a })}
                  className="block w-full truncate border-l-2 border-slate-300 pl-2 text-left text-xs text-slate-400 dark:border-slate-600">
                  ↳ {a.name} continues
                </button>
              ))}
            </div>
            <button className="btn-icon self-start" aria-label={`Add activity at ${hh(h)}`} title="Add activity" onClick={() => addAt(h)}><Plus size={16} /></button>
          </div>
        )
      })}
    </div>
  )
}

function Chip({ a }: { a: Activity }) {
  const { db, put, open } = useStore()
  const c = db.categories.find(x => x.id === a.categoryId)
  const st = effStatus(a)
  const am = actualMin(a)
  const set = (status: Activity['status']) => put('activities', { ...a, status })
  return (
    <div className="flex items-start gap-1 rounded-lg border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-900"
      style={{ borderLeft: `4px solid ${c?.color ?? '#94a3b8'}` }}>
      <button className="min-w-0 flex-1 text-left" onClick={() => open({ kind: 'activity', init: a })}>
        <div className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
          {c?.kind === 'sleep' && <Badge tone="blue"><Moon size={12} aria-hidden />Rest</Badge>}
          <span>{a.name}</span>
          {a.actualName && a.actualName !== a.name && <span className="font-normal text-slate-500">→ {a.actualName}</span>}
          <StatusBadge status={st} />
          {!a.plannedStart && <Badge tone="violet">Unplanned</Badge>}
        </div>
        <div className="text-xs text-slate-500">
          {c?.name ?? 'No category'}
          {a.plannedStart && ` · Plan ${a.plannedStart}–${a.plannedEnd ?? '?'} (${fmtMin(plannedMin(a))})`}
          {(a.actualStart || am != null) && ` · Actual ${a.actualStart ? `${a.actualStart}–${a.actualEnd ?? '?'} ` : ''}(${fmtMin(am)})`}
        </div>
        {a.notes && <div className="truncate text-xs italic text-slate-500">{a.notes}</div>}
      </button>
      {(st === 'pending' || st === 'missed') && <>
        <button className="btn-icon" title="Mark completed" aria-label={`Mark ${a.name} completed`} onClick={() => set('completed')}><Check size={16} /></button>
        <button className="btn-icon" title="Mark partially completed" aria-label={`Mark ${a.name} partial`} onClick={() => set('partial')}><CircleDashed size={16} /></button>
        <button className="btn-icon" title="Mark skipped" aria-label={`Mark ${a.name} skipped`} onClick={() => set('skipped')}><SkipForward size={16} /></button>
      </>}
    </div>
  )
}
