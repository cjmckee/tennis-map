import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { venues } from './data/venues'
import type { Venue } from './lib/types'
import { basemapStyle, fallbackStyle } from './lib/basemap'
import { isReservable, listPrice, venueStatus } from './lib/status'
import { pinElement } from './components/VenueIcon'
import { VenueDetail } from './components/VenueDetail'
import { VenueList } from './components/VenueList'
import { InfoSheet, type SheetKind } from './components/InfoSheets'

type Filter = 'reserve' | 'openNow' | 'indoor' | 'clay' | 'public' | 'private'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'openNow', label: 'Open now' },
  { id: 'reserve', label: 'Can reserve' },
  { id: 'indoor', label: 'Indoor' },
  { id: 'clay', label: 'Clay' },
  { id: 'public', label: 'Public' },
  { id: 'private', label: 'Clubs' },
]

/** Show labels next to pins from this zoom level up */
const LABEL_ZOOM = 13.3

function matches(v: Venue, active: Set<Filter>, q: string, now: Date): boolean {
  if (active.has('reserve') && !isReservable(v)) return false
  if (active.has('openNow') && !venueStatus(v, now).open) return false
  if (active.has('indoor') && v.setting === 'outdoor') return false
  if (active.has('clay') && !v.surfaces?.some((s) => s.type === 'red-clay' || s.type === 'har-tru')) return false
  if (active.has('public') !== active.has('private')) {
    if (active.has('public') && v.kind !== 'public') return false
    if (active.has('private') && v.kind !== 'private') return false
  }
  if (q) {
    const hay = `${v.name} ${v.short} ${v.neighborhood} ${v.operator}`.toLowerCase()
    if (!hay.includes(q.toLowerCase())) return false
  }
  return true
}

/** Pixel offsets that spread pins sitting almost on top of each other */
function spreadOffsets(list: Venue[]): Map<string, [number, number]> {
  const out = new Map<string, [number, number]>()
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i]
      const b = list[j]
      if (Math.abs(a.lat - b.lat) < 0.004 && Math.abs(a.lng - b.lng) < 0.005) {
        out.set(a.id, [-14, -6])
        out.set(b.id, [14, 6])
      }
    }
  }
  return out
}

export default function App() {
  const mapEl = useRef<HTMLDivElement>(null)
  const panelEl = useRef<HTMLElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markers = useRef(new Map<string, maplibregl.Marker>())
  const [selected, setSelected] = useState<Venue | null>(null)
  const [active, setActive] = useState<Set<Filter>>(new Set())
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheet, setSheet] = useState<SheetKind | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const now = useMemo(() => new Date(), [])

  const visible = useMemo(() => {
    const rank = (v: Venue) => {
      const p = listPrice(v, now).text
      const n = p === 'Free' ? 0 : Number(p.replace(/[^\d]/g, '')) || 999
      return (venueStatus(v, now).open ? 0 : 10000) + n
    }
    return venues.filter((v) => matches(v, active, query, now)).sort((a, b) => rank(a) - rank(b))
  }, [active, query, now])

  useEffect(() => {
    const el = mapEl.current
    if (!el) return
    let cancelled = false
    let map: maplibregl.Map | null = null
    basemapStyle().then((style) => {
      if (cancelled) return
      const bounds = new maplibregl.LngLatBounds()
      for (const v of venues) bounds.extend([v.lng, v.lat])
      map = new maplibregl.Map({ container: el, style, bounds, fitBoundsOptions: { padding: 48 }, attributionControl: { compact: true } })
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right')
      map.on('click', () => setSelected(null))
      // If the tile style can't load, draw the bundled borough outlines instead of a blank map
      let fellBack = false
      map.on('error', () => {
        if (fellBack || map?.isStyleLoaded()) return
        fellBack = true
        fallbackStyle().then((s) => map?.setStyle(s))
      })
      const toggleLabels = () => el.classList.toggle('show-labels', (map?.getZoom() ?? 0) >= LABEL_ZOOM)
      map.on('zoom', toggleLabels)
      toggleLabels()
      mapRef.current = map
      const offsets = spreadOffsets(venues)
      for (const v of venues) {
        const pin = pinElement(v, venueStatus(v, now).open, () => setSelected(v))
        const marker = new maplibregl.Marker({ element: pin, offset: offsets.get(v.id) ?? [0, 0] }).setLngLat([v.lng, v.lat]).addTo(map)
        markers.current.set(v.id, marker)
      }
      setMapReady(true)
    })
    return () => {
      cancelled = true
      map?.remove()
      markers.current.clear()
    }
  }, [now])

  // Show/hide pins for the current filters; mark the selected pin
  useEffect(() => {
    const ids = new Set(visible.map((v) => v.id))
    for (const [id, m] of markers.current) {
      const pin = m.getElement()
      pin.style.display = ids.has(id) || selected?.id === id ? '' : 'none'
      pin.classList.toggle('sel', selected?.id === id)
      pin.style.zIndex = selected?.id === id ? '5' : ''
    }
  }, [visible, selected, mapReady])

  // Start each venue (or the list) at the top of the panel
  useEffect(() => {
    if (panelEl.current) panelEl.current.scrollTop = 0
  }, [selected])

  // Center the selected venue in the part of the map the panel doesn't cover
  useEffect(() => {
    const map = mapRef.current
    if (!map || !selected) return
    const wide = window.matchMedia('(min-width: 900px)').matches
    const h = map.getContainer().clientHeight
    map.easeTo({
      center: [selected.lng, selected.lat],
      zoom: Math.max(map.getZoom(), 13.5),
      padding: wide ? 0 : { top: 0, left: 0, right: 0, bottom: h * 0.55 },
      duration: 600,
    })
  }, [selected])

  const toggle = (f: Filter) =>
    setActive((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const closeSheet = useCallback(() => setSheet(null), [])
  const mode = selected ? 'detail' : sheetOpen ? 'list' : 'peek'

  return (
    <div className="app">
      <header className="bar">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8" />
            </svg>
          </span>
          <h1>tennis-map</h1>
          <span className="sub">Manhattan</span>
          <button className="link about" onClick={() => setSheet({ kind: 'about' })}>
            About
          </button>
        </div>
        <div className="chips-scroll">
          <div className="chips" role="group" aria-label="Filters">
            {FILTERS.map((f) => (
              <button key={f.id} className={`chip${active.has(f.id) ? ' on' : ''}`} aria-pressed={active.has(f.id)} onClick={() => toggle(f.id)}>
                {f.label}
              </button>
            ))}
            {active.size > 0 && (
              <button className="chip clear" onClick={() => setActive(new Set())}>
                Clear
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="shell">
        <aside ref={panelEl} className={`panel ${mode}`}>
          {mode === 'detail' && selected ? (
            <VenueDetail venue={selected} now={now} onClose={() => setSelected(null)} openSheet={setSheet} />
          ) : (
            <>
              <button className="handle" onClick={() => setSheetOpen((o) => !o)} aria-expanded={sheetOpen}>
                <span className="grip" />
                <span>
                  <strong>
                    {visible.length === venues.length ? `${venues.length} venues` : `${visible.length} of ${venues.length} venues`}
                  </strong>{' '}
                  <span className="muted">· open now first, then cheapest</span>
                </span>
              </button>
              <div className="search">
                <input
                  type="search"
                  placeholder="Search by name or neighborhood"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onFocus={() => setSheetOpen(true)}
                  aria-label="Search venues"
                />
              </div>
              <VenueList venues={visible} now={now} onPick={setSelected} />
            </>
          )}
        </aside>
        <div ref={mapEl} className="map" />
        <div className="legend" aria-hidden="true">
          <span>
            <i className="lg round" />
            Public
          </span>
          <span>
            <i className="lg square" />
            Club
          </span>
          <span>
            <i className="lg small" />
            Walk-on only
          </span>
          <span>
            <i className="lg round faded" />
            Closed now
          </span>
        </div>
      </main>
      {sheet && <InfoSheet sheet={sheet} onClose={closeSheet} />}
    </div>
  )
}
