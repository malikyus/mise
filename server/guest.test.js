// Judge QR join: guest shops join the wings pool from their own phones, and the
// server serves the built frontend so /?join=<poolId> works from one public link.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp, WEB_DIST } from './index.js';
import { cleanGuestName, createEngine, isGuestId, round2 } from './engine.js';

const fixedNow = () => new Date('2026-11-28T10:00:00Z');
const fresh = () => createEngine({ now: fixedNow });
const line = (order, itemId) => order.lines.find((l) => l.itemId === itemId);
const POOL_KEYS = ['id', 'itemId', 'itemName', 'shopsIn', 'casesIn', 'tiers', 'currentPrice', 'cutoff', 'joined', 'lastJoined'];

function assertRecent(at) {
  assert.equal(typeof at, 'string');
  assert.equal(new Date(at).toISOString(), at);
  assert.ok(Math.abs(Date.now() - Date.parse(at)) < 60_000, `at ${at} is not now`);
}

async function withServer(opts, fn) {
  const app = createApp({ engine: fresh(), loadLive: async () => null, ...opts });
  const srv = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    await fn(base);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
}

async function call(base, method, p, body) {
  const res = await fetch(base + p, {
    method,
    headers: body ? { 'content-type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, type: res.headers.get('content-type') ?? '', text: await res.text() };
}

// ---------- engine ----------

test('guest ids: lowercase "guest-" plus 4 to 40 of a-z, 0-9 or -', () => {
  assert.ok(isGuestId('guest-abcd'));
  assert.ok(isGuestId('guest-3f9a-77c1'));
  assert.ok(isGuestId(`guest-${'a'.repeat(40)}`));
  assert.ok(!isGuestId('guest-abc'));
  assert.ok(!isGuestId(`guest-${'a'.repeat(41)}`));
  assert.ok(!isGuestId('guest-ABCD'));
  assert.ok(!isGuestId('ali'));
  assert.ok(!isGuestId(undefined));
});

test('boot: pool has lastJoined null in today() and in pool()', () => {
  const e = fresh();
  assert.equal(e.today('ali').pool.lastJoined, null);
  const p = e.pool('wings-e1', 'ali');
  assert.deepEqual(Object.keys(p), POOL_KEYS);
  assert.equal(p.lastJoined, null);
  assert.equal(e.seed.pool.lastJoined, null);
  assert.equal(e.seed.dailyOrder.pool.lastJoined, null);
});

test('guest join adds shopsIn + 1 and its cases to the one wings pool', () => {
  const e = fresh();
  const before = e.pool('wings-e1', 'guest-abcd');
  assert.equal(before.joined, false);
  const p = e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 3, name: 'Brick Lane Peri' });
  assert.deepEqual(Object.keys(p), POOL_KEYS);
  assert.equal(p.shopsIn, 10);
  assert.equal(p.casesIn, 34);
  assert.equal(p.joined, true);
  assert.equal(p.currentPrice, 15.49);
  // Ali has not joined: Ali's view still says no, and his wings line is untouched.
  assert.equal(e.pool('wings-e1', 'ali').joined, false);
  assert.equal(e.today('ali').pool.joined, false);
  assert.equal(e.today('ali').pool.casesIn, 34);
  assert.equal(line(e.today('ali'), 'wings').supplier, 'JJ Foodservice');
  // Another guest sees the same pool but has not joined.
  assert.equal(e.pool('wings-e1', 'guest-zzzz').joined, false);
  assert.equal(e.pool('wings-e1', 'guest-abcd').joined, true);
});

test('31 + Ali 6 + guest 3 = 40 cases: price drops to £12.99 for everyone', () => {
  const e = fresh();
  let p = e.joinPool('ali', { poolId: 'wings-e1', cases: 6 });
  assert.equal(p.casesIn, 37);
  assert.equal(p.currentPrice, 15.49);
  p = e.joinPool('guest-judge-1', { poolId: 'wings-e1', cases: 3, name: 'Judge One Chicken' });
  assert.equal(p.casesIn, 40);
  assert.equal(p.shopsIn, 11);
  assert.equal(p.currentPrice, 12.99);
  assert.equal(p.joined, true);
  const o = e.today('ali');
  assert.equal(o.pool.currentPrice, 12.99);
  assert.equal(o.pool.joined, true);
  const w = line(o, 'wings');
  assert.equal(w.supplier, 'Wings group buy');
  assert.equal(w.price, 12.99);
  assert.equal(w.saving, round2((21.49 - 12.99) * 6));
});

test('guest join is idempotent per guest id', () => {
  const e = fresh();
  const first = e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 3 });
  const again = e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 5, name: 'Someone else' });
  assert.equal(again.casesIn, 34);
  assert.equal(again.shopsIn, 10);
  assert.equal(again.joined, true);
  assert.deepEqual(again.lastJoined, first.lastJoined);
  // a different guest id counts again
  const other = e.joinPool('guest-efgh', { poolId: 'wings-e1', cases: 2 });
  assert.equal(other.casesIn, 36);
  assert.equal(other.shopsIn, 11);
});

test('guest cases must be a whole number from 1 to 20', () => {
  const e = fresh();
  for (const cases of [0, 21, 2.5, -1, 'lots', null, undefined, '']) {
    assert.throws(
      () => e.joinPool('guest-abcd', { poolId: 'wings-e1', cases }),
      (err) => err.status === 400 && err.message === 'cases must be a whole number from 1 to 20',
      `cases ${cases}`,
    );
  }
  assert.throws(() => e.joinPool('guest-abcd', { poolId: 'wings-e1' }), (err) => err.status === 400);
  const p = e.pool('wings-e1', 'guest-abcd');
  assert.equal(p.casesIn, 31);
  assert.equal(p.joined, false);
  assert.equal(e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 20 }).casesIn, 51);
  assert.equal(e.joinPool('guest-wxyz', { poolId: 'wings-e1', cases: 1 }).casesIn, 52);
});

test('guest name: trimmed, at most 40 characters, default "A shop nearby"', () => {
  const e = fresh();
  let p = e.joinPool('guest-0001', { poolId: 'wings-e1', cases: 1, name: '  Roman Road Wings  ' });
  assert.equal(p.lastJoined.name, 'Roman Road Wings');
  p = e.joinPool('guest-0002', { poolId: 'wings-e1', cases: 1, name: `  ${'x'.repeat(60)}` });
  assert.equal(p.lastJoined.name, 'x'.repeat(40));
  p = e.joinPool('guest-0003', { poolId: 'wings-e1', cases: 1 });
  assert.equal(p.lastJoined.name, 'A shop nearby');
  p = e.joinPool('guest-0004', { poolId: 'wings-e1', cases: 1, name: '    ' });
  assert.equal(p.lastJoined.name, 'A shop nearby');
  p = e.joinPool('guest-0005', { poolId: 'wings-e1', cases: 1, name: 42 });
  assert.equal(p.lastJoined.name, 'A shop nearby');
});

test('at most 50 guests: the 51st gets 400 "The group buy is full"', () => {
  const e = fresh();
  for (let i = 0; i < 50; i++) e.joinPool(`guest-cap-${i}`, { poolId: 'wings-e1', cases: 1 });
  let p = e.pool('wings-e1', 'ali');
  assert.equal(p.shopsIn, 59);
  assert.equal(p.casesIn, 81);
  assert.throws(
    () => e.joinPool('guest-cap-50', { poolId: 'wings-e1', cases: 1 }),
    (err) => err.status === 400 && err.message === 'The group buy is full',
  );
  // a guest already in still gets their pool back
  p = e.joinPool('guest-cap-0', { poolId: 'wings-e1', cases: 1 });
  assert.equal(p.joined, true);
  assert.equal(p.shopsIn, 59);
  // Ali and fake shops are not guests and can still join
  assert.equal(e.joinPool('ali', { poolId: 'wings-e1', cases: 6 }).shopsIn, 60);
  assert.equal(e.poolStep('ali').shopsIn, 61);
});

test('lastJoined is set by Ali, by pool-step and by guests', () => {
  const e = fresh();
  let p = e.joinPool('ali', { poolId: 'wings-e1', cases: 6 });
  assert.deepEqual({ name: p.lastJoined.name, cases: p.lastJoined.cases }, { name: "Ali's Chicken", cases: 6 });
  assertRecent(p.lastJoined.at);
  // Ali joining again changes nothing
  assert.deepEqual(e.joinPool('ali', { poolId: 'wings-e1', cases: 6 }).lastJoined, p.lastJoined);

  p = e.poolStep('ali');
  assert.deepEqual({ name: p.lastJoined.name, cases: p.lastJoined.cases }, { name: 'Brick Lane Chicken', cases: 3 });
  assertRecent(p.lastJoined.at);

  p = e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 4, name: 'Judge Wings' });
  assert.deepEqual({ name: p.lastJoined.name, cases: p.lastJoined.cases }, { name: 'Judge Wings', cases: 4 });
  assertRecent(p.lastJoined.at);
  assert.deepEqual(e.today('ali').pool.lastJoined, p.lastJoined);
  assert.deepEqual(e.pool('wings-e1', 'ali').lastJoined, p.lastJoined);

  // the returned object is a copy, not the engine's state
  p.lastJoined.name = 'changed';
  assert.equal(e.pool('wings-e1', 'ali').lastJoined.name, 'Judge Wings');
});

test('reset and next-day clear lastJoined and the guests', async () => {
  const e = fresh();
  e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 4 });
  e.reset();
  assert.deepEqual(e.today('ali'), e.seed.dailyOrder);
  let p = e.pool('wings-e1', 'guest-abcd');
  assert.equal(p.lastJoined, null);
  assert.equal(p.joined, false);
  assert.equal(p.casesIn, 31);

  e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 4 });
  e.poolStep('ali');
  const o = await e.nextDay('ali', { weatherForDate: async () => null });
  assert.equal(o.pool.lastJoined, null);
  assert.equal(o.pool.casesIn, 31);
  p = e.pool('wings-e1', 'guest-abcd');
  assert.equal(p.joined, false);
  assert.equal(p.shopsIn, 9);
  // and the guest can join the new day's pool
  assert.equal(e.joinPool('guest-abcd', { poolId: 'wings-e1', cases: 4 }).casesIn, 35);
});

test('unknown shops that are not guest ids are still a 404; guests have no morning order', () => {
  const e = fresh();
  for (const shop of ['bob', 'guest-ab', 'guest-ABCD', 'Guest-abcd']) {
    assert.throws(() => e.joinPool(shop, { poolId: 'wings-e1', cases: 3 }), (err) => err.status === 404, shop);
    assert.throws(() => e.pool('wings-e1', shop), (err) => err.status === 404, shop);
  }
  assert.throws(() => e.today('guest-abcd'), (err) => err.status === 404);
  assert.throws(() => e.joinPool('guest-abcd', { poolId: 'nope', cases: 3 }), (err) => err.status === 404);
  assert.throws(() => e.pool('nope', 'guest-abcd'), (err) => err.status === 404);
  assert.equal(e.pool('wings-e1', 'ali').casesIn, 31);
});

// ---------- API ----------

test('API: guest joins through POST /api/pool/join and GET /api/pool/:id?shop= shows joined', async () => {
  await withServer({}, async (base) => {
    let r = await call(base, 'GET', '/api/pool/wings-e1?shop=guest-abcd');
    assert.equal(r.status, 200);
    let p = JSON.parse(r.text);
    assert.deepEqual(Object.keys(p), POOL_KEYS);
    assert.equal(p.joined, false);
    assert.equal(p.lastJoined, null);

    r = await call(base, 'POST', '/api/pool/join', { shop: 'guest-abcd', poolId: 'wings-e1', cases: 21 });
    assert.equal(r.status, 400);
    assert.deepEqual(JSON.parse(r.text), { error: 'cases must be a whole number from 1 to 20' });

    r = await call(base, 'POST', '/api/pool/join', { shop: 'guest-abcd', poolId: 'wings-e1' });
    assert.equal(r.status, 400);

    r = await call(base, 'POST', '/api/pool/join', { shop: 'guest-abcd', poolId: 'wings-e1', cases: 9, name: ' Judges Grill ' });
    assert.equal(r.status, 200);
    p = JSON.parse(r.text);
    assert.equal(p.joined, true);
    assert.equal(p.casesIn, 40);
    assert.equal(p.currentPrice, 12.99);
    assert.equal(p.lastJoined.name, 'Judges Grill');
    assert.equal(p.lastJoined.cases, 9);

    r = await call(base, 'GET', '/api/pool/wings-e1?shop=guest-abcd');
    assert.equal(JSON.parse(r.text).joined, true);
    r = await call(base, 'GET', '/api/pool/wings-e1?shop=ali');
    assert.equal(JSON.parse(r.text).joined, false);
    r = await call(base, 'GET', '/api/pool/wings-e1');
    assert.equal(JSON.parse(r.text).casesIn, 40);

    r = await call(base, 'POST', '/api/pool/join', { shop: 'bob', poolId: 'wings-e1', cases: 3 });
    assert.equal(r.status, 404);
    r = await call(base, 'GET', '/api/pool/wings-e1?shop=bob');
    assert.equal(r.status, 404);

    r = await call(base, 'POST', '/api/demo/reset');
    assert.equal(r.status, 200);
    r = await call(base, 'GET', '/api/pool/wings-e1?shop=guest-abcd');
    p = JSON.parse(r.text);
    assert.equal(p.joined, false);
    assert.equal(p.lastJoined, null);
  });
});

test('API: serves the built frontend with index.html for non-API paths', async () => {
  const dist = mkdtempSync(path.join(tmpdir(), 'mise-dist-'));
  try {
    const html = '<!doctype html><title>Mise</title><div id="root"></div>';
    writeFileSync(path.join(dist, 'index.html'), html);
    mkdirSync(path.join(dist, 'assets'));
    writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
    await withServer({ webDist: dist }, async (base) => {
      for (const p of ['/', '/?join=wings-e1', '/join/wings-e1', '/savings']) {
        const r = await call(base, 'GET', p);
        assert.equal(r.status, 200, p);
        assert.match(r.type, /text\/html/, p);
        assert.equal(r.text, html, p);
      }
      let r = await call(base, 'GET', '/assets/app.js');
      assert.equal(r.status, 200);
      assert.match(r.type, /javascript/);
      r = await call(base, 'GET', '/assets/missing.js');
      assert.equal(r.status, 404);

      for (const [method, p] of [['GET', '/api/nope'], ['POST', '/api/nope'], ['GET', '/api']]) {
        r = await call(base, method, p);
        assert.equal(r.status, 404, `${method} ${p}`);
        assert.match(r.type, /application\/json/);
        assert.deepEqual(JSON.parse(r.text), { error: 'No such route' });
      }
      r = await call(base, 'GET', '/api/today?shop=ali');
      assert.equal(r.status, 200);
      assert.equal(JSON.parse(r.text).shop.id, 'ali');
      const res = await fetch(`${base}/?join=wings-e1`, { headers: { origin: 'https://example.test' } });
      assert.equal(res.headers.get('access-control-allow-origin'), '*');
    });
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

test('API: with no build, / says the server is running and API paths still work', async () => {
  const dist = path.join(tmpdir(), `mise-no-dist-${process.pid}-${Date.now()}`);
  await withServer({ webDist: dist }, async (base) => {
    let r = await call(base, 'GET', '/');
    assert.equal(r.status, 200);
    assert.match(r.text, /^Mise server is running/);
    r = await call(base, 'GET', '/?join=wings-e1');
    assert.match(r.text, /^Mise server is running/);
    r = await call(base, 'GET', '/somewhere');
    assert.equal(r.status, 404);
    r = await call(base, 'GET', '/api/nope');
    assert.equal(r.status, 404);
    assert.deepEqual(JSON.parse(r.text), { error: 'No such route' });
  });
});

test('API: the real web/dist build is served for /?join=wings-e1', { skip: !existsSync(path.join(WEB_DIST, 'index.html')) }, async () => {
  await withServer({}, async (base) => {
    for (const p of ['/', '/?join=wings-e1']) {
      const r = await call(base, 'GET', p);
      assert.equal(r.status, 200, p);
      assert.match(r.type, /text\/html/, p);
      assert.match(r.text, /<div id="root">/, p);
    }
    const r = await call(base, 'GET', '/api/nope');
    assert.equal(r.status, 404);
    assert.deepEqual(JSON.parse(r.text), { error: 'No such route' });
  });
});

// ---------- fixes from the adversarial check ----------

test('guest name: one line, no control characters, never half an emoji', () => {
  assert.equal(cleanGuestName('Bob\n\n\n  Chicken\t\u0007'), 'Bob Chicken');
  assert.equal(cleanGuestName('\u202EsgniW\u202C Roman\u2028Road'), 'sgniW Roman Road');
  assert.equal(cleanGuestName('\n\t\u0000'), 'A shop nearby');
  // 39 x then a chicken emoji (two UTF-16 units) is 40 characters and stays whole
  const name = `${'x'.repeat(39)}\u{1F357}`;
  assert.equal(cleanGuestName(name), name);
  assert.equal(cleanGuestName(`${'x'.repeat(40)}\u{1F357}`), 'x'.repeat(40));
  const cut = cleanGuestName(`${'y'.repeat(39)}\u{1F357}\u{1F357}`);
  assert.equal(Array.from(cut).length, 40);
  assert.ok(!/[\uD800-\uDFFF]$/.test(cut.replace(/\u{1F357}$/u, '')), 'no lone surrogate');
  assert.equal(cut.isWellFormed(), true);
  // through a join
  const e = fresh();
  const p = e.joinPool('guest-nl01', { poolId: 'wings-e1', cases: 1, name: '  Roman\r\nRoad   Wings ' });
  assert.equal(p.lastJoined.name, 'Roman Road Wings');
});

test('lastJoined.at changes on every join, even in the same millisecond', () => {
  const e = fresh();
  const seen = new Set();
  let prev = '';
  e.joinPool('ali', { poolId: 'wings-e1', cases: 6 });
  seen.add(e.pool('wings-e1').lastJoined.at);
  prev = e.pool('wings-e1').lastJoined.at;
  for (let i = 0; i < 10; i++) {
    const a = e.joinPool(`guest-fast-${i}`, { poolId: 'wings-e1', cases: 1 }).lastJoined.at;
    const b = e.poolStep('ali').lastJoined.at;
    for (const at of [a, b]) {
      assert.ok(at > prev, `${at} after ${prev}`);
      assertRecent(at);
      seen.add(at);
      prev = at;
    }
  }
  assert.equal(seen.size, 21);
});

test('API: /api-looking paths outside /api/ still get the app; /api and /api/x stay JSON 404s', async () => {
  const dist = mkdtempSync(path.join(tmpdir(), 'mise-dist-'));
  try {
    const html = '<!doctype html><title>Mise</title><div id="root"></div>';
    writeFileSync(path.join(dist, 'index.html'), html);
    await withServer({ webDist: dist }, async (base) => {
      let r = await call(base, 'GET', '/apiary');
      assert.equal(r.status, 200);
      assert.equal(r.text, html);
      for (const p of ['/api', '/api/', '/api/nope']) {
        r = await call(base, 'GET', p);
        assert.equal(r.status, 404, p);
        assert.deepEqual(JSON.parse(r.text), { error: 'No such route' }, p);
      }
    });
  } finally {
    rmSync(dist, { recursive: true, force: true });
  }
});

test('API: web/dist inside a dot folder is still served (sendFile uses root)', async () => {
  const outer = mkdtempSync(path.join(tmpdir(), 'mise-dot-'));
  const dist = path.join(outer, '.hidden', 'dist');
  try {
    mkdirSync(dist, { recursive: true });
    const html = '<!doctype html><title>Mise</title><div id="root"></div>';
    writeFileSync(path.join(dist, 'index.html'), html);
    await withServer({ webDist: dist }, async (base) => {
      for (const p of ['/', '/?join=wings-e1', '/join']) {
        const r = await call(base, 'GET', p);
        assert.equal(r.status, 200, p);
        assert.equal(r.text, html, p);
      }
    });
  } finally {
    rmSync(outer, { recursive: true, force: true });
  }
});
