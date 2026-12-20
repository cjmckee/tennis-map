import { useState } from 'react'
import { Sheet } from './Sheet'
import { fmtWeather, weatherAt, type Forecast } from '../lib/weather'
import type { BookingOption, RateRule, RateTable, SurfaceType, Venue } from '../lib/types'
import { AMENITY_LABEL, SURFACE_INFO, lineStyle } from '../lib/info'
import { columns, fmtTime, ruleAt, tableInSeason } from '../lib/rates'
import { fmtDate, fmtSeason, nextDate, optionRows, otherSeasonNote, primaryOption, priceText, venueStatus } from '../lib/status'
import type { SheetKind } from './InfoSheets'
import { fmtSlot, rulesHit, type SlotQuery, type SlotResult } from '../lib/slot'
import { money } from './VenueList'
import { VenueIcon } from './VenueIcon'
import { Reviews } from './Reviews'
import { reviewsEnabled } from '../lib/reviewsApi'

const SETTING = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'In + out' } as const

const tel = (phone: string) => `tel:${phone.replace(/\D/g, '').slice(0, 10)}`

/** "From 6:30am" → ["6:30am", "Opens"], "7am–10pm" → ["7am", "to 10pm"] */
function hoursFact(h?: string): [string, string] {
  if (!h) return ['—', 'Hours']
  const [from, to] = h.split('–')
  if (!to) return [h.replace(/^From /, ''), 'Opens']
  return [from, `to ${to.split(',')[0]}`]
}

function surfaceFact(v: Venue): [string, string] {
  const types = [...new Set((v.surfaces ?? []).map((s) => s.type))]
  if (!types.length) return ['—', 'Surface']
  const first = SURFACE_INFO[types[0]].label
  const [main, ...rest] = first.split(' ')
  if (types.length > 1) return [main === 'Green' || main === 'Red' ? 'Clay' : main, `+ ${SURFACE_INFO[types[1]].label.toLowerCase()}`]
  return rest.length ? [rest.join(' ').replace(/^clay$/, 'Clay'), main] : [first, 'Surface']
}

interface Action {
  text: string
  href: string
  external?: boolean
}

/** Buttons for one way of booking: the main action first */
function actionsFor(o: BookingOption): Action[] {
  const out: Action[] = []
  const phone = o.phone?.replace(/ ext\..*/, '')
  const isCall = o.verb === 'Call' || o.verb === 'Call or sign up in person'
  if (isCall && o.phone) out.push({ text: `Call ${phone}`, href: tel(o.phone) })
  if (o.email) out.push({ text: o.cta ?? 'Email', href: `mailto:${o.email}` })
  if (o.url) out.push({ text: isCall ? 'See open times' : (o.cta ?? 'Open'), href: o.url, external: true })
  if (!isCall && o.phone) out.push({ text: 'Call', href: tel(o.phone) })
  // main action goes first: the website for online options, the phone for calls
  if (!isCall && o.url) out.sort((x) => (x.external ? -1 : 1))
  return out
}

/** Name the platform the open times come from, which may not be where you book (SPORTIME) */
const embedSource = (url: string) => (/catchcorner\.com/.test(url) ? 'CatchCorner' : new URL(url).hostname)

/** "See open times" button and the modal with the booking platform's own widget. Loads only when opened. */
function OpenTimes({ o, venueName }: { o: BookingOption; venueName: string }) {
  const [show, setShow] = useState(false)
  if (!o.embedUrl) return null
  return (
    <>
      <button className="btn embed-toggle" aria-haspopup="dialog" onClick={() => setShow(true)}>
        See open times
      </button>
      {show && (
        <Sheet title={`Open times · ${venueName}`} onClose={() => setShow(false)} wide>
          <iframe className="embed-frame" src={o.embedUrl} title={`Open times on ${embedSource(o.embedUrl)}`} referrerPolicy="no-referrer" />
          <div className="embed-foot">
            <span className="fine">Live from {embedSource(o.embedUrl)}</span>
            {o.url && (
              <a className="btn primary" href={o.url} target="_blank" rel="noreferrer">
                {o.cta ?? 'Book'}
              </a>
            )}
          </div>
        </Sheet>
      )}
    </>
  )
}

function Option({ o, primary, open, venueName, notes = [] }: { o: BookingOption; primary: boolean; open: boolean; venueName: string; notes?: string[] }) {
  const priceUnconfirmed = o.price.kind !== 'unpublished' && o.price.unconfirmed
  const actions = actionsFor(o)
  return (
    <li className={`option${primary ? ' primary' : ''}${open ? '' : ' later'}`}>
      {primary && <div className="eyebrow">Best way to book</div>}
      <div className="opt-head">
        <div>
          <strong>{o.verb}</strong>
          {o.service && <span className="muted"> · {o.service}</span>}
        </div>
        <span className="price">
          {priceText(o.price)}
          {priceUnconfirmed && <span className="badge gray">Unconfirmed</span>}
        </span>
      </div>
      {!open && o.season && <p className="when">Only {fmtSeason(o.season)}</p>}
      {notes.map((n) => (
        <p key={n} className="other-season">
          {n}
        </p>
      ))}
      {o.rules.length > 0 && (
        <ul className="rules">
          {o.rules.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      {actions.length > 0 && (
        <div className="actions">
          {actions.map((a, i) => (
            <a
              key={a.text}
              className={`btn${primary && i === 0 ? ' primary' : ''}`}
              href={a.href}
              target={a.external ? '_blank' : undefined}
              rel="noreferrer"
            >
              {a.text}
            </a>
          ))}
        </div>
      )}
      {open && <OpenTimes o={o} venueName={venueName} />}
      {o.availability === 'nycparks' && <p className="fine">Live open times coming in the spring</p>}
    </li>
  )
}

function RateMatrix({ table, now, hit }: { table: RateTable; now: Date; hit?: Set<RateRule> }) {
  const live = tableInSeason(table, now)
  const current = live && !hit ? ruleAt(table, now) : undefined
  return (
    <div className={`rates${live ? '' : ' later'}`}>
      <div className="rates-head">
        <strong>{table.label}</strong>
        {table.season && <span className="muted">{fmtSeason(table.season)}</span>}
      </div>
      <div className="rates-cols">
        {columns(table).map((col) => (
          <div key={col.title} className="rates-col">
            <div className="rates-day">{col.title}</div>
            {col.rules.map((r) => (
              <div key={r.start} className={`rate-row${r === current || hit?.has(r) ? ' now' : ''}`}>
                <span>
                  {fmtTime(r.start)}–{fmtTime(r.end)}
                </span>
                <span className="num">${r.price}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}

function YourSlot({ q, r, onChange, venueName }: { q: SlotQuery; r: SlotResult; onChange: () => void; venueName: string }) {
  const o = r.option
  const actions = o && (r.verdict === 'book' || r.verdict === 'later' || r.verdict === 'check') ? actionsFor(o) : []
  const bookCell =
    r.verdict === 'book' ? ['Now', 'Can book'] : r.verdict === 'later' ? [r.label.replace('Opens ', ''), 'Booking opens'] : [r.label, r.verdict === 'walkon' ? 'No booking' : 'Booking']
  return (
    <section className={`your-slot ${r.verdict}`}>
      <div className="ys-head">
        <div>
          <div className="eyebrow">Your slot</div>
          <strong>{fmtSlot(q)}</strong>
        </div>
        <button className="link" onClick={onChange}>
          Change
        </button>
      </div>
      {r.verdict !== 'closed' && (
        <div className="ys-cells">
          <div>
            <b>{r.price !== undefined ? money(r.price) : '?'}</b>
            <span>Court</span>
          </div>
          <div>
            <b>{r.each !== undefined && r.price ? money(r.each) : r.price === 0 ? 'Free' : '?'}</b>
            <span>Each, for {q.players}</span>
          </div>
          <div>
            <b>{bookCell[0]}</b>
            <span>{bookCell[1]}</span>
          </div>
        </div>
      )}
      {r.verdict === 'closed' && <p className="ys-closed">{r.label === 'Off-season' ? 'These courts are closed for the season then.' : `${r.label}. Try another time.`}</p>}
      {o && r.verdict !== 'closed' && (
        <p className="ys-how">
          {o.verb}
          {o.service ? ` · ${o.service}` : ''}
          {o.permit ? ' · needs a permit' : ''}
        </p>
      )}
      {actions.length > 0 && (
        <div className="actions">
          {actions.map((a, i) => (
            <a key={a.text} className={`btn${i === 0 && r.verdict === 'book' ? ' primary' : ''}`} href={a.href} target={a.external ? '_blank' : undefined} rel="noreferrer">
              {a.text}
            </a>
          ))}
        </div>
      )}
      {(r.verdict === 'book' || r.verdict === 'later') && o?.embedUrl && <OpenTimes o={o} venueName={venueName} />}
      {(r.verdict === 'book' || r.verdict === 'later') && o && !o.embedUrl && o.availability !== 'nycparks' && (
        <p className="fine">We can't see open times here yet. Check before you head over.</p>
      )}
    </section>
  )
}

export function VenueDetail({
  venue: v,
  onClose,
  now,
  openSheet,
  slot,
  onChangeWhen,
  forecast,
  onReviewsChanged,
}: {
  venue: Venue
  onClose: () => void
  now: Date
  openSheet: (s: SheetKind) => void
  slot?: { q: SlotQuery; r: SlotResult }
  onChangeWhen: () => void
  forecast?: Forecast | null
  onReviewsChanged?: () => void
}) {
  const status = slot ? { label: slot.r.label, tone: slot.r.tone, open: slot.r.verdict !== 'closed' } : venueStatus(v, now)
  const hit = slot ? rulesHit(v, slot.q) : undefined
  const slotDate = slot?.q.start ?? now
  const wx = forecast && v.setting === 'outdoor' && status.open ? weatherAt(forecast, slotDate) : undefined
  const primary = primaryOption(v, now)
  const ordered = optionRows(v, now).sort((a, b) => Number(b.o === primary) - Number(a.o === primary) || Number(b.open) - Number(a.open))
  const needsPermit = v.booking.some((o) => o.permit)
  const surfaceTypes = [...new Set((v.surfaces ?? []).map((s) => s.type))]
  const hasNow = v.rates?.some((t) => tableInSeason(t, now) && ruleAt(t, now))
  const facts: [string, string][] = [
    [v.courts ? String(v.courts) : '—', 'Courts'],
    surfaceFact(v),
    [SETTING[v.setting], 'Setting'],
    hoursFact(v.hours),
  ]

  return (
    <article className="detail">
      <header className="detail-head" style={{ ['--c' as string]: v.color }}>
        <VenueIcon venue={v} size={48} />
        <div className="detail-title">
          <h2>{v.name}</h2>
          <p className="place">
            <span className="tag">{v.borough}</span> {v.neighborhood} · {v.kind === 'public' ? 'Public' : 'Club'}
          </p>
          <span className={`badge ${status.tone}`}>{status.label}</span>
          {wx && (
            <p className={`weather ${wx.tone}`}>
              {slot ? 'Forecast' : 'Now'} {fmtWeather(wx)}
            </p>
          )}
        </div>
        <button className="close" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>

      <div className="detail-body">
        {slot && <YourSlot q={slot.q} r={slot.r} onChange={onChangeWhen} venueName={v.short} />}

        <p className="tagline">{v.tagline}</p>

        {!slot && !status.open && v.offSeason && v.season && (
          <div className="notice">
            <strong>Off-season</strong> {v.offSeason}. Back {v.season.approx ? 'around ' : ''}{fmtDate(nextDate(v.season, now))}.
          </div>
        )}

        {v.headsUp?.map((h) => (
          <div key={h.text} className={`heads-up ${h.kind}`}>
            <strong>{h.kind === 'caution' ? 'Heads-up' : 'Rule'}</strong>
            <span>{h.text}</span>
          </div>
        ))}

        <dl className="facts">
          {facts.map(([value, label]) => (
            <div key={label}>
              <dd>{value}</dd>
              <dt>{label}</dt>
            </div>
          ))}
        </dl>

        <section>
          <h3>How to book</h3>
          <ul className="options">
            {ordered.map(({ o, open, other }) => (
              <Option
                key={`${o.verb}-${o.service}`}
                o={o}
                primary={o === primary}
                open={open}
                venueName={v.short}
                notes={other.map((x) => otherSeasonNote(v, o, x, now))}
              />
            ))}
          </ul>
          {needsPermit && (
            <button className="permit-link" onClick={() => openSheet({ kind: 'permit' })}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="4" y="3" width="16" height="18" rx="2" />
                <path d="M8 8h8M8 12h8M8 16h5" />
              </svg>
              <span>
                City courts need an NYC Parks permit. <strong>What it costs</strong>
              </span>
            </button>
          )}
        </section>

        {v.season && (
          <section>
            <h3>Season</h3>
            <div className="row-line">
              <span>{v.setting === 'indoor' ? 'Indoor season' : v.setting === 'both' ? 'Open' : 'Outdoor courts open'}</span>
              <strong>{fmtSeason(v.season, now)}</strong>
            </div>
            {v.season.verified === false && <p className="fine">Dates to be confirmed for 2027</p>}
          </section>
        )}

        {v.rates?.length ? (
          <section>
            <h3>Prices per court-hour</h3>
            {v.rates.map((t) => (
              <RateMatrix key={t.label} table={t} now={slotDate} hit={hit} />
            ))}
            {(hit?.size || hasNow) && (
              <p className="fine">
                <span className="now-key" /> {hit ? 'Your slot' : 'The price right now'}
              </p>
            )}
          </section>
        ) : null}

        <section>
          <h3>Courts</h3>
          <div className="chips-wrap">
            {surfaceTypes.map((t: SurfaceType) => {
              const count = (v.surfaces ?? []).filter((s) => s.type === t).reduce((n, s) => n + (s.count ?? 0), 0)
              return (
                <button key={t} className="surface-chip" onClick={() => openSheet({ kind: 'glossary', focus: t })}>
                  <span className="swatch" style={{ background: SURFACE_INFO[t].color }} />
                  {SURFACE_INFO[t].label}
                  {count ? ` · ${count}` : ''}
                </button>
              )
            })}
            {v.amenities?.map((a) => (
              <span key={a} className="feature-chip">
                {AMENITY_LABEL[a]}
              </span>
            ))}
            {!surfaceTypes.length && !v.amenities?.length && <span className="muted">Surface not known yet</span>}
          </div>
          {surfaceTypes.length > 0 && <p className="fine">Tap a surface to see how it plays</p>}
        </section>

        {reviewsEnabled && <Reviews key={v.id} venue={v} onChanged={() => onReviewsChanged?.()} />}

        <section>
          <h3>Getting there</h3>
          <p className="address">{v.address}</p>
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
              <span className="station">{t.station}</span>
              {t.walkMin ? <span className="muted walk">{t.walkMin} min walk</span> : null}
            </div>
          ))}
          <div className="btn-row">
            <a
              className="btn"
              href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${v.name}, ${v.address}, New York`)}`}
              target="_blank"
              rel="noreferrer"
            >
              Directions
            </a>
            {v.website && (
              <a className="btn" href={v.website} target="_blank" rel="noreferrer">
                Website
              </a>
            )}
          </div>
        </section>

        <footer className="source">
          {v.source} ·{' '}
          <button className="link" onClick={() => openSheet({ kind: 'about' })}>
            About this info
          </button>
        </footer>
      </div>
    </article>
  )
}
