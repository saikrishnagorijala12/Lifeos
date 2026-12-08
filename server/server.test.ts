import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { freshDb } from '../src/services/storage.ts'

// Files in a temp folder by default; set LIFEOS_BUCKET (and AWS_ENDPOINT_URL_S3 for a local stand-in) to test S3 instead.
process.env.LIFEOS_DATA = await mkdtemp(join(tmpdir(), 'lifeos-test-'))
const { server, store } = await import('./index.ts')
await new Promise<void>(r => server.listen(0, r))
const base = `http://localhost:${(server.address() as AddressInfo).port}/api/`

async function call(method: string, path: string, body?: unknown, cookie = '') {
  const r = await fetch(base + path, { method, headers: { 'content-type': 'application/json', cookie }, body: body === undefined ? undefined : JSON.stringify(body) })
  assert.equal(r.headers.get('x-lifeos'), '1')
  return { status: r.status, cookie: r.headers.get('set-cookie')?.split(';')[0] ?? '', json: (r.status === 204 ? null : await r.json()) as any }
}

test('accounts, sessions and per-account data', async t => {
  t.after(() => server.close())
  assert.equal((await call('GET', 'me')).status, 401)

  const signup = await call('POST', 'signup', { username: 'Bob', password: 'password123' })
  assert.equal(signup.json.username, 'bob')
  const bob = signup.cookie
  assert.equal((await call('POST', 'signup', { username: 'bob', password: 'password123' })).status, 409, 'usernames ignore case')
  assert.equal((await call('POST', 'signup', { username: 'al', password: 'password123' })).status, 400)
  assert.equal((await call('POST', 'signup', { username: 'amy', password: 'short' })).status, 400)

  assert.deepEqual((await call('GET', 'data', undefined, bob)).json, { rev: 0, db: null })
  assert.equal((await call('PUT', 'data', { rev: 0, db: freshDb() }, bob)).json.rev, 1)
  assert.equal((await call('PUT', 'data', { rev: 0, db: freshDb() }, bob)).status, 409, 'a stale tab cannot overwrite newer data')
  assert.equal((await call('PUT', 'data', { rev: 1, db: { version: 1, foods: 'x' } }, bob)).status, 400, 'invalid data is rejected')
  assert.equal((await call('GET', 'data')).status, 401, 'no cookie')
  assert.equal((await call('GET', 'data', undefined, bob.replace(/.$/, c => (c === 'A' ? 'B' : 'A')))).status, 401, 'tampered cookie')

  const amy = (await call('POST', 'signup', { username: 'amy', password: 'password456' })).cookie
  assert.equal((await call('GET', 'data', undefined, amy)).json.db, null, 'accounts do not share data')

  assert.equal((await call('POST', 'login', { username: 'bob', password: 'wrong-pass' })).status, 401)
  const login = await call('POST', 'login', { username: 'BOB', password: 'password123' })
  assert.equal((await call('GET', 'data', undefined, login.cookie)).json.rev, 1)
  assert.ok(!(await store.get('users.json'))!.text.includes('password123'), 'only password hashes are stored')

  for (let i = 0; i < 9; i++) await call('POST', 'login', { username: 'bob', password: 'wrong-pass' })
  assert.equal((await call('POST', 'login', { username: 'bob', password: 'password123' })).status, 429, 'sign-in is locked after 10 failures')
})
