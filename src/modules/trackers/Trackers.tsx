import { Plus } from 'lucide-react'
import { Empty, PageHeader } from '../../components/ui.tsx'
import { useStore } from '../../store.tsx'
import { MetricPanel } from './MetricPanel.tsx'

/** Custom metrics: anything you want to track (blood pressure, screen time, pages read…) without code changes. */
export default function Trackers() {
  const { db, open } = useStore()
  const groups = new Map<string, typeof db.metrics>()
  for (const m of db.metrics.filter(m => m.active)) groups.set(m.category, [...(groups.get(m.category) ?? []), m])
  const inactive = db.metrics.filter(m => !m.active)

  return (
    <div className="space-y-6">
      <PageHeader title="Custom Trackers">
        <button className="btn btn-primary" onClick={() => open({ kind: 'metric', init: {} })}><Plus size={16} />New tracker</button>
      </PageHeader>
      <p className="muted -mt-2">
        Create a tracker for anything: resting heart rate, screen time, pages read, meditation. Trackers appear on the dashboard (daily ones),
        in goals and in reports. Readings (number) are averaged per period; quantities and durations add up; yes/no counts the days marked yes.
      </p>
      {!db.metrics.length && <Empty>No trackers yet.</Empty>}
      {[...groups].map(([group, ms]) => (
        <section key={group}>
          <h2 className="mb-2 font-semibold">{group}</h2>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{ms.map(m => <MetricPanel key={m.id} m={m} />)}</div>
        </section>
      ))}
      {inactive.length > 0 && (
        <details>
          <summary>Inactive trackers ({inactive.length})</summary>
          <div className="mt-2 grid gap-4 md:grid-cols-2 lg:grid-cols-3">{inactive.map(m => <MetricPanel key={m.id} m={m} />)}</div>
        </details>
      )}
    </div>
  )
}
