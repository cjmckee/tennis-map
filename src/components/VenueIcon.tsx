import { glyph } from '../lib/icons'
import type { Venue } from '../lib/types'

/** Colored badge with the venue's glyph: round for public courts, rounded-square for clubs. */
export function VenueIcon({ venue, size = 36 }: { venue: Venue; size?: number }) {
  return (
    <span
      className={`vicon ${venue.kind}`}
      style={{ background: venue.color, width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: glyph(venue.icon, Math.round(size * 0.56)) }}
    />
  )
}

/** Same badge as an HTML element for MapLibre markers */
export function pinElement(v: Venue, onClick: () => void): HTMLButtonElement {
  const el = document.createElement('button')
  el.className = `pin ${v.kind}${v.status === 'closed' ? ' dim' : ''}${v.booking.every((b) => b.method === 'walk-on') ? ' walkon' : ''}`
  el.style.setProperty('--c', v.color)
  el.title = v.short
  el.setAttribute('aria-label', v.name)
  el.innerHTML = glyph(v.icon, 17)
  el.onclick = (e) => {
    e.stopPropagation()
    onClick()
  }
  return el
}
