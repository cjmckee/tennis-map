# NYC Parks Online Tennis Reservation System — Technical Deep Dive

Researched 2026-12-04. Status markers: **[verified]** = seen directly in a fetched page, saved HTML fixture, or source code; **[secondary]** = from a third-party project/article; **[unverified]** = inferred.

Important caveat: live fetches of `www.nycgovparks.org/tennisreservation/...` from this environment mostly failed (client errors / robots unreachable). The facts below come from cached copies on NYC Parks mirror hostnames (`prd2.`, `php1-84.`, `www2.`, `php-cms.nycgovparks.org`), a raw HTML fixture of a real availability page committed to GitHub (captured for the July 2026 season), and the source of two open-source scrapers.

---

## 0. Correction to prior notes: the current facility list

The "10 sites" list (incl. **East River Park**, Cunningham Park, Queensboro Oval) is from an old cached copy of the index page that still says "2021 season". The **2025 season** index page lists **8** sites [verified, php1-84 mirror]:

| Location (as named on site) | Borough | Facility ID | Reservation courts | Walk-on courts | First reservation | Last reservation (2025) |
|---|---|---|---|---|---|---|
| Central Park | Manhattan | **12** | 6 | 26 | April 1 | November 24 |
| Commonpoint Tennis at Alley Pond Park | Queens | 7 | 4 | 15 | May 12 | September 30 |
| McCarren Park | Brooklyn | 11 | 2 | 7 | May 4 | September 20 |
| Mill Pond Park | Bronx | 4 | 3 | 8 | May 5 | October 15 |
| Riverside Clay Tennis Association at Riverside Park (96 Street) | Manhattan | **3** | 2 (Courts 9, 10) | 10 | April 21 | September 14 |
| Riverside Park (119 Street) | Manhattan | **2** | 2 (Courts 9, 10) | 10 | April 19 | September 14 |
| Sportime at Randall's Island Park | Manhattan | **9** | 4 | 8 | May 23 | September 1 |
| Sutton East at Queensborough Oval | Manhattan | **13** | 2 | 6 | April 21 | September 7 |

- Index page column headers: `Location | Reservation Courts | Walk-on Courts | First Reservation | Last Reservation`; each location cell has a "View Availability/Reserve" link to `/tennisreservation/availability/<id>` [verified].
- Facility IDs 2, 3, 4, 7, 9, 11, 12, 13 [verified via page titles on mirrors for 2/3/4/7/9; via scraper fallback tables (alec-hue `tennis.py`, legrimo `facilities.ts`) for 11/12/13]. IDs 1, 5, 6, 8, 10 are presumably retired sites (e.g. East River Park, Cunningham Park) — **[unverified]**, they could not be fetched.
- **East River Park** is **not** in the current online system. Its courts were demolished in 2021 for the East Side Coastal Resiliency project; six new courts reopened May 31, 2025 as ordinary permit/walk-on courts ("no special booking required") [secondary: doyouplay.vercel.app]. Treat it as walk-on only.
- So the **Manhattan online-bookable set is 5 sites: IDs 12, 3, 2, 9, 13** (Central Park, Riverside 96th, Riverside 119th, Randall's Island, Queensboro Oval).
- The online season per site is much shorter than the permit season — most non-CP sites ran roughly late April/May through September in 2025. Only Central Park ran through late November.

## 1. URL patterns

| Purpose | URL | Notes |
|---|---|---|
| Index / facility list | `https://www.nycgovparks.org/tennisreservation` | Table of sites with links `availability/<id>` |
| Availability grid | `https://www.nycgovparks.org/tennisreservation/availability/<facilityId>` | **No query params**; all bookable days are in one page |
| Reserve one slot | `https://www.nycgovparks.org/tennisreservation/reserve/<slotId>` | numeric slot ID, e.g. `/reserve/699723`, `/reserve/716779` |
| Reserve (Central Park) | `/tennisreservation/reservecp/<slotId>` | per comment in alec-hue `tennis.py` [secondary, unverified directly] |
| Rain-out rebook | `POST /tennisreservation/rainedout` with field `raincode` | [verified in fixture] |
| Program rules | `/tennisreservation/moreinfo` | |

Slot IDs are globally increasing integers (628xxx in Nov 2024, 699xxx for July 2026, 716xxx for Nov 2026), so they can serve as stable keys for a slot. A stale `/reserve/<id>` URL appears to just re-render the facility's availability grid [observed on prd2 mirror].

Deep links for tennismap: link the user to `/tennisreservation/availability/<id>` (always valid) or directly to `/tennisreservation/reserve/<slotId>` for a specific open slot (valid only while open).

## 2. Availability page: public, server-rendered HTML

- **No login needed to view availability** [verified]. Login/checkout only happens after clicking "Reserve this time" (checkout via PayPal Payflow per TennReserve README; permit number field can be "None" if buying a single-play permit) [secondary].
- **Server-rendered HTML (Smarty templates + jQuery/Bootstrap 3 tabs).** No JSON endpoint or embedded data blob. robots.txt also disallows `/*json`, though no JSON API exists anyway.
- Shows the bookable window: 7 days for regular sites (tomorrow + 6 more); Central Park allows booking up to 30 days ahead, and its grid is reportedly longer (per alec-hue dashboard note "a shorter grid means a shorter booking window") [secondary].
- Off-season / before release the page still renders but days may be absent or every cell "Not Available".

### HTML structure (from real page fixture `fixtures/availability-11.html`, McCarren, July 2026)

```html
<ul class="nav nav-tabs" id="court-availability">
  <li><a href="#2026-07-03" data-toggle="tab">Fri<br/>07/03</a></li>
  ... one per day ...
</ul>
<div class="tab-content">
  <div id="2026-07-03" class="tab-pane">
    <h3>Friday, July 03, 2026</h3>
    <p><a href="#map_canvas" class="linkout view_map_link">View Map of Courts</a></p>
    <table class="table table-bordered">
      <thead><tr><td></td><th class="">Court 5</th><th class="">Court 6</th></tr></thead>
      <tbody>
        <tr>
          <td><strong>6:00 a.m.</strong></td>
          <td class="status1"><span>Not Available</span></td>
          <td class="status1"><span>Not Available</span></td>
        </tr>
        <tr>
          <td><strong>9:00 a.m.</strong></td>
          <td class="status2"><a href="/tennisreservation/reserve/699723" class="assign_someone btn btn-primary">Reserve this time</a></td>
          <td class="status3"><span>Booked</span></td>
        </tr>
        ... rows hourly 6:00 a.m. – 10:00 p.m. (17 rows) ...
      </tbody>
    </table>
  </div>
  ... next day pane ...
</div>
```

Cell status mapping:

| Class | Text | Meaning |
|---|---|---|
| `status1` | `Not Available` | outside the site's reservable hours (or not released / blocked) |
| `status2` | `<a class="assign_someone ...">Reserve this time</a>` | **open, bookable**; href has slot ID |
| `status3` | `Booked` | reserved |
| (anchor text `Continue Booking`) | | slot currently held in someone's checkout (TennReserve treats as "held") |

### Scraper recipe
1. GET `/tennisreservation/availability/<id>` (browser-like headers).
2. Validate the body: real page is tens of KB and contains `class="tab-pane"` and `Court \d+`. A WAF challenge is ~2 KB, sometimes HTTP 202. **Never treat a failed or blocked fetch as "no availability."**
3. For each `div.tab-pane` with an `id` matching `^\d{4}-\d{2}-\d{2}$` → date (use the id, not the `<h3>`).
4. Courts = `thead th` text matched with `/Court\s+(\d+)/`; column i ↔ i-th `td` after the time cell.
5. Each `tbody tr`: first `td > strong` = time, `/(\d{1,2}):(\d{2})\s*([ap])\.?m\.?/` ("12:00 p.m." = noon). Each slot is 1 hour.
6. Status from class (`status1/2/3`) or anchor text; slot ID from `/\/tennisreservation\/reserve(?:cp)?\/(\d+)/`.
7. Also parse the index page for the current facility list (links `availability/(\d+)`, `<strong>Name</strong>, Borough<br`) and the season window columns.

Per-site page also lists hours, phone, reservation-court count and surface as text (e.g. Randall's: "Reservation Courts: 4", "7:00 a.m. to 7:00 p.m. daily", hard/clay; Riverside 119: Mon–Sun 9am–7pm, Courts 9 & 10, hard, "No phone at facility"; RCTA 96th: 7am–8pm, red clay, Courts 9 & 10, (212) 978-0277, reservations@rcta.info).

### Anti-bot: AWS WAF / CloudFront
- nycgovparks.org sits behind an **AWS WAF/CloudFront** that blocks datacenter/cloud IPs and non-browser TLS fingerprints [secondary, three independent projects agree]:
  - ek30gold/nyc-tennis-court-times README: "Server-rendered HTML behind AWS WAF – needs headless browser".
  - alec-hue/nyc-tennis-courts: Python `urllib` gets an HTTP 202 ~2 KB challenge stub; `curl` (browser-like TLS) passes; data is "regenerated every ~30 minutes by a small job on the owner's Mac" because "the source site blocks cloud scrapers".
  - legrimo/TennReserve: datacenter hosts are "CloudFront-blocked"; uses a US-NY mobile HTTP proxy, optional browser-profile WAF cookies, and a "~10m cooldown" after a WAF hit.
- Implication for tennismap: a serverless/cloud cron will likely be blocked. Options are a residential/home runner, a headless browser with real TLS, or curl-impersonate. Keep request volume tiny anyway: 5 Manhattan pages every 15–30 min is plenty.

## 3. Booking rules, courts, hours, seasons

Non-Central-Park sites (from `/tennisreservation/moreinfo` and availability pages) [verified]:
- $15/court/hour; single-play permit +$15 online. **Every** player needs a season or single-play permit (2 for singles, 4 for doubles).
- Book up to 7 days ahead (not counting today) until midnight the day before. **New day releases at 12:00 a.m.** No same-day booking.
- Max 2 active reservations, 1 per calendar day; rebook/modify once; non-refundable and non-transferable. Rain-outs get an emailed rebooking code.
- Check in ≥5 min before the hour or the court goes to walk-ons.
- Reservation period: "Early April through November 15; exact dates vary by site". In practice (2025) the online windows were narrower (see table).
- Hours vary by site and daylight. Grid rows span 6 a.m.–10 p.m., but only the site's operating hours are ever `status2`/`status3`.

Manhattan site notes:
- **Riverside Park 119th (ID 2):** 10 hard courts, Courts 9 & 10 reservable; Mon–Sun 9am–7pm.
- **RCTA Riverside 96th (ID 3):** 10 red-clay courts run by the Riverside Clay Tennis Association, Courts 9 & 10 reservable; 7am–8pm.
- **Sportime Randall's Island (ID 9):** 24 courts total. Sportime offers 12 to permit holders during the outdoor season (Friday before Memorial Day – Labor Day). 4 reservable online at 7am–7pm, hard and clay. Players must register as a Sportime associate/non-member and sign a waiver. (212) 427-6150.
- **Sutton East at Queensboro Oval (ID 13):** 8 clay courts under a bubble that now stays up year-round (2017 change). In summer, 6 courts are open to permit holders (Parks page: April 10 – Sept 10); 2 reservable online. (212) 751-3452.

Winter: the permit season runs from the first Saturday/Sunday in April (sources differ) to the Sunday before Thanksgiving. Outside it, the online system shows no NYC Parks availability. Winter indoor play exists only as **private concession operations** (Sportime Randall's indoor courts, Sutton East bubble, McCarren bubble in Brooklyn: 7 bubbled courts, 6am–midnight). These are booked through the concessionaires' own systems at commercial rates, not through nycgovparks [secondary]. Today (2026-12-04) is off-season.

## 4. Central Park Tennis Center (ID 12)

- Located at 93rd St (mid-park, near the West Drive). 6 reservation courts + 26 walk-on per the index table. Hard courts plus Har-Tru/clay courts. Exact surface split **[unverified]**; commonly cited as 26 hard + 4 clay.
- Season: first Saturday in April to the Sunday before Thanksgiving (2025 online: April 1 – November 24). Courts open 7:00 a.m. The last hour of play ranges from 2–3 p.m. to 7–8 p.m. depending on month.
- **Advance reservations are for season permit holders only** (a partner without a permit can buy a $15 single-play ticket on site, cash only).
- Online: book 1–30 days ahead until midnight the day before. **Releases at 7:00 a.m.** (not midnight). Max 5 active reservations, 1 per day (2 purchasable/day). Cancel ≥24 h/1 day ahead. Rain checks are valid for one year.
- Phone: redeem advance reservation tickets at (212) 280-0205 ext. 2, Mon–Fri 10am–2pm. Ext. 1 gives weather and court status. (212) 316-0800 for lessons.
- In person: daily sign-up at 6:30 a.m. for 1 h of singles or 2 h of doubles. Check in ≥15 min before. There are a No-Show List and a Repeat List. Advance reservation tickets ($15) are sold at the center, the Arsenal, Paragon Sports, and borough permit offices.
- Prices: $15/court/hour reservation; $15 single-play (cash at the center); locker $20/season.
- Rules: smooth-soled shoes (no running shoes on clay), max 4 players, max 3 balls, outside pros not allowed.
- Reserve links reportedly use `/tennisreservation/reservecp/<id>` [secondary].
- Note: the Central Park Tennis Rules PDF lists an adult season permit of $200. That price predates the 2017 halving and is stale.

## 5. Tennis permits (`/permits/tennis-permits`, `/permits/tennis-permits/apply`) [verified]

| Permit | Price |
|---|---|
| Adult full season (18–61) | **$100** ($90 with IDNYC, 10% off) |
| Senior (62+) | $20 |
| Youth (<18) | $10 |
| Single play | $15 (1 h singles or 2 h doubles; any court, any borough) |
| Replacement | $15 adult/senior, $6 youth |

Required on outdoor courts from the first Saturday (or Sunday, per the apply page) in April to the Sunday before Thanksgiving. Buy online (mailed, allow up to 3 weeks, or pick up at the Arsenal), at borough permit offices (weekdays 9–4), or at Paragon Sports (867 Broadway). Same-day permits must be bought in person. Permits are non-refundable.

Cost model for tennismap (non-CP): $15 per court-hour, plus a $15 single-play permit for each player without a season permit. A single-play permit covers 1 h of singles or 2 h of doubles. Examples: 1 h singles with no permits = $15 + 2×$15 = **$45**. 1 h singles with both players holding season permits = **$15**. 2 h doubles with no permits = 2×$15 + 4×$15 = $90 (whether doubles can book 2 consecutive online hours given the 1-reservation/day limit is **[unverified]**). At Central Park, online advance booking needs a season permit.

## 6. Terms of use / robots.txt

- `https://www.nycgovparks.org/robots.txt` [verified]: `User-agent: *` disallows only infrastructure paths (`/cgi-bin/`, `/common_files/`, `/images/`, `/js/`, `/css/`, `/data/`, `/*json`, `/*xml`, `/preview*`, `/parks/*/events/date/`, etc.). **Nothing matches `/tennisreservation`, `/permits`, or `/facility`**, and there is no Crawl-delay. `crawler4j` is fully disallowed. Note that `/common_files/` (which hosts the reservation JS) is disallowed, so a scraper must not fetch it.
- No nycgovparks-specific terms of use page was found. The NYC.gov Terms of Use (https://www.nyc.gov/main/terms-of-use) prohibit "disrupt[ing] NYC.gov or its servers or networks in any way" and reserve rights in City materials. They do not explicitly mention scraping. Whether they cover nycgovparks.org is unclear.
- The practical constraint is the AWS WAF (see §2), which is an explicit technical signal against automated access from cloud IPs. Recommendations: low frequency, identify the client reasonably, cache aggressively, never automate booking, and link users to the official reserve page. Consider asking NYC Parks for a data feed.

## 7. Existing open-source projects

| Project | What it does | Useful bits |
|---|---|---|
| [alec-hue/nyc-tennis-courts](https://github.com/alec-hue/nyc-tennis-courts) | Python scraper (`tennis.py`) + static dashboard (GitHub Pages); `availability.json` feed regenerated ~30 min from owner's Mac | location discovery from index page, regex parser (`status2` = open), WAF challenge detection, fallback ID table (2,3,4,7,9,11,12,13). JSON shape: `{generated, locations:[{location_id,name,borough,url,error,open_court_slots,slots:[{date,dow,time,courts_open,courts_total,reserve_url}]}]}` |
| [legrimo/TennReserve](https://github.com/legrimo/TennReserve) | TypeScript (Cheerio + Playwright) watcher/auto-booker for McCarren (11) & Mill Pond (4) | `src/parser.ts`, `src/fetchAvailability.ts`, real HTML fixtures `fixtures/availability-11.html`, `availability-4.html`; proxy/WAF notes; polls at midnight burst |
| [ek30gold/nyc-tennis-court-times](https://github.com/ek30gold/nyc-tennis-court-times) | Court "busyness" scoring using NYC Open Data Athletic Facilities (`qnem-b8re`, 624 tennis records) + BestTime priors | notes WAF; also references `/permits/field-and-court/map` |
| [jacobdavis3/Tennis](https://github.com/jacobdavis3/Tennis) | Playwright booking bot + React dashboard | selectors self-described as unverified placeholders |
| [nycparks on PyPI](https://pypi.org/project/nycparks/0.1.0/) | WhatsApp alerts for Central/McCarren/Sutton East availability | no source repo linked |

(Auto-booking bots likely conflict with the spirit of the one-per-day rules. tennismap should only read availability and deep-link.)

## Sources

- https://www.nycgovparks.org/tennisreservation (old 2021 cache) and mirrors https://php1-84.nycgovparks.org/tennisreservation (2025 table), https://prd2.nycgovparks.org/tennisreservation
- https://php1-84.nycgovparks.org/tennisreservation/moreinfo
- https://www2.nycgovparks.org/tennisreservation/availability/2 (Riverside 119th, July 2025 grid)
- https://prd2.nycgovparks.org/tennisreservation/availability/3 (RCTA 96th)
- https://www2.nycgovparks.org/tennisreservation/availability/9 and https://php1-84.nycgovparks.org/tennisreservation/availability/9 (Randall's)
- https://www2.nycgovparks.org/tennisreservation/availability/4 (Mill Pond), .../availability/7 (Alley Pond)
- https://prd2.nycgovparks.org/tennisreservation/reserve/628610
- https://prd2.nycgovparks.org/facility/tennis/central-park-prospect-park
- https://nycgovparks.org/pagefiles/50/Central-Park-Tennis-Rules.pdf
- https://prd2.nycgovparks.org/permits/tennis-permits and https://prd2.nycgovparks.org/permits/tennis-permits/apply
- https://prd2.nycgovparks.org/parks/queensboro-oval/facilities/tennis
- https://php1-84.nycgovparks.org/parks/randalls-island/facilities/tennis
- https://www.nycgovparks.org/robots.txt
- https://www.nyc.gov/main/terms-of-use
- https://raw.githubusercontent.com/legrimo/TennReserve/main/fixtures/availability-11.html
- https://raw.githubusercontent.com/legrimo/TennReserve/main/src/parser.ts
- https://raw.githubusercontent.com/legrimo/TennReserve/main/src/fetchAvailability.ts
- https://raw.githubusercontent.com/legrimo/TennReserve/main/src/facilities.ts
- https://github.com/legrimo/TennReserve and https://github.com/legrimo/TennReserve/pull/1
- https://raw.githubusercontent.com/alec-hue/nyc-tennis-courts/main/tennis.py
- https://raw.githubusercontent.com/alec-hue/nyc-tennis-courts/main/availability.json
- https://github.com/alec-hue/nyc-tennis-courts, https://alec-hue.github.io/nyc-tennis-courts/
- https://github.com/ek30gold/nyc-tennis-court-times
- https://github.com/jacobdavis3/Tennis
- https://pypi.org/project/nycparks/0.1.0/
- https://doyouplay.vercel.app/east-river-park-tennis-courts-reopened
- https://www.dnainfo.com/new-york/20170503/upper-east-side/queensboro-oval-tennis-bubble-open-parks-permit-holders-summer
- https://jackriewe.substack.com/p/the-art-of-the-tennis-court-reservation
