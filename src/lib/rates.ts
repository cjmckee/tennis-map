import type { DayType, RateRule, RateTable } from './types'

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

/** "06:30" → "6:30a", "24:00" → "12a", "26:00" → "2a" */
export function fmtTime(hhmm: string): string {
  const total = toMin(hhmm) % (24 * 60)
  const h = Math.floor(total / 60)
  const m = total % 60
  const suffix = h < 12 ? 'a' : 'p'
  const h12 = h % 12 === 0 ? 12 : h % 12
  return `${h12}${m ? `:${String(m).padStart(2, '0')}` : ''}${suffix}`
}

const mmdd = (d: Date) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function inSeason(t: RateTable, d: Date): boolean {
  if (!t.from || !t.to) return true
  const x = mmdd(d)
  return t.from <= t.to ? x >= t.from && x <= t.to : x >= t.from || x <= t.to
}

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

function dayMatches(days: DayType, d: Date) {
  return days === 'daily' || (days === 'weekend') === isWeekend(d)
}

/** Group a table's rules into display columns: Weekdays / Weekends, or Every day */
export function columns(t: RateTable): { title: string; days: DayType; rules: RateRule[] }[] {
  const by = (days: DayType) => t.rules.filter((r) => r.days === days)
  const cols = [
    { title: 'Every day', days: 'daily' as const, rules: by('daily') },
    { title: 'Weekdays', days: 'weekday' as const, rules: by('weekday') },
    { title: 'Weekends', days: 'weekend' as const, rules: by('weekend') },
  ]
  return cols.filter((c) => c.rules.length)
}
