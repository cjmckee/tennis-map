import { describe, expect, it } from 'vitest'
import { venues } from '../../data/venues'
import { optionRows, otherSeasonNote } from '../status'

const byId = (id: string) => venues.find((v) => v.id === id)!
const winter = new Date('2026-12-07T12:00')
const summer = new Date('2027-06-12T12:00')

describe('optionRows', () => {
  it('merges summer and winter walk-on into one row', () => {
    const v = byId('central-park')
    const walk = optionRows(v, winter).filter((r) => r.o.verb === 'Walk on')
    expect(walk).toHaveLength(1)
    expect(walk[0].open).toBe(true)
    expect(walk[0].o.permit).toBeFalsy()
    expect(otherSeasonNote(v, walk[0].o, walk[0].other[0], winter)).toMatch(/^Apr \d+ – Nov \d+: needs a Parks permit$/)
  })

  it('leads with the permit walk-on in summer', () => {
    const v = byId('riverside-119')
    const [row] = optionRows(v, summer).filter((r) => r.o.verb === 'Walk on')
    expect(row.o.permit).toBe(true)
    expect(otherSeasonNote(v, row.o, row.other[0], summer)).toMatch(/: no permit needed$/)
  })

  it('no venue shows the same verb and service twice', () => {
    for (const v of venues) {
      for (const d of [winter, summer]) {
        const keys = optionRows(v, d).map((r) => `${r.o.verb}|${r.o.service ?? ''}`)
        expect(new Set(keys).size, v.id).toBe(keys.length)
      }
    }
  })
})
