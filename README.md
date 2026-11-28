# Mise

Mise sends an independent chicken shop one message every morning: what to order today, how much, and from whom.

<p>
  <img src="docs/screenshots/01-morning-order.jpg" width="250" alt="The morning message: tonight's match and rain as chips, then each item with quantity, cheapest supplier and the saving">
  <img src="docs/screenshots/05-group-buy-qr.jpg" width="250" alt="The group buy screen with a QR code other shops scan to join, and the price after it dropped to £12.99">
  <img src="docs/screenshots/07-savings.jpg" width="250" alt="The savings screen: what the shop saved this week and what the group saved">
</p>

## The problem

A small chicken shop orders the same five things every day: wings, frying oil, chips, buns and boxes. The owner guesses the amounts from memory and buys from whichever wholesaler they always use. On a match night with rain they can run out of wings before closing. On a quiet night they bin what's left. And they nearly always pay more than they need to, because checking three wholesalers' websites every morning is nobody's idea of a job.

## How it works

1. **The morning message.** Ali, who runs Ali's Chicken in Whitechapel, opens Mise and sees today's order for the top five items. Each line says how many to order, which supplier has the best delivered price, and why: "Ipswich v Aston Villa tonight, rain from 5pm".
2. **Refresh checks the outside world.** Mise uses Parallel to find today's prices on three wholesalers' sites and tonight's televised match, and Open-Meteo for the evening's rain. A green "Live" dot shows when live data was used. Tap a chip to see the page it came from.
3. **Ali confirms stock and corrects anything.** "About 1 case left?" takes one tap. Tapping a quantity opens a stepper and four reasons ("Leftovers last time", "Quiet night", "Running a promo", "Other"). Mise learns from the reason.

   <p>
     <img src="docs/screenshots/02-order-total.jpg" width="250" alt="The bottom of the order: total £252.12 and saving vs usual £30.96">
     <img src="docs/screenshots/03-edit-with-reason.jpg" width="250" alt="Changing wings from 6 to 5 with the reason Quiet night">
   </p>

4. **Send order.** Mise writes one WhatsApp message per supplier for Ali to copy. Nothing is ever sent by Mise.

   <p><img src="docs/screenshots/04-whatsapp-draft.jpg" width="250" alt="The WhatsApp draft, one message for JJ Foodservice and one for Booker"></p>

5. **Group buy with the shops nearby.** Shops pool their wings order to unlock a cheaper price tier: £15.49 a case from 20 cases, £12.99 from 40, £11.49 from 60, against Ali's usual £21.49. The group buy screen shows a QR code. Another shop owner scans it, types their shop's name and how many cases they want, and joins from their own phone. Ali's screen shows "Dave's Chicken joined with 9 cases", and when the pool crosses a tier the price drops for everyone.

   <p><img src="docs/screenshots/06-judge-phone-joined.jpg" width="250" alt="Another shop's phone after joining with 9 cases, showing the price at £12.99"></p>

6. **Savings.** Ali sees what the shop saved this week and what the whole group saved.
7. **The next match day is smarter.** If Ali cut wings from 6 to 5 on a match night, the next match day says: "Adjusted: on match nights your shop sells about 22% more chicken wings, not 30%."

   <p><img src="docs/screenshots/08-next-day-learned.jpg" width="250" alt="Wednesday's order with the note: on match nights your shop sells about 22% more chicken wings, not 30%"></p>

## What's real and what's simulated

Real, checked live when you press Refresh:
- Supplier prices for chicken wings (10kg case) and frying oil (20L drum) at JJ Foodservice, Booker and Brakes, found with Parallel Search and Extract on their logged-out pages.
- Tonight's televised Premier League or England match and its kick-off time, found with Parallel Search.
- The evening rain forecast for Whitechapel from Open-Meteo.

Real during the demo:
- Anyone who scans the QR code joins the real pool on the server from their own phone, and the price responds to their cases.

From the seed file (`data/seed.json`):
- The shop itself: Ali's Chicken, its stock and average daily use.
- Prices for chips, buns and boxes. Booker's wings price (£21.49), which is the "usual price" the wings saving is measured against.
- The group buy's price tiers.
- The upcoming fixtures used when the demo jumps to the next match day.

Simulated:
- The 9 shops already in the pool when the day starts (31 cases between them), and the shops the demo key P adds from a list of 20 made-up names.

Nothing is ordered, paid for or sent on WhatsApp, and there is no login.

## Under the hood

```mermaid
flowchart LR
  laptop["Presenter's browser"] --> tunnel["cloudflared quick tunnel"]
  phones["Other shops' phones (/?join=wings-e1)"] --> tunnel
  tunnel --> api["Express on port 3001: built React app and /api"]
  api --> engine["Order engine (server/engine.js), state loaded from data/seed.json"]
  api -->|"POST /api/refresh"| live["Live checks (server/live.js)"]
  live -->|"Search and Extract"| parallel["Parallel API"]
  live -->|"hourly rain chance"| meteo["Open-Meteo"]
```

**No language model.** Everything is maths and templates, so every number can be explained in one sentence and a GET request never waits on anything slow.

**The order maths.** For each item, `base = average daily use x days to next delivery x 1.15`. Each active signal adds its effect: a televised match adds 30% to wings and boxes, rain adds 10% to everything. `suggested = round up(base x (1 + effects) - stock)`. Numbers are rounded to 6 decimals before rounding up, so floating point noise never adds a case. The supplier for each line is the cheapest of its three, and the saving is measured against what the shop's usual supplier charges today.

**The learning loop.** Each shop keeps its own effect per signal per item. When the owner changes a quantity and gives a reason, Mise works out the effect their number implies, `(final + stock) / base - 1` minus any other active signal, and moves the stored effect halfway towards it. In the demo, wings have a base of 4.83 cases and 1 in stock. Cutting 6 to 5 on a rainy match night implies about 14%, so the match night effect moves from 30% to about 22%. "Other" as a reason teaches nothing, and only the last edit of the day counts.

**How Parallel is used.** One Refresh sends seven Parallel Search calls at the same time: wings and oil at each of the three suppliers, each search locked to that supplier's own domain, plus one search for tonight's televised match. If a supplier's search excerpts don't contain a readable price, Mise calls Parallel Extract on the most likely product page. The results are read by plain code, not a model:
- The price parser takes the in-range pound price closest to the pack size ("10kg", "20L") with the product word nearby. It skips collection prices, "buy 10+" volume tiers and per-kg prices, and rejects anything outside half to double the price on file.
- The fixture parser only reads text tied to today's date, drops pages for the same date in an earlier year, needs an evening kick-off and a UK broadcaster nearby, and ignores rugby, cricket, women's and youth listings that use the same team names.

**Failing safely.** Each call has a 6 second timeout and the whole check has a 7.5 second budget. Anything that fails keeps the last known value, and the screen says "Last check" instead of "Live". `live` is only true when a Parallel result was actually used. The API key stays on the server, is never sent to the browser and is scrubbed from logs.

**The group buy.** The pool price is the price of the highest tier its cases have reached. When Ali joins, the wings line switches to the pool price straight away. Other shops join through `/?join=wings-e1`, a phone screen that shows only the pool and the join form. Each phone gets a random guest id kept in its browser, so a second tap or a reload never double counts. A guest join takes 1 to 20 cases and a name of up to 40 characters, with at most 50 guests per pool. Both screens poll the pool every 2 seconds. Every join records who joined last, and the presenter's screen turns each new one into a "joined with N cases" note and animates the price when a tier is crossed.

**One link for everything.** The Express server also serves the built React app, so a single cloudflared quick tunnel to port 3001 gives phones the app and the API on the same origin. The QR code encodes the page's own public address.

**Frontend.** React, Vite, Tailwind and Motion in one phone-sized page. Colours and type are CSS variables in `web/src/index.css`, so the look can be swapped without touching the screens. If the server can't be reached, the presenter's app runs on the seed data and shows a small "Offline demo data" label.

**State.** Everything lives in memory, loaded from `data/seed.json` at boot. No database, no login, no websockets.

## What I built

A solo build. I designed the product, the screens and the API contract, picked the two signals and the order maths, and directed Claude Code agents through the backend, the live Parallel checks, the judge QR join and the frontend.

## Built at

Build Circuit hackathon, 28 November 2026. Open track, judged by Parallel. One day, solo.

## Run it locally

You need Node 22.12 or newer (or 20.19+) and a Parallel API key from https://platform.parallel.ai. The app runs without a key, but Refresh then only updates the weather.

Clone the repo, then from its root:

```
cp .env.example .env
```

Open `.env` and set `PARALLEL_API_KEY`. On Windows PowerShell use `Copy-Item .env.example .env` for the copy. Then install both halves once:

```
cd server
npm install
cd ../web
npm install
```

**For development.** Start the server (port 3001) with `npm start` in `server/`, and the web app (port 5173) with `npm run dev` in `web/` in a second terminal. Open http://localhost:5173. The QR code here points at localhost, so phones can't join.

**For the demo with phones.** Install [cloudflared](https://github.com/cloudflare/cloudflared/releases), Cloudflare's tunnel client, then run `.\demo.ps1` from the repo root in PowerShell. It builds the web app, starts the server on 3001 (which serves the app too), opens a cloudflared quick tunnel and opens the public link in your browser. Present from that link so the QR code works. `.\demo.ps1 -NoTunnel` does the same without the tunnel. The link changes on every run.

On macOS or Linux, do the same by hand: run `npm run build` in `web/`, then `npm start` in `server/`, then in a second terminal:

```
cloudflared tunnel --url http://localhost:3001
```

Open the `https://...trycloudflare.com` link it prints.

Run the server tests with `npm test` in `server/`, and the offline parser tests with `node live-selftest.js --parsers`.

### Demo keys

These work anywhere on the presenter's page, as long as no text box has focus.

| Key | What it does |
|---|---|
| R | Reset everything and reload |
| G | Group buy screen |
| P | One more simulated shop joins the pool |
| S | Savings screen |
| N | Jump to the next match day, with what Mise learned applied |

The full two-minute demo, with every number, is in [docs/DEMO.md](docs/DEMO.md).

### API

| Route | Returns |
|---|---|
| `GET /api/today?shop=ali` | Today's order |
| `POST /api/stock` | Order after confirming stock for one item |
| `POST /api/edit` | Order after changing a quantity, with a reason |
| `POST /api/refresh` | Order after the live Parallel and weather checks |
| `GET /api/pool/:id` | Group buy (add `?shop=<guest id>` to see whether that phone has joined) |
| `POST /api/pool/join` | Group buy after joining, for Ali or a guest phone |
| `POST /api/send` | WhatsApp draft text (nothing is sent) |
| `POST /api/demo/reset`, `/api/demo/next-day`, `/api/demo/pool-step` | Demo controls |

## What's next

- Read real sales from the shop's till, so the base comes from what actually sold instead of a seed average.
- Make the group buy real: tiers agreed with a supplier, and shops joining from a link in their own morning message.
- Send the order through WhatsApp Business once the owner taps send, and add more signals that move a chicken shop's night, like paydays and school holidays.
