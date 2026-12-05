import * as maplibregl from 'maplibre-gl'
import type { StyleSpecification } from 'maplibre-gl'

// Hosted build (GitHub Pages): free vector tiles.
const TILE_STYLE = 'https://tiles.openfreemap.org/styles/positron'

/**
 * Artifact build (VITE_BASEMAP=inline): claude.ai artifacts block remote tiles,
 * so draw the five boroughs from a bundled GeoJSON instead.
 */
export async function basemapStyle(): Promise<string | StyleSpecification> {
  if (import.meta.env.VITE_BASEMAP !== 'inline') {
    // Have Vite emit MapLibre's worker as its own asset and point MapLibre at it
    const workerUrl = (await import('maplibre-gl/dist/maplibre-gl-worker.mjs?url')).default
    maplibregl.setWorkerUrl(workerUrl)
    return TILE_STYLE
  }
  await inlineWorker()
  return fallbackStyle()
}

/** Bundled borough outlines: used for the artifact build and if the tile server fails. */
export async function fallbackStyle(): Promise<StyleSpecification> {
  const boroughs = (await import('../data/boroughs.geojson?raw')).default
  return {
    version: 8,
    sources: { boroughs: { type: 'geojson', data: JSON.parse(boroughs) } },
    layers: [
      { id: 'water', type: 'background', paint: { 'background-color': '#cfe3ea' } },
      { id: 'land', type: 'fill', source: 'boroughs', paint: { 'fill-color': '#f6f5ef' } },
      { id: 'edge', type: 'line', source: 'boroughs', paint: { 'line-color': '#b9c4c2', 'line-width': 1 } },
    ],
  }
}

/** Single-file build has no separate worker file: run MapLibre's worker from a blob. */
async function inlineWorker() {
  const src = (await import('maplibre-gl/dist/maplibre-gl-worker.mjs?raw')).default
  maplibregl.setWorkerUrl(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })))
}
