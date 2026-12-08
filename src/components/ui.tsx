import { Check, ChevronLeft, ChevronRight, CircleDashed, Clock, SkipForward, Trash2, X, type LucideIcon } from 'lucide-react'
import { useEffect, useRef, type ReactElement, type ReactNode } from 'react'
import { ResponsiveContainer } from 'recharts'
import type { Status } from '../types.ts'
import { addDays, today } from '../utils/date.ts'

export function Card({ title, icon: Icon, action, children, className = '' }:
  { title?: ReactNode; icon?: LucideIcon; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-semibold">{Icon && <Icon size={18} className="text-indigo-500" aria-hidden />}{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-bold">{title}</h1>
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  )
}

/** Opens as a modal when mounted; Esc or a backdrop click closes it. */
export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} onClose={onClose} onMouseDown={e => e.target === ref.current && onClose()}
      className="m-auto max-h-[90vh] w-[min(40rem,calc(100%-1.5rem))] rounded-xl bg-white p-0 text-slate-900 shadow-xl dark:bg-slate-900 dark:text-slate-100">
      <div className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export const Field = ({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) =>
  <label className={`block ${className}`}><span className="label">{label}</span>{children}</label>

export function FormFooter({ onCancel, onDelete, note }: { onCancel: () => void; onDelete?: () => void; note?: string }) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2">
      {onDelete && <button type="button" className="btn text-red-600 dark:text-red-400" onClick={onDelete}><Trash2 size={14} />Delete</button>}
      {note && <span className="text-xs text-slate-500">{note}</span>}
      <span className="flex-1" />
      <button type="button" className="btn" onClick={onCancel}>Cancel</button>
      <button className="btn btn-primary">Save</button>
    </div>
  )
}

/** Reads a submitted form: empty fields become undefined, never 0. */
export function fd(form: HTMLFormElement) {
  const f = new FormData(form)
  const s = (k: string) => String(f.get(k) ?? '').trim() || undefined
  return { s, n: (k: string) => (s(k) == null ? undefined : Number(s(k))) }
}

export function Progress({ value, max, tone = 'bg-indigo-500', label }: { value: number; max: number; tone?: string; label?: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0 // anything over a limit of 0 is full
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}
      className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
      <div className={`h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

/** label, value / target and a bar; `limit` turns the bar red once the value goes over the target */
export function Meter({ label, value, target, unit, limit, children }:
  { label: string; value?: number; target?: number; unit: string; limit?: boolean; children?: ReactNode }) {
  const over = limit && target != null && (value ?? 0) > target
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-slate-600 dark:text-slate-300">
          {value == null ? '—' : Math.round(value).toLocaleString()}{target != null && ` / ${target.toLocaleString()}`} {unit}
        </span>
      </div>
      {target != null
        ? <Progress value={value ?? 0} max={target} tone={over ? 'bg-red-500' : 'bg-indigo-500'} label={label} />
        : <p className="text-xs text-slate-500">No daily target set</p>}
      {children}
    </div>
  )
}

export const Stat = ({ label, value, sub }: { label: string; value: ReactNode; sub?: ReactNode }) => (
  <div className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
    <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
    <div className="text-lg font-semibold tabular-nums">{value}</div>
    {sub && <div className="text-xs text-slate-500 dark:text-slate-400">{sub}</div>}
  </div>
)

export const Empty = ({ children }: { children: ReactNode }) => <p className="muted py-6 text-center">{children}</p>

const TONES = {
  green: 'bg-green-100 text-green-800 dark:bg-green-900/50 dark:text-green-300',
  amber: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-300',
  red: 'bg-red-100 text-red-800 dark:bg-red-900/50 dark:text-red-300',
  slate: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300',
  blue: 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300',
  violet: 'bg-violet-100 text-violet-800 dark:bg-violet-900/50 dark:text-violet-300',
}
export const Badge = ({ tone = 'slate', children }: { tone?: keyof typeof TONES; children: ReactNode }) =>
  <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${TONES[tone]}`}>{children}</span>

const STATUS: Record<Status, [string, keyof typeof TONES, LucideIcon]> = {
  pending: ['Pending', 'blue', Clock], completed: ['Completed', 'green', Check], partial: ['Partial', 'amber', CircleDashed],
  skipped: ['Skipped', 'slate', SkipForward], missed: ['Missed', 'red', X],
}
export const STATUSES = Object.keys(STATUS) as Status[]
export function StatusBadge({ status }: { status: Status }) {
  const [label, tone, Icon] = STATUS[status]
  return <Badge tone={tone}><Icon size={12} aria-hidden />{label}</Badge>
}

export function DateNav({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  return (
    <div className="flex items-center gap-1">
      <button className="btn-icon" aria-label="Previous day" onClick={() => onChange(addDays(value, -1))}><ChevronLeft size={18} /></button>
      <input type="date" aria-label="Date" value={value} onChange={e => e.target.value && onChange(e.target.value)} className="w-auto" />
      <button className="btn-icon" aria-label="Next day" onClick={() => onChange(addDays(value, 1))}><ChevronRight size={18} /></button>
      {value !== today() && <button className="btn" onClick={() => onChange(today())}>Today</button>}
    </div>
  )
}

export function ChartBox({ children, height = 220 }: { children: ReactElement; height?: number }) {
  return <div style={{ height }} className="text-xs text-slate-500"><ResponsiveContainer>{children}</ResponsiveContainer></div>
}
export const axis = { tick: { fill: 'currentColor', fontSize: 11 }, stroke: 'currentColor', strokeOpacity: 0.3 }
export const tip = { contentStyle: { background: 'var(--tt-bg)', border: '1px solid var(--tt-border)', borderRadius: 8 } }

export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).replace(/-/g, ' ')
