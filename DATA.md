# Venue data standard

A venue goes on the map only if it is useful for planning a game: you can tell where it is, when you can play, what it costs and how to book, and every one of those facts traces back to a source checked recently. If we can't meet the bar, the venue stays off the map. A thin card is worse than no card.

The hard rules are enforced by `src/lib/__tests__/data-quality.test.ts`, which runs in the deploy workflow. A venue that fails them fails the build. Change a rule on purpose, never just to let one venue through.

## Hard rules (the test enforces these)

**Where it is**
- The pin is verified: from NYC Open Data court outlines (`qnem-b8re`), a geocoded street address, or a Google Maps place lookup. Approximate pins are not allowed.
- The pin is inside the five boroughs.
- It has a street address, a neighborhood and a borough.
- It has at least one transit stop. Subway stops come from MTA station data (`data.ny.gov` `39hk-dx4f`). Walk minutes are distance × 1.3 ÷ 80 m/min, rounded. If the nearest subway stop is more than about 25 minutes away on foot, say so ("Jamaica–179 St, then a bus"). Name a bus route only if a source confirms it.

**When you can play**
- Structured hours (`openHours`) or a price table that covers the open hours, unless the venue is closed for now (`closedUntil`).
- Seasons are calendar dates (`MM-DD`) or a named rule (`nycParks`, `nycParksOff`). Mark dates the operator gives only roughly as `approx`.

**How to book and what it costs**
- Anyone can book. No `unconfirmed` access, and no members-only clubs (guest-of-a-member doesn't count).
- Every option except walk-on has a way to act: a link, a phone number or an email.
- No `unconfirmed` prices. If the operator doesn't publish prices, use `unpublished` and include a phone number to ask.
- Online booking says how far ahead you can book (`window` or a rule like "Book up to 7 days ahead"), or links to a public live calendar (`availability: 'possible'`) where you can see for yourself.

**Provenance**
- `source` reads `Checked Mon YYYY · Where`, and the check is no more than 12 months old. Stale venues fail the build until someone checks them again.
- It links to an official page (`website` or a booking link).

**Copy rules**
- Unique ids. The tagline is one sentence ending in a period. No semicolons anywhere. Rules and heads-ups are phrases without periods.

## Judgment calls (not testable, still required)

- **Use the operator's own current page.** Third-party guides (Yelp, court finders, blogs) can point you to a fact but can't confirm one. If only a third party has it, leave the field out or say so on the card.
- **Prices must be for the current season.** A 2023 price sheet doesn't count, even if it's the only one online.
- **Don't invent what's missing.** No surface type, court count or bus route without a source. Leave optional fields empty rather than guess.
- **Record seasons and closures you hear about firsthand** (e.g. Cody's notes on winter walk-on) in PLAN.md with the date.

## Where facts came from (Dec 2026)

- NYC Parks sites: nycgovparks.org facility pages and the indoor tennis page. Reservation ids confirmed via alec-hue/nyc-tennis-courts.
- Clubs and centers: each operator's current rates page (Advantage 2026/27 sheet, Cunningham 2026–27, Prospect Park 2026–27, Stadium Tennis 2026–27, NYJTL Cary Leeds, Commonpoint, USTA NTC).
- Pins: NYC Open Data `qnem-b8re` court centroids, Nominatim for club addresses, Google Maps place lookups for the rest.
- Live calendars spotted: Vanderbilt (Mindbody), Cunningham, Cary Leeds, Stadium Tennis, McCarren and SPORTIME Randall's (CatchCorner).

## Adding a venue

1. Check it against the hard rules and the judgment calls above before writing any code.
2. Add it to `src/data/venues.ts` and run `npm test`.
3. Regenerate `VENUES.md` with `npx tsx scripts/venues-md.ts`.
