import { describe, expect, it } from 'vitest'
import { fmtMiles, milesBetween, roughen } from '../geo'

describe('distance', () => {
  it('measures Central Park to Grand Central at about 2.6 miles', () => {
    const d = milesBetween({ lat: 40.7896, lng: -73.9617 }, { lat: 40.7531, lng: -73.9775 })
    expect(d).toBeGreaterThan(2.4)
    expect(d).toBeLessThan(2.8)
  })
  it('rounds locations to about half a mile', () => {
    expect(roughen(40.78964)).toBe(40.79)
  })
  it('formats miles', () => {
    expect(fmtMiles(0.04)).toBe('<0.1 mi')
    expect(fmtMiles(2)).toBe('2 mi')
    expect(fmtMiles(2.46)).toBe('2.5 mi')
    expect(fmtMiles(12.4)).toBe('12 mi')
  })
})
