import { describe, expect, it } from 'vitest'
import { pinLabel } from '../info'
import { venues } from '../../data/venues'

describe('pin labels', () => {
  it('keeps short names on one line', () => {
    expect(pinLabel('Hudson River Park')).toBe('Hudson River Park')
  })
  it('splits long names into two even lines', () => {
    expect(pinLabel('Riverside Park at 119th St')).toBe('Riverside Park\nat 119th St')
    expect(pinLabel('USTA Billie Jean King National Tennis Center')).toBe('USTA Billie Jean King\nNational Tennis Center')
  })
  it('never makes a line longer than 24 characters for current venues', () => {
    for (const v of venues) for (const line of pinLabel(v.name).split('\n')) expect(line.length, v.name).toBeLessThanOrEqual(24)
  })
})
