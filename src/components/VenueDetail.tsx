import type { BookingOption, RateTable, Venue } from '../lib/types'
import { AMENITY_LABEL, SURFACE_INFO, lineStyle } from '../lib/info'
import { columns, fmtTime, inSeason, ruleAt } from '../lib/rates'
import { VenueIcon } from './VenueIcon'

const SETTING = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'Indoor + outdoor' } as const

const METHOD_LABEL: Record<BookingOption['method'], string> = {
  online: 'Book online',
  app: 'Get the app',
  phone: 'Call',
  email: 'Email',
  form: 'Request online',
  'walk-on': 'Permit info',
}

function priceLabel(b: BookingOption): string | undefined {
  if (b.priceMin === undefined) return undefined
  if (b.priceMax === 0) return 'Free'
  if (b.priceMin === b.priceMax) return `$${b.priceMin}/hr`
  return `$${b.priceMin}–${b.priceMax}/hr`
}

function RateMatrix({ table, now }: { table: RateTable; now: Date }) {
  const live = inSeason(table, now)
  const current = live ? ruleAt(table, now) : undefined
  return (
    <div className="rates">
      <div className="rates-head">
        <strong>{table.label}</strong>
        {!live && <span className="muted">Not in season</span>}
      </div>
      <div className="rates-cols">
        {columns(table).map((col) => (
          <div key={col.title} className="rates-col">
            <div className="rates-day">{col.title}</div>
            {col.rules.map((r) => (
              <div key={r.start} className={`rate-row${r === current ? ' now' : ''}`}>
                <span>
                  {fmtTime(r.start)}–{fmtTime(r.end)}
                </span>
                <span className="num">${r.price}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
      {current && <p className="fine">Highlighted: the rate right now.</p>}
    </div>
  )
}

export function VenueDetail({ venue: v, onClose, now }: { venue: Venue; onClose: () => void; now: Date }) {
  const surfaceTypes = [...new Set((v.surfaces ?? []).map((s) => s.type))]
  return (
    <article className="detail">
      <header className="detail-head" style={{ ['--c' as string]: v.color }}>
        <VenueIcon venue={v} size={44} />
        <div className="detail-title">
          <h2>{v.name}</h2>
          <p className="muted">
            {v.neighborhood} · {v.kind === 'public' ? 'Public' : 'Club'}
          </p>
        </div>
        <button className="close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>

      {v.statusNote && <p className={`status status-${v.status}`}>{v.statusNote}</p>}

      <dl className="facts">
        <div>
          <dt>Courts</dt>
          <dd>{v.courts ?? '?'}</dd>
        </div>
        <div>
          <dt>Setting</dt>
          <dd>{SETTING[v.setting]}</dd>
        </div>
        {v.hours && (
          <div className="wide">
            <dt>Hours</dt>
            <dd>{v.hours}</dd>
          </div>
        )}
      </dl>

      {v.notes && <p className="lede">{v.notes}</p>}

      <section>
        <h3>Book</h3>
        <ul className="options">
          {v.booking.map((b, i) => (
            <li key={i}>
              <div className="opt-head">
                <strong>{b.label}</strong>
                {priceLabel(b) && <span className="price">{priceLabel(b)}</span>}
              </div>
              {b.priceNote && <p className="muted">{b.priceNote}</p>}
              {(b.window || b.season) && <p className="muted">{[b.window, b.season].filter(Boolean).join(' · ')}</p>}
              {b.notes && <p className="muted">{b.notes}</p>}
              <div className="actions">
                {b.url && (
                  <a className="btn" href={b.url} target="_blank" rel="noreferrer">
                    {METHOD_LABEL[b.method]} →
                  </a>
                )}
                {b.phone && <a href={`tel:${b.phone.replace(/\D/g, '').slice(0, 10)}`}>{b.phone}</a>}
                {b.availability === 'nycparks' && <span className="tag">Live availability soon</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {v.rates && v.rates.length > 0 && (
        <section>
          <h3>Prices per court-hour</h3>
          {v.rates.map((t) => (
            <RateMatrix key={t.label} table={t} now={now} />
          ))}
          <p className="fine">Source: {v.rates[0].source} ({v.rates[0].asOf}). Check with the club before booking.</p>
        </section>
      )}

      {surfaceTypes.length > 0 && (
        <section>
          <h3>Surface</h3>
          <ul className="surfaces">
            {surfaceTypes.map((t) => {
              const info = SURFACE_INFO[t]
              const parts = (v.surfaces ?? []).filter((s) => s.type === t)
              const count = parts.reduce((n, s) => n + (s.count ?? 0), 0)
              const indoor = parts.some((s) => s.indoor)
              return (
                <li key={t}>
                  <span className="swatch" style={{ background: info.color }} />
                  <div>
                    <strong>
                      {info.label}
                      {count ? ` · ${count}` : ''}
                      {indoor ? ' · indoor' : ''}
                    </strong>
                    <p className="muted">{info.blurb}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      )}

      {v.amenities && v.amenities.length > 0 && (
        <section>
          <h3>Features</h3>
          <ul className="pills">
            {v.amenities.map((a) => (
              <li key={a}>{AMENITY_LABEL[a]}</li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h3>Getting there</h3>
        <p>{v.address}</p>
        {v.transit?.map((t, i) => (
          <div key={i} className="transit">
            <span className="bullets">
              {t.lines.map((l) => {
                const s = lineStyle(l)
                return (
                  <span key={l} className={`bullet${s.bus ? ' bus' : ''}`} style={{ background: s.bg, color: s.fg }}>
                    {l}
                  </span>
                )
              })}
            </span>
            <span>
              {t.station}
              {t.walkMin ? <span className="muted"> · ~{t.walkMin} min walk</span> : null}
            </span>
          </div>
        ))}
        <a
          className="maplink"
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, ${v.address}, New York`)}`}
          target="_blank"
          rel="noreferrer"
        >
          Directions →
        </a>
        {v.website && (
          <a className="maplink" href={v.website} target="_blank" rel="noreferrer">
            Venue website →
          </a>
        )}
      </section>

      <p className="fine">
        {v.coordsVerified ? '' : 'Pin location is approximate. '}Walk times are estimates. Info compiled Dec 2026.
      </p>
    </article>
  )
}
