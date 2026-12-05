import { weatherAt, type Forecast, type WeatherAt } from '../lib/weather'
import type { Venue } from '../lib/types'
import { SURFACE_INFO } from '../lib/info'
import { listPrice, venueStatus } from '../lib/status'
import type { SlotResult } from '../lib/slot'
import { VenueIcon } from './VenueIcon'
import { fmtMiles } from '../lib/geo'

export interface ListItem {
  venue: Venue
  result?: SlotResult
}

export interface ListSection {
  label?: string
  items: ListItem[]
}

function surfaceSummary(v: Venue): string {
  const types = [...new Set((v.surfaces ?? []).map((s) => s.type))]
  if (!types.length) return v.setting === 'indoor' ? 'Indoor' : v.setting === 'both' ? 'Indoor + outdoor' : 'Outdoor'
  const names = types.map((t) => SURFACE_INFO[t].label)
  return names.length > 1 ? `${names[0]} + ${names[1].toLowerCase()}` : names[0]
}

export const money = (n: number) => (n === 0 ? 'Free' : `$${Number.isInteger(n) ? n : n.toFixed(2).replace(/\.00$/, '')}`)

function Row({ venue: v, result, now, miles, wx }: ListItem & { now: Date; miles?: number; wx?: WeatherAt }) {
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
          {v.neighborhood}{v.borough !== 'Manhattan' ? `, ${v.borough}` : ''} · {surfaceSummary(v)}
        </span>
        <span className={`badge sm ${badge.tone}`}>{badge.text}</span>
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
}: {
  sections: ListSection[]
  now: Date
  onPick: (v: Venue) => void
  distances?: Map<string, number>
  forecast?: Forecast | null
  at?: Date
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
