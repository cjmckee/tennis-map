// Generates VENUES.md from src/data/venues.ts: `npx tsx scripts/venues-md.ts`
import { writeFileSync } from 'node:fs'
import { venues } from '../src/data/venues'
import { fmtSeason, priceText } from '../src/lib/status'
import type { BookingOption } from '../src/lib/types'

const how = (b: BookingOption) => {
  const name = `${b.verb}${b.service ? ` (${b.service})` : ''}`
  return b.url ? `[${name}](${b.url})` : b.phone ? `${name} ${b.phone}` : name
}
const setting = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'Both' } as const

const section = (title: string, list: typeof venues) => [
  `## ${title}`,
  '',
  '| Venue | Neighborhood | Setting | Courts | How to book | Price per court-hour | Season |',
  '|---|---|---|---|---|---|---|',
  ...list.map(
    (v) =>
      `| ${v.website ? `[${v.name}](${v.website})` : v.name} | ${v.neighborhood} | ${setting[v.setting]} | ${v.courts ?? '—'} | ${v.booking.map(how).join('<br>')} | ${v.booking.map((b) => priceText(b.price) + (b.permit ? ' + permit' : '')).join('<br>')} | ${v.closedUntil ? `Closed until ${v.closedUntil}` : v.season ? fmtSeason(v.season) : 'All year'} |`,
  ),
  '',
]

const md = [
  '# Manhattan tennis venues',
  '',
  `_Generated from \`src/data/venues.ts\` (${venues.length} venues). Non-member prices. NYC Parks courts also need a permit, which only covers the outdoor season. Edit the data file, then run \`npx tsx scripts/venues-md.ts\`._`,
  '',
  ...section('Public courts', venues.filter((v) => v.kind === 'public')),
  ...section('Clubs that rent courts by the hour', venues.filter((v) => v.kind === 'private')),
].join('\n')

writeFileSync('VENUES.md', md)
console.log(`Wrote VENUES.md (${venues.length} venues)`)
