# tennismap — Plan & Milestones

_Living doc. Update the Status Log at the end of every session._

## Goal
Interactive map of NYC showing every publicly bookable tennis court. Users search by day + time + area and see available (or likely-available) slots with approximate cost and a direct booking link.

**Scope v1:** Manhattan only (incl. Randall's Island & Roosevelt Island, which are in the borough).
**Scope v1.1 (2026-12-05):** plus indoor/bubble venues in the other boroughs, held to the same bar. Data standard in `DATA.md`, enforced by `src/lib/__tests__/data-quality.test.ts`. Map still opens on Manhattan.

## Decisions (2026-12-04)
- **Venues v1:** NYC Parks reservation sites + private/indoor clubs with non-member hourly rates. Walk-on courts optional context pins.
- **Audience:** personal / friends. Keep scraping polite and low-volume.
- **Repo:** `cjmckee/tennis-map`. Research markdown committed under `research/`.
- **Deploy:** GitHub Pages (static), like Cody's other projects.

## Product decisions (2026-12-04, evening)
- **Focus order:** venue details first (surfaces, features, transit, structured prices), then "when and how much" search, then expected availability, then ratings/comments.
- **Focus order revised (2026-12-20):** ratings/comments move ahead of availability. Availability is a summer-only feature: off-season there is nothing to scrape (NYC Parks pages redirect, clubs are login-gated, CatchCorner is bot-protected, the Sutton East feed is empty), and the alec-hue history runs Jun 21 – Nov 11 with no winter data. Availability work (M2, M4) is parked until March 2027, ahead of the April 3 Parks season.
- **Layout:** works on desktop and mobile. Desktop: left side panel (list or venue details) plus map. Mobile: map with a bottom sheet. Filters as chips in the header.
- **Pins:** each venue has its own color and line-drawn icon (not logos). Round = public, rounded square = club, faded = walk-on only or closed.
- **Prices:** structured rate tables (`RateTable` → `RateRule` by weekday/weekend/daily and time band), best effort from each club's published price grid. The rate for the current hour is highlighted.
- **Ratings/comments (proposed, not built):** no login. Cloudflare Worker + D1 + Turnstile. Store venue, aspect ratings, optional comment, optional typed display name, random device ID (so people can edit/delete their own posts). Never store emails, passwords or raw IPs; rate limiting uses a scrambled IP that is re-scrambled daily. Moderation: report button + manual delete. Fallback if abused: shared friend code to post.
- **Expected availability:** build from alec-hue/nyc-tennis-courts history (1,204 copies, Jun 21 – Nov 11 2026; Central Park, Riverside 96/119 all season; SPORTIME 9 and Sutton East 13 until early Sept). Credit them.

## UI review decisions (2026-12-04, late)
- UI review canvas: https://claude.ai/artifact/BH8k55RdmVHeCMNTTgE3bA (findings, content system, copy rewrite, phone mockups).
- Taglines: a little playful is fine. All 20 venues show by default (no filter on). One recommended booking option per venue as the only solid button. Surface explainers live in a pop-up glossary.
- Copy rules: no semicolons, plain words, one fact in one place, phrases without periods (only taglines are sentences).

## When and how much (shipped 2026-12-05)
- "When" button pinned left of the filter row (replaces "Open now"; "Now" is its first option). Its × resets to Any time; Clear only resets filter chips.
- Game presets: Singles · 1 hr (2 players, default) or Doubles · 2 hrs (4 players).
- Per venue verdict for the slot: Book now / Booking opens later / Walk on / Call to check / Can't play then, with the slot's court price and cost each. List groups by verdict; pins show the slot price.
- No ordering sentence: a Sort control (Cheapest, Closest) plus group labels.
- Closest: browser geolocation, low accuracy, rounded to 0.01° (~half a mile), kept in memory only, never saved or sent. If refused or unavailable, distances are from the map center and the list head says so.
- Data: structured openHours (or price tables), booking windows per option (hours/days ahead, opens-at, no same-day). Logic in src/lib/slot.ts with vitest tests; tests run in the deploy workflow.
- Shareable link: ?when=2026-12-06T20:00&game=doubles; last choice remembered on the device.

## Seasons (important, to confirm per location)
- The NYC Parks permit IS the outdoor season (roughly early April to late November, exact dates TBD). Outside it, permit courts are not available at permit prices.
- Off-season, outdoor courts either close (e.g. Central Park is closed now) or get bubbled and run privately at club prices (e.g. Sutton East, SPORTIME).
- Data model: each venue has a season (dates, approx/verified flags); each booking option can be limited to a season. Status ("Open", "Opens Apr 1", "Closed until Mar 1") is computed from today's date, never typed.
- Confirmed 2026-12-05: NYC Parks season = first Saturday in April to the Sunday before Thanksgiving (coded as `rule: 'nycParks'`, 2027: Apr 3 – Nov 21). Riverbank and Octagon Apr 1 – Nov 30. Sutton East summer permit courts Jun 16 – Sep 10 (bubble down); club open 6am–11pm all year. SPORTIME: 10 of 20 courts for permit holders May 1 – day before Columbus Day, 7am–7pm.
- Winter (decided 2026-12-05, corrected by Cody): no Parks permit is needed off-season. Free "Walk on" option with season `rule: 'nycParksOff'` (nets not guaranteed) at Central Park (4 hard courts only), Riverside 119 (when the gate is open), East River Park, Fort Washington, Frederick Johnson. Closed for winter: Riverside 96 (clay). Inwood Hill closed for reconstruction until 2028 (`closedUntil: '2028-01-01'`, exact date unknown).

## Architecture (static site + scheduled scraping)
GitHub Pages serves only static files, and the browser can't call booking sites directly (CORS), so scraping runs in GitHub Actions and publishes JSON the front end reads.
- **Front end:** TypeScript, Vite + React + MapLibre GL (OpenFreeMap tiles, no API key). Deployed to Pages via Actions.
- **Data:** `data/venues.json` (hand-curated + generated), `data/availability/latest.json` (all slots, next 7 days), `data/history/YYYY-MM-DD.jsonl` (snapshots for anticipated availability).
- **Scraper:** Node/TS adapters per source, run by a scheduled Action (every ~30 min; GitHub cron is best-effort and can lag). Writes JSON to a `data` branch; the site fetches it at runtime.
- **Scraper host (open):** NYC Parks blocks datacenter IPs. Options: (a) self-hosted Actions runner or cron on a home machine pushing to the `data` branch, (b) residential proxy from Actions, (c) try Actions with browser-like headers first and fall back. Private-club platforms may not have this problem.
- **Limits to watch:** Actions cron delays; scheduled workflows pause after 60 days of repo inactivity; no login-gated sources for v1.
- **Escape hatch:** if freshness outgrows Actions, move the scraper to a Cloudflare Worker cron writing to R2/KV; front end stays on Pages.

## Definitions
- **Publicly bookable:** anyone can reserve a court by the hour without a full club membership.
- **Walk-on courts:** public courts with no reservations; context only.
- **Real availability:** scraped from the booking site.
- **Anticipated availability:** predicted from snapshot history when live data isn't accessible or the slot is beyond the booking window.

## Known facts (as of 2026-12-04)
- NYC Parks online reservation sites in Manhattan (5; East River Park is walk-on only since its 2025 reopening): Central Park (id 12, 6 online courts), Riverside 119th (id 2, courts 9–10), Riverside Clay 96th (id 3, courts 9–10), Sportime Randall's Island (id 9, 4 courts), Sutton East Queensboro Oval (id 13, 2 courts). IDs 12/13 unconfirmed.
- Availability: `nycgovparks.org/tennisreservation/availability/{id}`, public, no login, server-rendered HTML, all bookable days on one page. Day = `div.tab-pane#YYYY-MM-DD` > `table.table-bordered`; `thead th` = "Court N"; rows hourly 6am–10pm; `td.status1` not available, `td.status2` open (link `/tennisreservation/reserve/<slotId>`), `td.status3` booked. New days open at midnight (Central Park 7am).
- **Bot filter:** AWS WAF blocks cloud/datacenter IPs (~2KB HTTP 202 challenge). GitHub Actions runners likely blocked. Scraper must detect challenge pages so a block isn't read as "no availability".
- robots.txt allows `/tennisreservation`. Reuse/inspiration: legrimo/TennReserve (TS + Cheerio, HTML fixtures), alec-hue/nyc-tennis-courts, ek30gold/nyc-tennis-court-times.
- Online season 2025: most sites late Apr/May to mid-Sep; Central Park Apr 1 to Nov 24. Off-season now — winter play is only indoor/private (Sportime indoor, Sutton East bubble).
- $15 per court-hour + permit ($100 adult season, or $15 single-play). Book up to 7 full days ahead; no same-day; 1 reservation/day. Season ~early April to the Sunday before Thanksgiving.
- Randall's (Sportime) and Queensboro Oval (Sutton East) are concessions with their own off-season indoor operations.
- Other public operators: Hudson River Park (3 free walk-on), Riverbank State Park (4, reserve by email), Roosevelt Island Octagon (3, reservation only; fee unclear).
- Private hourly venues (non-member $/court-hr): SPORTIME Randall's $80–122 (Associate signup, login); Roosevelt Island Racquet Club $60–263 (Plan2Play app); Manhattan Plaza Racquet Club $200–300, $50–95 after 10pm (Plan2Play); Vanderbilt at Grand Central $110–447 (credits + Google Form; `/appfinder/` widget may be public); Sutton East (phone; public Google Calendar embed → possible ICS feed); Columbia Milstein $70–160 (Blume, login); Midtown Tennis Club CLOSED (lease ended 2022, building demolished; old domain now a game site) and Hudson River Tennis Club MEMBERS ONLY ($15k+/yr, $50 guest fee) were removed from the map on 2026-12-05. Free/cheap public: RIOC Octagon (CivicPermits), Riverbank State Park (email).
- Public availability without login: NYC Parks grid (incl. Sportime outdoor, id 9); probably Sutton East (calendar feed) and Vanderbilt (widget) — verify in a browser. All others: show expected availability from rate bands + booking link.
- Best coordinate sources (not reachable from Claude's sandbox): NYC Open Data Athletic Facilities `qnem-b8re`, NYC Parks `bigapps/DPR_Tennis_001.json`. Fetch from a GitHub Action.

## Preview
- Phone-testable preview artifact: slug `18c56282-16ea-40d5-8fd5-21ae19059b81` (https://claude.ai/artifact/44Qv1bUvsb7CAQ98yvENZv). Rebuild with `npm run build:artifact` (single file, bundled borough outlines, no tiles) and republish `dist-artifact/index.html`.
- Reference: alec-hue/nyc-tennis-courts runs its NYC Parks scraper on the owner's Mac because Actions gets blocked; its Nov 2026 data showed Riverside 119/96 still bookable mid-November.

## Milestones
### M0 — Research & inventory (in progress)
- [x] NYC Parks reservation system deep dive → `research/nycparks-reservation-system.md`
- [x] Public Manhattan courts → `research/manhattan-public-courts.md/.json` (13 locations, ~125–135 courts; coords mostly approximate)
- [x] Private/indoor clubs with public hourly booking → `research/manhattan-private-bookable.md` (12 venues; nearly all login-gated)
- [x] v1 venue list: 20 venues in `src/data/venues.ts` (readable copy in `VENUES.md`), each with booking options, prices, windows, seasons and availability source

### M1 — Repo, data model & static map
- [x] Vite + React + MapLibre scaffold, Pages deploy workflow, venue/slot types, 6 seed pins.
- [x] Pushed to GitHub. [ ] Cody: enable Pages (Settings → Pages → Source: GitHub Actions); build passes, deploy step fails until then.
- [x] All researched venues on the map with filters (bookable, open this season, indoor, public/clubs), list view sorted by price, booking cards.
- [x] Coordinates: NYC Parks sites from Open Data `qnem-b8re` (court polygons, Manhattan, tennis=true, clustered by gispropnum); clubs geocoded with Nominatim. Still approximate: Sutton East, Octagon, Hudson River Park.
- [x] Browser checks (2026-12-05, Cody's Chrome):
  - Sutton East: public Google Calendar ICS `https://calendar.google.com/calendar/ical/desk%40suttoneasttennis.com/public/basic.ics` (served via their `/wp-json/hycal/v1/ics-proxy`). Currently EMPTY (no events at all). Cheap to poll; may fill up later.
  - Vanderbilt: Mindbody widget, public, no login. `https://go.mindbodyonline.com/book/widgets/appointments/view/8e8019a39b/schedule?locationId=1&serviceId=30&staffId=100000060` shows open start times per day (7 days). Data comes from Next.js server actions (POST, action ids change per deploy), so scrape with a headless browser reading the rendered times, not a raw API.
  - RIOC Octagon: public calendar at `rioc.civicpermits.com/Calendar` (sites "Octagon Tennis Court 1–6"), but it shows no tennis bookings even in season months, so not usable for availability. Booking itself needs a login.
  - Court 16 FiDi: no tennis court rental (classes, lessons, ball machine $126/hr non-member; court rental is pickleball only). Removed.
  - NYC Parks ids confirmed via alec-hue/nyc-tennis-courts `tennis.py`: 2 Riverside 119, 3 Riverside Clay 96, 9 Sportime, 12 Central Park, 13 Sutton East. Off-season, every /availability/{id} redirects to the main page.

### M2 — Availability ingestion (summer only, parked until March 2027)
- Nothing to read off-season. Restart in March so it's ready for the Apr 3, 2027 Parks season. NYC Parks still blocks datacenter IPs, and Cody asked for no scheduled jobs for now, so the scraper host is still an open question.
- Scraper adapters (start with NYC Parks) → `Slot { venueId, court?, start, end, status, price, bookingUrl, fetchedAt }`.
- Scheduled Action every ~30 min; write latest + history JSON to `data` branch.

### M3 — Search UX
- Query by date, time window, area, max price. Results list + pins colored by availability; deep links to book.

### M4 — Anticipated availability (summer only, parked until March 2027)
- Open-probability by venue × weekday × hour from history; show beyond 7 days and for sources without live data.
- Only source: alec-hue/nyc-tennis-courts history (Jun 21 – Nov 11, 2026, 5 Parks sites). Summer hints only, no winter. Check its license before reuse, and credit it.

### M4.5 — Ratings and comments (next, started 2026-12-20)
- Free stack: Cloudflare Worker + D1 + Turnstile, all on the free tier. Code in `worker/`, setup steps in `worker/README.md`.
- No login. One rating per device per venue: overall stars (required), Courts / Booking / Value stars (optional), comment up to 600 characters, display name up to 30 (optional).
- Random device ID in localStorage. The server only keeps a hash of it mixed with the venue id, so one person's reviews can't be linked across venues. That device can edit or delete its own rating.
- Never stored: emails, passwords, raw IPs. Rate limiting uses an IP hash keyed by a secret salt and the date, so it changes every day.
- Moderation: Report button (with Turnstile). A review with 3 reports is hidden until Cody checks it. Manual delete with wrangler (commands in `worker/README.md`).
- The site only shows reviews when `VITE_REVIEWS_API` is set, so nothing changes until the Worker is deployed.
- [x] Worker API, D1 schema, tests against SQLite (`worker/src/api.test.ts`).
- [x] "What players say" section on venue cards (summary, aspect bars, comments, Edit/Delete/Report), rating form with Turnstile, stars on list rows.
- [x] Tested end to end locally (wrangler dev + Turnstile test keys): post, list stars, edit, delete, phone layout.
- [ ] Cody: Cloudflare setup (D1 database, Turnstile widget, secrets, deploy), then the `REVIEWS_API` and `TURNSTILE_SITE_KEY` repo variables. Steps in `worker/README.md`.
- [ ] Later: "Top rated" sort, stars in the card header.

### M5 — Expand
- Other boroughs (Alley Pond, Cunningham, McCarren, Mill Pond), more clubs, alerts.

## Outer boroughs and weather (shipped 2026-12-05)
- Cody: keep data quality high, don't add low-confidence venues. Avoid scheduled jobs for now.
- Added 7 venues: USTA NTC, Cunningham, Commonpoint (Alley Pond), Cary Leeds, Stadium Tennis (Mill Pond, Parks id 4), Prospect Park, McCarren. All from current operator pages; McCarren has no published price sheet, so its price is "not published" plus phone and CatchCorner link.
- Not added yet: summer outdoor play at Cunningham and Commonpoint (cards say so), Lincoln Terrace and other outdoor-only courts.
- Model: `borough` on every venue, `monThu` and `fri` day types (Prospect prices Friday nights differently), list price uses today's price table.
- Weather: Open-Meteo hourly forecast for one midtown point, fetched in the browser once per hour (no key, no backend). Outdoor venues only: snow on the ground, snow or rain likely, below freezing, cold, windy. Logic in `src/lib/weather.ts` with tests. May not load inside the claude.ai preview if outside requests are blocked there.

## Boroughs and CatchCorner (2026-12-05)
- Borough filter (Cody's feedback): a multi-select dropdown pill next to "Any time", Manhattan selected by default, "All boroughs" option, remembered on the device, map frames the chosen boroughs. Not separate chips. List rows put the borough tag and surface tags on their own line under the neighborhood.
- CatchCorner: the embedded facility page loads open times from `POST /api/client/listings/filter/rental/quick-view/20?start=…&end=…` with body `{arenaList:[<arenaId>], listingType:'facility-rentals', sportType:'Tennis', …}`. Arena ids: Cunningham 1253, Stadium 942 (others by seo name). The request carries a rotating anti-bot header (`X-CC-Check`) and the page loads a CAPTCHA, so calling it from our site would mean working around their bot protection. Not doing that. Options instead: link out, embed their own facility widget, or ask CatchCorner for access.
- Embed test (2026-12-05, Cody's Chrome): `facility-page/embedded/rental/<id>` loads fine in an iframe on another origin and turns into a mobile list of open slots with prices at ~360px. Verified on the live Pages site (cjmckee.github.io/tennis-map); the claude.ai preview blocks embedded frames, so it shows a broken frame there. Shipped as "See open times here" on the 4 CatchCorner venues (Cunningham, Cary Leeds, Stadium, McCarren), loaded only on tap (it brings reCAPTCHA and a chat bubble). Booking stays a new-tab link. `embedUrl` is allow-listed in the data-quality test. Open times now open in a wide modal (Cody: inline was cramped). Sheets render through a portal to <body> so they aren't trapped in the side panel. SPORTIME Randall's added: `embedded/rental/sportime-randalls-island-tennis` (indoor courts; booking still on SPORTIME). Price check: CatchCorner showed SPORTIME Sun 6–8pm $98 and 8–9pm $87 vs $96/$85 on SPORTIME's 2025–26 sheet. Kept the official sheet; recheck SPORTIME's current price list.
- Borough default changed: all boroughs selected by default (empty set, saved under `tm.boroughs.v2`), map still opens on Manhattan.

## Data gaps (2026-12-05 audit)
- Filled from official sources: Prospect Park 9 Har-Tru + 2 hard (NYC Parks concession listing, Open Data). Cary Leeds hard courts, lit. SPORTIME 10 Har-Tru. Frederick Johnson 4 hard + 4 Mondo cushioned.
- Settled by Cody (2026-12-05): NTC 12 indoor + 34 outdoor, Cunningham 10 under the bubble, Riverbank and Octagon hard, Octagon has lights. Sutton East prices from the club's posted rate sheet, McCarren from mccarrentennisnyc.com/adults.
- Still missing, with why:
  - Yorkville prices: skipped for now (closed until Mar 2027).
  - Amenities for city parks: mostly unknown. Open Data's `field_lighted` misses known lit courts (e.g. Frederick Johnson), so it isn't used to mark courts unlit.

## Open questions
- Winter: NYC Parks outdoor season is over until April, so indoor/bubble venues are what's bookable now.
- Conflicting facts to resolve: Sportime court count, Washington Market Park courts, East River Park has 12 courts (Open Data). Roosevelt Island fee resolved: $25 per court for individuals (RIOC fee schedule).

## Status log
- **2026-12-04:** Kicked off. Plan + decisions recorded. Court inventory research done. Scaffold built and committed locally. Repo `cjmckee/tennis-map` exists but Claude's GitHub app can't see it yet. NYC Parks research done (5 online sites, scrapeable HTML, datacenter-IP block). Private clubs research done: most venues login-gated; Sutton East calendar + Vanderbilt widget are the live-data candidates for winter.
- **2026-12-04 (later):** Repo pushed to `cjmckee/tennis-map`. Full venue list compiled and on the map. Waiting on Pages to be enabled.
- **2026-12-04 (later):** Preview artifact published; map fits all venues; artifact build mode added. Browser checks of Sutton East / Vanderbilt / RIOC still pending (no browser reachable; WebFetch can't run their JS).
- **2026-12-04 (evening):** Venue details built: per-venue icons/colors, surfaces with explainers, features, subway lines with walk estimates, structured price tables (SPORTIME, RI Racquet Club, Manhattan Plaza, Vanderbilt, Columbia), desktop side panel + mobile bottom sheet, search box, Clay filter. Preview artifact republished. Repo made public by Cody.
- **2026-12-04 (night):** UI review shipped. New data model (tagline, heads-ups, seasons on venues and booking options, verb + service booking with rule lists, computed status), all 20 venues' copy rewritten (no semicolons, plain words, a little playful), fixed card skeleton with one solid button, permit/glossary/about pop-ups, list rows with status badges and '+ permit', filters off by default with Clear, pin spreading and zoom labels, Sutton East call fixed. Next: confirm season dates per location, then the 'when and how much' time picker.
- **2026-12-05:** Shipped the When picker, slot verdicts and prices, sort control, grouped list, price pins, Your slot box, shareable links. 19 tests. Missing hours for 8 venues show as 'Hours unknown'.
- **2026-12-05:** Replaced A–Z with Closest (rough location, map-center fallback, distance on each row, blue dot). Fixed the mobile drawer tap targets. 22 tests.
- **2026-12-05:** Data pass. Parks season is now a yearly rule. Hours for Riverside Clay, Sutton East, East River, Court 16; Central Park 7am, SPORTIME 6:30am. Seasons confirmed for Riverbank, Octagon, Sutton East summer. Octagon $25. RIRC summer rates and 11:30pm close, MPRC weekend 7am (2026/27 sheet). Removed Midtown (closed) and Hudson River TC (members only). 18 venues, 25 tests. Coordinates and browser checks still pending (Chrome extension wasn't connected).
- **2026-12-05:** Browser pass in Cody's Chrome. Live-data sources: Vanderbilt (Mindbody, headless scrape), Sutton East ICS (public but empty), Octagon calendar not usable. Coordinates verified for 14 venues (Fort Washington and Randall's pins moved ~500m). Removed Court 16 (no tennis court rental). Octagon has 6 courts. 17 venues.
- **2026-12-05:** Winter walk-on for Central Park (hard courts), Riverside 119, East River, Fort Washington. 28 tests.
- **2026-12-05:** Cody's corrections: Riverside 96 closed in winter (119 open), Frederick Johnson open, Inwood Hill closed until 2028.
- **2026-12-05:** Data standard (DATA.md + data-quality test). 7 outer-borough indoor venues, 3 last pins verified (Octagon, Hudson River Park, Sutton East). Weather flags via Open-Meteo. 24 venues, 53 tests.
- **2026-12-05:** Borough tags and filter. CatchCorner API is bot-protected, so no direct reads (see section).
- **2026-12-05:** Borough filter is now a dropdown (Manhattan default). Borough + surface tags on their own row line. Fixed list rows overflowing sideways.
- **2026-12-05:** All boroughs by default (map opens on Manhattan). CatchCorner open-times widget embedded on tap for 4 venues.
- **2026-12-05:** Live site checked: CatchCorner embed and weather ("Now 56°F") both work. Fixed season label on indoor venues.
- **2026-12-05:** Open times in a modal. SPORTIME open times via CatchCorner. SPORTIME prices on CatchCorner $2 above our sheet, to recheck.
- **2026-12-05:** Open-times modal: 560px between 600 and 1339px wide (CatchCorner's list layout), 1280px on wider screens (its desktop layout needs ~1200px). "Your slot" box shows the open-times button instead of "can't see open times" for embed venues.
- **2026-12-05:** Data gap audit. Filled surfaces/counts/lights from official sources for 4 venues. Gaps that need a call or have conflicting sources listed under Data gaps.
- **2026-12-05:** Filled the remaining gaps Cody settled: NTC and Cunningham court counts, Riverbank and Octagon surfaces, Sutton East and McCarren rate tables. Green clay explainer mentions Har-Tru.
- **2026-12-05:** Name and logo: "NYC Tennis Map" in the tab and header. Logo is a tennis ball rising like a sun behind a line-drawn skyline, same style as the venue icons (favicon.svg, apple-touch-icon.png, header).
- **2026-12-07:** Seasonal walk-on (summer with permit, winter without) now shows as one row on the card, with a note for the other season. Data keeps both options. 57 tests.
- **2026-12-20:** Reprioritized: availability is summer-only (no winter data to scrape or predict from), parked until March. Ratings and comments built: Cloudflare Worker + D1 + Turnstile in `worker/`, venue-card section, rating form, list stars, deploy workflows. Off until Cody does the Cloudflare setup in `worker/README.md`. Fixed the page being wider than the screen on phones (header chip row). 71 tests.
- **2026-12-20:** UI pass on ratings: one word everywhere ("Ratings", "Rate these courts"), full venue name in the form title, your own rating first in an outlined box with your name and a You tag, inline delete confirm instead of browser pop-ups, Optional group in the form, "Checking…" on buttons while the spam check runs, shorter fine print and error messages.
- **2026-12-20:** Pin labels show the full venue name (same as the card title), split into two even lines when long. 74 tests.
