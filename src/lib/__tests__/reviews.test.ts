import { describe, expect, it } from 'vitest'
import { checkReview, cleanText, isDeviceId, LIMITS } from '../reviews'
import { venues } from '../../data/venues'

const ids = new Set(venues.map((v) => v.id))

describe('review input', () => {
  it('cleans text: control and zero-width characters out, line breaks kept, blank runs squeezed', () => {
    expect(cleanText('  hi\u200b there\u0007\r\n\r\n\r\n\r\nbye  ')).toBe('hi there\n\nbye')
  })

  it('accepts a full review and drops empty text', () => {
    const r = checkReview({ venueId: 'central-park', overall: 5, aspects: { courts: 4, value: null }, comment: '   ', name: ' Cody  M ' }, ids)
    expect(r).toEqual({ ok: true, value: { venueId: 'central-park', overall: 5, aspects: { courts: 4 }, comment: undefined, name: 'Cody M' } })
  })

  it('rejects bad stars, unknown aspects and venues, and long text', () => {
    const base = { venueId: 'central-park', overall: 3 }
    expect(checkReview({ ...base, overall: 0 }, ids).ok).toBe(false)
    expect(checkReview({ ...base, overall: 3.5 }, ids).ok).toBe(false)
    expect(checkReview({ ...base, aspects: { courts: 9 } }, ids).ok).toBe(false)
    expect(checkReview({ ...base, aspects: { vibes: 3 } }, ids).ok).toBe(false)
    expect(checkReview({ ...base, venueId: 'nowhere' }, ids).ok).toBe(false)
    expect(checkReview({ ...base, comment: 'x'.repeat(LIMITS.comment + 1) }, ids).ok).toBe(false)
    expect(checkReview({ ...base, name: 'x'.repeat(LIMITS.name + 1) }, ids).ok).toBe(false)
    expect(checkReview({ ...base, comment: 42 }, ids).ok).toBe(false)
    expect(checkReview(null, ids).ok).toBe(false)
  })

  it('device ids are v4 UUIDs', () => {
    expect(isDeviceId(crypto.randomUUID())).toBe(true)
    expect(isDeviceId('abc')).toBe(false)
  })
})
