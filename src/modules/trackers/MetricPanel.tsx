import { Pencil, Plus } from 'lucide-react'
import { Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from 'recharts'
import { axis, Badge, Card, ChartBox, Progress, tip } from '../../components/ui.tsx'
import { byMoment, metricValue, periodOf } from '../../services/calc.ts'
import type { Metric, MetricEntry } from '../../types.ts'
import { useStore } from '../../store.tsx'
import { fmtDate, fmtMin, nowTime, today } from '../../utils/date.ts'

export const fmtMetric = (m: Metric, v: MetricEntry['value'] | undefined) =>
  v == null ? '—' : typeof v === 'boolean' ? (v ? 'Yes' : 'No') : m.type === 'duration' ? fmtMin(Number(v)) : `${v}${m.unit ? ` ${m.unit}` : ''}`

/** Log, chart and history for one custom tracker. Works for any tracker type without code changes. */
export function MetricPanel({ m }: { m: Metric }) {
  const { db, open } = useStore()
  const es = db.metricEntries.filter(e => e.metricId === m.id).sort(byMoment)
  const numeric = m.type !== 'text' && m.type !== 'boolean'
  const [from, to] = periodOf(m.frequency)
  const current = metricValue(db, m, from, to)
  const dates = [...new Set(es.map(e => e.date))].slice(-60)
  const data = numeric ? dates.map(d => ({ date: fmtDate(d, { day: 'numeric', month: 'short' }), value: metricValue(db, m, d, d) })) : []
  const period = { daily: 'today', weekly: 'this week', monthly: 'this month' }[m.frequency]

  return (
    <Card title={m.name} className={m.active ? '' : 'opacity-60'} action={
      <div className="flex gap-1">
        <button className="btn" onClick={() => open({ kind: 'metricEntry', init: { metricId: m.id, date: today(), time: nowTime() } })}><Plus size={14} />Log</button>
        <button className="btn-icon" aria-label={`Edit tracker ${m.name}`} onClick={() => open({ kind: 'metric', init: m })}><Pencil size={16} /></button>
      </div>
    }>
      <div className="mb-2 flex flex-wrap gap-1"><Badge>{m.type}</Badge><Badge>{m.frequency}</Badge>{!m.active && <Badge tone="amber">inactive</Badge>}</div>
      <p className="text-sm">
        Latest: <b>{fmtMetric(m, es.at(-1)?.value)}</b>{es.length > 0 && <span className="muted"> on {fmtDate(es.at(-1)!.date)}</span>}
      </p>
      {m.type !== 'text' && (
        <p className="text-sm">
          {m.type === 'boolean' ? `Days marked yes ${period}` : `${m.type === 'number' ? 'Average' : 'Total'} ${period}`}: <b>{current == null ? '—' : m.type === 'boolean' ? current : fmtMetric(m, Math.round(current * 10) / 10)}</b>
          {m.target != null && <span className="muted"> / target {m.target}</span>}
        </p>
      )}
      {m.target != null && current != null && <div className="mt-1"><Progress value={current} max={m.target} label={`${m.name} target`} /></div>}
      {data.length > 1 && (
        <div className="mt-3"><ChartBox height={130}>
          <LineChart data={data}>
            <XAxis dataKey="date" {...axis} /><YAxis {...axis} width={40} domain={['auto', 'auto']} />
            <Tooltip {...tip} />
            {m.target != null && <ReferenceLine ifOverflow="extendDomain" y={m.target} stroke="#16a34a" strokeDasharray="4 4" />}
            <Line dataKey="value" stroke="#6366f1" strokeWidth={2} dot={false} />
          </LineChart>
        </ChartBox></div>
      )}
      {es.length > 0 && (
        <details className="mt-2">
          <summary>History ({es.length})</summary>
          <ul className="mt-1 max-h-48 divide-y divide-slate-100 overflow-y-auto text-sm dark:divide-slate-800">
            {[...es].reverse().map(e => (
              <li key={e.id}>
                <button className="flex w-full justify-between gap-2 py-1 text-left hover:text-indigo-600" onClick={() => open({ kind: 'metricEntry', init: e })}>
                  <span>{fmtDate(e.date)} {e.time}</span><span className="tabular-nums">{fmtMetric(m, e.value)}</span>
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  )
}
