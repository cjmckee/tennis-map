import { describe, expect, it } from 'vitest'
import { venues } from '../../data/venues'
import { evaluateSlot, fmtSlot, tablePrice } from '../slot'

const v = (id: string) => venues.find((x) => x.id === id)!
const at = (s: string) => new Date(s) // local time
const q = (start: string, minutes = 60, players = 2) => ({ start: at(start), minutes, players })
const NOW = at('2026-12-05T00:21')

describe('prices from price tables', () => {
  it('uses the band the slot falls in', () => {
    // RI Racquet Club, Sunday 8–9pm: weekend 6–9pm band
    expect(tablePrice(v('roosevelt-island-racquet-club'), q('2026-12-06T20:00'))).toBe(158)
  })
  it('splits a slot that crosses bands', () => {
    // 8:30–10:30pm Sunday: half hour at $158, then 1.5 hours at $79
    expect(tablePrice(v('roosevelt-island-racquet-club'), q('2026-12-06T20:30', 120))).toBe(79 + 118.5)
  })
  it('handles slots past midnight using the previous day', () => {
    // Vanderbilt, Friday 11pm–1am: $150 then the after-midnight $110 band
    expect(tablePrice(v('vanderbilt-tennis-club'), q('2026-12-04T23:00', 120))).toBe(260)
  })
  it('picks the table that is in season', () => {
    // Manhattan Plaza in July uses summer prices
    expect(tablePrice(v('manhattan-plaza-racquet-club'), q('2027-07-10T20:00'))).toBe(200)
  })
})

describe('verdicts', () => {
  it('book now inside a booking window, with per-person price', () => {
    const r = evaluateSlot(v('roosevelt-island-racquet-club'), q('2026-12-06T20:00'), NOW)
    expect(r.verdict).toBe('book')
    expect(r.each).toBe(79)
  })
  it('booking opens later when too far ahead', () => {
    const r = evaluateSlot(v('manhattan-plaza-racquet-club'), q('2026-12-06T20:00'), NOW)
    expect(r.verdict).toBe('later')
    expect(r.label).toBe('Opens 8pm')
  })
  it('off-season for outdoor city courts in December', () => {
    expect(evaluateSlot(v('riverside-96'), q('2026-12-06T10:00'), NOW).label).toBe('Off-season')
  })
  it('free winter walk-on at hard-court city sites', () => {
    expect(evaluateSlot(v('central-park'), q('2026-12-06T10:00'), NOW).label).toBe('Walk on')
  })
  it('NYC Parks: opens 7 days ahead, Central Park at 7am', () => {
    const r = evaluateSlot(v('central-park'), q('2027-06-10T09:00'), at('2027-06-01T12:00'))
    expect(r.verdict).toBe('later')
    expect(r.opensAt?.toString()).toBe(at('2027-06-03T07:00').toString())
    expect(evaluateSlot(v('central-park'), q('2027-06-10T09:00'), at('2027-06-05T12:00')).verdict).toBe('book')
  })
  it('NYC Parks: no same-day booking falls back to walking on', () => {
    expect(evaluateSlot(v('riverside-119'), q('2027-06-10T17:00'), at('2027-06-10T08:00')).verdict).toBe('walkon')
  })
  it('park courts close at sunset', () => {
    expect(evaluateSlot(v('riverside-119'), q('2027-07-10T21:00'), at('2027-07-09T12:00')).label).toBe('Closed then')
  })
  it('late-night walk-on after midnight', () => {
    expect(evaluateSlot(v('hudson-river-park'), q('2026-12-06T00:00'), NOW).verdict).toBe('walkon')
  })
  it('closed until a reopening date', () => {
    expect(evaluateSlot(v('yorkville-tennis-club'), q('2026-12-06T10:00'), NOW).label).toBe('Closed until Mar 1')
  })
  it('closed when the slot runs past closing time', () => {
    expect(evaluateSlot(v('columbia-milstein'), q('2026-12-06T23:00', 120), NOW).label).toBe('Closed then')
  })
  it('call to check when there is no way to book online', () => {
    expect(evaluateSlot(v('sutton-east'), q('2026-12-06T20:00'), NOW).verdict).toBe('check')
  })
})

describe('online booking without a known window', () => {
  it('counts as book now', () => {
    expect(evaluateSlot(v('columbia-milstein'), q('2026-12-06T20:00'), NOW).verdict).toBe('book')
  })
})

describe('labels', () => {
  it('formats a slot', () => {
    expect(fmtSlot(q('2026-12-06T20:00'))).toBe('Sun Dec 6, 8–9pm')
    expect(fmtSlot(q('2026-12-06T11:00', 120))).toBe('Sun Dec 6, 11am–1pm')
  })
})

describe('Friday pricing', () => {
  it('prices Friday evenings apart from Mon–Thu at Prospect Park', () => {
    // Thu Dec 10 vs Fri Dec 11 2026, 7–8pm indoor
    expect(tablePrice(v('prospect-park-tennis'), q('2026-12-10T19:00'))).toBe(84)
    expect(tablePrice(v('prospect-park-tennis'), q('2026-12-11T19:00'))).toBe(76)
  })
  it('runs late-night bands past midnight every day at Cunningham', () => {
    expect(tablePrice(v('cunningham'), q('2026-12-12T23:30'))).toBe(30)
  })
})
