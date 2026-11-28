// Offline demo engine. Used when VITE_USE_MOCK=true or the backend can't be reached.
// Starts from /mock/seed.json (seed.dailyOrder and seed.pool) and keeps light local state.

import { capitalise, money, round2 } from './format.js';

const SEED_URL = `${import.meta.env.BASE_URL}mock/seed.json`;
const OFFLINE_CHECK_MS = 800; // the app itself holds the "Checking ..." strip long enough to show each message

let seedPromise = null;
let state = null;

const clone = (v) => structuredClone(v);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function loadSeed() {
  if (!seedPromise) {
    seedPromise = fetch(SEED_URL, { cache: 'no-store' })
      .then((res) => {
        if (!res.ok) throw new Error(`mock seed: HTTP ${res.status}`);
        return res.json();
      })
      .catch((err) => {
        seedPromise = null;
        throw err;
      });
  }
  return seedPromise;
}

function seedPool(seed) {
  const pool = clone(seed.pool ?? seed.dailyOrder.pool);
  delete pool.cutoffTime; // seed-only field, not part of the Pool contract
  pool.lastJoined = null;
  return pool;
}

function freshState(seed) {
  const pool = seedPool(seed);
  const order = clone(seed.dailyOrder);
  order.pool = clone(pool);
  return {
    seed,
    order,
    pool,
    // each line's own supplier and price, restored when a new day starts
    buyFrom: Object.fromEntries(order.lines.map((l) => [l.itemId, { supplier: l.supplier, price: l.price }])),
    joinedCases: 0,
    fakeIndex: 0,
    dayIndex: 0,
    effects: clone(seed.defaultEffects ?? {}),
    edits: {},
  };
}

async function getState() {
  const seed = await loadSeed();
  if (!state) state = freshState(seed);
  return state;
}

function tierPrice(pool) {
  const reached = [...(pool.tiers ?? [])]
    .sort((a, b) => a.cases - b.cases)
    .filter((t) => pool.casesIn >= t.cases);
  return reached.length ? reached[reached.length - 1].price : pool.currentPrice;
}

const groupSupplier = (itemId) => `${capitalise(itemId)} group buy`;

// Recompute savings and totals. Once joined, the pool item is bought at the pool price.
function settle(s) {
  const { order, pool } = s;
  let total = 0;
  let saving = 0;
  for (const line of order.lines) {
    if (pool.joined && line.itemId === pool.itemId) {
      line.supplier = groupSupplier(pool.itemId);
      line.price = pool.currentPrice;
    }
    line.saving = round2((line.usualPrice - line.price) * line.finalQty);
    total += line.price * line.finalQty;
    saving += line.saving;
  }
  order.total = round2(total);
  order.savingTotal = round2(saving);
  order.pool = clone(pool);
}

const wholeCases = (n) => Math.max(0, Math.round(Number(n) || 0));

export async function today() {
  const s = await getState();
  return clone(s.order);
}

export async function stock(itemId, cases) {
  const s = await getState();
  const line = s.order.lines.find((l) => l.itemId === itemId);
  if (line) {
    const n = wholeCases(cases);
    const it = (s.seed.items ?? []).find((i) => i.itemId === itemId);
    if (it) {
      // Same maths as the backend: ceil(base * (1 + uplift) - stock), an edit keeps its own quantity.
      const base = it.avgDailyUsage * (s.seed.daysToNextDelivery ?? 1) * (s.seed.buffer ?? 1.15);
      const uplift = activeEffects(s, itemId, s.order.signals).reduce((t, a) => t + a.effect, 0);
      line.suggestedQty = Math.max(0, Math.ceil(Number((base * (1 + uplift) - n).toFixed(6))));
    } else {
      line.suggestedQty = Math.max(0, line.suggestedQty + (line.stockEstimate - n));
    }
    line.stockEstimate = n;
    line.stockConfirmed = true;
    if (!s.edits[itemId]) line.finalQty = line.suggestedQty;
    settle(s);
  }
  return clone(s.order);
}

export async function edit(itemId, finalQty, reason) {
  const s = await getState();
  const line = s.order.lines.find((l) => l.itemId === itemId);
  if (line) {
    line.finalQty = wholeCases(finalQty);
    s.edits[itemId] = reason;
    settle(s);
  }
  return clone(s.order);
}

export async function refresh() {
  const s = await getState();
  await wait(OFFLINE_CHECK_MS);
  return clone(s.order);
}

export async function pool() {
  const s = await getState();
  return clone(s.pool);
}

export async function join(poolId, cases) {
  const s = await getState();
  if (!s.pool.joined) {
    s.joinedCases = wholeCases(cases);
    s.pool.casesIn += s.joinedCases;
    s.pool.shopsIn += 1;
    s.pool.joined = true;
    s.pool.currentPrice = tierPrice(s.pool);
    s.pool.lastJoined = { name: s.order.shop?.name ?? 'A shop nearby', cases: s.joinedCases, at: new Date().toISOString() };
    settle(s);
  }
  return clone(s.pool);
}

export async function poolStep() {
  const s = await getState();
  const shop = s.seed.fakeShops?.[s.fakeIndex];
  if (shop) {
    s.fakeIndex += 1;
    s.pool.shopsIn += 1;
    s.pool.casesIn += shop.cases;
    s.pool.currentPrice = tierPrice(s.pool);
    s.pool.lastJoined = { name: shop.name, cases: shop.cases, at: new Date().toISOString() };
    settle(s);
  }
  return clone(s.pool);
}

// Same shape as the backend draft: one block per supplier, then the group buy line.
export async function send() {
  const s = await getState();
  const { order, pool: p } = s;
  const bySupplier = new Map();
  let poolLine = null;
  for (const line of order.lines) {
    if (line.finalQty <= 0) continue;
    if (p.joined && line.itemId === p.itemId) {
      poolLine = line;
      continue;
    }
    if (!bySupplier.has(line.supplier)) bySupplier.set(line.supplier, []);
    bySupplier.get(line.supplier).push(line);
  }
  const who = `${order.shop.name} (${order.shop.area})`;
  const blocks = [];
  for (const [supplier, lines] of bySupplier) {
    blocks.push(
      [
        `Hi ${supplier}, it's ${who}. For today please:`,
        ...lines.map((l) => `- ${l.finalQty} x ${l.unit} ${l.name.toLowerCase()}`),
        'Thanks',
      ].join('\n'),
    );
  }
  if (p.joined && poolLine) {
    blocks.push(
      `${poolLine.name} come through the group buy this time: ${s.joinedCases || poolLine.finalQty} x ${poolLine.unit} at ${money(p.currentPrice)} each.`,
    );
  }
  return { whatsapp: blocks.length ? blocks.join('\n\n') : 'Nothing to order today.' };
}

export async function reset() {
  const seed = await loadSeed();
  state = freshState(seed);
  return { ok: true };
}

// ---- next day: a light version of the learning loop ----

const signalKey = (sig) => (sig.type === 'football' ? 'football' : 'rain');

function activeEffects(s, itemId, signals) {
  const out = [];
  for (const sig of signals) {
    if (Number(sig.effectPct) === 0) continue; // inactive signal (no match, dry evening)
    const key = signalKey(sig);
    const effect = s.effects[key]?.[itemId];
    if (effect != null) out.push({ key, effect });
  }
  return out;
}

function reasonText(active, signals) {
  const parts = [];
  if (active.some((a) => a.key === 'football')) parts.push('match tonight');
  if (active.some((a) => a.key === 'rain')) {
    const weather = signals.find((sig) => sig.type === 'weather');
    parts.push((weather?.headline ?? 'rain tonight').toLowerCase());
  }
  if (!parts.length) return 'Usual day';
  const text = parts.join(', ');
  return text[0].toUpperCase() + text.slice(1);
}

function adjustedText(key, name, oldEffect, newEffect) {
  const noun = String(name).split(/\s+/).pop().toLowerCase();
  const when = key === 'football' ? 'on match nights' : 'on rainy nights';
  const now = Math.round(newEffect * 100);
  const was = Math.round(oldEffect * 100);
  const amount = now > 0 ? `about ${now}% more ${noun}` : `no more ${noun} than usual`;
  return `Adjusted: ${when} your shop sells ${amount}, not ${was}%.`;
}

function addDays(iso, n) {
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export async function nextDay() {
  const s = await getState();
  const { seed, order } = s;
  const items = Object.fromEntries((seed.items ?? []).map((it) => [it.itemId, it]));
  const days = seed.daysToNextDelivery ?? 1;
  const buffer = seed.buffer ?? 1.15;
  const baseOf = (it) => it.avgDailyUsage * days * buffer;

  // Learn from today's edits: move the strongest active signal halfway to what the owner chose.
  const notes = {};
  for (const line of order.lines) {
    const reason = s.edits[line.itemId];
    const it = items[line.itemId];
    if (!reason || reason === 'other' || !it) continue;
    const active = activeEffects(s, line.itemId, order.signals);
    if (!active.length) continue;
    const strongest = active.find((a) => a.key === 'football') ?? active[0];
    const others = active.filter((a) => a !== strongest).reduce((t, a) => t + a.effect, 0);
    const implied = (line.finalQty + line.stockEstimate) / baseOf(it) - 1 - others;
    const next = (strongest.effect + implied) / 2;
    s.effects[strongest.key][line.itemId] = next;
    notes[line.itemId] = adjustedText(strongest.key, line.name, strongest.effect, next);
  }

  const fixtures = seed.fixturesCached ?? [];
  const fixture = fixtures.length ? fixtures[s.dayIndex % fixtures.length] : null;
  s.dayIndex += 1;
  const date = fixture?.date ?? addDays(order.date, 1);
  const signals = order.signals.map((sig) =>
    sig.type === 'football' && fixture ? { ...sig, headline: fixture.headline } : { ...sig },
  );

  const lines = order.lines.map((line) => {
    const it = items[line.itemId];
    const active = activeEffects(s, line.itemId, signals);
    const uplift = active.reduce((t, a) => t + a.effect, 0);
    const stockLeft = it?.stock ?? line.stockEstimate;
    const raw = it ? baseOf(it) * (1 + uplift) - stockLeft : line.suggestedQty;
    const qty = Math.max(0, Math.ceil(Number(raw.toFixed(6))));
    return {
      ...line,
      ...s.buyFrom[line.itemId], // drop the group buy price from yesterday
      stockEstimate: stockLeft,
      stockConfirmed: false,
      suggestedQty: qty,
      finalQty: qty,
      reason: reasonText(active, signals),
      adjustedNote: notes[line.itemId] ?? null,
    };
  });

  const freshPool = seedPool(seed);
  if (typeof freshPool.cutoff === 'string' && freshPool.cutoff.length > 10) {
    freshPool.cutoff = date + freshPool.cutoff.slice(10);
  }
  s.pool = freshPool;
  s.joinedCases = 0;
  s.fakeIndex = 0;
  s.edits = {};
  s.order = { ...order, date, signals, lines, live: false };
  settle(s);
  return clone(s.order);
}
