import type { Amenity, SurfaceType } from './types'

export const SURFACE_INFO: Record<SurfaceType, { label: string; color: string; blurb: string }> = {
  'red-clay': {
    label: 'Red clay',
    color: '#c4572e',
    blurb: 'Crushed brick. Slow and bouncy, and you can slide into shots. Kindest to your knees. Outdoor clay closes after rain.',
  },
  'har-tru': {
    label: 'Green clay',
    color: '#4f7d4a',
    blurb: 'Also called Har-Tru, after the brand. Crushed green stone, the American take on clay. Plays slow like red clay but dries much faster after rain.',
  },
  hard: {
    label: 'Hard',
    color: '#3f6fa8',
    blurb: 'Painted asphalt or concrete. Fast, with a true, even bounce. Hardest on your joints.',
  },
  'cushioned-hard': {
    label: 'Cushioned hard',
    color: '#5c7cfa',
    blurb: 'A hard court with rubber layers underneath. Same speed and bounce, a bit easier on your knees.',
  },
  'short-court': {
    label: 'Short court',
    color: '#9c6ade',
    blurb: 'Smaller courts for kids and drills. Not for full-size matches.',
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

/** Pin label text: the venue's full name, split into two even lines when it's long */
export function pinLabel(name: string, maxOneLine = 18): string {
  if (name.length <= maxOneLine) return name
  let best = name
  let bestLongest = Infinity
  for (let i = name.indexOf(' '); i > 0; i = name.indexOf(' ', i + 1)) {
    const longest = Math.max(i, name.length - i - 1)
    if (longest < bestLongest) {
      bestLongest = longest
      best = `${name.slice(0, i)}\n${name.slice(i + 1)}`
    }
  }
  return best
}
