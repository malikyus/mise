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

## Settings (Vite env vars)

| Variable | Default | What it does |
| --- | --- | --- |
| `VITE_API_BASE` | port 3001 on the host that served the page (`http://localhost:3001` on the laptop) | Backend base URL. |
| `VITE_USE_MOCK` | unset | `true` skips the backend and runs on `public/mock/seed.json`. |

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

## Where things are

- `src/index.css` design tokens (CSS variables) mapped into Tailwind. Change the look here.
- `src/api.js` fetch wrapper, offline fallback and the offline label flag.
- `src/mock.js` offline engine on top of the seed (stock, edit, join, pool step, next day, send draft).
- `src/screens/` Morning message, Group buy, Savings. `src/components/` sheets and small UI parts.

## Offline behaviour

Any call that cannot reach the backend (network error or timeout) uses the offline engine instead.
`POST /api/refresh` only falls back when the backend is down, since live checks can be slow.
HTTP errors from a running backend show a short "That didn't go through" message and keep the screen as it was.
