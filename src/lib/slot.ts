import type { BookingOption, DayType, OpenHours, RateRule, RateTable, Venue } from './types'
import { fmtDay, inSeason } from './status'

export type Game = 'singles' | 'doubles'

export const GAMES: Record<Game, { minutes: number; players: number; label: string; short: string }> = {
  singles: { minutes: 60, players: 2, label: 'Singles · 1 hr', short: '1h' },
  doubles: { minutes: 120, players: 4, label: 'Doubles · 2 hrs', short: '2h' },
}

export interface SlotQuery {
  start: Date
  minutes: number
  players: number
}

export type Verdict = 'book' | 'later' | 'walkon' | 'check' | 'closed'

export const VERDICT_ORDER: Verdict[] = ['book', 'later', 'walkon', 'check', 'closed']

export const VERDICT_GROUP: Record<Verdict, string> = {
  book: 'Book now',
  later: 'Booking opens later',
  walkon: 'Walk on',
  check: 'Call to check',
  closed: "Can't play then",
}

export interface SlotResult {
  verdict: Verdict
  label: string
  tone: 'green' | 'amber' | 'red' | 'gray'
  option?: BookingOption
  /** total court price for the slot, when known */
  price?: number
  each?: number
  opensAt?: Date
}

const STEP = 30 // minutes

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** Rough NYC sunset (minutes after midnight, local clock) on the 15th of each month */
const SUNSET = [16 * 60 + 55, 17 * 60 + 30, 19 * 60 + 5, 19 * 60 + 35, 20 * 60 + 5, 20 * 60 + 30, 20 * 60 + 25, 19 * 60 + 50, 19 * 60 + 5, 18 * 60 + 20, 16 * 60 + 40, 16 * 60 + 30]
export const sunsetMinutes = (d: Date) => SUNSET[d.getMonth()]

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6
const dayMatches = (days: DayType, d: Date) => days === 'daily' || (days === 'weekend') === isWeekend(d)

const addMinutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000)
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
const minuteOfDay = (d: Date) => d.getHours() * 60 + d.getMinutes()

/** Each 30-minute piece of the slot, as (calendar day, minute of that day) */
function steps(q: SlotQuery): Date[] {
  const out: Date[] = []
  for (let m = 0; m < q.minutes; m += STEP) out.push(addMinutes(q.start, m))
  return out
}

/** Does a band list cover this moment? Bands past midnight ("25:00") belong to the previous day. */
function covers<T extends { days: DayType; start: string; end: string }>(bands: T[], at: Date, endOf: (b: T, day: Date) => number): T | undefined {
  const m = minuteOfDay(at)
  const today = startOfDay(at)
  const yesterday = addMinutes(today, -24 * 60)
  return (
    bands.find((b) => dayMatches(b.days, today) && m >= toMin(b.start) && m < endOf(b, today)) ??
    bands.find((b) => dayMatches(b.days, yesterday) && m + 1440 >= toMin(b.start) && m + 1440 < endOf(b, yesterday))
  )
}

const rateEnd = (b: { end: string }) => toMin(b.end)
const hoursEnd = (b: OpenHours, day: Date) => (b.end === 'sunset' ? sunsetMinutes(day) : toMin(b.end))

/** The price table that applies on the slot's date: the first one in season */
export function tableFor(v: Venue, d: Date): RateTable | undefined {
  return v.rates?.find((t) => inSeason(t.season, d))
}

/** Is the venue open for the whole slot? undefined when we don't know its hours. */
export function openForSlot(v: Venue, q: SlotQuery): boolean | undefined {
  const t = tableFor(v, q.start)
  if (t) return steps(q).every((s) => covers(t.rules, s, rateEnd))
  if (v.openHours) return steps(q).every((s) => covers(v.openHours!, s, hoursEnd))
  return undefined
}

/** Court price for the slot from the price table, summing each half hour */
export function tablePrice(v: Venue, q: SlotQuery): number | undefined {
  const t = tableFor(v, q.start)
  if (!t) return undefined
  let total = 0
  for (const s of steps(q)) {
    const rule = covers(t.rules, s, rateEnd)
    if (!rule) return undefined
    total += (rule.price * STEP) / 60
  }
  return Math.round(total * 100) / 100
}

/** The price-table rows the slot touches, for highlighting */
export function rulesHit(v: Venue, q: SlotQuery): Set<RateRule> {
  const t = tableFor(v, q.start)
  const out = new Set<RateRule>()
  if (!t) return out
  for (const s of steps(q)) {
    const rule = covers(t.rules, s, rateEnd)
    if (rule) out.add(rule)
  }
  return out
}

function optionPrice(v: Venue, o: BookingOption, q: SlotQuery): number | undefined {
  const p = o.price
  if (p.kind === 'free') return 0
  if (p.kind === 'unpublished') return undefined
  if (p.max === undefined || p.max === p.min) return (p.min * q.minutes) / 60
  return tablePrice(v, q)
}

/** When an option starts (and stops) taking bookings for this slot */
export function bookingWindow(o: BookingOption, q: SlotQuery): { opens?: Date; closes: Date } {
  const w = o.window
  let closes = q.start
  if (w?.noSameDay) closes = startOfDay(q.start)
  if (w?.minHoursBefore) closes = addMinutes(q.start, -w.minHoursBefore * 60)
  if (!w) return { closes }
  if (w.hoursAhead !== undefined) return { opens: addMinutes(q.start, -w.hoursAhead * 60), closes }
  if (w.daysAhead !== undefined) {
    const day = startOfDay(q.start)
    day.setDate(day.getDate() - w.daysAhead)
    return { opens: addMinutes(day, toMin(w.opensAt ?? '00:00')), closes }
  }
  return { closes }
}

/** "8pm", "Sat 8pm", or "Dec 12" depending on how far away */
export function fmtWhen(d: Date, now: Date): string {
  const h = d.getHours()
  const m = d.getMinutes()
  const time = h === 0 && m === 0 ? 'midnight' : h === 12 && m === 0 ? 'noon' : `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`
  const days = Math.round((startOfDay(d).getTime() - startOfDay(now).getTime()) / 86_400_000)
  if (days === 0) return time
  if (days > 0 && days < 7) return `${DAY_SHORT[d.getDay()]} ${time}`
  return `${MONTH_SHORT[d.getMonth()]} ${d.getDate()}`
}

/** Evaluate one booking option for a slot */
function evalOption(v: Venue, o: BookingOption, q: SlotQuery, now: Date, open: boolean | undefined): SlotResult {
  const season = o.season ?? v.season
  if (!inSeason(season, q.start)) return { verdict: 'closed', label: 'Off-season', tone: 'red', option: o }
  if (open === false) return { verdict: 'closed', label: 'Closed then', tone: 'red', option: o }
  const price = optionPrice(v, o, q)
  const each = price !== undefined ? Math.round(price / q.players) : undefined
  if (o.verb === 'Walk on') return { verdict: 'walkon', label: 'Walk on', tone: 'gray', option: o, price, each }
  if (o.verb === 'Call' || o.verb === 'Call or sign up in person' || v.unconfirmed || open === undefined) {
    return { verdict: 'check', label: open === undefined ? 'Hours unknown' : 'Call to check', tone: 'gray', option: o, price, each }
  }
  const { opens, closes } = bookingWindow(o, q)
  if (now >= closes) return { verdict: 'closed', label: 'Booking closed', tone: 'red', option: o, price, each }
  if (opens && now < opens) return { verdict: 'later', label: `Opens ${fmtWhen(opens, now)}`, tone: 'amber', option: o, price, each, opensAt: opens }
  return { verdict: 'book', label: 'Book now', tone: 'green', option: o, price, each }
}

/** The best way to play at this venue for the slot */
export function evaluateSlot(v: Venue, q: SlotQuery, now: Date): SlotResult {
  if (v.closedUntil && q.start < new Date(`${v.closedUntil}T00:00`)) {
    const [, m, d] = v.closedUntil.split('-')
    return { verdict: 'closed', label: `Closed until ${fmtDay(`${m}-${d}`)}`, tone: 'red' }
  }
  if (q.start < addMinutes(now, -STEP)) return { verdict: 'closed', label: 'In the past', tone: 'red' }
  const open = openForSlot(v, q)
  const results = v.booking.map((o) => evalOption(v, o, q, now, open))
  const rank = (r: SlotResult) => VERDICT_ORDER.indexOf(r.verdict) * 100_000 + (r.price ?? 50_000)
  return results.sort((a, b) => rank(a) - rank(b))[0]
}

/** "Sun Dec 6, 8–9pm" */
export function fmtSlot(q: SlotQuery): string {
  const end = addMinutes(q.start, q.minutes)
  const t = (d: Date, suffix: boolean) => {
    const h = d.getHours()
    const m = d.getMinutes()
    if (h === 0 && m === 0) return 'midnight'
    const base = `${h % 12 || 12}${m ? `:${String(m).padStart(2, '0')}` : ''}`
    return suffix ? `${base}${h < 12 ? 'am' : 'pm'}` : base
  }
  const samePeriod = q.start.getHours() < 12 === end.getHours() < 12 && !(end.getHours() === 0 && end.getMinutes() === 0)
  return `${DAY_SHORT[q.start.getDay()]} ${MONTH_SHORT[q.start.getMonth()]} ${q.start.getDate()}, ${t(q.start, !samePeriod)}–${t(end, true)}`
}
