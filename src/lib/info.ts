import type { Amenity, SurfaceType } from './types'

export const SURFACE_INFO: Record<SurfaceType, { label: string; color: string; blurb: string }> = {
  'red-clay': {
    label: 'Red clay',
    color: '#c4572e',
    blurb: 'Crushed brick. Slow, high bounce, lets you slide; easiest on the joints. Closes after rain outdoors.',
  },
  'har-tru': {
    label: 'Green clay (Har-Tru)',
    color: '#4f7d4a',
    blurb: 'American crushed-stone clay. Slow and forgiving like red clay, but drains and dries faster.',
  },
  hard: {
    label: 'Hard court',
    color: '#3f6fa8',
    blurb: 'Acrylic over asphalt or concrete. Medium-fast with a true bounce; toughest on knees.',
  },
  'cushioned-hard': {
    label: 'Cushioned hard',
    color: '#5c7cfa',
    blurb: 'Hard court with rubber layers underneath. Same speed and bounce, kinder to your joints.',
  },
  'short-court': {
    label: 'Short court',
    color: '#9c6ade',
    blurb: 'Shortened courts for kids, red/orange-ball play and drills. Not for full-size matches.',
  },
}

export const AMENITY_LABEL: Record<Amenity, string> = {
  lights: 'Lights',
  ballMachine: 'Ball machine',
  lessons: 'Lessons',
  clinics: 'Clinics',
  juniors: 'Junior programs',
  lockers: 'Locker rooms',
  proShop: 'Pro shop',
  pickleball: 'Pickleball',
  lateNight: 'Late-night play',
  noMembership: 'No membership needed',
}

/** MTA route bullet colors */
const LINE_COLORS: [RegExp, string, string?][] = [
  [/^[123]$/, '#EE352E'],
  [/^[456]$/, '#00933C'],
  [/^7$/, '#B933AD'],
  [/^[ACE]$/, '#0039A6'],
  [/^[BDFM]$/, '#FF6319'],
  [/^[NQRW]$/, '#FCCC0A', '#111'],
  [/^[JZ]$/, '#996633'],
  [/^L$/, '#A7A9AC'],
  [/^G$/, '#6CBE45'],
  [/^S$/, '#808183'],
]

export function lineStyle(line: string): { bg: string; fg: string; bus: boolean } {
  for (const [re, bg, fg] of LINE_COLORS) if (re.test(line)) return { bg, fg: fg ?? '#fff', bus: false }
  return { bg: line === 'Tram' ? '#d6336c' : '#2b5797', fg: '#fff', bus: true }
}
