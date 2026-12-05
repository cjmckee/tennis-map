import { useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { venues, isBookable, minPrice } from './data/venues'
import type { BookingOption, Venue } from './lib/types'

// Free, keyless vector tiles
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const MANHATTAN: [number, number] = [-73.9612, 40.7931]

type Filter = 'bookable' | 'indoor' | 'public' | 'private' | 'openNow'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'bookable', label: 'Bookable' },
  { id: 'openNow', label: 'Open this season' },
  { id: 'indoor', label: 'Indoor' },
  { id: 'public', label: 'Public' },
  { id: 'private', label: 'Clubs' },
]

function matches(v: Venue, active: Set<Filter>): boolean {
  if (active.has('bookable') && !isBookable(v)) return false
  if (active.has('indoor') && v.setting === 'outdoor') return false
  if (active.has('openNow') && v.status !== 'open') return false
  if (active.has('public') && !active.has('private') && v.kind !== 'public') return false
  if (active.has('private') && !active.has('public') && v.kind !== 'private') return false
  return true
}

function pinClass(v: Venue): string {
  if (v.status === 'closed') return 'pin pin-closed'
  if (!isBookable(v)) return 'pin pin-walkon'
  return v.kind === 'public' ? 'pin pin-public' : 'pin pin-private'
}

function priceLabel(b: BookingOption): string | undefined {
  if (b.priceMin === undefined) return undefined
  if (b.priceMax === 0) return 'Free'
  if (b.priceMin === b.priceMax) return `$${b.priceMin}/hr`
  return `$${b.priceMin}–${b.priceMax}/hr`
}

const METHOD_LABEL: Record<BookingOption['method'], string> = {
  online: 'Book online',
  app: 'Book in app',
  phone: 'Call',
  email: 'Email',
  form: 'Request online',
  'walk-on': 'Walk-on',
}

export default function App() {
  const mapEl = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markers = useRef(new Map<string, maplibregl.Marker>())
  const [selected, setSelected] = useState<Venue | null>(null)
  const [active, setActive] = useState<Set<Filter>>(new Set(['bookable']))
  const [showList, setShowList] = useState(false)

  const visible = useMemo(() => venues.filter((v) => matches(v, active)), [active])

  useEffect(() => {
    if (!mapEl.current) return
    const map = new maplibregl.Map({ container: mapEl.current, style: STYLE_URL, center: MANHATTAN, zoom: 11.3 })
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
    mapRef.current = map
    for (const v of venues) {
      const el = document.createElement('button')
      el.className = pinClass(v)
      el.title = v.name
      el.setAttribute('aria-label', v.name)
      el.onclick = (e) => {
        e.stopPropagation()
        setSelected(v)
      }
      markers.current.set(v.id, new maplibregl.Marker({ element: el }).setLngLat([v.lng, v.lat]).addTo(map))
    }
    return () => {
      map.remove()
      markers.current.clear()
    }
  }, [])

  useEffect(() => {
    const ids = new Set(visible.map((v) => v.id))
    for (const [id, m] of markers.current) m.getElement().style.display = ids.has(id) ? '' : 'none'
  }, [visible])

  const toggle = (f: Filter) =>
    setActive((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const focus = (v: Venue) => {
    setSelected(v)
    setShowList(false)
    mapRef.current?.flyTo({ center: [v.lng, v.lat], zoom: 14 })
  }

  return (
    <div className="layout">
      <header className="bar">
        <div className="title">
          <h1>tennis-map</h1>
          <span className="sub">
            {visible.length} Manhattan venues
          </span>
        </div>
        <div className="chips">
          {FILTERS.map((f) => (
            <button key={f.id} className={`chip ${active.has(f.id) ? 'on' : ''}`} onClick={() => toggle(f.id)}>
              {f.label}
            </button>
          ))}
          <button className="chip list-toggle" onClick={() => setShowList((s) => !s)}>
            {showList ? 'Map' : 'List'}
          </button>
        </div>
      </header>

      <div ref={mapEl} className="map" />

      <div className="legend">
        <span><i className="dot pin-public" />Public, bookable</span>
        <span><i className="dot pin-private" />Club, hourly</span>
        <span><i className="dot pin-walkon" />Walk-on</span>
      </div>

      {showList && (
        <section className="list">
          {[...visible]
            .sort((a, b) => (minPrice(a) ?? 999) - (minPrice(b) ?? 999))
            .map((v) => (
              <button key={v.id} className="row" onClick={() => focus(v)}>
                <i className={`dot ${pinClass(v).replace('pin ', '')}`} />
                <span className="row-main">
                  <strong>{v.name}</strong>
                  <span className="muted">
                    {v.setting === 'both' ? 'Indoor + outdoor' : v.setting === 'indoor' ? 'Indoor' : 'Outdoor'}
                    {v.courts ? ` · ${v.courts} courts` : ''}
                    {v.status !== 'open' && v.statusNote ? ` · ${v.statusNote}` : ''}
                  </span>
                </span>
                <span className="row-price">{minPrice(v) === 0 ? 'Free' : minPrice(v) !== undefined ? `from $${minPrice(v)}` : ''}</span>
              </button>
            ))}
        </section>
      )}

      {selected && !showList && (
        <aside className="card">
          <button className="close" onClick={() => setSelected(null)} aria-label="Close">
            ×
          </button>
          <h2>{selected.name}</h2>
          <p className="muted">
            {selected.operator} · {selected.address}
          </p>
          <p className="muted">
            {[
              selected.setting === 'both' ? 'Indoor + outdoor' : selected.setting === 'indoor' ? 'Indoor' : 'Outdoor',
              selected.courts && `${selected.courts} courts`,
              selected.surface,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {selected.statusNote && <p className={`status status-${selected.status}`}>{selected.statusNote}</p>}

          <ul className="options">
            {selected.booking.map((b, i) => (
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
                    <a href={b.url} target="_blank" rel="noreferrer">
                      {METHOD_LABEL[b.method]} →
                    </a>
                  )}
                  {b.phone && <a href={`tel:${b.phone.replace(/\D/g, '').slice(0, 10)}`}>{b.phone}</a>}
                  {b.availability === 'nycparks' && <span className="tag">Live availability soon</span>}
                </div>
              </li>
            ))}
          </ul>
          {selected.website && (
            <a className="site" href={selected.website} target="_blank" rel="noreferrer">
              Venue website
            </a>
          )}
          {!selected.coordsVerified && <p className="fine">Pin location is approximate.</p>}
        </aside>
      )}
    </div>
  )
}
