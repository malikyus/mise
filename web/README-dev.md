# Mise web (dev notes)

React + Vite + Tailwind v4 + Motion. Plain JavaScript. One page, phone-sized.

## Run

```
cd web
npm install
npm run dev        # http://localhost:5173
```

The backend is expected on http://localhost:3001 (`cd server && npm start`).
If it is not running, the app falls back to `public/mock/seed.json` by itself
and shows a small "Offline demo data" label.

`npm run build` writes the static site to `web/dist`. `npm run preview` serves that build on 5173.
The server on 3001 also serves `web/dist`, so http://localhost:3001 is the whole app on one origin.

## Settings (Vite env vars)

| Variable | Default | What it does |
| --- | --- | --- |
| `VITE_API_BASE` | same origin; a page from the Vite dev server on 5173 uses port 3001 on the same host | Backend base URL. |
| `VITE_USE_MOCK` | unset | `true` skips the backend and runs on `public/mock/seed.json` (guests never use mock data). |
| `VITE_PUBLIC_URL` | the page's own origin | Public origin the group buy QR code points at, e.g. the tunnel link. |

Set them on the command line or in `web/.env.local` (not committed), for example:

```
VITE_USE_MOCK=true npm run dev
VITE_API_BASE=http://192.168.1.20:3001 npm run dev -- --host
```

PowerShell: `$env:VITE_USE_MOCK='true'; npm run dev`

## Demo keys (invisible, ignored while typing in a box)

| Key | Does |
| --- | --- |
| P | One more shop joins the wings pool (`POST /api/demo/pool-step`) |
| N | Next match day, with learning applied (`POST /api/demo/next-day`) |
| G | Group buy screen |
| S | Savings screen |
| R | Reset the demo (`POST /api/demo/reset`) and reload |

## Judge QR join

The Group buy screen shows a QR card, "Got a shop nearby? Scan to join", for `<public origin>/?join=wings-e1`.
Opening that link shows only the guest join screen (no demo keys, no other screens): live pool numbers
every 2s, the tier bar and price, the countdown, a shop name, a cases stepper (1 to 20) and [Join with N cases].
Each phone gets a guest id in localStorage (`mise-guest-id`). Guests always talk to the real backend.
While the Group buy screen is open, every new join shows a toast: "Dave's Chicken joined with 3 cases".

For phones to reach it:

```
cd web && npm run build          # the server on 3001 serves web/dist
cd ../server && npm start
cloudflared tunnel --url http://localhost:3001
```

Open the tunnel link on the presenter laptop so the QR carries the public origin, or build with
`VITE_PUBLIC_URL=https://<tunnel>`. On localhost the card adds "Open Mise from the public link so phones can reach it".

## Where things are

- `src/index.css` design tokens (CSS variables) mapped into Tailwind. Change the look here.
- `src/api.js` fetch wrapper, offline fallback and the offline label flag.
- `src/mock.js` offline engine on top of the seed (stock, edit, join, pool step, next day, send draft).
- `src/screens/` Morning message, Group buy, Savings, GuestJoin (the `/?join=` screen). `src/components/` sheets and small UI parts.
- `src/components/pool.jsx` stats, tier bar, price card (with the price-drop flash) and countdown, shared by Group buy and GuestJoin.
- `src/components/JoinQr.jsx` the QR card. `src/guest.js` the guest id, name and cases kept in localStorage.

## Offline behaviour

Any call that cannot reach the backend (network error or timeout) uses the offline engine instead.
`POST /api/refresh` only falls back when the backend is down, since live checks can be slow.
HTTP errors from a running backend show a short "That didn't go through" message and keep the screen as it was.

## Looks (ported from the owner's GitHub builds)

Each look is `src/looks/<id>.js` (name, source repo, fonts, motion values copied from that repo's own motion code or CSS curves) plus the `<id>.css` it imports (tokens and component rules copied from that repo, each block citing its source file). `src/theme.js` picks them up automatically; Studio (the old Mise site) is look 0 and the default. Pick with `?theme=<id>`, the "Pick a look" panel beside the phone (wide screens only), or T. L hides the panel. Ids: studio, offload, bould, trace, nearly, swypr, first-line, kairo, femur, wama, puddle, meta-hack, suede, fliq, portfolio. To make one the default for everyone (judges' phones included), change `DEFAULT` in `src/theme.js`. Screenshots: `docs/looks/`.
