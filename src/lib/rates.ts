import type { DayType, RateRule, RateTable } from './types'
import { inSeason } from './status'

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** "06:30" → "6:30am", "12:00" → "noon", "24:00" → "midnight", "26:00" → "2am" */
export function fmtTime(hhmm: string): string {
  const total = toMin(hhmm) % (24 * 60)
  if (total === 0) return 'midnight'
  if (total === 12 * 60) return 'noon'
  const h = Math.floor(total / 60)
  const m = total % 60
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''}${h < 12 ? 'am' : 'pm'}`
}

export const tableInSeason = (t: RateTable, d: Date) => inSeason(t.season, d)

const isWeekend = (d: Date) => d.getDay() === 0 || d.getDay() === 6

/** The rule covering local time d, handling after-midnight bands ("24:00"–"26:00") of the previous day. */
export function ruleAt(t: RateTable, d: Date): RateRule | undefined {
  const mins = d.getHours() * 60 + d.getMinutes()
  const match = (day: Date, m: number) =>
    t.rules.find((r) => dayMatches(r.days, day) && m >= toMin(r.start) && m < toMin(r.end))
  const prev = new Date(d)
  prev.setDate(d.getDate() - 1)
  return match(d, mins) ?? match(prev, mins + 24 * 60)
}

export function dayMatches(days: DayType, d: Date) {
  const w = d.getDay()
  if (days === 'daily') return true
  if (days === 'monThu') return w >= 1 && w <= 4
  if (days === 'fri') return w === 5
  return (days === 'weekend') === isWeekend(d)
}

/** Group a table's rules into display columns: Weekdays / Weekends, or Every day */
export function columns(t: RateTable): { title: string; days: DayType; rules: RateRule[] }[] {
  const by = (days: DayType) => t.rules.filter((r) => r.days === days)
  const cols = [
    { title: 'Every day', days: 'daily' as const, rules: by('daily') },
    { title: 'Weekdays', days: 'weekday' as const, rules: by('weekday') },
    { title: 'Mon–Thu', days: 'monThu' as const, rules: by('monThu') },
    { title: 'Friday', days: 'fri' as const, rules: by('fri') },
    { title: 'Weekends', days: 'weekend' as const, rules: by('weekend') },
  ]
  return cols.filter((c) => c.rules.length)
}
