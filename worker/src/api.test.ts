import { readFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { beforeEach, describe, expect, it } from 'vitest'
import { REPORTS_TO_HIDE, WRITES_PER_HOUR, handle, ipHash, type DB, type Deps, type Env, type Stmt } from './api'

/** D1 look-alike over node:sqlite */
function fakeD1(): DB {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'))
  const stmt = (sql: string, args: unknown[] = []): Stmt => {
    const p = () => db.prepare(sql)
    const a = args as (string | number | null)[]
    return {
      bind: (...v) => stmt(sql, v),
      first: async <T,>() => ((p().get(...a) as T) ?? null),
      all: async <T,>() => ({ results: p().all(...a) as T[] }),
      run: async () => ({ meta: { changes: Number(p().run(...a).changes) } }),
    }
  }
  return { prepare: (sql) => stmt(sql) }
}

const ORIGIN = 'https://cjmckee.github.io'
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

let env: Env
let deps: Deps
let ids: number
let clock: Date

beforeEach(() => {
  env = { DB: fakeD1(), TURNSTILE_SECRET: 'secret', IP_SALT: 'salt', ALLOWED_ORIGINS: `${ORIGIN},http://localhost:5173` }
  ids = 0
  clock = new Date('2026-12-20T15:00:00Z')
  deps = {
    venueIds: new Set(['central-park', 'riverside-96']),
    verify: async (token) => token === 'ok',
    now: () => clock,
    newId: () => `r${++ids}`,
  }
})

function call(method: string, path: string, opts: { device?: string; body?: unknown; ip?: string; origin?: string } = {}) {
  const headers: Record<string, string> = { Origin: opts.origin ?? ORIGIN, 'CF-Connecting-IP': opts.ip ?? '203.0.113.5' }
  if (opts.device) headers['X-Device-Id'] = opts.device
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  const req = new Request(`https://api.example${path}`, { method, headers, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) })
  return handle(req, env, deps)
}

const put = (device: string, review: Record<string, unknown>, token = 'ok', ip?: string) =>
  call('PUT', '/reviews', { device, ip, body: { token, review: { venueId: 'central-park', ...review } } })

describe('reviews API', () => {
  it('adds a review and lists it, marked as mine only for the author', async () => {
    const res = await put(A, { overall: 4, aspects: { courts: 5 }, comment: '  Nets were up  ', name: 'Cody' })
    expect(res.status).toBe(200)
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN)
    const saved = await res.json()
    expect(saved).toMatchObject({ id: 'r1', overall: 4, aspects: { courts: 5 }, comment: 'Nets were up', name: 'Cody', mine: true })

    const mine = await (await call('GET', '/reviews?venue=central-park', { device: A })).json()
    expect(mine.reviews[0].mine).toBe(true)
    expect(mine.summary).toEqual({ count: 1, overall: 4, aspects: { courts: { avg: 5, count: 1 } } })

    const theirs = await (await call('GET', '/reviews?venue=central-park', { device: B })).json()
    expect(theirs.reviews[0].mine).toBeUndefined()
    expect(JSON.stringify(theirs)).not.toContain('owner')
  })

  it('one review per device per venue: a second PUT edits it', async () => {
    await put(A, { overall: 2 })
    const res = await put(A, { overall: 5, comment: 'Better than I said' })
    expect((await res.json()).id).toBe('r1')
    const list = await (await call('GET', '/reviews?venue=central-park')).json()
    expect(list.reviews).toHaveLength(1)
    expect(list.summary.overall).toBe(5)
  })

  it('averages per venue in /summary', async () => {
    await put(A, { overall: 5, aspects: { value: 2 } })
    await put(B, { overall: 2 })
    await call('PUT', '/reviews', { device: A, body: { token: 'ok', review: { venueId: 'riverside-96', overall: 3 } } })
    const s = await (await call('GET', '/summary')).json()
    expect(s['central-park']).toEqual({ count: 2, overall: 3.5, aspects: { value: { avg: 2, count: 1 } } })
    expect(s['riverside-96'].count).toBe(1)
  })

  it('rejects bad input, unknown venues and failed checks', async () => {
    expect((await put(A, { overall: 6 })).status).toBe(400)
    expect((await put(A, { overall: 3, aspects: { vibes: 4 } })).status).toBe(400)
    expect((await put(A, { overall: 3, comment: 'x'.repeat(601) })).status).toBe(400)
    expect((await call('PUT', '/reviews', { device: A, body: { token: 'ok', review: { venueId: 'nope', overall: 3 } } })).status).toBe(400)
    expect((await put(A, { overall: 3 }, 'bad')).status).toBe(403)
    expect((await call('PUT', '/reviews', { device: 'not-a-uuid', body: { token: 'ok', review: { venueId: 'central-park', overall: 3 } } })).status).toBe(400)
    expect((await call('PUT', '/reviews', { body: { token: 'ok', review: { venueId: 'central-park', overall: 3 } } })).status).toBe(400)
    expect((await call('GET', '/reviews?venue=nope')).status).toBe(404)
  })

  it('only the author device can delete', async () => {
    await put(A, { overall: 4 })
    expect((await call('DELETE', '/reviews/r1', { device: B })).status).toBe(403)
    expect((await call('DELETE', '/reviews/r1', { device: A })).status).toBe(200)
    const list = await (await call('GET', '/reviews?venue=central-park')).json()
    expect(list).toEqual({ summary: null, reviews: [] })
  })

  it(`hides a review after ${REPORTS_TO_HIDE} reports from different people, but its author still sees it`, async () => {
    await put(A, { overall: 1, comment: 'spam' })
    for (let i = 0; i < REPORTS_TO_HIDE; i++) {
      expect((await call('POST', '/reviews/r1/report', { ip: `198.51.100.${i}`, body: { token: 'ok' } })).status).toBe(200)
    }
    const others = await (await call('GET', '/reviews?venue=central-park', { device: B })).json()
    expect(others).toEqual({ summary: null, reviews: [] })
    const author = await (await call('GET', '/reviews?venue=central-park', { device: A })).json()
    expect(author.reviews[0]).toMatchObject({ mine: true, hidden: true })
  })

  it('counts repeat reports from one person once', async () => {
    await put(A, { overall: 1 })
    for (let i = 0; i < REPORTS_TO_HIDE + 1; i++) await call('POST', '/reviews/r1/report', { body: { token: 'ok' } })
    const list = await (await call('GET', '/reviews?venue=central-park')).json()
    expect(list.reviews).toHaveLength(1)
  })

  it('rate limits writes per IP per hour', async () => {
    for (let i = 0; i < WRITES_PER_HOUR; i++) expect((await put(A, { overall: 3 })).status).toBe(200)
    expect((await put(A, { overall: 3 })).status).toBe(429)
    expect((await put(B, { overall: 3 }, 'ok', '192.0.2.9')).status).toBe(200)
    clock = new Date('2026-12-20T16:00:00Z')
    expect((await put(A, { overall: 3 })).status).toBe(200)
  })

  it('answers CORS only for allowed origins', async () => {
    const pre = await call('OPTIONS', '/reviews', { origin: 'http://localhost:5173' })
    expect(pre.status).toBe(204)
    expect(pre.headers.get('Access-Control-Allow-Headers')).toContain('X-Device-Id')
    const other = await call('GET', '/summary', { origin: 'https://evil.example' })
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull()
  })

  it('IP hash changes every day and never contains the IP', async () => {
    const a = await ipHash('203.0.113.5', 'salt', new Date('2026-12-20T01:00:00Z'))
    const b = await ipHash('203.0.113.5', 'salt', new Date('2026-12-20T23:00:00Z'))
    const c = await ipHash('203.0.113.5', 'salt', new Date('2026-12-21T01:00:00Z'))
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(a).not.toContain('203')
  })
})
