import type { BookingOption, Price, Season, Venue } from './types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

const mmdd = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** "04-01" → "Apr 1" */
export function fmtDay(md: string): string {
  const [m, d] = md.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}`
}

/** Date → "Apr 3" */
export const fmtDate = (d: Date) => fmtDay(mmdd(d))

/** The season's from/to for a given year, applying its rule if it has one */
export function seasonFor(s: Season, year: number): { from: string; to: string } {
  if (s.rule === 'nycParksOff') {
    // Day after the season ends to the day before next year's season starts (wraps the new year)
    const on = seasonFor({ ...s, rule: 'nycParks' }, year)
    const shift = (md: string, days: number) => {
      const [m, d] = md.split('-').map(Number)
      return mmdd(new Date(year, m - 1, d + days))
    }
    return { from: shift(on.to, 1), to: shift(on.from, -1) }
  }
  if (s.rule === 'nycParks') {
    // First Saturday in April
    const apr1 = new Date(year, 3, 1)
    const from = new Date(year, 3, 1 + ((6 - apr1.getDay() + 7) % 7))
    // Thanksgiving is the 4th Thursday of November; the season ends the Sunday before
    const nov1 = new Date(year, 10, 1)
    const thanks = 1 + ((4 - nov1.getDay() + 7) % 7) + 21
    const to = new Date(year, 10, thanks - 4)
    return { from: mmdd(from), to: mmdd(to) }
  }
  return { from: s.from, to: s.to }
}

/** "Apr 4 – Nov 22", with "~" when the dates are rough */
export function fmtSeason(s: Season, d: Date = new Date()): string {
  const { from, to } = seasonFor(s, d.getFullYear())
  return `${s.approx ? '~' : ''}${fmtDay(from)} – ${fmtDay(to)}`
}

export function inSeason(s: Season | undefined, d: Date): boolean {
  if (!s) return true
  const { from, to } = seasonFor(s, d.getFullYear())
  const x = mmdd(d)
  return from <= to ? x >= from && x <= to : x >= from || x <= to
}

/** A booking option is usable today if today is inside its own season, else the venue's */
export function optionOpen(v: Venue, o: BookingOption, d: Date): boolean {
  if (v.closedUntil && d < new Date(`${v.closedUntil}T00:00`)) return false
  return inSeason(o.season ?? v.season, d)
}

export type Tone = 'green' | 'amber' | 'red' | 'gray'

export interface Status {
  label: string
  tone: Tone
  /** someone can play here today */
  open: boolean
}

export function venueStatus(v: Venue, d: Date): Status {
  if (v.closedUntil && d < new Date(`${v.closedUntil}T00:00`)) {
    const [y, m, day] = v.closedUntil.split('-')
    const when = Number(y) > d.getFullYear() + 1 || (m === '01' && day === '01') ? y : fmtDay(`${m}-${day}`)
    return { label: `Closed until ${when}`, tone: 'red', open: false }
  }
  const open = v.booking.some((o) => optionOpen(v, o, d))
  if (!open) {
    const starts = v.booking.map((o) => o.season ?? v.season).filter((s): s is Season => !!s)
    const next = starts.sort((a, b) => nextDate(a, d).getTime() - nextDate(b, d).getTime())[0]
    if (!next) return { label: 'Closed', tone: 'amber', open: false }
    const t = nextDate(next, d)
    return { label: `Opens ${next.approx ? '~' : ''}${fmtDay(mmdd(t))}`, tone: 'amber', open: false }
  }
  if (v.unconfirmed) return { label: 'Unconfirmed', tone: 'gray', open: true }
  return { label: 'Open', tone: 'green', open: true }
}

export function nextDate(s: Season, d: Date): Date {
  const at = (year: number) => {
    const [m, day] = seasonFor(s, year).from.split('-').map(Number)
    return new Date(year, m - 1, day)
  }
  const t = at(d.getFullYear())
  return t < d ? at(d.getFullYear() + 1) : t
}

/** The option to feature as the one solid button: first usable today that isn't walk-on */
export function primaryOption(v: Venue, d: Date): BookingOption | undefined {
  const open = v.booking.filter((o) => optionOpen(v, o, d))
  return open.find((o) => o.verb !== 'Walk on' && (o.url || o.phone || o.email)) ?? undefined
}

export function priceText(p: Price): string {
  if (p.kind === 'free') return 'Free'
  if (p.kind === 'unpublished') return 'Price not published'
  if (p.min === 0 && p.max) return `Free–$${p.max}/hr`
  if (p.max && p.max !== p.min) return `$${p.min}–${p.max}/hr`
  return `$${p.min}/hr`
}

/** Compact price for the list: "Free", "$15/hr", "From $79", or "" */
export function listPrice(v: Venue, d: Date): { text: string; permit: boolean } {
  const usable = v.booking.filter((o) => optionOpen(v, o, d))
  // A price table for today beats an option's all-year range (Prospect Park: $15 in summer, $44+ in winter)
  const table = usable.length ? v.rates?.find((t) => inSeason(t.season, d)) : undefined
  if (table?.rules.length) {
    const prices = table.rules.map((r) => r.price)
    const lo = Math.min(...prices)
    return { text: lo === Math.max(...prices) ? `$${lo}/hr` : `From $${lo}`, permit: usable.some((o) => o.permit) && !usable.some((o) => !o.permit) }
  }
  const pool = usable.length ? usable : v.booking
  const priced = pool.filter((o) => o.price.kind !== 'unpublished')
  if (!priced.length) return { text: '', permit: false }
  const best = priced.reduce((a, b) => (minOf(a.price) <= minOf(b.price) ? a : b))
  const p = best.price
  if (p.kind === 'free' || (p.kind === 'hourly' && p.min === 0)) return { text: 'Free', permit: !!best.permit }
  if (p.kind === 'hourly' && (!p.max || p.max === p.min)) return { text: `$${p.min}/hr`, permit: !!best.permit }
  return { text: `From $${minOf(p)}`, permit: !!best.permit }
}

const minOf = (p: Price) => (p.kind === 'hourly' ? p.min : p.kind === 'free' ? 0 : Infinity)

export function isReservable(v: Venue): boolean {
  return v.booking.some((o) => o.verb !== 'Walk on')
}

/** One row on the card: the option to show, plus the same option's terms in other seasons */
export interface OptionRow {
  o: BookingOption
  open: boolean
  other: BookingOption[]
}

/**
 * Options with the same verb and service but different seasons (summer walk-on
 * with a permit, winter walk-on without) become one row. Today's terms lead and
 * the other seasons are noted under it. Keeps the input order.
 */
export function optionRows(v: Venue, d: Date): OptionRow[] {
  const groups = new Map<string, BookingOption[]>()
  for (const o of v.booking) {
    const key = `${o.verb}|${o.service ?? ''}`
    groups.set(key, [...(groups.get(key) ?? []), o])
  }
  const rows: OptionRow[] = []
  for (const group of groups.values()) {
    const seasonal = group.length > 1 && group.every((o) => o.season ?? v.season)
    if (!seasonal) {
      for (const o of group) rows.push({ o, open: optionOpen(v, o, d), other: [] })
      continue
    }
    const main = group.find((o) => optionOpen(v, o, d)) ?? group[0]
    rows.push({ o: main, open: optionOpen(v, main, d), other: group.filter((o) => o !== main) })
  }
  return rows
}

/** "Apr 4 – Nov 22: needs a Parks permit" — what changes in the other season */
export function otherSeasonNote(v: Venue, main: BookingOption, other: BookingOption, d: Date): string {
  const season = other.season ?? v.season
  const diffs: string[] = []
  if (priceText(other.price) !== priceText(main.price)) diffs.push(priceText(other.price))
  if (!!other.permit !== !!main.permit) diffs.push(other.permit ? 'needs a Parks permit' : 'no permit needed')
  const when = season ? fmtSeason(season, d) : 'Rest of the year'
  return diffs.length ? `${when}: ${diffs.join(', ')}` : when
}
