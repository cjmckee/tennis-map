import type { Venue } from '../lib/types'
import { minPrice } from '../data/venues'
import { SURFACE_INFO } from '../lib/info'
import { VenueIcon } from './VenueIcon'

const SETTING = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'In + out' } as const

export function VenueList({ venues, onPick }: { venues: Venue[]; onPick: (v: Venue) => void }) {
  if (!venues.length) return <p className="empty">No venues match these filters.</p>
  return (
    <ul className="vlist">
      {venues.map((v) => {
        const p = minPrice(v)
        const surfaces = [...new Set((v.surfaces ?? []).map((s) => s.type))]
        return (
          <li key={v.id}>
            <button className="vrow" onClick={() => onPick(v)}>
              <VenueIcon venue={v} size={36} />
              <span className="vrow-main">
                <strong>{v.short}</strong>
                <span className="muted">
                  {v.neighborhood} · {SETTING[v.setting]}
                  {v.courts ? ` · ${v.courts} courts` : ''}
                </span>
                <span className="vrow-tags">
                  {surfaces.map((t) => (
                    <span key={t} className="mini" style={{ ['--s' as string]: SURFACE_INFO[t].color }}>
                      {SURFACE_INFO[t].label.replace(' (Har-Tru)', '')}
                    </span>
                  ))}
                  {v.status !== 'open' && <span className={`mini status-${v.status}`}>{v.status === 'closed' ? 'Closed' : 'Off-season'}</span>}
                </span>
              </span>
              <span className="vrow-price num">{p === 0 ? 'Free' : p !== undefined ? `$${p}+` : '—'}</span>
            </button>
          </li>
        )
      })}
    </ul>
  )
}
