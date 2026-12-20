import { weatherAt, type Forecast, type WeatherAt } from '../lib/weather'
import type { Venue } from '../lib/types'
import { SURFACE_INFO } from '../lib/info'
import { listPrice, venueStatus } from '../lib/status'
import type { SlotResult } from '../lib/slot'
import { VenueIcon } from './VenueIcon'
import { fmtMiles } from '../lib/geo'
import { fmtStars, type Summaries, type VenueSummary } from '../lib/reviews'

export interface ListItem {
  venue: Venue
  result?: SlotResult
}

export interface ListSection {
  label?: string
  items: ListItem[]
}

/** Surface tags for a row. With no surface on record, say indoor/outdoor instead. */
function surfaceTags(v: Venue): { label: string; color?: string }[] {
  const types = [...new Set((v.surfaces ?? []).map((s) => s.type))]
  if (!types.length) return [{ label: v.setting === 'indoor' ? 'Indoor' : v.setting === 'both' ? 'Indoor + outdoor' : 'Outdoor' }]
  return types.map((t) => ({ label: SURFACE_INFO[t].label, color: SURFACE_INFO[t].color }))
}

export const money = (n: number) => (n === 0 ? 'Free' : `$${Number.isInteger(n) ? n : n.toFixed(2).replace(/\.00$/, '')}`)

function Row({ venue: v, result, now, miles, wx, rating }: ListItem & { now: Date; miles?: number; wx?: WeatherAt; rating?: VenueSummary }) {
  let price: string
  let permit = false
  let badge: { text: string; tone: string }
  if (result) {
    price = result.price !== undefined ? money(result.price) : ''
    permit = !!result.option?.permit && result.verdict !== 'closed'
    badge =
      result.verdict === 'book' && result.each !== undefined && result.price
        ? { text: `${money(result.each)} each`, tone: 'green' }
        : { text: result.label, tone: result.tone }
  } else {
    const status = venueStatus(v, now)
    const lp = listPrice(v, now)
    price = lp.text
    permit = lp.permit
    badge = { text: status.label, tone: status.tone }
  }
  return (
    <span className="vrow-main">
      <span className="vrow-line">
        <strong className="ellipsis">{v.name}</strong>
        <span className="vrow-price num">{price}</span>
      </span>
      <span className="vrow-line">
        <span className="muted ellipsis">
          {miles !== undefined && <span className="miles">{fmtMiles(miles)} · </span>}
          {v.neighborhood}
        </span>
        <span className={`badge sm ${badge.tone}`}>{badge.text}</span>
      </span>
      <span className="vrow-tags">
        {rating && (
          <span className="vrow-rating" aria-label={`Rated ${fmtStars(rating.overall)} out of 5 by ${rating.count}`}>
            ★ {fmtStars(rating.overall)} <span className="muted">({rating.count})</span>
          </span>
        )}
        <span className="tag sm">{v.borough}</span>
        {surfaceTags(v).map((t) => (
          <span key={t.label} className="tag sm surface" style={t.color ? { ['--sc' as string]: t.color } : undefined}>
            {t.label}
          </span>
        ))}
      </span>
      {permit && <span className="vrow-permit">+ permit</span>}
      {wx && wx.tone !== 'ok' && <span className={`vrow-weather ${wx.tone}`}>{wx.flags.join(' · ')}</span>}
    </span>
  )
}

export function VenueList({
  sections,
  now,
  onPick,
  distances,
  forecast,
  at,
  ratings,
}: {
  sections: ListSection[]
  now: Date
  onPick: (v: Venue) => void
  distances?: Map<string, number>
  forecast?: Forecast | null
  at?: Date
  ratings?: Summaries
}) {
  if (!sections.some((s) => s.items.length)) return <p className="empty">No venues match these filters.</p>
  return (
    <div className="vlist">
      {sections
        .filter((s) => s.items.length)
        .map((s, i) => (
          <section key={s.label ?? i} aria-label={s.label}>
            {s.label && (
              <h3 className="group-label">
                {s.label} · {s.items.length}
              </h3>
            )}
            <ul>
              {s.items.map((it) => {
                const dim = it.result ? it.result.verdict === 'closed' : !venueStatus(it.venue, now).open
                return (
                  <li key={it.venue.id}>
                    <button className="vrow" onClick={() => onPick(it.venue)}>
                      <VenueIcon venue={it.venue} size={38} dim={dim} />
                      <Row
                        {...it}
                        now={now}
                        miles={distances?.get(it.venue.id)}
                        rating={ratings?.[it.venue.id]}
                        wx={forecast && it.venue.setting === 'outdoor' && !dim ? weatherAt(forecast, at ?? now) : undefined}
                      />
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
    </div>
  )
}
