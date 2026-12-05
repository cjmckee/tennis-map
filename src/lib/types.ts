export type SourceType = 'nycparks' | `platform:${string}` | 'none'

export interface Venue {
  id: string
  name: string
  operator: string
  borough: 'Manhattan'
  lat: number
  lng: number
  /** true when coordinates are rough placeholders awaiting verification */
  approxLocation?: boolean
  courts?: number
  reservableCourts?: number
  indoor: boolean
  surface?: string
  season?: string
  /** Display string, e.g. "$15/hr + permit" */
  priceNote?: string
  bookingUrl?: string
  source: SourceType
  notes?: string
}

export type SlotStatus = 'open' | 'booked' | 'unknown'

export interface Slot {
  venueId: string
  court?: string
  /** ISO 8601 local time, America/New_York */
  start: string
  end: string
  status: SlotStatus
  priceUsd?: number
  bookingUrl?: string
  fetchedAt: string
}

export interface AvailabilityFile {
  generatedAt: string
  slots: Slot[]
}
