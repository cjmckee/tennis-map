/** public = government-run courts; private = clubs that rent by the hour to non-members */
export type VenueKind = 'public' | 'private'

export type Setting = 'indoor' | 'outdoor' | 'both'

export type BookingMethod = 'online' | 'app' | 'phone' | 'email' | 'form' | 'walk-on'

/** Whether we can (eventually) read real availability for this booking option */
export type AvailabilitySource =
  | 'nycparks' // public HTML grid, scrapeable
  | 'possible' // a public calendar/widget exists, not yet verified
  | 'none' // login, phone or walk-on only: anticipated availability at best

export interface BookingOption {
  label: string
  method: BookingMethod
  url?: string
  phone?: string
  /** USD per court per hour, non-member */
  priceMin?: number
  priceMax?: number
  priceNote?: string
  window?: string
  season?: string
  availability: AvailabilitySource
  /** NYC Parks facility id for /tennisreservation/availability/{id} */
  nycParksId?: number
  notes?: string
}

export interface Venue {
  id: string
  name: string
  operator: string
  kind: VenueKind
  address: string
  lat: number
  lng: number
  /** false when the pin is an approximate placement */
  coordsVerified: boolean
  courts?: number
  setting: Setting
  surface?: string
  /** open year-round, seasonal (outdoor Apr–Nov), or temporarily closed */
  status: 'open' | 'seasonal' | 'closed'
  statusNote?: string
  website?: string
  booking: BookingOption[]
  notes?: string
  sources: string[]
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
