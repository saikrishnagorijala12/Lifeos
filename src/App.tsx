import { BarChart3, CalendarClock, GlassWater, LayoutDashboard, ListChecks, Scale, Settings, SlidersHorizontal, Target, Utensils } from 'lucide-react'
import { useEffect, useState } from 'react'
import { FormHost } from './components/forms/FormHost.tsx'
import Activities from './modules/activities/Activities.tsx'
import Dashboard from './modules/dashboard/Dashboard.tsx'
import Fitness from './modules/fitness/Fitness.tsx'
import Goals from './modules/goals/Goals.tsx'
import Water from './modules/hydration/Water.tsx'
import Nutrition from './modules/nutrition/Nutrition.tsx'
import Planner from './modules/planner/Planner.tsx'
import Reports from './modules/reports/Reports.tsx'
import SettingsPage from './modules/settings/Settings.tsx'
import Trackers from './modules/trackers/Trackers.tsx'
import { useStore } from './store.tsx'

const PAGES = [
  ['dashboard', 'Dashboard', LayoutDashboard, Dashboard],
  ['planner', 'Daily Planner', CalendarClock, Planner],
  ['activities', 'Activity Tracker', ListChecks, Activities],
  ['nutrition', 'Food & Nutrition', Utensils, Nutrition],
  ['water', 'Water Tracker', GlassWater, Water],
  ['fitness', 'Weight & Fitness', Scale, Fitness],
  ['trackers', 'Custom Trackers', SlidersHorizontal, Trackers],
  ['goals', 'Goals & Targets', Target, Goals],
  ['reports', 'Reports & Insights', BarChart3, Reports],
  ['settings', 'Settings', Settings, SettingsPage],
] as const

const fromHash = () => location.hash.slice(1) || 'dashboard'

export default function App() {
  const { db, error, setError, user } = useStore()
  const [page, setPage] = useState(fromHash)

  useEffect(() => {
    const onHash = () => { setPage(fromHash()); scrollTo(0, 0) }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [])

  useEffect(() => {
    const t = db.settings.theme
    document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches))
  }, [db.settings.theme])

  const Page = (PAGES.find(p => p[0] === page) ?? PAGES[0])[3]
  return (
    <div className="min-h-screen md:flex">
      <nav aria-label="Main" className="sticky top-0 z-10 flex gap-1 overflow-x-auto border-b border-slate-200 bg-white p-2 md:h-screen md:w-56 md:shrink-0 md:flex-col md:border-r md:border-b-0 dark:border-slate-800 dark:bg-slate-900">
        <div className="hidden px-3 py-3 text-lg font-bold md:block">
          Life<span className="text-indigo-500">OS</span>
          <a href="#settings" className="block truncate text-xs font-normal text-slate-500">{user}</a>
        </div>
        {PAGES.map(([id, label, Icon]) => (
          <a key={id} href={`#${id}`} aria-current={page === id ? 'page' : undefined}
            className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm ${page === id ? 'bg-indigo-50 font-medium text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300' : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
            <Icon size={18} aria-hidden />{label}
          </a>
        ))}
      </nav>
      <main className="mx-auto w-full max-w-6xl min-w-0 flex-1 p-4 md:p-6">
        {error && (
          <div role="alert" className="mb-4 flex items-start gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
            <span className="flex-1">{error}</span><button className="btn" onClick={() => setError(undefined)}>Dismiss</button>
          </div>
        )}
        <Page />
      </main>
      <FormHost />
    </div>
  )
}
