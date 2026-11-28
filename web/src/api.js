// Fetch wrapper for the Mise backend. Follows the CONTRACT in CLAUDE.md.
// If VITE_USE_MOCK=true, or the backend can't be reached, it falls back to the
// offline demo engine (mock.js) and flags the app as offline.

import * as mock from './mock.js';

// Default: port 3001 on the same machine that served the page (localhost on the laptop,
// the laptop's LAN IP when opened from a phone).
const host = typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : 'localhost';
const defaultBase = `http://${host.includes(':') && !host.startsWith('[') ? `[${host}]` : host}:3001`;
export const API_BASE = (import.meta.env.VITE_API_BASE || defaultBase).replace(/\/+$/, '');
export const USE_MOCK = import.meta.env.VITE_USE_MOCK === 'true';
export const SHOP = 'ali';

// ---- offline flag (read in React with useSyncExternalStore) ----
let offline = USE_MOCK;
const listeners = new Set();

function setOffline(value) {
  if (offline === value) return;
  offline = value;
  for (const fn of listeners) fn();
}

export const offlineStore = {
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  get: () => offline,
};

// ---- requests ----
export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

function kindOf(err) {
  if (err instanceof ApiError) return 'http';
  if (err?.name === 'TimeoutError' || err?.name === 'AbortError') return 'timeout';
  return 'network'; // fetch TypeError, or a non-JSON reply from something that isn't our backend
}

async function request(method, path, body, timeout) {
  const init = { method, signal: AbortSignal.timeout(timeout) };
  if (body !== undefined) {
    init.headers = { 'Content-Type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const res = await fetch(`${API_BASE}${path}`, init);
  if (!res.ok) throw new ApiError(`${method} ${path} returned ${res.status}`, res.status);
  return res.json();
}

const ALL_KINDS = ['network', 'timeout', 'http'];
const UNREACHABLE = ['network', 'timeout'];

// Try the backend, fall back to the offline engine when it is unreachable.
async function run(method, path, body, fallback, { timeout = 8000, fallbackOn = UNREACHABLE } = {}) {
  if (!USE_MOCK) {
    const wasOffline = offline;
    try {
      const data = await request(method, path, body, wasOffline ? Math.min(timeout, 2500) : timeout);
      setOffline(false);
      return data;
    } catch (err) {
      const kinds = wasOffline ? ALL_KINDS : fallbackOn;
      if (!kinds.includes(kindOf(err))) throw err;
      console.warn(`[mise] ${method} ${path} failed (${err.message}). Using offline demo data.`);
    }
  }
  const data = await fallback();
  setOffline(true);
  return data;
}

const shopQuery = `shop=${encodeURIComponent(SHOP)}`;

export const api = {
  today: () => run('GET', `/api/today?${shopQuery}`, undefined, mock.today, { fallbackOn: ALL_KINDS }),

  stock: (itemId, cases) =>
    run('POST', '/api/stock', { shop: SHOP, itemId, cases }, () => mock.stock(itemId, cases)),

  edit: (itemId, finalQty, reason) =>
    run('POST', '/api/edit', { shop: SHOP, itemId, finalQty, reason }, () => mock.edit(itemId, finalQty, reason)),

  // Live Parallel + weather checks can take a while; only a dead backend falls back.
  refresh: () =>
    run('POST', '/api/refresh', { shop: SHOP }, mock.refresh, { timeout: 60000, fallbackOn: ['network'] }),

  pool: (id) => run('GET', `/api/pool/${encodeURIComponent(id)}`, undefined, () => mock.pool(id), { timeout: 4000 }),

  join: (poolId, cases) =>
    run('POST', '/api/pool/join', { shop: SHOP, poolId, cases }, () => mock.join(poolId, cases)),

  send: () => run('POST', '/api/send', { shop: SHOP }, mock.send),

  reset: () => run('POST', '/api/demo/reset', undefined, mock.reset),
  nextDay: () => run('POST', '/api/demo/next-day', undefined, mock.nextDay, { timeout: 20000 }),
  poolStep: () => run('POST', '/api/demo/pool-step', undefined, mock.poolStep),
};
