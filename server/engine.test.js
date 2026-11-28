import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createEngine,
  learnEffect,
  suggestQty,
  poolPrice,
  footballShort,
  londonTimeToIso,
  londonDate,
  round2,
  HttpError,
} from './engine.js';

const fixedNow = () => new Date('2026-11-28T10:00:00Z');
const fresh = () => createEngine({ now: fixedNow });
const line = (order, itemId) => order.lines.find((l) => l.itemId === itemId);

test('boot state reproduces seed.dailyOrder exactly', () => {
  const e = fresh();
  assert.deepEqual(e.today('ali'), e.seed.dailyOrder);
  const o = e.today('ali');
  assert.equal(o.total, 252.12);
  assert.equal(o.savingTotal, 30.96);
  assert.deepEqual(
    o.lines.map((l) => [l.itemId, l.suggestedQty, l.supplier, l.price, l.saving]),
    [
      ['wings', 6, 'JJ Foodservice', 17.99, 21],
      ['oil', 1, 'Booker', 30.99, 0],
      ['chips', 4, 'JJ Foodservice', 15.49, 5.24],
      ['buns', 2, 'JJ Foodservice', 7.99, 1],
      ['boxes', 3, 'Booker', 11.75, 3.72],
    ],
  );
});

test('date is London today and cutoff is 20:00 London as ISO', () => {
  const e = createEngine();
  const o = e.today('ali');
  assert.equal(o.date, londonDate(new Date()));
  assert.equal(o.pool.cutoff, londonTimeToIso(o.date, '20:00'));
  assert.equal(londonTimeToIso('2026-11-28', '15:00'), '2026-11-28T15:00:00Z');
  assert.equal(londonTimeToIso('2026-07-01', '15:00'), '2026-07-01T14:00:00Z');
  assert.equal(londonDate(new Date('2026-07-01T23:30:00Z')), '2026-07-02');
});

test('signals: football first, weather second, default percents', () => {
  const o = fresh().today('ali');
  assert.deepEqual(
    o.signals.map((s) => [s.type, s.effectPct]),
    [
      ['football', 30],
      ['weather', 10],
    ],
  );
});

test('maths helpers: float noise and rounding', () => {
  assert.equal(suggestQty(4.2 * 1.15, 0, 0), 5); // 4.83
  assert.equal(suggestQty(1, 0.1 + 0.2, 0.3), 1); // 1.0000000000000002 must not become 2
  assert.equal(suggestQty(1, 0, 5), 0); // never negative
  assert.equal(round2(1.005), 1.01);
  assert.equal(footballShort('Big match on TV tonight, 8pm'), 'Match tonight');
  assert.equal(footballShort('Arsenal v Spurs on TV tonight, 8pm'), 'Arsenal v Spurs tonight');
  assert.equal(footballShort('Premier League: Arsenal vs Chelsea (Sky, 8pm)'), 'Arsenal vs Chelsea tonight');
});

test('learning: brief example base 4.6, stock 0, effect 0.30, owner picks 5', () => {
  assert.equal(suggestQty(4.6, 0.3, 0), 6);
  const { implied, newEffect } = learnEffect({ base: 4.6, stock: 0, finalQty: 5, oldEffect: 0.3 });
  assert.ok(Math.abs(implied - 0.087) < 0.001, `implied ${implied}`);
  assert.ok(Math.abs(newEffect - 0.19) < 0.005, `newEffect ${newEffect}`);
});

test('edit: wings to 5 learns football effect, today stays on the day snapshot', () => {
  const e = fresh();
  const o = e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'quiet' });
  const w = line(o, 'wings');
  assert.equal(w.finalQty, 5);
  assert.equal(w.suggestedQty, 6);
  assert.equal(w.saving, 17.5);
  assert.equal(o.total, round2(252.12 - 17.99));
  // implied total (5+1)/4.83 - 1, minus rain 0.10, then halfway from 0.30
  const expected = (0.3 + ((5 + 1) / 4.83 - 1 - 0.1)) / 2;
  assert.ok(Math.abs(e.effects('ali').football.wings - expected) < 1e-6);
  assert.equal(e.effects('ali').rain.wings, 0.1);
  // a second edit the same day re-learns from the day's starting effect
  e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'quiet' });
  assert.ok(Math.abs(e.effects('ali').football.wings - expected) < 1e-6);
});

test('edit: rain-only item updates rain; "other" does not learn', () => {
  const e = fresh();
  e.edit('ali', { itemId: 'chips', finalQty: 3, reason: 'leftovers' });
  const expected = (0.1 + ((3 + 1) / 4.025 - 1)) / 2;
  assert.ok(Math.abs(e.effects('ali').rain.chips - expected) < 1e-6);
  e.edit('ali', { itemId: 'buns', finalQty: 5, reason: 'other' });
  assert.equal(e.effects('ali').rain.buns, 0.1);
  assert.equal(line(e.today('ali'), 'buns').finalQty, 5);
});

test('edit: no learning when no signal is active on the item', async () => {
  const e = fresh();
  await e.refresh('ali', {
    runLiveChecks: async () => ({
      prices: {},
      fixture: { found: false, headline: '', kickoff: null, source: null },
      weather: { rainProb: 10, rainFromHour: null, headline: 'Dry', source: 'https://open-meteo.com/' },
      usedParallel: true,
      log: [],
    }),
  });
  e.edit('ali', { itemId: 'oil', finalQty: 4, reason: 'promo' });
  assert.deepEqual(e.effects('ali'), e.seed.defaultEffects);
  assert.equal(line(e.today('ali'), 'oil').reason, 'Normal day');
});

test('edit: validation errors', () => {
  const e = fresh();
  assert.throws(() => e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'bored' }), (err) => err instanceof HttpError && err.status === 400);
  assert.throws(() => e.edit('ali', { itemId: 'wings', finalQty: -1, reason: 'quiet' }), (err) => err.status === 400);
  assert.throws(() => e.edit('ali', { itemId: 'wings', finalQty: 2.5, reason: 'quiet' }), (err) => err.status === 400);
  assert.throws(() => e.edit('ali', { itemId: 'kebab', finalQty: 1, reason: 'quiet' }), (err) => err.status === 404);
  assert.throws(() => e.today('bob'), (err) => err.status === 404);
});

test('stock: confirm recomputes suggestion; finalQty follows unless edited', () => {
  const e = fresh();
  let o = e.setStock('ali', { itemId: 'wings', cases: 3 });
  let w = line(o, 'wings');
  assert.equal(w.stockEstimate, 3);
  assert.equal(w.stockConfirmed, true);
  assert.equal(w.suggestedQty, 4); // ceil(6.762 - 3)
  assert.equal(w.finalQty, 4);
  assert.equal(line(o, 'oil').stockConfirmed, false);

  e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'other' });
  o = e.setStock('ali', { itemId: 'wings', cases: 0 });
  w = line(o, 'wings');
  assert.equal(w.suggestedQty, 7);
  assert.equal(w.finalQty, 5);

  assert.throws(() => e.setStock('ali', { itemId: 'wings', cases: -2 }), (err) => err.status === 400);
  assert.throws(() => e.setStock('ali', { itemId: 'wings' }), (err) => err.status === 400);
});

test('pool: 31 + join 6 = 37 at 15.49, one pool-step of 3 -> 40 at 12.99', () => {
  const e = fresh();
  assert.equal(poolPrice(e.seed.pool.tiers, 10), 15.49);
  let p = e.joinPool('ali', { poolId: 'wings-e1' });
  assert.equal(p.casesIn, 37);
  assert.equal(p.shopsIn, 10);
  assert.equal(p.currentPrice, 15.49);
  assert.equal(p.joined, true);
  assert.deepEqual(Object.keys(p), ['id', 'itemId', 'itemName', 'shopsIn', 'casesIn', 'tiers', 'currentPrice', 'cutoff', 'joined', 'lastJoined']);

  let w = line(e.today('ali'), 'wings');
  assert.equal(w.supplier, 'Wings group buy');
  assert.equal(w.price, 15.49);
  assert.equal(w.saving, round2((21.49 - 15.49) * 6));

  // idempotent
  p = e.joinPool('ali', { poolId: 'wings-e1', cases: 6 });
  assert.equal(p.casesIn, 37);
  assert.equal(p.shopsIn, 10);

  p = e.poolStep('ali');
  assert.equal(p.casesIn, 40);
  assert.equal(p.shopsIn, 11);
  assert.equal(p.currentPrice, 12.99);
  assert.deepEqual(e.pool('wings-e1', 'ali'), p);

  const o = e.today('ali');
  w = line(o, 'wings');
  assert.equal(w.price, 12.99);
  assert.equal(w.saving, round2((21.49 - 12.99) * 6));
  assert.equal(o.pool.currentPrice, 12.99);
});

test('pool: explicit cases, bad ids, and fake shops running out', () => {
  const e = fresh();
  assert.throws(() => e.joinPool('ali', { poolId: 'nope' }), (err) => err.status === 404);
  assert.throws(() => e.pool('nope', 'ali'), (err) => err.status === 404);
  assert.throws(() => e.joinPool('ali', { poolId: 'wings-e1', cases: 0 }), (err) => err.status === 400);
  const p = e.joinPool('ali', { poolId: 'wings-e1', cases: 9 });
  assert.equal(p.casesIn, 40);
  assert.equal(p.currentPrice, 12.99);

  const total = e.seed.fakeShops.reduce((sum, s) => sum + s.cases, 0);
  let last;
  for (let i = 0; i < e.seed.fakeShops.length; i++) last = e.poolStep('ali');
  assert.equal(last.shopsIn, 10 + e.seed.fakeShops.length);
  assert.equal(last.casesIn, 40 + total);
  assert.deepEqual(e.poolStep('ali'), last);
});

test('send: one block per supplier, only lines over zero, group buy line once joined', () => {
  const e = fresh();
  let { whatsapp } = e.sendDraft('ali');
  assert.ok(
    whatsapp.startsWith(
      "Hi JJ Foodservice, it's Ali's Chicken (E1). For today please:\n- 6 x 10kg case chicken wings\n- 4 x 4x2.5kg case chips\n- 2 x pack of 48 burger buns\nThanks",
    ),
    whatsapp,
  );
  assert.ok(whatsapp.includes("Hi Booker, it's Ali's Chicken (E1). For today please:\n- 1 x 20L drum frying oil\n- 3 x pack of 200 chicken boxes"));

  e.edit('ali', { itemId: 'buns', finalQty: 0, reason: 'leftovers' });
  e.joinPool('ali', { poolId: 'wings-e1' });
  ({ whatsapp } = e.sendDraft('ali'));
  assert.ok(!whatsapp.includes('burger buns'));
  assert.ok(!whatsapp.includes('- 6 x 10kg case chicken wings'));
  assert.ok(!whatsapp.includes('Hi Wings group buy'));
  assert.ok(whatsapp.includes('Chicken wings come through the group buy this time: 6 x 10kg case at £15.49 each.'));
});

test('next-day: learned effect applies and adjustedNote is set', async () => {
  const e = fresh();
  e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'quiet' });
  e.setStock('ali', { itemId: 'chips', cases: 5 });
  e.joinPool('ali', { poolId: 'wings-e1' });
  const o = await e.nextDay('ali', { weatherForDate: async () => null });

  assert.equal(o.date, '2026-12-02');
  assert.deepEqual(o.signals, [
    { type: 'football', headline: 'Aston Villa v Everton tonight, 8:15pm', effectPct: 30, source: null },
    { type: 'weather', headline: 'Dry evening', effectPct: 0, source: null },
  ]);
  const w = line(o, 'wings');
  assert.equal(w.adjustedNote, 'Adjusted: on match nights your shop sells about 22% more chicken wings, not 30%.');
  assert.equal(w.finalQty, w.suggestedQty);
  assert.equal(w.suggestedQty, 5); // 4.83 * 1.2211 - 1 = 4.9
  assert.equal(w.supplier, 'JJ Foodservice');
  assert.equal(w.reason, 'Aston Villa v Everton tonight');
  assert.equal(line(o, 'boxes').adjustedNote, null);
  assert.equal(line(o, 'oil').reason, 'Normal day');
  assert.equal(line(o, 'chips').stockEstimate, 1);
  assert.equal(line(o, 'chips').stockConfirmed, false);
  assert.equal(o.pool.joined, false);
  assert.equal(o.pool.casesIn, 31);
  assert.equal(o.pool.cutoff, '2026-12-02T20:00:00Z');

  assert.equal((await e.nextDay('ali')).date, '2026-12-05');
  assert.equal((await e.nextDay('ali')).date, '2026-12-09');
  assert.equal((await e.nextDay('ali')).date, '2026-12-09');
});

test('next-day: rain from weatherForDate, rain adjustedNote wording', async () => {
  const e = fresh();
  e.edit('ali', { itemId: 'chips', finalQty: 3, reason: 'quiet' });
  const o = await e.nextDay('ali', {
    weatherForDate: async (date) => {
      assert.equal(date, '2026-12-02');
      return { rainProb: 80, rainFromHour: 19, headline: 'Rain from 7pm', source: 'https://open-meteo.com/' };
    },
  });
  assert.equal(o.signals[1].headline, 'Rain from 7pm');
  assert.equal(o.signals[1].effectPct, 10);
  const c = line(o, 'chips');
  assert.equal(c.reason, 'Rain from 7pm');
  assert.match(c.adjustedNote, /^Adjusted: on rainy nights your shop sells about -?\d+% (more|less) chips, not 10%\.$/);
  assert.equal(line(o, 'wings').reason, 'Aston Villa v Everton tonight, rain from 7pm');
});

test('refresh: live results replace cached values; failures keep them', async () => {
  const e = fresh();
  const seedOrder = e.seed.dailyOrder;

  let o = await e.refresh('ali', {});
  assert.deepEqual(o, seedOrder);

  o = await e.refresh('ali', { runLiveChecks: async () => { throw new Error('down'); } });
  assert.deepEqual(o, seedOrder);

  o = await e.refresh('ali', {
    runLiveChecks: async ({ seed, date }) => {
      assert.equal(date, '2026-11-28');
      assert.ok(seed.items.length === 5);
      return {
        prices: {
          wings: [{ supplier: 'Booker', price: 16.49, url: 'https://www.booker.co.uk/wings' }],
          oil: [{ supplier: 'Brakes', price: 3.5, url: 'https://www.brake.co.uk/' }], // per-litre slip, ignored
        },
        fixture: { found: true, headline: 'Arsenal v Spurs on TV tonight, 8pm', kickoff: '20:00', source: 'https://example.com/fixtures' },
        weather: null,
        usedParallel: true,
        log: ['test'],
      };
    },
  });
  assert.equal(o.live, true);
  const w = line(o, 'wings');
  assert.equal(w.supplier, 'Booker');
  assert.equal(w.price, 16.49);
  // Booker is the usual supplier, so its live price is also the usual price: no saving.
  assert.equal(w.usualPrice, 16.49);
  assert.equal(w.saving, 0);
  assert.equal(w.reason, 'Arsenal v Spurs tonight, rain from 5pm');
  assert.equal(line(o, 'oil').price, 30.99);
  assert.deepEqual(o.signals[0], { type: 'football', headline: 'Arsenal v Spurs on TV tonight, 8pm', effectPct: 30, source: 'https://example.com/fixtures' });
  assert.deepEqual(o.signals[1], seedOrder.signals[1]);

  o = await e.refresh('ali', {
    runLiveChecks: async () => ({
      prices: {},
      fixture: { found: false, headline: 'No match', kickoff: null, source: null },
      weather: { rainProb: 20, rainFromHour: null, headline: 'Dry', source: 'https://open-meteo.com/' },
      usedParallel: false,
      log: [],
    }),
  });
  assert.equal(o.live, false);
  assert.deepEqual(o.signals, [
    { type: 'football', headline: 'No big match tonight', effectPct: 0, source: null },
    { type: 'weather', headline: 'Dry evening', effectPct: 0, source: 'https://open-meteo.com/' },
  ]);
  assert.ok(o.lines.every((l) => l.reason === 'Normal day'));
  assert.equal(line(o, 'wings').suggestedQty, 4); // ceil(4.83 - 1)
});

test('reset: everything back to boot, learned effects included', async () => {
  const e = fresh();
  e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'quiet' });
  e.joinPool('ali', { poolId: 'wings-e1' });
  e.poolStep('ali');
  await e.nextDay('ali');
  e.reset();
  assert.deepEqual(e.today('ali'), e.seed.dailyOrder);
  assert.deepEqual(e.effects('ali'), e.seed.defaultEffects);
});

test('edit: keeping the suggested number does not learn; a later edit replaces an earlier one', () => {
  const e = fresh();
  e.edit('ali', { itemId: 'wings', finalQty: 6, reason: 'quiet' }); // 6 is the suggestion
  assert.deepEqual(e.effects('ali'), e.seed.defaultEffects);
  assert.equal(line(e.today('ali'), 'wings').finalQty, 6);

  e.edit('ali', { itemId: 'wings', finalQty: 5, reason: 'quiet' });
  assert.ok(e.effects('ali').football.wings < 0.3);
  e.edit('ali', { itemId: 'wings', finalQty: 6, reason: 'quiet' }); // back to the suggestion: undo
  assert.deepEqual(e.effects('ali'), e.seed.defaultEffects);

  e.edit('ali', { itemId: 'wings', finalQty: 4, reason: 'leftovers' });
  assert.ok(e.effects('ali').football.wings < 0.3);
  e.edit('ali', { itemId: 'wings', finalQty: 4, reason: 'other' }); // "other" never teaches
  assert.deepEqual(e.effects('ali'), e.seed.defaultEffects);
});

test('edit and stock: a missing itemId is a 400', () => {
  const e = fresh();
  assert.throws(() => e.edit('ali', { finalQty: 5, reason: 'quiet' }), (err) => err.status === 400);
  assert.throws(() => e.setStock('ali', { cases: 2 }), (err) => err.status === 400);
  assert.throws(() => e.setStock('ali', { itemId: '', cases: 2 }), (err) => err.status === 400);
});

test('next-day: adjustedNote wording when the shop sells less or no extra', async () => {
  let e = fresh();
  e.edit('ali', { itemId: 'wings', finalQty: 0, reason: 'quiet' });
  let o = await e.nextDay('ali');
  assert.equal(line(o, 'wings').adjustedNote, 'Adjusted: on match nights your shop sells about 30% less chicken wings, not 30% more.');

  e = fresh();
  e.setStock('ali', { itemId: 'wings', cases: 0.864 }); // (3 + 0.864) / 4.83 - 1.1 = -0.3, so the new effect is 0
  e.edit('ali', { itemId: 'wings', finalQty: 3, reason: 'quiet' });
  o = await e.nextDay('ali');
  assert.equal(line(o, 'wings').adjustedNote, 'Adjusted: on match nights your shop sells no extra chicken wings, not 30% more.');
});

test('refresh: live stays false when every Parallel price is rejected and no fixture came back', async () => {
  const e = fresh();
  const o = await e.refresh('ali', {
    runLiveChecks: async () => ({
      prices: { wings: [{ supplier: 'Booker', price: 3.4, url: 'https://www.booker.co.uk/' }], oil: [{ supplier: 'Nobody', price: 30 }] },
      fixture: null,
      weather: null,
      usedParallel: true,
      log: [],
    }),
  });
  assert.equal(o.live, false);
  assert.deepEqual(o, e.seed.dailyOrder);
});
