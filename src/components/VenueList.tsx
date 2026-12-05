import type { Venue } from '../lib/types'
import { SURFACE_INFO } from '../lib/info'
import { listPrice, venueStatus } from '../lib/status'
import { VenueIcon } from './VenueIcon'

function surfaceSummary(v: Venue): string {
  const types = [...new Set((v.surfaces ?? []).map((s) => s.type))]
  if (!types.length) return v.setting === 'indoor' ? 'Indoor' : 'Outdoor'
  const names = types.map((t) => SURFACE_INFO[t].label)
  return names.length > 1 ? `${names[0]} + ${names[1].toLowerCase()}` : names[0]
}

export function VenueList({ venues, now, onPick }: { venues: Venue[]; now: Date; onPick: (v: Venue) => void }) {
  if (!venues.length) return <p className="empty">No venues match these filters.</p>
  return (
    <ul className="vlist">
      {venues.map((v) => {
        const status = venueStatus(v, now)
        const price = listPrice(v, now)
        return (
          <li key={v.id}>
            <button className="vrow" onClick={() => onPick(v)}>
              <VenueIcon venue={v} size={38} dim={!status.open} />
              <span className="vrow-main">
                <span className="vrow-line">
                  <strong className="ellipsis">{v.name}</strong>
                  <span className="vrow-price num">{price.text}</span>
                </span>
                <span className="vrow-line">
                  <span className="muted ellipsis">
                    {v.neighborhood} · {surfaceSummary(v)}
                  </span>
                  <span className={`badge sm ${status.tone}`}>{status.label}</span>
                </span>
                {price.permit && <span className="vrow-permit">+ permit</span>}
              </span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
