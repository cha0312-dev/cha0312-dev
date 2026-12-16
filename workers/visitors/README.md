# VISITORS card — Cloudflare Worker + D1

A tiny self-hosted counter for the profile README. The README embeds a display card (`/card.svg`, never counted)
plus an invisible 1×1 tracking pixel (`/hit.gif`, counts one load), and the Worker returns a dark/red SVG card
matching the profile's **VISITORS** style:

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
| `GET /card.svg` | Returns the SVG card **without** counting — the display image embedded in the README |
| `GET /hit.gif` | Records one view and returns a 1×1 transparent GIF — the invisible tracking image in the README |
| `GET /views.svg` | Legacy: records one view and returns the SVG card |
| `GET /views.svg?nohit=1` | Returns the card without counting (for testing/preview) |
| `HEAD` on any image route | Headers only, no hit |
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
# /card.svg shows the card without counting; /hit.gif counts one view; /stats shows JSON
curl.exe https://profile-visitors.<your-subdomain>.workers.dev/card.svg
curl.exe https://profile-visitors.<your-subdomain>.workers.dev/hit.gif
curl.exe https://profile-visitors.<your-subdomain>.workers.dev/stats
```

## Add it to the profile README

Place this after the STATISTICS card (and before CONTRIBUTIONS) in `README.md`, replacing the URL with yours.
The first image is the visible card (never counted); the 1×1 image next to it is the tracking pixel:

```html
<p align="center">
  <img src="https://profile-visitors.<your-subdomain>.workers.dev/card.svg" width="100%" alt="Visitors — README views all time, today, this week, this month, best day, week and month"><img src="https://profile-visitors.<your-subdomain>.workers.dev/hit.gif" width="1" height="1" alt="">
</p>
```

And mirror just the display card in `preview.html` (both dark and light panels) after the stats card — it never
counts, so previewing/screenshotting adds no views:

```html
<p><img class="chart" src="https://profile-visitors.<your-subdomain>.workers.dev/card.svg" alt="visitors card"></p>
```

## Excluding your own views (optional)

Because the display card (`/card.svg`) and the counting pixel (`/hit.gif`) are separate images, you can block only
the **pixel** in your own browser: guests still load it and get counted, while you keep seeing the live card and
never add a view.

GitHub proxies `/hit.gif` through `camo.githubusercontent.com/<hash>/<hex-encoded-url>`, so a user rule such as
AdGuard's can target the hex-encoded URL (`687474…2f6869742e676966` = `https://…/hit.gif`):

```
||camo.githubusercontent.com/*<hex-of-your-hit.gif-url>*$image
```

For the deployed Worker (`https://profile-visitors.charlydomingo43.workers.dev/hit.gif`) the full rule is:

```
||camo.githubusercontent.com/*68747470733a2f2f70726f66696c652d76697369746f72732e636861726c79646f6d696e676f34332e776f726b6572732e6465762f6869742e676966*$image
```

Don't block the `card.svg` hex — that's the visible card. Use the full `hit.gif` hex (a shorter host-only prefix would
also match `card.svg`).

## Free tier

Cloudflare Workers Free: 100,000 requests/day, 5M D1 rows read/day, 100k rows written/day, 5 GB storage — far
above what a personal README profile uses. If the daily Worker limit were ever exceeded, requests fail until
00:00 UTC reset (no charge). Timezone/day boundaries are controlled by `TZ_OFFSET_HOURS` in `wrangler.toml`.
