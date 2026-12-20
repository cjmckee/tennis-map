// Browser side of ratings and comments. The API is the Cloudflare Worker in worker/.
// Turned off (no section, no requests) unless VITE_REVIEWS_API is set at build time.

import type { Review, ReviewInput, Summaries, VenueSummary } from './reviews'

const API = import.meta.env.VITE_REVIEWS_API?.replace(/\/+$/, '')
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY ?? ''
export const reviewsEnabled = !!API && !!TURNSTILE_SITE_KEY

const DEVICE_KEY = 'tm.device'
let memoryDevice: string | undefined

/** Random id for this browser, so it can edit and delete its own reviews. Not tied to a person. */
export function deviceId(): string {
  try {
    const saved = localStorage.getItem(DEVICE_KEY)
    if (saved) return saved
    const id = crypto.randomUUID()
    localStorage.setItem(DEVICE_KEY, id)
    return id
  } catch {
    // storage unavailable: edits work until the page closes
    return (memoryDevice ??= crypto.randomUUID())
  }
}

/** Device id without creating one, so just reading reviews leaves nothing on the device */
function existingDevice(): string | undefined {
  try {
    return localStorage.getItem(DEVICE_KEY) ?? memoryDevice
  } catch {
    return memoryDevice
  }
}

async function call<T>(method: string, path: string, opts: { body?: unknown; device?: string; cache?: RequestCache } = {}): Promise<T> {
  const headers: Record<string, string> = {}
  if (opts.device) headers['X-Device-Id'] = opts.device
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(`${API}${path}`, { method, headers, cache: opts.cache, body: opts.body === undefined ? undefined : JSON.stringify(opts.body) })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error((json as { error?: string }).error ?? `Error ${res.status}`)
  return json as T
}

/** Averages for every venue. `fresh` skips the browser cache (right after a change). */
export const loadSummaries = (fresh = false) => call<Summaries>('GET', '/summary', { cache: fresh ? 'reload' : undefined })

export const loadReviews = (venueId: string) =>
  call<{ summary: VenueSummary | null; reviews: Review[] }>('GET', `/reviews?venue=${encodeURIComponent(venueId)}`, { device: existingDevice() })

export const saveReview = (review: ReviewInput, token: string) => call<Review>('PUT', '/reviews', { body: { review, token }, device: deviceId() })

export const deleteReview = (id: string) => call<{ deleted: true }>('DELETE', `/reviews/${encodeURIComponent(id)}`, { device: deviceId() })

export const reportReview = (id: string, token: string) => call<{ reported: true }>('POST', `/reviews/${encodeURIComponent(id)}/report`, { body: { token } })
