import { GAMES, type Game, type SlotQuery } from './slot'

export type When = { kind: 'any' } | { kind: 'now'; game: Game } | { kind: 'at'; start: Date; game: Game }

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function slotFor(w: When, now: Date): SlotQuery | null {
  if (w.kind === 'any') return null
  const g = GAMES[w.game]
  const start = w.kind === 'now' ? new Date(Math.floor(now.getTime() / 300_000) * 300_000) : w.start
  return { start, minutes: g.minutes, players: g.players }
}

const hourLabel = (h: number) => (h === 0 ? 'midnight' : h === 12 ? 'noon' : `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`)

/** Button label: "Any time", "Now · 1h", "Today 6pm · 1h", "Sun 8pm · 2h" */
export function whenLabel(w: When, now: Date): string {
  if (w.kind === 'any') return 'Any time'
  const len = GAMES[w.game].short
  if (w.kind === 'now') return `Now · ${len}`
  const d = w.start
  const sameDay = d.toDateString() === now.toDateString()
  return `${sameDay ? 'Today' : DAY_SHORT[d.getDay()]} ${hourLabel(d.getHours())} · ${len}`
}

const pad = (n: number) => String(n).padStart(2, '0')

/** URL form: ?when=2026-12-06T20:00&game=doubles, or ?when=now */
export function toSearch(w: When): string {
  if (w.kind === 'any') return ''
  const d = w.kind === 'at' ? w.start : null
  const when = d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` : 'now'
  return `?when=${when}${w.game === 'singles' ? '' : `&game=${w.game}`}`
}

export function fromSearch(search: string, now: Date): When | null {
  const p = new URLSearchParams(search)
  const raw = p.get('when')
  if (!raw) return null
  const game: Game = p.get('game') === 'doubles' ? 'doubles' : 'singles'
  if (raw === 'now') return { kind: 'now', game }
  const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/)
  if (!m) return null
  const start = new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5])
  if (Number.isNaN(start.getTime()) || start.getTime() < now.getTime() - 3_600_000) return null
  return { kind: 'at', start, game }
}

export { hourLabel }
