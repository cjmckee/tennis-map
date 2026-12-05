import { useEffect, useRef, useState } from 'react'
import * as maplibregl from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import { venues } from './data/venues'
import type { Venue } from './lib/types'

// Free, keyless vector tiles
const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron'
const MANHATTAN: [number, number] = [-73.9712, 40.7831]

export default function App() {
  const mapEl = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState<Venue | null>(null)

  useEffect(() => {
    if (!mapEl.current) return
    const map = new maplibregl.Map({
      container: mapEl.current,
      style: STYLE_URL,
      center: MANHATTAN,
      zoom: 11.5,
    })
    map.addControl(new maplibregl.NavigationControl(), 'top-right')

    for (const v of venues) {
      const el = document.createElement('button')
      el.className = `pin ${v.indoor ? 'pin-indoor' : 'pin-outdoor'}`
      el.title = v.name
      el.onclick = () => setSelected(v)
      new maplibregl.Marker({ element: el }).setLngLat([v.lng, v.lat]).addTo(map)
    }
    return () => map.remove()
  }, [])

  return (
    <div className="layout">
      <header className="bar">
        <h1>tennis-map</h1>
        <span className="sub">Bookable courts in Manhattan</span>
      </header>
      <div ref={mapEl} className="map" />
      {selected && (
        <aside className="card">
          <button className="close" onClick={() => setSelected(null)} aria-label="Close">
            ×
          </button>
          <h2>{selected.name}</h2>
          <p className="muted">
            {selected.operator} · {selected.indoor ? 'Indoor' : 'Outdoor'}
          </p>
          {selected.priceNote && <p>{selected.priceNote}</p>}
          {selected.notes && <p className="muted">{selected.notes}</p>}
          {selected.bookingUrl && (
            <a href={selected.bookingUrl} target="_blank" rel="noreferrer">
              Book →
            </a>
          )}
        </aside>
      )}
    </div>
  )
}
