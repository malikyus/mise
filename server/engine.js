// Mise order engine: order maths, learning loop, group buy pool and the
// in-memory state for each shop. No network here: live checks are passed in.
import { readFileSync } from 'node:fs';

export const SEED_URL = new URL('../data/seed.json', import.meta.url);
export const EDIT_REASONS = ['leftovers', 'quiet', 'promo', 'other'];

// Signal type in the contract -> key in seed.defaultEffects.
const SIGNALS = [
  { type: 'football', key: 'football', night: 'match nights' },
  { type: 'weather', key: 'rain', night: 'rainy nights' },
];

const LONDON = 'Europe/London';
const REFRESH_TIMEOUT_MS = 25000; // live.js runs its own 6s timeouts per call
const NEXT_DAY_WEATHER_TIMEOUT_MS = 6500;
const MAX_QTY = 999;

// Judge QR join: other shops nearby join the one wings pool from their own phones.
export const GUEST_ID = /^guest-[a-z0-9-]{4,40}$/;
export const GUEST_MAX_CASES = 20;
export const GUEST_MAX = 50;
export const GUEST_DEFAULT_NAME = 'A shop nearby';
const GUEST_NAME_MAX = 40;

export function isGuestId(id) {
  return typeof id === 'string' && GUEST_ID.test(id);
}

/**
 * A guest's shop name as the presenter's toast shows it: one line, no control
 * characters, runs of spaces squashed, at most 40 characters (never half an emoji).
 */
export function cleanGuestName(name) {
  if (typeof name !== 'string') return GUEST_DEFAULT_NAME;
  const oneLine = name
    .replace(/[\p{Cc}\u2028\u2029]/gu, ' ')
    .replace(/[\u200B\u202A-\u202E\u2066-\u2069\uFEFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cut = Array.from(oneLine).slice(0, GUEST_NAME_MAX).join('').trim();
  return cut || GUEST_DEFAULT_NAME;
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function loadSeed() {
  return JSON.parse(readFileSync(SEED_URL, 'utf8'));
}

// ---------- pure maths ----------

/** Money in pounds to 2dp (1.005 -> 1.01). */
export function round2(x) {
  return Math.round(Number((x * 100).toFixed(6))) / 100;
}

/** ceil after rounding to 6 decimals, so float noise never adds a case. */
export function ceilClean(x) {
  return Math.ceil(Number(x.toFixed(6)));
}

export function baseFor(item, seed) {
  return item.avgDailyUsage * (seed.daysToNextDelivery ?? 1) * (seed.buffer ?? 1.15);
}

export function suggestQty(base, uplift, stock) {
  return Math.max(0, ceilClean(base * (1 + uplift) - stock));
}

/**
 * Learning step from the brief.
 * implied = (finalQty + stock) / base - 1 - otherEffects
 * newEffect = (oldEffect + implied) / 2
 */
export function learnEffect({ base, stock, finalQty, oldEffect, otherEffects = 0 }) {
  const implied = (finalQty + stock) / base - 1 - otherEffects;
  const raw = (oldEffect + implied) / 2;
  const newEffect = Number(Math.min(3, Math.max(-1, raw)).toFixed(6));
  return { implied, newEffect };
}

/** Price of the highest tier reached (first tier's price below the first tier). */
export function poolPrice(tiers, casesIn) {
  const sorted = [...tiers].sort((a, b) => a.cases - b.cases);
  let price = sorted[0].price;
  for (const t of sorted) if (casesIn >= t.cases) price = t.price;
  return price;
}

export function hourLabel(h) {
  if (h === 0) return '12am';
  if (h < 12) return `${h}am`;
  if (h === 12) return '12pm';
  return `${h - 12}pm`;
}

/** "Arsenal v Spurs on TV tonight, 8pm" -> "Arsenal v Spurs tonight", otherwise "Match tonight". */
export function footballShort(headline) {
  const first = String(headline || '').split(/,|\(|\s[-–—]\s/)[0];
  if (/\s(v|vs\.?)\s/i.test(first)) {
    const teams = first
      .replace(/^.*:\s*/, '')
      .replace(/\s+(on\s+tv|on\s+sky|on\s+tnt|live|tonight|kicks?\s+off|ko|at\s+\d).*$/i, '')
      .trim();
    if (teams) return `${teams} tonight`;
  }
  return 'Match tonight';
}

function capitalise(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

function nonEmpty(s) {
  return typeof s === 'string' && s.trim() !== '';
}

function toNumber(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && v.trim() !== '') return Number(v);
  return NaN;
}

function normName(s) {
  return String(s || '').toLowerCase().replace(/[^a-z]/g, '');
}

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

// ---------- dates ----------

/** YYYY-MM-DD for the given instant in Europe/London. */
export function londonDate(d = new Date()) {
  const p = partsIn(d.getTime());
  return `${p.year}-${p.month}-${p.day}`;
}

function partsIn(ts) {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: LONDON,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return Object.fromEntries(fmt.formatToParts(new Date(ts)).map((p) => [p.type, p.value]));
}

function londonOffsetMs(ts) {
  const p = partsIn(ts);
  const wall = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return wall - Math.floor(ts / 1000) * 1000;
}

/** "2026-11-28", "15:00" (London wall time) -> "2026-11-28T15:00:00Z". */
export function londonTimeToIso(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = String(time).split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm || 0);
  let utc = wall - londonOffsetMs(wall);
  utc = wall - londonOffsetMs(utc);
  return new Date(utc).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

// ---------- signals from live results ----------

const DRY = { active: false, headline: 'Dry evening', rainFromHour: null, rainProb: 0, source: null };

function weatherFromLive(w) {
  const hour = Number.isInteger(w.rainFromHour) ? w.rainFromHour : null;
  const active = hour !== null;
  let headline = 'Dry evening';
  if (active) headline = nonEmpty(w.headline) && /^rain/i.test(w.headline.trim()) ? w.headline.trim() : `Rain from ${hourLabel(hour)}`;
  return {
    active,
    headline,
    rainFromHour: hour,
    rainProb: Number.isFinite(Number(w.rainProb)) ? Number(w.rainProb) : 0,
    source: nonEmpty(w.source) ? w.source : null,
  };
}

function footballFromLive(f) {
  const source = nonEmpty(f.source) ? f.source : null;
  if (!f.found) return { active: false, headline: 'No big match tonight', kickoff: null, source };
  return {
    active: true,
    headline: nonEmpty(f.headline) ? f.headline.trim() : 'Match on TV tonight',
    kickoff: f.kickoff ?? null,
    source,
  };
}

// ---------- engine ----------

export function createEngine({ seed = loadSeed(), now = () => new Date() } = {}) {
  const defaultShopId = seed.shop.id;
  const itemsById = Object.fromEntries(seed.items.map((i) => [i.itemId, i]));
  const seedPrice = {};
  for (const [itemId, list] of Object.entries(seed.suppliers)) {
    seedPrice[itemId] = Object.fromEntries(list.map((p) => [p.supplier, p.price]));
  }
  let shops;

  function freshPool(date) {
    const p = seed.pool;
    return {
      id: p.id,
      itemId: p.itemId,
      itemName: p.itemName,
      shopsIn: p.shopsIn,
      casesIn: p.casesIn,
      tiers: p.tiers.map((t) => ({ cases: t.cases, price: t.price })),
      cutoff: londonTimeToIso(date, p.cutoffTime ?? '15:00'),
      joined: false,
      joinedCases: 0,
      fakeIdx: 0,
      guests: new Map(), // guest id -> { name, cases }
      lastJoined: null,
    };
  }

  // The presenter's toast fires when lastJoined.at changes, so two joins in the
  // same millisecond must still get different times: never reuse or go back.
  let lastJoinedMs = 0;
  function markJoined(p, name, cases) {
    lastJoinedMs = Math.max(Date.now(), lastJoinedMs + 1);
    p.lastJoined = { name, cases, at: new Date(lastJoinedMs).toISOString() };
  }

  function freshDay(s, date) {
    s.date = date;
    s.stock = Object.fromEntries(seed.items.map((i) => [i.itemId, i.stock]));
    s.stockConfirmed = {};
    s.edits = {};
    s.dayEffects = structuredClone(s.effects);
    s.pool = freshPool(date);
  }

  function freshShop() {
    const s = {
      effects: structuredClone(seed.defaultEffects),
      showAdjusted: false,
      signals: {
        football: { ...seed.signalsCached.football },
        weather: { ...seed.signalsCached.weather },
      },
      prices: structuredClone(seed.suppliers),
      live: false,
    };
    freshDay(s, londonDate(now()));
    return s;
  }

  function reset() {
    shops = { [defaultShopId]: freshShop() };
  }
  reset();

  function getShop(id) {
    const key = id === undefined || id === null || id === '' ? defaultShopId : String(id);
    const s = Object.hasOwn(shops, key) ? shops[key] : null;
    if (!s) throw new HttpError(404, `No shop called "${key}"`);
    return s;
  }

  function getItem(itemId) {
    if (itemId === undefined || itemId === null || itemId === '') throw new HttpError(400, 'itemId is missing');
    const item = Object.hasOwn(itemsById, String(itemId)) ? itemsById[itemId] : null;
    if (!item) throw new HttpError(404, `No item called "${itemId}"`);
    return item;
  }

  const signalActive = (s, key) => (key === 'football' ? s.signals.football.active : s.signals.weather.active);
  const defaultPct = (key) => Math.round(Math.max(...Object.values(seed.defaultEffects[key] ?? { x: 0 })) * 100);
  const touches = (key, itemId) => Object.hasOwn(seed.defaultEffects[key] ?? {}, itemId);

  /** Active signals that touch this item, football first. */
  function activeKeys(s, itemId) {
    return SIGNALS.filter((sig) => signalActive(s, sig.key) && touches(sig.key, itemId)).map((sig) => sig.key);
  }

  function groupSupplier(pool) {
    return `${capitalise(pool.itemId)} group buy`;
  }

  function reasonFor(s, itemId) {
    const parts = activeKeys(s, itemId).map((key) => {
      if (key === 'football') return footballShort(s.signals.football.headline);
      const h = s.signals.weather.rainFromHour;
      return Number.isInteger(h) ? `rain from ${hourLabel(h)}` : 'rain tonight';
    });
    return parts.length ? capitalise(parts.join(', ')) : 'Normal day';
  }

  function adjustedNoteFor(s, item) {
    if (!s.showAdjusted) return null;
    for (const key of activeKeys(s, item.itemId)) {
      const learned = s.dayEffects[key][item.itemId];
      const def = seed.defaultEffects[key][item.itemId];
      if (Math.abs(learned - def) < 0.01 - 1e-9) continue;
      const night = SIGNALS.find((sig) => sig.key === key).night;
      const pct = Math.round(learned * 100);
      const defPct = Math.round(def * 100);
      const name = item.name.toLowerCase();
      if (pct > 0) return `Adjusted: on ${night} your shop sells about ${pct}% more ${name}, not ${defPct}%.`;
      if (pct < 0) return `Adjusted: on ${night} your shop sells about ${-pct}% less ${name}, not ${defPct}% more.`;
      return `Adjusted: on ${night} your shop sells no extra ${name}, not ${defPct}% more.`;
    }
    return null;
  }

  function cheapest(list) {
    let best = list[0];
    for (const p of list) if (p.price < best.price) best = p;
    return best;
  }

  function buildLine(s, item) {
    const base = baseFor(item, seed);
    const stock = s.stock[item.itemId];
    const uplift = activeKeys(s, item.itemId).reduce((sum, key) => sum + (s.dayEffects[key]?.[item.itemId] ?? 0), 0);
    const suggestedQty = suggestQty(base, uplift, stock);
    const edit = s.edits[item.itemId];
    const finalQty = edit ? edit.finalQty : suggestedQty;
    let { supplier, price } = cheapest(s.prices[item.itemId]);
    // "Usual" is what the usual supplier charges today (live if found), so the saving is honest.
    const usual = s.prices[item.itemId].find((p) => p.supplier === item.usualSupplier)?.price ?? item.usualPrice;
    if (s.pool.joined && s.pool.itemId === item.itemId) {
      supplier = groupSupplier(s.pool);
      price = poolPrice(s.pool.tiers, s.pool.casesIn);
    }
    return {
      itemId: item.itemId,
      name: item.name,
      unit: item.unit,
      stockEstimate: stock,
      stockConfirmed: !!s.stockConfirmed[item.itemId],
      suggestedQty,
      finalQty,
      supplier,
      price: round2(price),
      usualPrice: round2(usual),
      saving: round2((usual - price) * finalQty),
      reason: reasonFor(s, item.itemId),
      adjustedNote: adjustedNoteFor(s, item),
    };
  }

  function signalsOut(s) {
    const f = s.signals.football;
    const w = s.signals.weather;
    return [
      {
        type: 'football',
        headline: f.active ? f.headline : 'No big match tonight',
        effectPct: f.active ? defaultPct('football') : 0,
        source: f.source ?? null,
      },
      {
        type: 'weather',
        headline: w.active ? w.headline : 'Dry evening',
        effectPct: w.active ? defaultPct('rain') : 0,
        source: w.source ?? null,
      },
    ];
  }

  /** Pool as the contract shapes it. `joined` is for the viewer: a guest id, otherwise the shop that owns the pool. */
  function poolOut(p, viewer) {
    return {
      id: p.id,
      itemId: p.itemId,
      itemName: p.itemName,
      shopsIn: p.shopsIn,
      casesIn: p.casesIn,
      tiers: p.tiers.map((t) => ({ cases: t.cases, price: t.price })),
      currentPrice: poolPrice(p.tiers, p.casesIn),
      cutoff: p.cutoff,
      joined: isGuestId(viewer) ? p.guests.has(viewer) : p.joined,
      lastJoined: p.lastJoined ? { name: p.lastJoined.name, cases: p.lastJoined.cases, at: p.lastJoined.at } : null,
    };
  }

  function buildOrder(s) {
    const lines = seed.items.map((item) => buildLine(s, item));
    return {
      shop: { id: seed.shop.id, name: seed.shop.name, area: seed.shop.area },
      date: s.date,
      signals: signalsOut(s),
      lines,
      total: round2(lines.reduce((sum, l) => sum + l.price * l.finalQty, 0)),
      savingTotal: round2(lines.reduce((sum, l) => sum + l.saving, 0)),
      pool: poolOut(s.pool),
      live: s.live,
    };
  }

  function applyLive(s, r) {
    s.live = false;
    if (!r || typeof r !== 'object') return;
    // live is true only when a Parallel result was actually used (a price that passed the guards, or the fixture).
    let usedParallelData = false;

    if (r.prices && typeof r.prices === 'object') {
      for (const [itemId, list] of Object.entries(r.prices)) {
        const current = Object.hasOwn(s.prices, itemId) ? s.prices[itemId] : null;
        if (!current || !Array.isArray(list)) continue;
        for (const p of list) {
          const price = toNumber(p?.price);
          if (!Number.isFinite(price) || price <= 0) continue;
          const want = normName(p.supplier);
          if (!want) continue;
          const match =
            current.find((c) => normName(c.supplier) === want) ??
            current.find((c) => want.includes(normName(c.supplier)) || normName(c.supplier).includes(want));
          if (!match) continue;
          // Guard against a parsed per-kg or per-pack price: stay within half to double the last known price.
          const ref = seedPrice[itemId]?.[match.supplier] ?? match.price;
          if (price < ref * 0.5 || price > ref * 2) continue;
          match.price = round2(price);
          if (nonEmpty(p.url)) match.url = p.url;
          match.cached = false;
          usedParallelData = true;
        }
      }
    }
    if (r.fixture && typeof r.fixture === 'object') {
      s.signals.football = footballFromLive(r.fixture);
      usedParallelData = true;
    }
    if (r.weather && typeof r.weather === 'object') s.signals.weather = weatherFromLive(r.weather);
    s.live = r.usedParallel === true && usedParallelData;
  }

  function scrub(line) {
    const key = process.env.PARALLEL_API_KEY;
    const text = String(line);
    return key ? text.split(key).join('[key]') : text;
  }

  // ---------- public API ----------

  function today(shopId) {
    return buildOrder(getShop(shopId));
  }

  function setStock(shopId, { itemId, cases } = {}) {
    const s = getShop(shopId);
    const item = getItem(itemId);
    const n = toNumber(cases);
    if (!Number.isFinite(n) || n < 0 || n > MAX_QTY) throw new HttpError(400, 'cases must be a number from 0 to 999');
    s.stock[item.itemId] = n;
    s.stockConfirmed[item.itemId] = true;
    return buildOrder(s);
  }

  function edit(shopId, { itemId, finalQty, reason } = {}) {
    const s = getShop(shopId);
    const item = getItem(itemId);
    const qty = toNumber(finalQty);
    if (!Number.isInteger(qty) || qty < 0 || qty > MAX_QTY) throw new HttpError(400, 'finalQty must be a whole number from 0 to 999');
    if (!EDIT_REASONS.includes(reason)) throw new HttpError(400, `reason must be one of ${EDIT_REASONS.join(', ')}`);
    const { suggestedQty } = buildLine(s, item);
    s.edits[item.itemId] = { finalQty: qty, reason };

    const keys = activeKeys(s, item.itemId);
    // The last edit of the day counts: undo anything an earlier edit today taught this item.
    for (const k of keys) s.effects[k][item.itemId] = s.dayEffects[k][item.itemId];
    // Keeping the suggested number is not a correction, so there is nothing to learn.
    if (reason !== 'other' && keys.length && qty !== suggestedQty) {
      // Strongest active signal on this item gets the update (football for wings and boxes, rain otherwise).
      const target = keys.reduce((best, k) =>
        seed.defaultEffects[k][item.itemId] > seed.defaultEffects[best][item.itemId] ? k : best,
      );
      const otherEffects = keys.filter((k) => k !== target).reduce((sum, k) => sum + s.dayEffects[k][item.itemId], 0);
      const { newEffect } = learnEffect({
        base: baseFor(item, seed),
        stock: s.stock[item.itemId],
        finalQty: qty,
        oldEffect: s.dayEffects[target][item.itemId],
        otherEffects,
      });
      s.effects[target][item.itemId] = newEffect;
    }
    return buildOrder(s);
  }

  function findPool(s, poolId) {
    if (poolId !== undefined && poolId !== null && poolId !== '' && String(poolId) !== s.pool.id) {
      throw new HttpError(404, `No pool called "${poolId}"`);
    }
    return s.pool;
  }

  /** A guest id sees the one wings pool, held in the default shop's state. */
  function shopForPool(shopId) {
    return isGuestId(shopId) ? shops[defaultShopId] : getShop(shopId);
  }

  function pool(poolId, shopId) {
    const s = shopForPool(shopId);
    if (!poolId) throw new HttpError(404, 'No pool id given');
    return poolOut(findPool(s, poolId), shopId);
  }

  function guestJoin(guestId, { poolId, cases, name } = {}) {
    const p = findPool(shops[defaultShopId], poolId);
    if (p.guests.has(guestId)) return poolOut(p, guestId);
    const n = toNumber(cases);
    if (!Number.isInteger(n) || n < 1 || n > GUEST_MAX_CASES) {
      throw new HttpError(400, `cases must be a whole number from 1 to ${GUEST_MAX_CASES}`);
    }
    if (p.guests.size >= GUEST_MAX) throw new HttpError(400, 'The group buy is full');
    const shopName = cleanGuestName(name);
    p.guests.set(guestId, { name: shopName, cases: n });
    p.shopsIn += 1;
    p.casesIn += n;
    markJoined(p, shopName, n);
    return poolOut(p, guestId);
  }

  function joinPool(shopId, body = {}) {
    if (isGuestId(shopId)) return guestJoin(shopId, body);
    const { poolId, cases } = body;
    const s = getShop(shopId);
    const p = findPool(s, poolId);
    if (p.joined) return poolOut(p);
    let n;
    if (cases === undefined || cases === null || cases === '') {
      n = buildLine(s, getItem(p.itemId)).finalQty;
      if (n < 1) throw new HttpError(400, 'No cases on today\'s order to add to the group buy');
    } else {
      n = toNumber(cases);
      if (!Number.isInteger(n) || n < 1 || n > MAX_QTY) throw new HttpError(400, 'cases must be a whole number from 1 to 999');
    }
    p.shopsIn += 1;
    p.casesIn += n;
    p.joined = true;
    p.joinedCases = n;
    markJoined(p, seed.shop.name, n);
    return poolOut(p);
  }

  function poolStep(shopId) {
    const s = getShop(shopId);
    const p = s.pool;
    const fake = seed.fakeShops[p.fakeIdx];
    if (fake) {
      p.fakeIdx += 1;
      p.shopsIn += 1;
      p.casesIn += fake.cases;
      markJoined(p, fake.name, fake.cases);
    }
    return poolOut(p);
  }

  function sendDraft(shopId) {
    const s = getShop(shopId);
    const order = buildOrder(s);
    const group = groupSupplier(s.pool);
    const bySupplier = new Map();
    for (const l of order.lines) {
      if (l.finalQty <= 0 || (s.pool.joined && l.supplier === group)) continue;
      if (!bySupplier.has(l.supplier)) bySupplier.set(l.supplier, []);
      bySupplier.get(l.supplier).push(l);
    }
    const who = `${seed.shop.name} (${seed.shop.area})`;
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
    if (s.pool.joined) {
      const item = getItem(s.pool.itemId);
      const price = poolPrice(s.pool.tiers, s.pool.casesIn).toFixed(2);
      blocks.push(
        `${item.name} come through the group buy this time: ${s.pool.joinedCases} x ${item.unit} at £${price} each.`,
      );
    }
    return { whatsapp: blocks.length ? blocks.join('\n\n') : 'Nothing to order today.' };
  }

  async function refresh(shopId, { runLiveChecks } = {}) {
    let s = getShop(shopId);
    let result = null;
    if (typeof runLiveChecks === 'function') {
      try {
        result = await withTimeout(runLiveChecks({ seed: structuredClone(seed), date: s.date }), REFRESH_TIMEOUT_MS);
      } catch {
        result = null;
      }
    }
    if (result && Array.isArray(result.log)) for (const line of result.log) console.log(`[live] ${scrub(line)}`);
    s = getShop(shopId); // state may have been reset while waiting
    applyLive(s, result);
    return buildOrder(s);
  }

  function nextDate(current) {
    const dates = [...seed.fixturesCached].sort((a, b) => a.date.localeCompare(b.date));
    return dates.find((f) => f.date > current) ?? dates[dates.length - 1];
  }

  async function nextDay(shopId, { weatherForDate } = {}) {
    const fixture = nextDate(getShop(shopId).date);
    let weather = null;
    if (typeof weatherForDate === 'function') {
      try {
        weather = await withTimeout(weatherForDate(fixture.date), NEXT_DAY_WEATHER_TIMEOUT_MS);
      } catch {
        weather = null;
      }
    }
    const s = getShop(shopId);
    freshDay(s, fixture.date);
    s.showAdjusted = true;
    s.signals.football = { active: true, headline: fixture.headline, kickoff: fixture.kickoff ?? null, source: null };
    s.signals.weather = weather && typeof weather === 'object' ? weatherFromLive(weather) : { ...DRY };
    return buildOrder(s);
  }

  return {
    seed,
    reset,
    today,
    setStock,
    edit,
    refresh,
    pool,
    joinPool,
    poolStep,
    sendDraft,
    nextDay,
    /** Learned effects for a shop (for tests and debugging). */
    effects: (shopId) => structuredClone(getShop(shopId).effects),
  };
}
