import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './index.js';
import { createEngine } from './engine.js';

const ORDER_KEYS = ['shop', 'date', 'signals', 'lines', 'total', 'savingTotal', 'pool', 'live'];
const SHOP_KEYS = ['id', 'name', 'area'];
const SIGNAL_KEYS = ['type', 'headline', 'effectPct', 'source'];
const LINE_KEYS = [
  'itemId', 'name', 'unit', 'stockEstimate', 'stockConfirmed', 'suggestedQty', 'finalQty',
  'supplier', 'price', 'usualPrice', 'saving', 'reason', 'adjustedNote',
];
const POOL_KEYS = ['id', 'itemId', 'itemName', 'shopsIn', 'casesIn', 'tiers', 'currentPrice', 'cutoff', 'joined', 'lastJoined'];

function checkPool(p) {
  assert.deepEqual(Object.keys(p), POOL_KEYS);
  for (const t of p.tiers) assert.deepEqual(Object.keys(t), ['cases', 'price']);
  assert.equal(typeof p.currentPrice, 'number');
  assert.equal(typeof p.cutoff, 'string');
  assert.equal(typeof p.joined, 'boolean');
}

function checkOrder(o) {
  assert.deepEqual(Object.keys(o), ORDER_KEYS);
  assert.deepEqual(Object.keys(o.shop), SHOP_KEYS);
  assert.equal(o.signals.length, 2);
  assert.deepEqual(o.signals.map((s) => s.type), ['football', 'weather']);
  for (const s of o.signals) assert.deepEqual(Object.keys(s), SIGNAL_KEYS);
  assert.equal(o.lines.length, 5);
  for (const l of o.lines) assert.deepEqual(Object.keys(l), LINE_KEYS);
  assert.equal(typeof o.total, 'number');
  assert.equal(typeof o.savingTotal, 'number');
  assert.equal(typeof o.live, 'boolean');
  checkPool(o.pool);
}

let server;
let base;
const liveCalls = [];

before(async () => {
  const engine = createEngine({ now: () => new Date('2026-11-28T10:00:00Z') });
  const fakeLive = {
    runLiveChecks: async (args) => {
      liveCalls.push(['run', args.date]);
      return { prices: null, fixture: null, weather: null, usedParallel: false, log: [] };
    },
    weatherForDate: async (date) => {
      liveCalls.push(['weather', date]);
      return null;
    },
  };
  const app = createApp({ engine, loadLive: async () => fakeLive });
  await new Promise((resolve) => {
    server = app.listen(0, resolve);
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json() };
}

test('all 10 contract routes return the contract shapes', async () => {
  let r = await call('POST', '/api/demo/reset');
  assert.deepEqual(r, { status: 200, json: { ok: true } });

  r = await call('GET', '/api/today?shop=ali');
  assert.equal(r.status, 200);
  checkOrder(r.json);
  assert.equal(r.json.total, 252.12);
  assert.equal(r.json.savingTotal, 30.96);

  r = await call('POST', '/api/stock', { shop: 'ali', itemId: 'wings', cases: 3 });
  assert.equal(r.status, 200);
  checkOrder(r.json);
  assert.equal(r.json.lines[0].stockConfirmed, true);

  r = await call('POST', '/api/edit', { shop: 'ali', itemId: 'wings', finalQty: 5, reason: 'quiet' });
  assert.equal(r.status, 200);
  checkOrder(r.json);
  assert.equal(r.json.lines[0].finalQty, 5);

  r = await call('POST', '/api/refresh', { shop: 'ali' });
  assert.equal(r.status, 200);
  checkOrder(r.json);
  assert.equal(r.json.live, false);
  assert.deepEqual(liveCalls.at(-1), ['run', '2026-11-28']);

  r = await call('GET', '/api/pool/wings-e1');
  assert.equal(r.status, 200);
  checkPool(r.json);

  r = await call('POST', '/api/pool/join', { shop: 'ali', poolId: 'wings-e1', cases: 6 });
  assert.equal(r.status, 200);
  checkPool(r.json);
  assert.equal(r.json.casesIn, 37);
  assert.equal(r.json.joined, true);

  r = await call('POST', '/api/demo/pool-step');
  assert.equal(r.status, 200);
  checkPool(r.json);
  assert.equal(r.json.casesIn, 40);
  assert.equal(r.json.currentPrice, 12.99);

  r = await call('POST', '/api/send', { shop: 'ali' });
  assert.equal(r.status, 200);
  assert.deepEqual(Object.keys(r.json), ['whatsapp']);
  assert.equal(typeof r.json.whatsapp, 'string');

  r = await call('POST', '/api/demo/next-day');
  assert.equal(r.status, 200);
  checkOrder(r.json);
  assert.equal(r.json.date, '2026-12-02');
  assert.deepEqual(liveCalls.at(-1), ['weather', '2026-12-02']);
  assert.match(r.json.lines[0].adjustedNote, /^Adjusted: on match nights/);

  r = await call('POST', '/api/demo/reset');
  assert.deepEqual(r.json, { ok: true });
});

test('errors are JSON with 400 or 404', async () => {
  let r = await call('GET', '/api/today?shop=bob');
  assert.equal(r.status, 404);
  assert.deepEqual(Object.keys(r.json), ['error']);

  r = await call('POST', '/api/edit', { shop: 'ali', itemId: 'wings', finalQty: 5, reason: 'bored' });
  assert.equal(r.status, 400);
  assert.equal(typeof r.json.error, 'string');

  r = await call('POST', '/api/stock', { shop: 'ali', itemId: 'nope', cases: 1 });
  assert.equal(r.status, 404);

  r = await call('GET', '/api/pool/nope');
  assert.equal(r.status, 404);

  r = await call('GET', '/api/nothing-here');
  assert.equal(r.status, 404);
  assert.equal(typeof r.json.error, 'string');

  const res = await fetch(base + '/api/edit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
  assert.equal(typeof (await res.json()).error, 'string');
});

test('refresh and next-day fall back when live.js is missing', async () => {
  const engine = createEngine({ now: () => new Date('2026-11-28T10:00:00Z') });
  const app = createApp({ engine, loadLive: async () => null });
  const srv = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const url = `http://127.0.0.1:${srv.address().port}`;
  try {
    const post = (p, b) => fetch(url + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b ?? {}) });
    let res = await post('/api/refresh', { shop: 'ali' });
    assert.equal(res.status, 200);
    const o = await res.json();
    checkOrder(o);
    assert.equal(o.live, false);
    assert.deepEqual(o, engine.seed.dailyOrder);
    res = await post('/api/demo/next-day', {});
    assert.equal(res.status, 200);
    assert.equal((await res.json()).date, '2026-12-02');
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('missing itemId or a non-object body is a 400, not a 404 or 500', async () => {
  let r = await call('POST', '/api/stock', { shop: 'ali', cases: 1 });
  assert.equal(r.status, 400);
  r = await call('POST', '/api/edit', { shop: 'ali', finalQty: 1, reason: 'quiet' });
  assert.equal(r.status, 400);
  const res = await fetch(base + '/api/edit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '[1,2]' });
  assert.equal(res.status, 400);
  assert.equal(typeof (await res.json()).error, 'string');
  const ok = await fetch(base + '/api/today?shop=ali', { headers: { origin: 'http://localhost:5173' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.headers.get('access-control-allow-origin'), '*');
});
