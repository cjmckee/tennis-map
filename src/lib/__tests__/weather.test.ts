import { describe, expect, it } from 'vitest'
import { fmtWeather, parseForecast, weatherAt } from '../weather'

// 30 hours starting Dec 5 2026 00:00 local; tweak single hours per test
const hourly = (over: Partial<Record<string, number[]>> = {}) => {
  const n = 30
  const time = Array.from({ length: n }, (_, i) => {
    const d = new Date(2026, 11, 5, i)
    const p = (x: number) => String(x).padStart(2, '0')
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:00`
  })
  const fill = (v: number) => Array(n).fill(v)
  return {
    hourly: {
      time,
      temperature_2m: fill(50),
      precipitation_probability: fill(0),
      precipitation: fill(0),
      snowfall: fill(0),
      snow_depth: fill(0),
      wind_speed_10m: fill(5),
      ...over,
    },
  }
}
const at = (h: number) => new Date(2026, 11, 5, h, 30)

describe('weather for outdoor courts', () => {
  it('is fine on a mild dry day', () => {
    const w = weatherAt(parseForecast(hourly())!, at(10))!
    expect(w).toEqual({ tempF: 50, flags: [], tone: 'ok' })
    expect(fmtWeather(w)).toBe('50°F')
  })
  it('flags rain, cold and wind', () => {
    const f = parseForecast(hourly({ precipitation_probability: Array(30).fill(70), temperature_2m: Array(30).fill(41), wind_speed_10m: Array(30).fill(24) }))!
    expect(fmtWeather(weatherAt(f, at(10))!)).toBe('41°F · Rain likely · Cold · Windy')
  })
  it('remembers snow that fell earlier in the day', () => {
    const snowfall = Array(30).fill(0)
    snowfall[3] = 0.8
    const w = weatherAt(parseForecast(hourly({ snowfall, temperature_2m: Array(30).fill(30) }))!, at(14))!
    expect(w.flags).toEqual(['Snow on the ground', 'Below freezing'])
    expect(w.tone).toBe('bad')
  })
  it('says nothing outside the forecast window', () => {
    expect(weatherAt(parseForecast(hourly())!, new Date(2026, 11, 20, 10))).toBeUndefined()
  })
  it('rejects junk', () => {
    expect(parseForecast({ nope: 1 })).toBeNull()
  })
})
