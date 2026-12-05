export interface Origin {
  lat: number
  lng: number
  /** where the point came from: the person's rough location, or the map's center */
  source: 'you' | 'map'
}

/** Round to ~0.01° (about half a mile) so we never hold a precise location */
export const roughen = (n: number) => Math.round(n * 100) / 100

/** Great-circle distance in miles */
export function milesBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 3958.8
  const toRad = (d: number) => (d * Math.PI) / 180
  const dLat = toRad(b.lat - a.lat)
  const dLng = toRad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** "0.4 mi", "3 mi" */
export function fmtMiles(mi: number): string {
  if (mi < 0.1) return '<0.1 mi'
  if (mi < 10) return `${mi.toFixed(1).replace(/\.0$/, '')} mi`
  return `${Math.round(mi)} mi`
}

/** Ask the browser for a rough position. Resolves null if refused, unavailable or slow. */
export function roughLocation(): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!('geolocation' in navigator)) return resolve(null)
    try {
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: roughen(p.coords.latitude), lng: roughen(p.coords.longitude) }),
        () => resolve(null),
        { enableHighAccuracy: false, maximumAge: 15 * 60_000, timeout: 8000 },
      )
    } catch {
      resolve(null)
    }
  })
}
