/** public = government-run courts; private = clubs that rent by the hour to non-members */
export type VenueKind = 'public' | 'private'

export type Setting = 'indoor' | 'outdoor' | 'both'

export type SurfaceType = 'red-clay' | 'har-tru' | 'hard' | 'cushioned-hard' | 'short-court'

export interface Surface {
  type: SurfaceType
  count?: number
  indoor?: boolean
}

/** Only list amenities a source confirms; absence means unknown, not "no". */
export type Amenity =
  | 'lights'
  | 'ballMachine'
  | 'lessons'
  | 'clinics'
  | 'juniors'
  | 'lockers'
  | 'proShop'
  | 'pickleball'
  | 'lateNight'
  | 'noMembership'

export interface TransitStop {
  station: string
  /** MTA route letters/numbers, bus routes like "M35", or "Tram" */
  lines: string[]
  /** estimated walk in minutes */
  walkMin?: number
}

/** A yearly date range, "MM-DD" inclusive. May wrap the new year (from > to). */
export interface Season {
  from: string
  to: string
  /**
   * Dates follow a yearly rule instead of fixed days. from/to are kept as a
   * typical year's dates for display fallbacks.
   * 'nycParks': first Saturday in April to the Sunday before Thanksgiving.
   * 'nycParksOff': the rest of the year (the winter gap, no permit needed).
   */
  rule?: 'nycParks' | 'nycParksOff'
  /** dates are rough (shown with "~") */
  approx?: boolean
  /** false until confirmed with the operator for this year */
  verified?: boolean
}

/** weekday = Mon–Fri. monThu and fri split weekdays for clubs that price Friday nights differently. */
export type DayType = 'weekday' | 'weekend' | 'daily' | 'monThu' | 'fri'

export type Borough = 'Manhattan' | 'Brooklyn' | 'Queens' | 'Bronx' | 'Staten Island'

export interface RateRule {
  days: DayType
  /** "HH:MM" 24h; end may be "24:00" or later ("26:00" = 2am) */
  start: string
  end: string
  price: number
}

/** One published price grid (e.g. fall/winter, non-member) */
export interface RateTable {
  label: string
  season?: Season
  rules: RateRule[]
}

/** How you book. Shown as the option's title. */
export type BookingVerb =
  | 'Reserve online'
  | 'Book online'
  | 'Book in app'
  | 'Request online'
  | 'Call'
  | 'Email'
  | 'Walk on'
  | 'Call or sign up in person'

/** When a booking option starts taking bookings for a given slot */
export interface BookingWindow {
  /** bookable this many hours before the slot starts */
  hoursAhead?: number
  /** or: bookable from this many days before the slot's date, at opensAt */
  daysAhead?: number
  /** "HH:MM" local time the day's bookings open (with daysAhead) */
  opensAt?: string
  /** can't book on the day you play */
  noSameDay?: boolean
  /** must book at least this many hours before */
  minHoursBefore?: number
}

/** Opening hours for one kind of day. end may be "sunset" or past midnight ("25:00" = 1am). */
export interface OpenHours {
  days: DayType
  start: string
  end: string
}

export type Price =
  | { kind: 'hourly'; min: number; max?: number; unconfirmed?: boolean }
  | { kind: 'free'; unconfirmed?: boolean }
  | { kind: 'unpublished' }

/** Whether we can (eventually) read real availability for this booking option */
export type AvailabilitySource = 'nycparks' | 'possible' | 'none'

export interface BookingOption {
  verb: BookingVerb
  /** who runs the booking: "NYC Parks", "Plan2Play" */
  service?: string
  price: Price
  /** Short phrases, one idea each, no periods, no semicolons */
  rules: string[]
  /** needs an NYC Parks permit (links to the permit sheet) */
  permit?: boolean
  /** Only bookable within these dates. Omit for year-round. */
  season?: Season
  /** Button text, e.g. "Reserve on NYC Parks" */
  cta?: string
  url?: string
  /** The booking platform's own embeddable open-times page (CatchCorner), shown in the card on tap */
  embedUrl?: string
  phone?: string
  email?: string
  availability: AvailabilitySource
  nycParksId?: number
  window?: BookingWindow
}

export interface HeadsUp {
  kind: 'rule' | 'caution'
  /** short phrase, no period */
  text: string
}

export interface Venue {
  id: string
  name: string
  /** short name for pins and tight spaces */
  short: string
  icon: string
  color: string
  operator: string
  kind: VenueKind
  /** one sentence, ends with a period, no facts that appear elsewhere on the card */
  tagline: string
  headsUp?: HeadsUp[]
  address: string
  neighborhood: string
  borough: Borough
  lat: number
  lng: number
  /** false when the pin is an approximate placement */
  coordsVerified: boolean
  courts?: number
  setting: Setting
  surfaces?: Surface[]
  amenities?: Amenity[]
  transit?: TransitStop[]
  rates?: RateTable[]
  /** Daily hours, e.g. "7am–10pm", "8am–sunset" */
  hours?: string
  /** Structured hours for the time picker. Venues with price tables use those instead. */
  openHours?: OpenHours[]
  /** When anyone can play here. Omit for year-round. */
  season?: Season
  /** What happens outside the season */
  offSeason?: string
  /** "YYYY-MM-DD": temporarily closed until this date */
  closedUntil?: string
  /** Set when we're not sure the public can book at all */
  unconfirmed?: string
  website?: string
  booking: BookingOption[]
  /** "Checked Dec 2026 · <source>" */
  source: string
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
