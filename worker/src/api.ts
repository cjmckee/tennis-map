// Reviews API. Plain request → response so tests can run it against SQLite in Node.
//
//   GET    /summary                 averages for every venue with ratings
//   GET    /reviews?venue=<id>      one venue's summary and reviews (X-Device-Id marks your own)
//   PUT    /reviews                 add or replace this device's review   { review, token }
//   DELETE /reviews/<id>            delete your own review                (X-Device-Id)
//   POST   /reviews/<id>/report     report a review                       { token }
//
// Privacy: no accounts, no emails, no raw IPs. See schema.sql and PLAN.md.

import { ASPECTS, checkReview, isDeviceId, type Aspects, type Review, type Summaries, type VenueSummary } from '../../src/lib/reviews'

/** The parts of Cloudflare D1 we use (node:sqlite stands in for it in tests) */
export interface DB {
  prepare(sql: string): Stmt
}
export interface Stmt {
  bind(...values: unknown[]): Stmt
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
  run(): Promise<{ meta: { changes?: number } }>
}

export interface Env {
  DB: DB
  /** Turnstile secret key (wrangler secret put TURNSTILE_SECRET) */
  TURNSTILE_SECRET: string
  /** random string for the daily IP hash (wrangler secret put IP_SALT) */
  IP_SALT: string
  /** comma-separated origins allowed to call the API */
  ALLOWED_ORIGINS: string
}

export interface Deps {
  venueIds: ReadonlySet<string>
  /** check a Turnstile token with Cloudflare */
  verify: (token: string, secret: string, ip?: string) => Promise<boolean>
  now: () => Date
  newId: () => string
}

export const WRITES_PER_HOUR = 12
export const REPORTS_TO_HIDE = 3
const MAX_BODY = 8_000
const LIST_LIMIT = 200

export async function verifyTurnstile(token: string, secret: string, ip?: string): Promise<boolean> {
  const body = new FormData()
  body.append('secret', secret)
  body.append('response', token)
  if (ip) body.append('remoteip', ip)
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body })
  if (!res.ok) return false
  const json = (await res.json()) as { success?: boolean }
  return json.success === true
}

const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')

export const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))

/** HMAC of the IP with a secret and today's UTC date: stable for a day, unlinkable across days */
export async function ipHash(ip: string, salt: string, now: Date): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(salt), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${now.toISOString().slice(0, 10)}|${ip}`))
  return hex(sig).slice(0, 32)
}

const ownerOf = (deviceId: string, venueId: string) => sha256(`${deviceId}:${venueId}`)

class HttpError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

interface Row {
  id: string
  venue_id: string
  owner: string
  overall: number
  aspect_courts: number | null
  aspect_booking: number | null
  aspect_value: number | null
  comment: string | null
  name: string | null
  created_at: string
  updated_at: string
  hidden: number
}

function toReview(r: Row, owner?: string): Review {
  const aspects: Aspects = {}
  for (const a of ASPECTS) {
    const v = r[`aspect_${a.key}`]
    if (v != null) aspects[a.key] = v
  }
  const out: Review = {
    id: r.id,
    venueId: r.venue_id,
    overall: r.overall,
    aspects,
    comment: r.comment ?? undefined,
    name: r.name ?? undefined,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }
  if (owner && r.owner === owner) out.mine = true
  if (r.hidden) out.hidden = true
  return out
}

const SUMMARY_SQL = `SELECT venue_id, COUNT(*) AS n, AVG(overall) AS overall,
  AVG(aspect_courts) AS courts, COUNT(aspect_courts) AS courts_n,
  AVG(aspect_booking) AS booking, COUNT(aspect_booking) AS booking_n,
  AVG(aspect_value) AS value, COUNT(aspect_value) AS value_n
  FROM reviews WHERE hidden = 0`

function toSummary(r: Record<string, number>): VenueSummary {
  const s: VenueSummary = { count: r.n, overall: r.overall, aspects: {} }
  for (const a of ASPECTS) if (r[`${a.key}_n`]) s.aspects[a.key] = { avg: r[a.key], count: r[`${a.key}_n`] }
  return s
}

async function summaries(db: DB): Promise<Summaries> {
  const { results } = await db.prepare(`${SUMMARY_SQL} GROUP BY venue_id`).all<Record<string, number> & { venue_id: string }>()
  return Object.fromEntries(results.map((r) => [r.venue_id, toSummary(r)]))
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text()
  if (text.length > MAX_BODY) throw new HttpError(413, 'Too long')
  try {
    const json = JSON.parse(text)
    if (json && typeof json === 'object') return json
  } catch {
    // fall through
  }
  throw new HttpError(400, 'Bad JSON')
}

function deviceFrom(req: Request, required: true): string
function deviceFrom(req: Request, required?: false): string | undefined
function deviceFrom(req: Request, required = false) {
  const d = req.headers.get('X-Device-Id') ?? undefined
  if (d && !isDeviceId(d)) throw new HttpError(400, 'Bad device id')
  if (required && !d) throw new HttpError(400, 'Missing device id')
  return d
}

async function limit(env: Env, ipKey: string, now: Date) {
  const hour = now.toISOString().slice(0, 13)
  await env.DB.prepare('DELETE FROM hits WHERE hour < ?').bind(hour).run()
  const row = await env.DB.prepare('INSERT INTO hits (key, hour, n) VALUES (?, ?, 1) ON CONFLICT (key, hour) DO UPDATE SET n = n + 1 RETURNING n')
    .bind(ipKey, hour)
    .first<{ n: number }>()
  if ((row?.n ?? 0) > WRITES_PER_HOUR) throw new HttpError(429, 'Too many changes, try again in an hour')
}

async function human(env: Env, deps: Deps, token: unknown, ip?: string) {
  if (typeof token !== 'string' || !token || token.length > 2048) throw new HttpError(400, 'Spam check missing, try again')
  if (!(await deps.verify(token, env.TURNSTILE_SECRET, ip))) throw new HttpError(403, 'Spam check failed, try again')
}

function cors(req: Request, env: Env): Record<string, string> {
  const origin = req.headers.get('Origin')
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim())
  if (!origin || !allowed.includes(origin)) return { Vary: 'Origin' }
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET, PUT, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Device-Id',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...headers } })

export async function handle(req: Request, env: Env, deps: Deps): Promise<Response> {
  const c = cors(req, env)
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: c })
  try {
    const res = await route(req, env, deps)
    for (const [k, v] of Object.entries(c)) res.headers.set(k, v)
    return res
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status, c)
    console.error(e)
    return json({ error: 'Something went wrong' }, 500, c)
  }
}

async function route(req: Request, env: Env, deps: Deps): Promise<Response> {
  const url = new URL(req.url)
  const path = url.pathname.replace(/\/+$/, '')
  const ip = req.headers.get('CF-Connecting-IP') ?? undefined
  const now = deps.now()
  const ipKey = () => ipHash(ip ?? 'unknown', env.IP_SALT, now)

  if (req.method === 'GET' && path === '/summary') {
    return json(await summaries(env.DB), 200, { 'Cache-Control': 'public, max-age=60' })
  }

  if (req.method === 'GET' && path === '/reviews') {
    const venueId = url.searchParams.get('venue') ?? ''
    if (!deps.venueIds.has(venueId)) throw new HttpError(404, 'Unknown venue')
    const device = deviceFrom(req)
    const owner = device ? await ownerOf(device, venueId) : ''
    const { results } = await env.DB.prepare(
      `SELECT * FROM reviews WHERE venue_id = ? AND (hidden = 0 OR owner = ?) ORDER BY (comment IS NULL), created_at DESC LIMIT ${LIST_LIMIT}`,
    )
      .bind(venueId, owner)
      .all<Row>()
    const s = await env.DB.prepare(`${SUMMARY_SQL} AND venue_id = ?`).bind(venueId).first<Record<string, number>>()
    return json({ summary: s?.n ? toSummary(s) : null, reviews: results.map((r) => toReview(r, owner)) }, 200, { 'Cache-Control': 'no-store' })
  }

  if (req.method === 'PUT' && path === '/reviews') {
    const device = deviceFrom(req, true)
    const body = await readJson(req)
    const checked = checkReview(body.review, deps.venueIds)
    if (!checked.ok) throw new HttpError(400, checked.error)
    await limit(env, await ipKey(), now)
    await human(env, deps, body.token, ip)
    const r = checked.value
    const owner = await ownerOf(device, r.venueId)
    const at = now.toISOString()
    const row = await env.DB.prepare(
      `INSERT INTO reviews (id, venue_id, owner, overall, aspect_courts, aspect_booking, aspect_value, comment, name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (venue_id, owner) DO UPDATE SET overall = excluded.overall, aspect_courts = excluded.aspect_courts,
         aspect_booking = excluded.aspect_booking, aspect_value = excluded.aspect_value, comment = excluded.comment,
         name = excluded.name, updated_at = excluded.updated_at
       RETURNING *`,
    )
      .bind(deps.newId(), r.venueId, owner, r.overall, r.aspects.courts ?? null, r.aspects.booking ?? null, r.aspects.value ?? null, r.comment ?? null, r.name ?? null, at, at)
      .first<Row>()
    return json(toReview(row!, owner))
  }

  const del = /^\/reviews\/([\w-]{1,64})$/.exec(path)
  if (req.method === 'DELETE' && del) {
    const device = deviceFrom(req, true)
    await limit(env, await ipKey(), now)
    const row = await env.DB.prepare('SELECT venue_id, owner FROM reviews WHERE id = ?').bind(del[1]).first<{ venue_id: string; owner: string }>()
    if (!row) throw new HttpError(404, 'Not found')
    if (row.owner !== (await ownerOf(device, row.venue_id))) throw new HttpError(403, 'Only the device that wrote this can delete it')
    await env.DB.prepare('DELETE FROM reviews WHERE id = ?').bind(del[1]).run()
    await env.DB.prepare('DELETE FROM reports WHERE review_id = ?').bind(del[1]).run()
    return json({ deleted: true })
  }

  const rep = /^\/reviews\/([\w-]{1,64})\/report$/.exec(path)
  if (req.method === 'POST' && rep) {
    const body = await readJson(req)
    const reporter = await ipKey()
    await limit(env, reporter, now)
    await human(env, deps, body.token, ip)
    const exists = await env.DB.prepare('SELECT id FROM reviews WHERE id = ?').bind(rep[1]).first()
    if (!exists) throw new HttpError(404, 'Not found')
    await env.DB.prepare('INSERT OR IGNORE INTO reports (review_id, reporter, created_at) VALUES (?, ?, ?)').bind(rep[1], reporter, now.toISOString()).run()
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM reports WHERE review_id = ?').bind(rep[1]).first<{ n: number }>()
    if ((n?.n ?? 0) >= REPORTS_TO_HIDE) await env.DB.prepare('UPDATE reviews SET hidden = 1 WHERE id = ?').bind(rep[1]).run()
    return json({ reported: true })
  }

  throw new HttpError(404, 'Not found')
}
