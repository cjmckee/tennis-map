import { describe, expect, it } from 'vitest'
import { venues } from '../../data/venues'
import type { Venue } from '../types'

// The bar a venue has to clear to be on the map. See DATA.md.
// Hard rules fail the build. Change them deliberately, not to let one venue in.

/** A source check older than this is stale and must be redone */
const MAX_AGE_MONTHS = 12
const TODAY = new Date('2026-12-05')
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// NYC's five boroughs, roughly. Anything outside is a typo in lat/lng.
const NYC = { south: 40.49, north: 40.92, west: -74.26, east: -73.69 }

const each = (name: string, check: (v: Venue) => string | undefined) =>
  it(name, () => {
    const bad = venues.map((v) => [v.id, check(v)]).filter(([, msg]) => msg)
    expect(bad, bad.map(([id, msg]) => `${id}: ${msg}`).join('\n')).toEqual([])
  })

describe('data quality: where it is', () => {
  each('pin is verified (dataset, geocoded address or checked by hand)', (v) =>
    v.coordsVerified ? undefined : 'approximate pin',
  )
  each('pin is inside NYC', (v) =>
    v.lat > NYC.south && v.lat < NYC.north && v.lng > NYC.west && v.lng < NYC.east ? undefined : `${v.lat},${v.lng}`,
  )
  each('has a street address, neighborhood and borough', (v) => (v.address && v.neighborhood && v.borough ? undefined : 'missing'))
  each('has at least one transit stop', (v) => (v.transit?.length ? undefined : 'no transit'))
})

describe('data quality: when you can play', () => {
  each('has structured hours or a price table (unless closed for now)', (v) =>
    v.closedUntil || v.openHours?.length || v.rates?.length ? undefined : 'hours unknown',
  )
  each('seasons sit on real calendar dates', (v) => {
    const all = [v.season, ...v.booking.map((o) => o.season), ...(v.rates ?? []).map((t) => t.season)]
    const bad = all.filter((s) => s && !s.rule && !/^\d\d-\d\d$/.test(s.from + '') && !/^\d\d-\d\d$/.test(s.to + ''))
    return bad.length ? 'bad season date' : undefined
  })
})

describe('data quality: how to book and what it costs', () => {
  each('anyone can book (no unconfirmed access)', (v) => (v.unconfirmed ? v.unconfirmed : undefined))
  each('every non-walk-on option has a way to act (link, phone or email)', (v) => {
    const dead = v.booking.filter((o) => o.verb !== 'Walk on' && !o.url && !o.phone && !o.email)
    return dead.length ? `${dead.map((o) => o.verb).join(', ')} has no link, phone or email` : undefined
  })
  each('no unconfirmed prices', (v) =>
    v.booking.some((o) => 'unconfirmed' in o.price && o.price.unconfirmed) ? 'unconfirmed price' : undefined,
  )
  each('an unpublished price comes with a phone number to ask', (v) =>
    v.booking.some((o) => o.price.kind === 'unpublished' && !o.phone) ? 'unpublished price, no phone' : undefined,
  )
  each('online booking says how far ahead, or links to a public live calendar', (v) =>
    v.booking.some(
      (o) => /online|app/i.test(o.verb) && !o.window && !o.nycParksId && o.availability !== 'possible' && !o.rules.some((r) => /ahead/.test(r)),
    )
      ? 'online option with no booking window'
      : undefined,
  )
})

describe('data quality: embeds', () => {
  // Only embed a booking platform's own embeddable page, never a scraped or proxied one
  const ALLOWED = [/^https:\/\/www\.catchcorner\.com\/facility-page\/embedded\/rental\/[\w-]+$/]
  each('embeds come from an allow-listed booking platform over https', (v) => {
    const bad = v.booking.filter((o) => o.embedUrl && !ALLOWED.some((re) => re.test(o.embedUrl!)))
    return bad.length ? bad.map((o) => o.embedUrl).join(', ') : undefined
  })
})

describe('data quality: provenance', () => {
  each('source says when and where it was checked, within 12 months', (v) => {
    const m = v.source.match(/^Checked ([A-Z][a-z]{2}) (\d{4}) · .+/)
    if (!m) return `source "${v.source}" not in "Checked Mon YYYY · Where" form`
    const checked = new Date(Number(m[2]), MONTHS.indexOf(m[1]), 1)
    const age = (TODAY.getFullYear() - checked.getFullYear()) * 12 + TODAY.getMonth() - checked.getMonth()
    return age > MAX_AGE_MONTHS ? `checked ${age} months ago` : undefined
  })
  each('links to an official page (website or booking link)', (v) =>
    v.website || v.booking.some((o) => o.url) ? undefined : 'no official link',
  )
})

describe('data quality: copy rules', () => {
  it('ids are unique', () => {
    const ids = venues.map((v) => v.id)
    expect(ids.length).toBe(new Set(ids).size)
  })
  each('tagline is one sentence ending in a period', (v) => (/^[^.]+\.$/.test(v.tagline.replace(/St\./g, 'St')) ? undefined : v.tagline))
  each('no semicolons anywhere', (v) => (JSON.stringify(v).includes(';') ? 'has a semicolon' : undefined))
  each('rules and heads-ups are phrases without periods', (v) => {
    const lines = [...v.booking.flatMap((o) => o.rules), ...(v.headsUp ?? []).map((h) => h.text)]
    const bad = lines.filter((l) => /\.$/.test(l))
    return bad.length ? bad.join(' | ') : undefined
  })
})
