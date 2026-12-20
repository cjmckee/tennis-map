# Ratings API (Cloudflare Worker)

Ratings and comments for NYC Tennis Map. Runs on Cloudflare's free tier: Workers (100,000 requests a day), D1 (5 GB, 5 million row reads a day) and Turnstile (free, unlimited). No accounts, no emails, no raw IPs. See `PLAN.md` → M4.5 for the rules.

The site hides the ratings section until the `REVIEWS_API` and `TURNSTILE_SITE_KEY` repository variables are set, so nothing changes on the live site before setup.

## One-time setup (about 15 minutes)

You need a free Cloudflare account. Run these from this folder (`worker/`).

1. **Log in and create the database**
   ```sh
   npm install
   npx wrangler login
   npx wrangler d1 create tennis-map-reviews
   ```
   Paste the `database_id` it prints into `wrangler.toml` and commit it (it isn't a secret).

2. **Create the tables**
   ```sh
   npm run db:init
   ```

3. **Make a Turnstile widget.** In the Cloudflare dashboard: Turnstile → Add widget. Name: NYC Tennis Map. Hostnames: `cjmckee.github.io` and `localhost`. Mode: Managed. It gives you a **site key** (public) and a **secret key**.

4. **Add the Worker's secrets**
   ```sh
   npx wrangler secret put TURNSTILE_SECRET   # the Turnstile secret key
   npx wrangler secret put IP_SALT            # any long random string, e.g. from: openssl rand -hex 32
   ```

5. **Deploy**
   ```sh
   npm run deploy
   ```
   It prints the URL, like `https://tennis-map-reviews.<your-subdomain>.workers.dev`. Check that `<url>/summary` shows `{}`.

6. **Turn it on for the site.** On GitHub: repo Settings → Secrets and variables → Actions → **Variables** tab. Add:
   - `REVIEWS_API` = the Worker URL from step 5
   - `TURNSTILE_SITE_KEY` = the site key from step 3

   Then re-run the "Deploy to GitHub Pages" workflow (Actions tab → Run workflow).

7. **Optional: auto-deploy the Worker.** The Worker only accepts known venue ids, so it needs a redeploy when venues are added. To have GitHub do that, add two repository **secrets**: `CLOUDFLARE_ACCOUNT_ID` (Cloudflare dashboard, right sidebar on Workers) and `CLOUDFLARE_API_TOKEN` (My Profile → API Tokens → "Edit Cloudflare Workers" template). Without them, run `npm run deploy` yourself after adding venues.

## Moderation

A rating that 3 different people report is hidden automatically (its author still sees it, marked as hidden). To check reports and act on them:

```sh
# reported ratings, most reported first
npx wrangler d1 execute tennis-map-reviews --remote --command \
  "SELECT r.id, r.venue_id, r.hidden, r.overall, r.name, r.comment, COUNT(p.review_id) AS reports FROM reviews r JOIN reports p ON p.review_id = r.id GROUP BY r.id ORDER BY reports DESC"

# delete one
npx wrangler d1 execute tennis-map-reviews --remote --command "DELETE FROM reviews WHERE id = '<id>'; DELETE FROM reports WHERE review_id = '<id>'"

# or put it back
npx wrangler d1 execute tennis-map-reviews --remote --command "UPDATE reviews SET hidden = 0 WHERE id = '<id>'; DELETE FROM reports WHERE review_id = '<id>'"
```

If it gets abused, the fallback in the plan is a shared friend code needed to post.

## Local development

```sh
printf 'TURNSTILE_SECRET=1x0000000000000000000000000000000AA\nIP_SALT=local-dev\n' > .dev.vars   # Turnstile test secret: always passes
npm run db:init:local
npm run dev                                                                                      # http://localhost:8787
```

Then in the repo root, create `.env.development.local` with:

```
VITE_REVIEWS_API=http://localhost:8787
VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA
```

and run `npm run dev`. API tests run with the site's tests (`npm test` in the root), against SQLite in Node.

## API

| Method | Path | Body / headers | |
|---|---|---|---|
| GET | `/summary` | | Average stars per venue |
| GET | `/reviews?venue=<id>` | `X-Device-Id` (optional) | One venue's summary and ratings, your own marked `mine` |
| PUT | `/reviews` | `X-Device-Id`, `{ review, token }` | Add or replace this device's rating for a venue |
| DELETE | `/reviews/<id>` | `X-Device-Id` | Delete your own rating |
| POST | `/reviews/<id>/report` | `{ token }` | Report a rating |

`token` is a Turnstile token. Writes are limited to 12 an hour per IP (counted by a daily-changing hash, never the IP itself).
