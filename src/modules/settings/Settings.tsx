import { Download, HardDrive, LogOut, Palette, RotateCcw, Upload, UserRound } from 'lucide-react'
import { useState, type ChangeEvent } from 'react'
import { Card, Field, PageHeader } from '../../components/ui.tsx'
import { api } from '../../services/api.ts'
import { countEntries, freshDb, migrate } from '../../services/storage.ts'
import { useStore } from '../../store.tsx'
import type { DB, Settings } from '../../types.ts'
import { today } from '../../utils/date.ts'

/** Downloads data as a JSON file the Import button accepts. */
function download(db: DB, name = `lifeos-backup-${today()}.json`) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }))
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}

export default function SettingsPage() {
  const { db, setDb, setSettings, setError, user } = useStore()
  const [msg, setMsg] = useState('')
  // Reload shows the sign-in screen and clears this account's data from the page.
  const signOut = () => api.signOut().then(() => location.reload(), (e: Error) => setError(`Could not sign out: ${e.message}`))
  const sizeKb = Math.round(JSON.stringify(db).length / 1024)

  async function onImport(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    try {
      const next = migrate(JSON.parse(await file.text()))
      if (!confirm(`Replace your current data (${countEntries(db)} items) with "${file.name}" (${countEntries(next)} items)?\n\nYour current data will be downloaded as a backup first.`)) return
      download(db, `lifeos-before-import-${today()}.json`)
      setDb(next)
      setMsg('Backup restored.')
    } catch (err) {
      setMsg(`Import failed: ${(err as Error).message.replace(/\.?$/, '.')} Nothing was changed.`)
    }
  }
  function reset() {
    if (!confirm('Delete ALL data in your account and start fresh?\n\nA backup will be downloaded first.')) return
    download(db, `lifeos-before-reset-${today()}.json`)
    setDb(freshDb())
    setMsg('All data was reset. A backup was downloaded first.')
  }

  return (
    <div className="space-y-4">
      <PageHeader title="Settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Preferences" icon={Palette}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Theme">
              <select value={db.settings.theme} onChange={e => setSettings({ theme: e.target.value as Settings['theme'] })}>
                <option value="system">Match system</option><option value="light">Light</option><option value="dark">Dark</option>
              </select>
            </Field>
            <Field label="Weight unit">
              <select value={db.settings.weightUnit} onChange={e => setSettings({ weightUnit: e.target.value as Settings['weightUnit'] })}>
                <option value="kg">Kilograms (kg)</option><option value="lb">Pounds (lb)</option>
              </select>
            </Field>
          </div>
          <p className="mt-2 text-xs text-slate-500">Weights are stored in kg and converted for display. Each custom tracker has its own unit.</p>
        </Card>

        <Card title="Account" icon={UserRound}>
          <p className="text-sm">Signed in as <strong>{user}</strong>.</p>
          <button className="btn mt-3" onClick={signOut}><LogOut size={16} />Sign out</button>
        </Card>

        <Card title="Your data" icon={HardDrive}>
          <p className="rounded-lg bg-amber-50 p-2 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
            Your data is saved in your account on the LifeOS server ({sizeKb} KB). Export a backup regularly: there is no password reset,
            and the server keeps one copy only.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => download(db)}><Download size={16} />Export backup (JSON)</button>
            <label className="btn">
              <Upload size={16} />Import backup
              <input type="file" accept="application/json,.json" onChange={onImport} className="sr-only" />
            </label>
            <button className="btn text-red-600 dark:text-red-400" onClick={reset}><RotateCcw size={16} />Reset all data</button>
          </div>
          {msg && <p role="status" className="mt-2 text-sm">{msg}</p>}
          <p className="mt-2 text-xs text-slate-500">Imports are checked before anything is replaced. Older backup versions are upgraded automatically. Data format version {db.version}.</p>
        </Card>
      </div>
    </div>
  )
}
