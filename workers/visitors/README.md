# VISITORS card — Cloudflare Worker + D1

A tiny self-hosted counter for the profile README. `GET /views.svg` records one README image load and returns a
dark/red SVG card matching the profile's **VISITORS** style:

- **Total** README views (all time) + when tracking started
- **Today**, **This week** (Mon–Sun), **This month**
- **Best day**, **best week**, **best month** with their dates

> Honest label: these are approximate README image loads fetched through GitHub's Camo proxy — **not unique
> visitors**. Bots/previews/refreshes count; Camo caching can skip or batch fetches.

## Files

| File | Purpose |
|---|---|
| `src/index.js` | Worker + SVG card generator (pure functions exported for tests) |
| `wrangler.toml` | Worker config (`TZ_OFFSET_HOURS = "8"` = Philippine time) and the `DB` D1 binding |
| `schema.sql` | `visits(day PRIMARY KEY, count)` — the Worker also auto-creates it on the first hit |
| `test.mjs` | Local checks with an in-memory D1 fake: `node workers/visitors/test.mjs` |

## Routes

| Route | Behaviour |
|---|---|
| `GET /views.svg` | Records one view and returns the SVG card (`Cache-Control: no-store`) |
| `GET /views.svg?nohit=1` | Returns the card **without** counting (for testing/preview) |
| `HEAD /views.svg` | Headers only, no hit |
| `GET /stats` | JSON breakdown, no hit — handy for debugging |

## One-time deploy (free plan, no credit card)

From the repo root (`F:\cha0312-profile`):

```powershell
cd workers\visitors
npx wrangler login                              # opens the browser to authorise your free Cloudflare account
npx wrangler d1 create profile-visitors         # prints a database_id — copy it
```

Paste that `database_id` into the existing `[[d1_databases]]` block in `wrangler.toml` (replace
`REPLACE_WITH_YOUR_DATABASE_ID`). If Wrangler offered to update `wrangler.toml` for you, make sure there is still
only one `[[d1_databases]]` block and that its `database_id` is the printed value. Then:

```powershell
npx wrangler deploy
```

(Optional) create the table ahead of time — otherwise the Worker does it automatically on the first hit:

```powershell
npx wrangler d1 execute profile-visitors --remote --file=./schema.sql
```

`wrangler deploy` prints your URL, e.g. `https://profile-visitors.<your-subdomain>.workers.dev`.

## Test it

```powershell
# open in a browser or curl — each GET /views.svg adds 1; ?nohit=1 previews without counting
curl.exe https://profile-visitors.<your-subdomain>.workers.dev/views.svg
curl.exe "https://profile-visitors.<your-subdomain>.workers.dev/views.svg?nohit=1"
curl.exe https://profile-visitors.<your-subdomain>.workers.dev/stats
```

## Add it to the profile README

Place this after the STATISTICS card (and before CONTRIBUTIONS) in `README.md`, replacing the URL with yours:

```html
<p align="center">
  <img src="https://profile-visitors.<your-subdomain>.workers.dev/views.svg" width="100%" alt="Visitors — README views all time, today, this week, this month, best day, week and month">
</p>
```

And mirror it in `preview.html` (both dark and light panels) after the stats card — use `?nohit=1` there so
previewing/screenshotting never adds a view:

```html
<p><img class="chart" src="https://profile-visitors.<your-subdomain>.workers.dev/views.svg?nohit=1" alt="visitors card"></p>
```

## Free tier

Cloudflare Workers Free: 100,000 requests/day, 5M D1 rows read/day, 100k rows written/day, 5 GB storage — far
above what a personal README profile uses. If the daily Worker limit were ever exceeded, requests fail until
00:00 UTC reset (no charge). Timezone/day boundaries are controlled by `TZ_OFFSET_HOURS` in `wrangler.toml`.
