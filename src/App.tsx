import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { venues } from './data/venues'
import type { Borough, Venue } from './lib/types'
import { basemapStyle, fallbackStyle } from './lib/basemap'
import { isReservable, listPrice, venueStatus } from './lib/status'
import { pinElement } from './components/VenueIcon'
import { VenueDetail } from './components/VenueDetail'
import { VenueList } from './components/VenueList'
import { loadForecast, type Forecast } from './lib/weather'
import { InfoSheet, type SheetKind } from './components/InfoSheets'
import { WhenPicker } from './components/WhenPicker'
import { BoroughPicker, boroughLabel } from './components/BoroughPicker'
import { evaluateSlot, fmtSlot as fmtSlotSafe, VERDICT_GROUP, VERDICT_ORDER, type SlotResult } from './lib/slot'
import { fromSearch, slotFor, toSearch, whenLabel, type When } from './lib/when'
import type { ListSection } from './components/VenueList'
import { money } from './components/VenueList'
import { milesBetween, roughLocation, roughen, type Origin } from './lib/geo'
import { pinLabel } from './lib/info'
import type { Summaries } from './lib/reviews'
import { loadSummaries, reviewsEnabled } from './lib/reviewsApi'

type Filter = 'reserve' | 'indoor' | 'clay' | 'public' | 'private'

/** Boroughs that have venues, in the order New Yorkers tend to list them */
const BOROUGHS: Borough[] = (['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'] as Borough[]).filter((b) =>
  venues.some((v) => v.borough === b),
)
type Sort = 'price' | 'distance'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'reserve', label: 'Can reserve' },
  { id: 'indoor', label: 'Indoor' },
  { id: 'clay', label: 'Clay' },
  { id: 'public', label: 'Public' },
  { id: 'private', label: 'Clubs' },
]

/** Show labels next to pins from this zoom level up */
const LABEL_ZOOM = 13.3

function matches(v: Venue, active: Set<Filter>, q: string, boroughs: Set<Borough>): boolean {
  // Boroughs combine with OR: Manhattan + Brooklyn shows both
  if (boroughs.size && !boroughs.has(v.borough)) return false
  if (active.has('reserve') && !isReservable(v)) return false
  if (active.has('indoor') && v.setting === 'outdoor') return false
  if (active.has('clay') && !v.surfaces?.some((s) => s.type === 'red-clay' || s.type === 'har-tru')) return false
  if (active.has('public') !== active.has('private')) {
    if (active.has('public') && v.kind !== 'public') return false
    if (active.has('private') && v.kind !== 'private') return false
  }
  if (q) {
    const hay = `${v.name} ${v.short} ${v.neighborhood} ${v.borough} ${v.operator}`.toLowerCase()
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
  const touchY = useRef<number | null>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const markers = useRef(new Map<string, maplibregl.Marker>())
  const [selected, setSelected] = useState<Venue | null>(null)
  const [active, setActive] = useState<Set<Filter>>(new Set())
  // Which boroughs are reasonable for you. Remembered on this device only.
  const [boroughs, setBoroughs] = useState<Set<Borough>>(() => {
    try {
      // All boroughs by default (an empty set). New key so the old Manhattan default doesn't stick.
      const saved = localStorage.getItem('tm.boroughs.v2')
      if (saved === null) return new Set<Borough>()
      return new Set((JSON.parse(saved) as Borough[]).filter((b) => BOROUGHS.includes(b)))
    } catch {
      return new Set<Borough>()
    }
  })
  const [boroughOpen, setBoroughOpen] = useState<{ left?: number } | null>(null)
  const boroughCounts = useMemo(() => {
    const m = new Map<Borough, number>()
    for (const v of venues) m.set(v.borough, (m.get(v.borough) ?? 0) + 1)
    return m
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem('tm.boroughs.v2', JSON.stringify([...boroughs]))
      localStorage.removeItem('tm.boroughs')
    } catch {
      /* storage unavailable: keep it in memory */
    }
  }, [boroughs])
  const [query, setQuery] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sheet, setSheet] = useState<SheetKind | null>(null)
  const [mapReady, setMapReady] = useState(false)
  const [sort, setSort] = useState<Sort>('price')
  // Rough location for "Closest". Kept in memory only, never saved or sent anywhere.
  const [origin, setOrigin] = useState<Origin | null>(null)
  const [locating, setLocating] = useState(false)
  const youMarker = useRef<maplibregl.Marker | null>(null)

  const chooseSort = (next: Sort) => {
    setSort(next)
    if (next !== 'distance' || origin || locating) return
    setLocating(true)
    roughLocation().then((loc) => {
      if (loc) setOrigin({ ...loc, source: 'you' })
      else {
        const c = mapRef.current?.getCenter()
        setOrigin({ lat: roughen(c?.lat ?? 40.7831), lng: roughen(c?.lng ?? -73.9712), source: 'map' })
      }
      setLocating(false)
    })
  }
  const distances = useMemo(() => {
    const m = new Map<string, number>()
    if (sort === 'distance' && origin) for (const v of venues) m.set(v.id, milesBetween(origin, v))
    return m
  }, [sort, origin])
  const [pickerOpen, setPickerOpen] = useState(false)
  const now = useMemo(() => new Date(), [])
  // Rough weather for outdoor courts. Fetched once in the browser, no backend.
  const [forecast, setForecast] = useState<Forecast | null>(null)
  useEffect(() => {
    loadForecast().then(setForecast)
  }, [])
  // Ratings per venue for the list. Only when the reviews Worker is configured.
  const [ratings, setRatings] = useState<Summaries | undefined>()
  const refreshRatings = useCallback((fresh = false) => {
    if (reviewsEnabled) loadSummaries(fresh).then(setRatings, () => {})
  }, [])
  useEffect(() => refreshRatings(), [refreshRatings])
  const [when, setWhen] = useState<When>(() => {
    const fromUrl = fromSearch(window.location.search, now)
    if (fromUrl) return fromUrl
    try {
      const saved = localStorage.getItem('tm.when')
      if (saved) return fromSearch(saved, now) ?? { kind: 'any' }
    } catch {
      /* storage unavailable */
    }
    return { kind: 'any' }
  })
  const slot = useMemo(() => slotFor(when, now), [when, now])
  const results = useMemo(() => {
    const m = new Map<string, SlotResult>()
    if (slot) for (const v of venues) m.set(v.id, evaluateSlot(v, slot, now))
    return m
  }, [slot, now])

  // Keep the choice in the address (shareable) and on this device
  useEffect(() => {
    const search = toSearch(when)
    window.history.replaceState(null, '', `${window.location.pathname}${search}${window.location.hash}`)
    try {
      if (search) localStorage.setItem('tm.when', search)
      else localStorage.removeItem('tm.when')
    } catch {
      /* storage unavailable */
    }
  }, [when])

  const visible = useMemo(() => venues.filter((v) => matches(v, active, query, boroughs)), [active, query, boroughs])

  const sections: ListSection[] = useMemo(() => {
    const priceOf = (v: Venue) => {
      const r = results.get(v.id)
      if (r) return r.price ?? 9999
      const p = listPrice(v, now).text
      return p === 'Free' ? 0 : Number(p.replace(/[^\d]/g, '')) || 9999
    }
    const order = (a: Venue, b: Venue) =>
      sort === 'distance' && distances.size
        ? distances.get(a.id)! - distances.get(b.id)!
        : priceOf(a) - priceOf(b) || a.name.localeCompare(b.name)
    if (slot) {
      return VERDICT_ORDER.map((verdict) => ({
        label: VERDICT_GROUP[verdict],
        items: visible
          .filter((v) => results.get(v.id)?.verdict === verdict)
          .sort(order)
          .map((v) => ({ venue: v, result: results.get(v.id) })),
      }))
    }
    const open = visible.filter((v) => venueStatus(v, now).open).sort(order)
    const shut = visible.filter((v) => !venueStatus(v, now).open).sort(order)
    return [
      { items: open.map((v) => ({ venue: v })) },
      { label: 'Closed now', items: shut.map((v) => ({ venue: v })) },
    ]
  }, [visible, results, slot, sort, distances, now])

  const bookableCount = useMemo(() => [...results.values()].filter((r) => r.verdict === 'book').length, [results])

  useEffect(() => {
    const el = mapEl.current
    if (!el) return
    let cancelled = false
    let map: maplibregl.Map | null = null
    basemapStyle().then((style) => {
      if (cancelled) return
      const bounds = new maplibregl.LngLatBounds()
      // Open on Manhattan; the other boroughs are a zoom-out away
      for (const v of venues) if (v.borough === 'Manhattan') bounds.extend([v.lng, v.lat])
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

  // Show/hide pins for the current filters; mark the selected pin; show slot prices
  useEffect(() => {
    const ids = new Set(visible.map((v) => v.id))
    for (const [id, m] of markers.current) {
      const pin = m.getElement()
      const v = venues.find((x) => x.id === id)!
      const r = results.get(id)
      const label = pin.querySelector('.pin-label') as HTMLElement
      const priced = r && (r.verdict === 'book' || r.verdict === 'later') && r.price !== undefined
      label.textContent = priced ? money(r!.price!) : pinLabel(v.name)
      pin.classList.toggle('priced', !!priced)
      pin.classList.toggle('later', r?.verdict === 'later')
      pin.classList.toggle('shut', r ? r.verdict === 'closed' : !venueStatus(v, now).open)
      pin.style.display = ids.has(id) || selected?.id === id ? '' : 'none'
      pin.classList.toggle('sel', selected?.id === id)
      pin.style.zIndex = selected?.id === id ? '5' : ''
    }
  }, [visible, selected, mapReady, results, now])

  // A soft dot for the person's rough location (not for the map-center fallback)
  useEffect(() => {
    youMarker.current?.remove()
    youMarker.current = null
    const map = mapRef.current
    if (!map || !origin || origin.source !== 'you' || sort !== 'distance') return
    const el = document.createElement('div')
    el.className = 'you-dot'
    el.setAttribute('aria-label', 'Your rough location')
    youMarker.current = new maplibregl.Marker({ element: el }).setLngLat([origin.lng, origin.lat]).addTo(map)
  }, [origin, sort, mapReady])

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

  // Frame the chosen boroughs when the borough filter changes. On first load with all boroughs,
  // keep the opening view on Manhattan.
  const framedOnce = useRef(false)
  useEffect(() => {
    const map = mapRef.current
    if (!map || !mapReady) return
    const first = !framedOnce.current
    framedOnce.current = true
    if (first && !boroughs.size) return
    const pick = venues.filter((v) => !boroughs.size || boroughs.has(v.borough))
    if (!pick.length) return
    const bounds = new maplibregl.LngLatBounds()
    for (const v of pick) bounds.extend([v.lng, v.lat])
    const wide = window.matchMedia('(min-width: 900px)').matches
    const h = map.getContainer().clientHeight
    map.fitBounds(bounds, { padding: wide ? 48 : { top: 48, left: 32, right: 32, bottom: h * 0.4 }, maxZoom: 14, duration: 600 })
  }, [boroughs, mapReady])

  const toggle = (f: Filter) =>
    setActive((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const closeSheet = useCallback(() => setSheet(null), [])
  const closePicker = useCallback(() => setPickerOpen(false), [])
  const mode = selected ? 'detail' : sheetOpen ? 'list' : 'peek'

  return (
    <div className="app">
      <header className="bar">
        <div className="brand">
          <span className="logo" aria-hidden="true">
            <svg viewBox="0 0 32 32" width="30" height="30">
              <rect width="32" height="32" rx="8" fill="#1864ab" />
              <circle cx="21" cy="12" r="6.5" fill="#d8f04a" />
              <path d="M16.4 7.4c3 1.6 4.2 5.3 2.6 8.4M25.6 16.6c-3-1.6-4.2-5.3-2.6-8.4" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" />
              <g fill="#1864ab" stroke="#fff" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
                <path d="M5 26v-9h4.5v9z" />
                <path d="M9.5 26V12.5l2.3-2.3 2.3 2.3V26z" />
                <path d="M11.8 10.2V6.5" fill="none" />
                <path d="M14.1 26v-6.5h4.4V26z" />
                <path d="M18.5 26v-4h4v4z" />
                <path d="M22.5 26v-6h4.5v6z" />
                <path d="M3.5 26h25" fill="none" />
              </g>
            </svg>
          </span>
          <h1>NYC Tennis Map</h1>
          <button className="link about" onClick={() => setSheet({ kind: 'about' })}>
            About
          </button>
        </div>
        <div className="filter-row">
          {when.kind === 'any' ? (
            <button className="when-pill" onClick={() => setPickerOpen(true)} aria-haspopup="dialog">
              <CalendarIcon />
              Any time
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </button>
          ) : (
            <div className="when-pill set">
              <button onClick={() => setPickerOpen(true)} aria-haspopup="dialog">
                <CalendarIcon />
                {whenLabel(when, now)}
              </button>
              <button className="when-x" onClick={() => setWhen({ kind: 'any' })} aria-label="Back to any time">
                ×
              </button>
            </div>
          )}
          <button
            className="when-pill borough-pill"
            aria-haspopup="dialog"
            onClick={(e) => {
              const wide = window.matchMedia('(min-width: 900px)').matches
              setBoroughOpen({ left: wide ? e.currentTarget.getBoundingClientRect().left : undefined })
            }}
          >
            <PinIcon />
            <span className="ellipsis">{boroughLabel(boroughs, BOROUGHS)}</span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
          <span className="divider" aria-hidden="true" />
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
        </div>
      </header>

      <main className="shell">
        <aside ref={panelEl} className={`panel ${mode}`}>
          {mode === 'detail' && selected ? (
            <VenueDetail
              venue={selected}
              now={now}
              onClose={() => setSelected(null)}
              openSheet={setSheet}
              slot={slot ? { q: slot, r: results.get(selected.id)! } : undefined}
              forecast={forecast}
              onChangeWhen={() => setPickerOpen(true)}
              onReviewsChanged={() => refreshRatings(true)}
            />
          ) : (
            <>
              <div
                className="handle"
                onClick={(e) => {
                  // the whole strip toggles the drawer, except the sort control
                  if (!(e.target as HTMLElement).closest('.sort')) setSheetOpen((o) => !o)
                }}
                onTouchStart={(e) => (touchY.current = e.touches[0].clientY)}
                onTouchEnd={(e) => {
                  const dy = e.changedTouches[0].clientY - (touchY.current ?? e.changedTouches[0].clientY)
                  touchY.current = null
                  if (dy < -30) setSheetOpen(true)
                  if (dy > 30) setSheetOpen(false)
                }}
              >
                <button className="grip-btn" aria-expanded={sheetOpen} aria-label={sheetOpen ? 'Show map' : 'Show list'}>
                  <span className="grip" />
                </button>
                <div className="list-head">
                  <button className="list-title" aria-expanded={sheetOpen}>
                    <strong>{slot ? fmtSlotSafe(slot) : visible.length === venues.length ? `${venues.length} venues` : `${visible.length} of ${venues.length} venues`}</strong>
                    {(slot || sort === 'distance') && (
                      <span className="muted">
                        {[
                          slot && `${visible.length} venues · ${slot.players} players`,
                          sort === 'distance' && (locating ? 'Finding you…' : origin?.source === 'map' ? 'From the map center' : null),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </button>
                  <label className="sort">
                    <span className="visually-hidden">Sort</span>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5" />
                    </svg>
                    <select value={sort} onChange={(e) => chooseSort(e.target.value as Sort)} aria-label="Sort venues">
                      <option value="price">Cheapest</option>
                      <option value="distance">Closest</option>
                    </select>
                  </label>
                </div>
              </div>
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
              <VenueList sections={sections} now={now} onPick={setSelected} distances={distances} forecast={forecast} at={slot?.start ?? now} ratings={ratings} />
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
            {slot ? "Can't play then" : 'Closed now'}
          </span>
        </div>
      </main>
      {sheet && <InfoSheet sheet={sheet} onClose={closeSheet} />}
      {boroughOpen && (
        <BoroughPicker
          all={BOROUGHS}
          counts={boroughCounts}
          value={boroughs}
          onChange={setBoroughs}
          onClose={() => setBoroughOpen(null)}
          left={boroughOpen.left}
        />
      )}
      {pickerOpen && <WhenPicker value={when} now={now} onChange={setWhen} onClose={closePicker} bookableCount={bookableCount} />}
    </div>
  )
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" />
      <circle cx="12" cy="10" r="2.3" />
    </svg>
  )
}

function CalendarIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.5" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  )
}
