# Mise (full stack, one agent)

## Context
Build Circuit hackathon, Open track (judged by Parallel). Solo builder. Building stops 4:30pm, feature freeze 2:30pm. You build both the backend (/server) and the frontend (/web) in one repo. Backend first on seed data, then frontend against the contract below. Owner's update (28 Nov): reusing ideas from https://github.com/malikyus/mise is allowed where it saves time, but that repo is Python/FastAPI, so in practice only patterns carry over (Open-Meteo call, copy voice, design tokens).

## Product in one paragraph
Mise sends an independent chicken shop one message every morning: what to order today, how much, and from whom, for its top 5 items only (wings, oil, chips, buns, boxes). It uses two outside signals, football fixtures tonight and the weather, plus live supplier prices found with Parallel. The owner confirms stock in a few taps, can edit any quantity with a reason, and Mise learns from those edits. The last line of the message lets them join a group buy with other shops nearby to unlock a cheaper price tier.

Judges reward: a working product run live, a clear pain point, room to grow. Parallel must be visibly doing real work.

## CONTRACT (law: frontend and backend both follow this exactly)
Base URL: http://localhost:3001 (frontend reads API_BASE; USE_MOCK=true reads /mock/seed.json)

```ts
Signal { type: "football" | "weather", headline: string, effectPct: number, source: string | null }
Line { itemId: string, name: string, unit: string, stockEstimate: number, stockConfirmed: boolean, suggestedQty: number, finalQty: number, supplier: string, price: number, usualPrice: number, saving: number, reason: string, adjustedNote: string | null }
Tier { cases: number, price: number }
Pool { id: string, itemId: string, itemName: string, shopsIn: number, casesIn: number, tiers: Tier[], currentPrice: number, cutoff: string, joined: boolean }
DailyOrder { shop: { id: string, name: string, area: string }, date: string, signals: Signal[], lines: Line[], total: number, savingTotal: number, pool: Pool, live: boolean }
```

Routes
- `GET /api/today?shop=ali` -> DailyOrder
- `POST /api/stock { shop, itemId, cases }` -> DailyOrder
- `POST /api/edit { shop, itemId, finalQty, reason }` reason: "leftovers" | "quiet" | "promo" | "other" -> DailyOrder
- `POST /api/refresh { shop }` -> DailyOrder (runs live Parallel + weather checks)
- `GET /api/pool/:id` -> Pool (frontend polls every 2s)
- `POST /api/pool/join { shop, poolId, cases }` -> Pool
- `POST /api/send { shop }` -> `{ whatsapp: string }` (draft text only, nothing is sent)
- `POST /api/demo/reset` -> `{ ok: true }`
- `POST /api/demo/next-day` -> DailyOrder (jumps to next match day, learning applied)
- `POST /api/demo/pool-step` -> Pool (one fake shop joins)

## Pinned decisions (orchestrator, 28 Nov 12:20). These clarify the contract; they never change it.
- Money is in pounds as plain numbers rounded to 2dp (31.49), never pence. `effectPct` is a whole percent (30 means +30%).
- `/data/seed.json` is the single source of seed data, copied verbatim to `/web/public/mock/seed.json`. In mock mode the frontend uses `seed.dailyOrder` for DailyOrder and `seed.pool` for Pool.
- Supplier for a line = the cheapest of that item's 3 suppliers (live price if found, else cached). `usualPrice` = what the item's usual supplier charges today (live price if Parallel found one, else the cached seed price), so "Saving vs usual" stays honest. Seed prices were set at 13:00 on 28 Nov from what Parallel actually found (JJ wings £17.99 delivered, Booker oil £30.99, Brakes £35.56 and £39.51); pool tiers are £15.49 / £12.99 / £11.49 so the group buy beats buying alone. Supplier prices are delivered prices: the parser skips "Collection" prices and "Buy 10+" volume tiers.
- Learning with two active signals on one item: update the effect of the item's strongest active signal (football for wings and boxes, rain otherwise). Its implied effect = implied total minus the other active signals' current effects. With only football active this is exactly the formula in the brief.
- Round to 6 decimals before `ceil` so float noise (4.2 * 1.15) never adds a case.
- Pool cutoff is today at `pool.cutoffTime` (20:00 London, so judging never hits a closed pool) as an ISO string. Fake shops join in seed order.
- Parallel: REST at https://api.parallel.ai with header `x-api-key`, `POST /v1/search` (always send `objective`, `search_queries` and `mode: "fast"`) and `POST /v1/extract` (`urls`, `objective`). Never `/v1beta`. Key stays server-side in `.env`, never logged, never sent to the frontend.
- Weather: Open-Meteo, Whitechapel (51.5194, -0.0612), hourly `precipitation_probability`, Europe/London. "Rain from 6pm" = first evening hour (17:00 to 23:00) with probability >= 50%.

## Judge QR join (owner-approved 28 Nov 13:15). Extends the contract; nothing existing is renamed or removed.
Goal: on stage, the judges scan a QR on the group buy screen, open Mise on their own phones as other chicken shops nearby, and join the wings pool. The presenter's screen shows each one arrive and the price drop live.
- `Pool` gains `lastJoined: { name: string, cases: number, at: string } | null` (at = ISO time). Set by every join: Ali's own join (name = shop name), `POST /api/demo/pool-step` (the fake shop's name) and guest joins. Reset and next-day set it to null.
- `POST /api/pool/join { shop, poolId, cases, name? }`: `shop` may be a guest id matching `^guest-[a-z0-9-]{4,40}$`. A guest join needs `cases` (whole number 1 to 20), takes an optional `name` (trimmed, at most 40 characters, default "A shop nearby"), adds shopsIn + 1 and casesIn + cases to the one wings pool, and is idempotent per guest id. At most 50 guests. Returns Pool with `joined` true for that guest. Any other unknown shop stays a 404.
- `GET /api/pool/:id?shop=<guest id>` returns `joined` for that guest.
- The server also serves the built frontend (`web/dist`) on 3001 when it exists, with index.html for non-API paths, so one public link (a cloudflared tunnel to 3001) serves the app and the API from the same origin.
- Frontend API_BASE: `VITE_API_BASE` if set; otherwise same origin, except when the page comes from the Vite dev server on port 5173, which uses port 3001 on the same host.
- New screen, guest only: opening `/?join=<poolId>` shows the Guest join screen instead of the app: live pool numbers (polled every 2s), the tier bar and price, the cutoff countdown, a "Your shop's name" field, a cases stepper (default 3, 1 to 20) and [Join with N cases]. Then "You're in" with their cases and the live price. No demo keys, no Morning or Savings screens for guests. The guest id is kept in localStorage.
- Group buy screen (presenter): a QR card "Got a shop nearby? Scan to join" encoding `<public origin>/?join=<poolId>`, where public origin = `VITE_PUBLIC_URL` or `window.location.origin`. When `lastJoined.at` changes while the screen is open, show a toast "<name> joined with N cases".

## Stack lock
Node + Express, plain JavaScript, port 3001, CORS open. Data lives in memory, loaded from JSON files in /data at boot. No database, no login, no websockets, no Docker. Keys come from .env: PARALLEL_API_KEY. Never print or commit keys.

## Build order (time caps are hard; if a cap is hit, take the fallback and move on)
1. Seed data, 15 min. `/data/seed.json`, copied to `/web/public/mock/seed.json`: shop, 5 items, 3 suppliers per item with cached prices, 1 wings pool (9 shops, 31 cases, tiers 20/40/60), 20 fake nearby shops, a full precomputed DailyOrder. (Done.)
2. Order maths and `GET /api/today`, 15 min.
3. Live Parallel checks in `POST /api/refresh`, cap 35 min:
   - Search + Extract: today's price for wings and frying oil at 2 or 3 UK trade suppliers whose prices show without login (try JJ Foodservice, Booker, Brakes logged-out prices). Parse a price per case.
   - Search: is there a televised Premier League or England match tonight, and its kick-off time.
   - Weather: Open-Meteo (free, no key) for London, rain probability for this evening.
   - Every live call has a 6 second timeout and falls back to the cached value. Set `live: true` only if at least one Parallel result was used. Put the source URL in `Signal.source`.
   - FALLBACK if not working by the cap: prices stay cached, keep only the fixtures search live.
4. Learning loop in `POST /api/edit`, 15 min.
5. Pool routes and demo routes, 15 min.
6. `POST /api/send` WhatsApp draft, 5 min.
7. Frontend in /web, 40 min: morning message screen first, then group buy, then send sheet, then savings.
8. Demo keys and polish, 10 min. Stop at 2:30, the feature freeze.

## Order maths (keep it this simple, explainable in one sentence)
- base = avgDailyUsage * daysToNextDelivery * 1.15 (daysToNextDelivery = 1 for the demo)
- uplift = sum of signal effects for this shop (defaults: football +30% on wings and boxes, rain +10% on everything)
- suggestedQty = max(0, ceil(base * (1 + uplift) - stock))
- saving per line = (usualPrice - price) * finalQty
- Reason text names the signal in plain words, e.g. "Arsenal v Spurs tonight, rain from 6pm".

## Learning loop
Each shop keeps its own effect per signal per item, starting at the defaults. On `POST /api/edit` with a reason other than "other":
- implied = (finalQty + stock) / base - 1
- newEffect = (oldEffect + implied) / 2 (move halfway toward what the owner chose)

Store it. On the next day's order, set `adjustedNote`, e.g. "Adjusted: on match nights your shop sells about 15% more wings, not 30%." Example to check: base 4.6, stock 0, effect 0.30 suggests 6; owner picks 5, implied about 0.09, new effect about 0.19.

## Pool
`currentPrice` is the price of the highest tier reached by `casesIn`. `POST /api/demo/pool-step` adds one fake shop with 2 to 4 cases. Joining adds the shop's wings finalQty and sets `joined: true`. Saving in the money total uses the pool price once joined.

## Voice
Short, plain, like a mate who runs a shop. "Order 6 cases of wings" not "We recommend procuring". No emojis in data. When live data is missing say "price from last check" instead of failing.

## LLM rule
No language model is needed. Everything is maths plus templates. Never call anything slow inside GET routes.

## Do not
Add routes, rename contract fields, invent screens, add a database or login, actually send any message.

## Frontend

### Look
Screens, flow, states and interactions below are locked. Keep the look clean, built as swappable tokens (Tailwind config and CSS variables) so it can be restyled later. Aim for a clean phone messaging feel, readable on a projector.

### Frontend stack
React + Vite + Tailwind + Motion, one page, mobile-first at 390px, centred in a phone frame on desktop. Fetch wrapper with API_BASE and USE_MOCK. Poll, no websockets.

### Screens
1. Morning message (main screen, a chat-style card from "Mise"):
   - Header: shop name, date, small "Live" dot when `DailyOrder.live` is true, otherwise "Last check".
   - Signals row: one chip per signal (football, weather) with headline. Tapping shows the source link.
   - 5 order lines: name, quantity with unit, supplier, price, saving if any, reason in grey. Stock row under each: "About 3 cases left?" with [Yes] [Change]. Change opens a number stepper. Calls `POST /api/stock`. Tapping the quantity opens an edit sheet: stepper plus reason chips "Leftovers last time", "Quiet night", "Running a promo", "Other". Calls `POST /api/edit`. If `adjustedNote` is set, show it highlighted under the line.
   - Totals: order total and "Saving vs usual: £X", large.
   - Buttons: [Send order] and [Join wings pool: N shops in].
   - "Refresh" button calls `POST /api/refresh` with a loading state that says what it is checking ("Checking prices", "Checking tonight's fixtures", "Checking the weather").
2. Send sheet: shows the WhatsApp draft from `POST /api/send`, with a Copy button. Text says "Nothing is sent until you press send in WhatsApp."
3. Group buy screen: item, shops in, cases in, a progress bar across the tiers with tier prices marked, current price, countdown to cutoff, [Join with 6 cases] button. Polls `GET /api/pool/:id` every 2s. When a new tier is crossed, animate the price drop.
4. Savings screen (the last thing judges see): this week's saving for the shop, the group's total saving, and one line: "Every shop that joins makes the price better for all of them."

States for every screen: loading, loaded, backend unreachable (fall back to mock silently and show "Offline demo data" small).

### Copy rules
Plain, short, shopkeeper voice. Never assistant-speak. No "I recommend". Example: "Order 6 cases of wings. Match tonight, rain from 6pm."

### Demo keys (invisible)
P = `POST /api/demo/pool-step` (one shop joins). N = `POST /api/demo/next-day`. G = jump to group buy screen. S = savings screen. R = `POST /api/demo/reset` and reload.
