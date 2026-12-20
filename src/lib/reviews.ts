// Ratings and comments: types and input rules shared by the site and the Worker in worker/.
// Keep this file free of DOM and Worker APIs so both sides (and the tests) can import it.

export const ASPECTS = [
  { key: 'courts', label: 'Courts', hint: 'Surface, nets, lines' },
  { key: 'booking', label: 'Booking', hint: 'Getting a court' },
  { key: 'value', label: 'Value', hint: 'Worth the price' },
] as const

export type AspectKey = (typeof ASPECTS)[number]['key']
export type Aspects = Partial<Record<AspectKey, number>>

export const LIMITS = { comment: 600, name: 30 } as const

/** What a player sends: one rating per device per venue */
export interface ReviewInput {
  venueId: string
  overall: number
  aspects: Aspects
  comment?: string
  name?: string
}

/** What the API returns */
export interface Review extends ReviewInput {
  id: string
  createdAt: string
  updatedAt: string
  /** written from this device */
  mine?: boolean
  /** hidden after reports, only ever returned to its author */
  hidden?: boolean
}

export interface Avg {
  avg: number
  count: number
}

export interface VenueSummary {
  count: number
  overall: number
  aspects: Partial<Record<AspectKey, Avg>>
}

export type Summaries = Record<string, VenueSummary>

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

/** Device ids are random v4 UUIDs made by the browser */
export const isDeviceId = (s: unknown): s is string => typeof s === 'string' && UUID.test(s)

const isStars = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1 && n <= 5

/** Trim, drop control and zero-width characters (keep line breaks), squeeze blank lines */
export function cleanText(s: string): string {
  // oxlint-disable-next-line no-control-regex -- stripping control characters is the point
  const junk = /[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g
  return s
    .replace(/\r\n?/g, '\n')
    .replace(junk, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export type Checked<T> = { ok: true; value: T } | { ok: false; error: string }

/** Validate a review from an untrusted client. Text is cleaned, empty text becomes undefined. */
export function checkReview(raw: unknown, venueIds: ReadonlySet<string>): Checked<ReviewInput> {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'Missing review' }
  const r = raw as Record<string, unknown>
  if (typeof r.venueId !== 'string' || !venueIds.has(r.venueId)) return { ok: false, error: 'Unknown venue' }
  if (!isStars(r.overall)) return { ok: false, error: 'Pick 1 to 5 stars' }
  const aspects: Aspects = {}
  if (r.aspects !== undefined) {
    if (!r.aspects || typeof r.aspects !== 'object') return { ok: false, error: 'Bad aspect ratings' }
    for (const [k, v] of Object.entries(r.aspects)) {
      if (!ASPECTS.some((a) => a.key === k)) return { ok: false, error: `Unknown aspect ${k}` }
      if (v === null || v === undefined) continue
      if (!isStars(v)) return { ok: false, error: 'Aspect ratings are 1 to 5 stars' }
      aspects[k as AspectKey] = v
    }
  }
  const text = (key: 'comment' | 'name') => {
    const v = r[key]
    if (v === undefined || v === null) return { ok: true as const, value: undefined }
    if (typeof v !== 'string') return { ok: false as const, error: `Bad ${key}` }
    const t = key === 'name' ? cleanText(v).replace(/\s+/g, ' ') : cleanText(v)
    if (t.length > LIMITS[key]) return { ok: false as const, error: key === 'name' ? `Name is over ${LIMITS.name} characters` : `Comment is over ${LIMITS.comment} characters` }
    return { ok: true as const, value: t || undefined }
  }
  const comment = text('comment')
  if (!comment.ok) return comment
  const name = text('name')
  if (!name.ok) return name
  return { ok: true, value: { venueId: r.venueId, overall: r.overall, aspects, comment: comment.value, name: name.value } }
}

/** "4.3" */
export const fmtStars = (n: number) => (Math.round(n * 10) / 10).toFixed(1)
