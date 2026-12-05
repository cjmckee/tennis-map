import { describe, expect, it } from 'vitest'
import { fromSearch, toSearch, whenLabel } from '../when'

const NOW = new Date('2026-12-05T00:21')

describe('shareable When links', () => {
  it('round-trips a chosen time', () => {
    const w = { kind: 'at' as const, start: new Date('2026-12-06T20:00'), game: 'doubles' as const }
    expect(toSearch(w)).toBe('?when=2026-12-06T20:00&game=doubles')
    expect(fromSearch(toSearch(w), NOW)).toEqual(w)
  })
  it('ignores times in the past', () => {
    expect(fromSearch('?when=2026-12-01T20:00', NOW)).toBeNull()
  })
  it('labels the button', () => {
    expect(whenLabel({ kind: 'at', start: new Date('2026-12-06T20:00'), game: 'singles' }, NOW)).toBe('Sun 8pm · 1h')
    expect(whenLabel({ kind: 'now', game: 'doubles' }, NOW)).toBe('Now · 2h')
  })
})
