import { useEffect, useRef } from 'react'
import { GAMES, type Game } from '../lib/slot'
import { hourLabel, type When } from '../lib/when'

const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const HOURS = Array.from({ length: 18 }, (_, i) => i + 6) // 6am–11pm
const QUICK: [string, number][] = [
  ['Morning', 8],
  ['Lunch', 12],
  ['Evening', 18],
  ['Late', 21],
]

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate())

export function WhenPicker({
  value,
  now,
  onChange,
  onClose,
  bookableCount,
}: {
  value: When
  now: Date
  onChange: (w: When) => void
  onClose: () => void
  bookableCount: number
}) {
  const closeRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const game: Game = value.kind === 'any' ? 'singles' : value.game
  const today = startOfDay(now)
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today)
    d.setDate(d.getDate() + i)
    return d
  })
  const selDay = value.kind === 'at' ? startOfDay(value.start).getTime() : undefined
  const selHour = value.kind === 'at' ? value.start.getHours() : undefined

  const pick = (day: Date, hour: number) => {
    const start = new Date(day)
    start.setHours(hour, 0, 0, 0)
    onChange({ kind: 'at', start, game })
  }
  const pickDay = (day: Date) => {
    let hour = selHour ?? 18
    if (day.getTime() === today.getTime() && hour <= now.getHours()) hour = Math.min(23, now.getHours() + 1)
    pick(day, hour)
  }
  const pickHour = (hour: number) => pick(selDay !== undefined ? new Date(selDay) : hour > now.getHours() ? today : days[1], hour)
  const pickGame = (g: Game) => onChange(value.kind === 'any' ? { kind: 'now', game: g } : { ...value, game: g })
  const dayForHours = selDay !== undefined ? new Date(selDay) : undefined
  const isPast = (h: number) => {
    if (!dayForHours) return false
    const t = new Date(dayForHours)
    t.setHours(h)
    return t.getTime() < now.getTime() - 30 * 60_000
  }

  return (
    <div className="picker-backdrop" onClick={onClose}>
      <div className="picker" role="dialog" aria-modal="true" aria-label="When do you want to play?" onClick={(e) => e.stopPropagation()}>
        <header className="sheet-head">
          <h2>When do you want to play?</h2>
          <button ref={closeRef} className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>
        <div className="picker-body">
          <div className="picker-label">Day</div>
          <div className="day-row">
            <button className={`day${value.kind === 'now' ? ' on' : ''}`} onClick={() => onChange({ kind: 'now', game })}>
              Now
            </button>
            {days.map((d, i) => (
              <button key={d.getTime()} className={`day${selDay === d.getTime() ? ' on' : ''}`} onClick={() => pickDay(d)}>
                {i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : DAY_SHORT[d.getDay()]}
                <span>
                  {i < 2 ? DAY_SHORT[d.getDay()] : MONTH_SHORT[d.getMonth()]} {d.getDate()}
                </span>
              </button>
            ))}
          </div>

          <div className="picker-label">Start time</div>
          <div className="quick-row">
            {QUICK.map(([label, h]) => (
              <button key={label} className={`quick${selHour === h ? ' on' : ''}`} onClick={() => pickHour(h)}>
                {label}
              </button>
            ))}
          </div>
          <div className="hour-grid">
            {HOURS.map((h) => (
              <button key={h} className={`hour${selHour === h ? ' on' : ''}`} disabled={isPast(h)} onClick={() => pickHour(h)}>
                {hourLabel(h)}
              </button>
            ))}
          </div>

          <div className="picker-label">Game</div>
          <div className="seg" role="radiogroup" aria-label="Game">
            {(Object.keys(GAMES) as Game[]).map((g) => (
              <button key={g} role="radio" aria-checked={game === g} className={game === g ? 'on' : ''} onClick={() => pickGame(g)}>
                {GAMES[g].label}
              </button>
            ))}
          </div>

          <div className="picker-actions">
            <button className="btn" onClick={() => onChange({ kind: 'any' })}>
              Any time
            </button>
            <button className="btn primary" onClick={onClose}>
              {value.kind === 'any' ? 'Done' : bookableCount === 1 ? 'Show 1 you can book' : `Show ${bookableCount} you can book`}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
