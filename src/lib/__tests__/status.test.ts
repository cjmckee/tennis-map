import { describe, expect, it } from 'vitest'
import { venues } from '../../data/venues'
import { inSeason, listPrice, seasonFor, venueStatus } from '../status'
import type { Season } from '../types'

const parks: Season = { from: '04-04', to: '11-22', rule: 'nycParks' }
const v = (id: string) => venues.find((x) => x.id === id)!

describe('NYC Parks season rule', () => {
  it('runs from the first Saturday in April to the Sunday before Thanksgiving', () => {
    expect(seasonFor(parks, 2026)).toEqual({ from: '04-04', to: '11-22' })
    expect(seasonFor(parks, 2027)).toEqual({ from: '04-03', to: '11-21' })
    // April 1 is itself a Saturday in 2028
    expect(seasonFor(parks, 2028)).toEqual({ from: '04-01', to: '11-19' })
  })
  it('is checked against the slot year', () => {
    expect(inSeason(parks, new Date('2027-04-03T10:00'))).toBe(true)
    expect(inSeason(parks, new Date('2027-04-02T10:00'))).toBe(false)
    expect(inSeason(parks, new Date('2026-11-23T10:00'))).toBe(false)
  })
  it('shows next year’s opening day in December', () => {
    expect(venueStatus(v('riverside-96'), new Date('2026-12-05T09:00')).label).toBe('Opens Apr 3')
  })
})

describe('NYC Parks winter walk-on', () => {
  const off: Season = { from: '11-23', to: '04-03', rule: 'nycParksOff' }
  it('covers the gap between seasons', () => {
    expect(seasonFor(off, 2026)).toEqual({ from: '11-23', to: '04-03' })
    expect(inSeason(off, new Date('2026-12-05T10:00'))).toBe(true)
    expect(inSeason(off, new Date('2027-04-02T10:00'))).toBe(true)
    expect(inSeason(off, new Date('2027-04-03T10:00'))).toBe(false)
  })
  it('opens the hard-court sites in December but not the clay', () => {
    const d = new Date('2026-12-05T10:00')
    expect(venueStatus(v('fort-washington'), d).open).toBe(true)
    expect(venueStatus(v('central-park'), d).open).toBe(true)
    expect(venueStatus(v('riverside-96'), d).open).toBe(false)
    expect(venueStatus(v('riverside-119'), d).open).toBe(true)
    expect(venueStatus(v('frederick-johnson'), d).open).toBe(true)
    expect(venueStatus(v('inwood-hill'), d).label).toBe('Closed until 2028')
  })
})

describe('list price follows the season', () => {
  it("uses today's price table, not the all-year range", () => {
    expect(listPrice(v('prospect-park-tennis'), new Date('2026-12-05T10:00')).text).toBe('From $44')
    expect(listPrice(v('prospect-park-tennis'), new Date('2027-07-05T10:00')).text).toBe('From $15')
  })
})
