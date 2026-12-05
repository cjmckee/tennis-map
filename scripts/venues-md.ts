// Generates VENUES.md from src/data/venues.ts: `npx tsx scripts/venues-md.ts`
import { writeFileSync } from 'node:fs'
import { venues } from '../src/data/venues'
import type { BookingOption } from '../src/lib/types'

const price = (b: BookingOption) =>
  b.priceMin === undefined ? '' : b.priceMax === 0 ? 'Free' : b.priceMin === b.priceMax ? `$${b.priceMin}` : `$${b.priceMin}–${b.priceMax}`
const how = (b: BookingOption) => {
  const parts = [b.url ? `[${b.label}](${b.url})` : b.label]
  if (b.phone) parts.push(b.phone)
  return parts.join(' · ')
}
const setting = { indoor: 'Indoor', outdoor: 'Outdoor', both: 'Both' } as const

const section = (title: string, list: typeof venues) => [
  `## ${title}`,
  '',
  '| Venue | Where | Setting | Courts | How to book | $/court-hr | Status |',
  '|---|---|---|---|---|---|---|',
  ...list.map((v) =>
    `| ${v.website ? `[${v.name}](${v.website})` : v.name} | ${v.address} | ${setting[v.setting]} | ${v.courts ?? '?'} | ${v.booking.map(how).join('<br>')} | ${v.booking.map(price).filter(Boolean).join('<br>')} | ${v.statusNote ?? v.status} |`),
  '',
]

const md = [
  '# Manhattan tennis venues',
  '',
  `_Generated from \`src/data/venues.ts\` (${venues.length} venues). Non-member prices; NYC Parks reservations also need a permit ($100 adult season or $15 single-play). Edit the data file, then run \`npx tsx scripts/venues-md.ts\`._`,
  '',
  ...section('Public courts', venues.filter((v) => v.kind === 'public')),
  ...section('Clubs with hourly court rental', venues.filter((v) => v.kind === 'private')),
].join('\n')

writeFileSync('VENUES.md', md)
console.log(`Wrote VENUES.md (${venues.length} venues)`)
