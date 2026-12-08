import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { migrate } from '../src/services/storage.ts'

/** Accounts (users.json) and each account's planner data (<account id>.json) are plain JSON files here. */
const DATA = process.env.LIFEOS_DATA ?? fileURLToPath(new URL('data', import.meta.url))
const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const SESSION_DAYS = 30
const MAX_BODY = 5_000_000

interface Account { id: string; username: string; salt: string; hash: string }
const fail = (status: number, error: string) => Object.assign(new Error(error), { status })
const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>
const hashPassword = async (password: string, salt: string) => (await scryptAsync(password, salt, 64)).toString('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

await mkdir(DATA, { recursive: true, mode: 0o700 })
const file = (name: string) => join(DATA, name)
async function readJson<T>(name: string, empty: T): Promise<T> {
  try { return JSON.parse(await readFile(file(name), 'utf8')) }
  catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return empty; throw e }
}
/** Writes a temp file then renames it, so a crash mid-write never leaves a half-written file. */
async function writeJson(name: string, value: unknown) {
  await writeFile(file(`${name}.tmp`), JSON.stringify(value), { mode: 0o600 })
  await rename(file(`${name}.tmp`), file(name))
}
let writing: Promise<unknown> = Promise.resolve()
/** One change at a time, so two requests never interleave a read-modify-write of the same file. */
function serial<T>(f: () => Promise<T>): Promise<T> {
  const p = writing.then(f)
  writing = p.catch(() => {})
  return p
}

const accounts = await readJson<Account[]>('users.json', [])
// Signs session cookies. Made once and kept, so sign-ins survive a restart. 'wx' never overwrites an existing one.
const secret = await readFile(file('secret'), 'utf8').catch(async () => {
  const s = randomBytes(32).toString('hex')
  await writeFile(file('secret'), s, { flag: 'wx', mode: 0o600 })
  return s
})
const sign = (s: string) => createHmac('sha256', secret).update(s).digest('base64url')
function sessionCookie(id: string) {
  const expires = Date.now() + SESSION_DAYS * 86_400_000
  return `sid=${id}.${expires}.${sign(`${id}.${expires}`)}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_DAYS * 86_400}`
}
function account(req: IncomingMessage) {
  const [id, expires, sig] = /(?:^|;\s*)sid=([^;]*)/.exec(req.headers.cookie ?? '')?.[1].split('.') ?? []
  const a = sig && same(sig, sign(`${id}.${expires}`)) && Number(expires) > Date.now() && accounts.find(x => x.id === id)
  if (!a) throw fail(401, 'Please sign in again.')
  return a
}

async function readBody(req: IncomingMessage) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw fail(415, 'Send JSON.')
  const chunks: Buffer[] = []
  let size = 0
  for await (const c of req as AsyncIterable<Buffer>) {
    if ((size += c.length) > MAX_BODY) throw fail(413, 'The data is too large to save.')
    chunks.push(c)
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw fail(400, 'The request is not valid JSON.') }
}
function credentials(body: { username?: unknown; password?: unknown } | null) {
  const username = String(body?.username ?? '').trim().toLowerCase()
  const password = String(body?.password ?? '')
  if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw fail(400, 'Username must be 3 to 32 letters, numbers, dots, dashes or underscores.')
  if (password.length < 8 || password.length > 200) throw fail(400, 'Password must be 8 to 200 characters.')
  return { username, password }
}

// shortcut: limits by socket address; behind a reverse proxy that is the proxy's address, so read X-Forwarded-For there.
const failedSignIns = new Map<string, number[]>()

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<unknown>
const routes: Record<string, Handler> = {
  async 'POST /api/signup'(req, res) {
    const { username, password } = credentials(await readBody(req))
    return serial(async () => {
      if (accounts.some(a => a.username === username)) throw fail(409, 'That username is taken.')
      const salt = randomBytes(16).toString('hex')
      const a: Account = { id: randomUUID(), username, salt, hash: await hashPassword(password, salt) }
      await writeJson('users.json', [...accounts, a])
      accounts.push(a)
      res.setHeader('set-cookie', sessionCookie(a.id))
      return { username }
    })
  },
  async 'POST /api/login'(req, res) {
    const ip = req.socket.remoteAddress ?? ''
    const recent = (failedSignIns.get(ip) ?? []).filter(t => t > Date.now() - 15 * 60_000)
    if (recent.length >= 10) throw fail(429, 'Too many failed sign-ins. Try again in 15 minutes.')
    const { username, password } = credentials(await readBody(req))
    const a = accounts.find(x => x.username === username)
    if (!a || !same(await hashPassword(password, a.salt), a.hash)) {
      failedSignIns.set(ip, [...recent, Date.now()])
      throw fail(401, 'Wrong username or password.')
    }
    res.setHeader('set-cookie', sessionCookie(a.id))
    return { username }
  },
  async 'POST /api/logout'(_req, res) {
    res.setHeader('set-cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0')
  },
  async 'GET /api/me'(req) { return { username: account(req).username } },
  async 'GET /api/data'(req) { return readJson(`${account(req).id}.json`, { rev: 0, db: null }) },
  async 'PUT /api/data'(req) {
    const { id } = account(req)
    const { rev, db } = (await readBody(req)) ?? {}
    let valid
    try { valid = migrate(db) } catch (e) { throw fail(400, (e as Error).message) }
    return serial(async () => {
      const current = await readJson(`${id}.json`, { rev: 0 })
      if (rev !== current.rev) throw fail(409, 'Your data was changed in another tab or on another device. Reload to get the latest version.')
      await writeJson(`${id}.json`, { rev: rev + 1, db: valid })
      return { rev: rev + 1 }
    })
  },
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2',
}
/** Serves the built app from dist/. It routes with #hash, so every real path is a file there. */
async function serveApp(pathname: string, res: ServerResponse) {
  const target = normalize(join(DIST, pathname === '/' ? 'index.html' : pathname))
  if (!target.startsWith(DIST + sep)) throw fail(404, 'Not found.')
  const body = await readFile(target).catch(() => { throw fail(404, 'Not found. Run npm run build first.') })
  res.writeHead(200, { 'content-type': TYPES[extname(target)] ?? 'application/octet-stream' }).end(body)
}

export const server = createServer(async (req, res) => {
  // x-lifeos lets the app tell this server apart from another app that holds the port.
  res.setHeader('x-lifeos', '1').setHeader('x-content-type-options', 'nosniff').setHeader('x-frame-options', 'DENY')
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  try {
    const route = routes[`${req.method} ${pathname}`]
    if (!route) return pathname.startsWith('/api/') ? res.writeHead(404).end() : await serveApp(pathname, res)
    const body = await route(req, res)
    if (body === undefined) res.writeHead(204).end()
    else res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body))
  } catch (e) {
    const status = (e as { status?: number }).status ?? 500
    if (status === 500) console.error(e)
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: status === 500 ? 'Server error. Check the server log.' : (e as Error).message }))
  }
})

if (import.meta.main) {
  const port = Number(process.env.PORT ?? 4310) // keep in step with vite.config.ts
  server.on('error', (e: NodeJS.ErrnoException) => {
    console.error(e.code === 'EADDRINUSE' ? `Port ${port} is used by another app. Run with PORT=<free port> for both npm start and npm run dev.` : e)
    process.exit(1)
  })
  server.listen(port, () => console.log(`LifeOS on http://localhost:${port} (data in ${DATA})`))
}
