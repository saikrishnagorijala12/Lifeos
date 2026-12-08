// All dates are local 'YYYY-MM-DD' strings and times 'HH:MM', so string comparison sorts correctly.
const pad = (n: number) => String(n).padStart(2, '0')

export const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
export const today = () => iso(new Date())
export const nowTime = () => { const d = new Date(); return `${pad(d.getHours())}:${pad(d.getMinutes())}` }
/** 'YYYY-MM-DDTHH:MM' for comparing moments as strings */
export const stamp = () => `${today()}T${nowTime()}`
export const hh = (h: number) => `${pad(h % 24)}:00`

export const addDays = (s: string, n: number) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d) }
export const weekStart = (s: string) => { const d = parse(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return iso(d) } // Monday
export const monthStart = (s: string) => s.slice(0, 8) + '01'
export const addMonths = (s: string, n: number) => { const d = parse(monthStart(s)); d.setMonth(d.getMonth() + n); return iso(d) }
export const monthEnd = (s: string) => addDays(addMonths(s, 1), -1)
export const range = (from: string, to: string) => { const out: string[] = []; for (let d = from; d <= to; d = addDays(d, 1)) out.push(d); return out }

export const toMin = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5)
/** minutes from a to b; b earlier than a means it ends the next day. Equal or missing times give undefined. */
export const span = (a?: string, b?: string) => (a && b ? (toMin(b) - toMin(a) + 1440) % 1440 || undefined : undefined)

export const fmtDate = (s: string, opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
  parse(s).toLocaleDateString(undefined, opts)
export const fmtMin = (m?: number) => {
  if (m == null) return '—'
  const r = Math.round(m)
  return r >= 60 ? `${Math.floor(r / 60)}h${r % 60 ? ` ${r % 60}m` : ''}` : `${r}m`
}
export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8) // randomUUID needs https, which a phone on the LAN dev server lacks
