// Rough weather for outdoor courts, from Open-Meteo (free, no key, called from the browser).
// One point in midtown stands in for the whole city: good enough to say "rain likely"
// or "snow on the ground", not to pick between two parks.

const URL =
  'https://api.open-meteo.com/v1/forecast?latitude=40.76&longitude=-73.96' +
  '&hourly=temperature_2m,precipitation_probability,precipitation,snowfall,snow_depth,wind_speed_10m' +
  '&temperature_unit=fahrenheit&wind_speed_unit=mph&precipitation_unit=inch' +
  '&timezone=America%2FNew_York&past_days=1&forecast_days=8'

export interface Forecast {
  /** start of each hour, epoch ms */
  times: number[]
  tempF: number[]
  precipChance: number[]
  /** inches in the hour */
  precip: number[]
  /** inches in the hour */
  snowfall: number[]
  /** feet of snow on the ground */
  snowDepth: number[]
  windMph: number[]
}

export type WeatherTone = 'ok' | 'warn' | 'bad'

export interface WeatherAt {
  tempF: number
  /** short phrases, worst first, e.g. "Snow on the ground" */
  flags: string[]
  tone: WeatherTone
}

/** Parse Open-Meteo's hourly block. Local times come back without an offset, so read them as local. */
export function parseForecast(json: unknown): Forecast | null {
  const h = (json as { hourly?: Record<string, unknown[]> })?.hourly
  if (!h || !Array.isArray(h.time)) return null
  const num = (k: string) => (h[k] as (number | null)[] | undefined)?.map((x) => x ?? 0) ?? h.time.map(() => 0)
  return {
    times: (h.time as string[]).map((t) => new Date(t).getTime()),
    tempF: num('temperature_2m'),
    precipChance: num('precipitation_probability'),
    precip: num('precipitation'),
    snowfall: num('snowfall'),
    snowDepth: num('snow_depth'),
    windMph: num('wind_speed_10m'),
  }
}

const HOUR = 3600_000

/** Conditions for playing outdoors at time d, or undefined outside the forecast */
export function weatherAt(f: Forecast, d: Date): WeatherAt | undefined {
  const t = d.getTime()
  const i = f.times.findIndex((x) => t >= x && t < x + HOUR)
  if (i < 0) return undefined
  const tempF = Math.round(f.tempF[i])
  const flags: string[] = []
  let tone: WeatherTone = 'ok'
  const bad = (s: string) => (flags.push(s), (tone = 'bad'))
  const warn = (s: string) => (flags.push(s), tone === 'ok' && (tone = 'warn'))

  // Snow that fell in the last day and is still lying around
  const recentSnow = f.snowfall.slice(Math.max(0, i - 24), i + 1).reduce((a, b) => a + b, 0)
  if (f.snowDepth[i] >= 0.05 || recentSnow >= 0.5) bad('Snow on the ground')
  if (f.snowfall[i] > 0 || (f.precipChance[i] >= 50 && tempF <= 34)) bad('Snow likely')
  else if (f.precip[i] >= 0.02 || f.precipChance[i] >= 50) bad('Rain likely')
  if (tempF <= 32) bad('Below freezing')
  else if (tempF < 45) warn('Cold')
  if (f.windMph[i] >= 20) warn('Windy')
  return { tempF, flags, tone }
}

/** "38°F · Rain likely" */
export const fmtWeather = (w: WeatherAt) => [`${w.tempF}°F`, ...w.flags].join(' · ')

let cached: { at: number; f: Forecast | null } | undefined

/** Fetch once per hour per page. Resolves to null if the network or the API says no. */
export async function loadForecast(): Promise<Forecast | null> {
  if (cached && Date.now() - cached.at < HOUR) return cached.f
  try {
    const res = await fetch(URL)
    const f = res.ok ? parseForecast(await res.json()) : null
    cached = { at: Date.now(), f }
    return f
  } catch {
    return null
  }
}
