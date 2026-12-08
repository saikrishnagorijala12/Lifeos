import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3'
import { createHash, createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'
import { migrate } from '../src/services/storage.ts'

const BUCKET = process.env.LIFEOS_BUCKET
/** Without a bucket, everything is kept as JSON files in this folder. */
const DATA = process.env.LIFEOS_DATA ?? fileURLToPath(new URL('data', import.meta.url))
const DIST = fileURLToPath(new URL('../dist', import.meta.url))
const SESSION_DAYS = 30
const MAX_BODY = 5_000_000
// The bucket is only used on Amplify, which is HTTPS-only. Locally, http://<LAN ip> needs cookies without Secure.
const SECURE = BUCKET ? '; Secure' : ''

interface Account { id: string; username: string; salt: string; hash: string }
const fail = (status: number, error: string) => Object.assign(new Error(error), { status })
const scryptAsync = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>
const hashPassword = async (password: string, salt: string) => (await scryptAsync(password, salt, 64)).toString('hex')
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b))

/** Holds users.json (accounts), <account id>.json (each account's data) and secret (signs cookies). */
interface Store {
  get(name: string): Promise<{ text: string; tag: string } | null>
  /** Writes only if the object is still at `tag` (null: must not exist yet). False when another write got there first. */
  put(name: string, text: string, tag: string | null): Promise<boolean>
}

/** S3 for Amplify, where server instances come and go and share nothing but the bucket. */
function s3Store(bucket: string): Store {
  // A custom endpoint means a local S3 stand-in (e.g. MinIO), which needs path-style URLs.
  const s3 = new S3Client({ region: process.env.LIFEOS_REGION, forcePathStyle: Boolean(process.env.AWS_ENDPOINT_URL_S3) })
  return {
    async get(name) {
      try {
        const r = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: name }))
        return { text: await r.Body!.transformToString(), tag: r.ETag! }
      } catch (e) {
        if ((e as Error).name === 'NoSuchKey') return null
        throw e
      }
    },
    async put(name, text, tag) {
      try {
        await s3.send(new PutObjectCommand({ Bucket: bucket, Key: name, Body: text, ContentType: 'application/json', ...(tag ? { IfMatch: tag } : { IfNoneMatch: '*' }) }))
        return true
      } catch (e) {
        // 412: changed since we read it. 409: another write to it was in progress.
        if (['PreconditionFailed', 'ConditionalRequestConflict'].includes((e as Error).name)) return false
        throw e
      }
    },
  }
}

/** Plain files for running locally. */
async function fileStore(dir: string): Promise<Store> {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const path = (name: string) => join(dir, name)
  async function get(name: string) {
    try {
      const text = await readFile(path(name), 'utf8')
      return { text, tag: createHash('sha256').update(text).digest('base64url') }
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null
      throw e
    }
  }
  let writing: Promise<unknown> = Promise.resolve()
  return {
    get,
    // One write at a time, so no other request can change the file between the check and the write.
    // Temp file + rename, so a crash never leaves half a file.
    put(name, text, tag) {
      const p = writing.then(async () => {
        if (((await get(name))?.tag ?? null) !== tag) return false
        await writeFile(path(`${name}.tmp`), text, { mode: 0o600 })
        await rename(path(`${name}.tmp`), path(name))
        return true
      })
      writing = p.catch(() => {})
      return p
    },
  }
}

export const store = BUCKET ? s3Store(BUCKET) : await fileStore(DATA)
export const STORAGE = BUCKET ? `s3://${BUCKET}` : DATA
async function readJson<T>(name: string, empty: T) {
  const found = await store.get(name)
  return { value: found ? (JSON.parse(found.text) as T) : empty, tag: found?.tag ?? null }
}
const accounts = async () => (await readJson<Account[]>('users.json', [])).value

// Signs session cookies. Made once and kept, so sign-ins survive restarts and work on every instance.
async function loadSecret() {
  const found = await store.get('secret')
  if (found) return found.text
  await store.put('secret', randomBytes(32).toString('hex'), null) // false if another instance made one first: use theirs
  return (await store.get('secret'))!.text
}
// Loaded on first use, not at startup: a storage problem then fails that request with a readable error (and is
// retried on the next one) instead of crashing the server into blank 500s.
let secret: Promise<string> | undefined
const getSecret = () => (secret ??= loadSecret().catch(e => { secret = undefined; throw e }))
const sign = async (s: string) => createHmac('sha256', await getSecret()).update(s).digest('base64url')
async function sessionCookie(id: string) {
  const expires = Date.now() + SESSION_DAYS * 86_400_000
  return `sid=${id}.${expires}.${await sign(`${id}.${expires}`)}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_DAYS * 86_400}${SECURE}`
}
async function account(req: IncomingMessage) {
  const [id, expires, sig] = /(?:^|;\s*)sid=([^;]*)/.exec(req.headers.cookie ?? '')?.[1].split('.') ?? []
  const a = sig && same(sig, await sign(`${id}.${expires}`)) && Number(expires) > Date.now() && (await accounts()).find(x => x.id === id)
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

// Keyed by username, not IP: behind Amplify's CDN every request comes from the same proxy address.
// shortcut: counted in memory per server instance (Amplify may run several), so the limit is approximate; keep counts in the store if that matters.
const failedSignIns = new Map<string, number[]>()

type Handler = (req: IncomingMessage, res: ServerResponse) => Promise<unknown>
const routes: Record<string, Handler> = {
  async 'POST /api/signup'(req, res) {
    const { username, password } = credentials(await readBody(req))
    const salt = randomBytes(16).toString('hex')
    const a: Account = { id: randomUUID(), username, salt, hash: await hashPassword(password, salt) }
    for (let attempt = 0; attempt < 10; attempt++) { // retry when another sign-up changed the list between our read and write
      // Random wait, so sign-ups that collided don't collide again on the retry.
      if (attempt) await new Promise(r => setTimeout(r, Math.random() * 50 * attempt))
      const { value: list, tag } = await readJson<Account[]>('users.json', [])
      if (list.some(x => x.username === username)) throw fail(409, 'That username is taken.')
      if (await store.put('users.json', JSON.stringify([...list, a]), tag)) {
        res.setHeader('set-cookie', await sessionCookie(a.id))
        return { username }
      }
    }
    throw fail(503, 'Too many sign-ups at once. Try again.')
  },
  async 'POST /api/login'(req, res) {
    const { username, password } = credentials(await readBody(req))
    const recent = (failedSignIns.get(username) ?? []).filter(t => t > Date.now() - 15 * 60_000)
    if (recent.length >= 10) throw fail(429, 'Too many failed sign-ins for this username. Try again in 15 minutes.')
    const a = (await accounts()).find(x => x.username === username)
    if (!a || !same(await hashPassword(password, a.salt), a.hash)) {
      failedSignIns.set(username, [...recent, Date.now()])
      throw fail(401, 'Wrong username or password.')
    }
    res.setHeader('set-cookie', await sessionCookie(a.id))
    return { username }
  },
  async 'POST /api/logout'(_req, res) {
    res.setHeader('set-cookie', 'sid=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0')
  },
  async 'GET /api/me'(req) { return { username: (await account(req)).username } },
  async 'GET /api/data'(req) { return (await readJson(`${(await account(req)).id}.json`, { rev: 0, db: null })).value },
  async 'PUT /api/data'(req) {
    const { id } = await account(req)
    const { rev, db } = (await readBody(req)) ?? {}
    let valid
    try { valid = migrate(db) } catch (e) { throw fail(400, (e as Error).message) }
    const { value: current, tag } = await readJson(`${id}.json`, { rev: 0 })
    // The conditional put also catches a save from another instance landing between our read and write.
    if (rev !== current.rev || !(await store.put(`${id}.json`, JSON.stringify({ rev: rev + 1, db: valid }), tag)))
      throw fail(409, 'Your data was changed in another tab or on another device. Reload to get the latest version.')
    return { rev: rev + 1 }
  },
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2',
}
let page: string | undefined
/** The Amplify bundle has no dist/ folder, so it hands over index.html to serve at "/". */
export const setPage = (html: string) => { page = html }

/** Serves the built app from dist/. It routes with #hash, so every real path is a file there. */
async function serveApp(pathname: string, res: ServerResponse) {
  if (pathname === '/' && page) return res.writeHead(200, { 'content-type': TYPES['.html'] }).end(page)
  const target = normalize(join(DIST, pathname === '/' ? 'index.html' : pathname))
  if (!target.startsWith(DIST + sep)) throw fail(404, 'Not found.')
  const body = await readFile(target).catch(() => { throw fail(404, 'Not found. Run npm run build first.') })
  res.writeHead(200, { 'content-type': TYPES[extname(target)] ?? 'application/octet-stream' }).end(body)
}

export const server = createServer(async (req, res) => {
  // x-lifeos lets the app tell this server apart from another app that holds the port.
  // no-store: a CDN (Amplify) must never cache one account's answer and hand it to someone else.
  res.setHeader('x-lifeos', '1').setHeader('cache-control', 'no-store').setHeader('x-content-type-options', 'nosniff').setHeader('x-frame-options', 'DENY')
  const { pathname } = new URL(req.url ?? '/', 'http://localhost')
  try {
    const route = routes[`${req.method} ${pathname}`]
    if (!route) return pathname.startsWith('/api/') ? res.writeHead(404).end() : await serveApp(pathname, res)
    const body = await route(req, res)
    if (body === undefined) res.writeHead(204).end()
    else res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body))
  } catch (e) {
    const status = (e as { status?: number }).status ?? 500
    if (status === 500) console.error(e)
    res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify({ error: status === 500 ? `Server error (${(e as Error).name}). Check the server log.` : (e as Error).message }))
  }
})
