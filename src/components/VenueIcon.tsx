import { glyph } from '../lib/icons'
import { pinLabel } from '../lib/info'
import { isReservable } from '../lib/status'
import type { Venue } from '../lib/types'

/** Colored badge with the venue's glyph: round for public courts, rounded square for clubs. */
export function VenueIcon({ venue, size = 36, dim = false }: { venue: Venue; size?: number; dim?: boolean }) {
  return (
    <span
      className={`vicon ${venue.kind}${dim ? ' dim' : ''}`}
      style={{ background: venue.color, width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: glyph(venue.icon, Math.round(size * 0.56)) }}
    />
  )
}

/** The same badge as a map marker, with a name label shown when zoomed in (the full name, as on the card) */
export function pinElement(v: Venue, open: boolean, onClick: () => void): HTMLButtonElement {
  const el = document.createElement('button')
  const walkOnly = !isReservable(v)
  el.className = `pin ${v.kind}${walkOnly ? ' walkon' : ''}${open ? '' : ' shut'}`
  el.style.setProperty('--c', v.color)
  el.setAttribute('aria-label', v.name)
  el.innerHTML = `<span class="pin-badge">${glyph(v.icon, walkOnly ? 14 : 17)}</span><span class="pin-label"></span>`
  ;(el.querySelector('.pin-label') as HTMLElement).textContent = pinLabel(v.name)
  el.onclick = (e) => {
    e.stopPropagation()
    onClick()
  }
  return el
}
