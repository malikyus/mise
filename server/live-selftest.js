// Self-test for server/live.js.
//   node server/live-selftest.js            run the live checks for today (London) and print JSON + time
//   node server/live-selftest.js --parsers  run offline parser tests on hand-written excerpts
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { runLiveChecks, weatherForDate, parsePackPrice, pickPrice, parseFixture, findTimes, weatherFromHourly, PRODUCTS } from './live.js';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch {}

const WINGS = PRODUCTS.wings;
const OIL = PRODUCTS.oil;

const tests = [];
const t = (name, fn) => tests.push({ name, fn });

// ---- prices
t('wings price next to pack, ignores per-kg price', () => {
  assert.equal(parsePackPrice('Chicken Wings 10kg\nFrozen, Halal\n£31.49\n£3.15/kg', WINGS), 31.49);
});
t('wings: skips "orders over £50"', () => {
  assert.equal(parsePackPrice('Free delivery on orders over £50. Chicken Wings (10kg) - £29.99', WINGS), 29.99);
});
t('wings: picks the 10kg price, not the 5kg one', () => {
  assert.equal(parsePackPrice('Chicken Wings 5kg £16.99 | Chicken Wings 10kg £31.49', WINGS), 31.49);
});
t('wings: 2 x 5kg counts as a 10kg case', () => {
  assert.equal(parsePackPrice('Halal Chicken Wings 2 x 5kg case £33.20 ex VAT', WINGS), 33.2);
});
t('wings: out of bounds is rejected', () => {
  assert.equal(parsePackPrice('Chicken wings 10kg £120.00', WINGS), null);
});
t('wings: login wall gives no price', () => {
  assert.equal(parsePackPrice('Chicken Wings 10kg. Log in to see prices.', WINGS), null);
});
t('wings: needs the product word nearby', () => {
  assert.equal(parsePackPrice('Chicken Thighs Boneless 10kg £34.99', WINGS), null);
});
t('oil price from a product line', () => {
  assert.equal(parsePackPrice('KTC Vegetable Oil 20L £32.99', OIL), 32.99);
});
t('oil: skips "Was" price', () => {
  assert.equal(parsePackPrice('Rapeseed oil 20 litre drum. Was £39.99 Now £34.50', OIL), 34.5);
});
t('oil: title carries pack, price lower down', () => {
  const title = 'Frying Oil 20 Litre | Booker';
  const body = 'Section Title: Product details\nContent:\nIdeal for deep frying. Our price £33.75 (ex VAT)';
  assert.equal(parsePackPrice(`${title}\n${body}`, OIL, title), 33.75);
});
t('pickPrice keeps only results on the supplier domain', () => {
  const results = [
    { url: 'https://www.example.com/wings', title: 'Wings', excerpts: ['Chicken Wings 10kg £20.00'] },
    { url: 'https://www.jjfoodservice.com/product/chicken-wings-10kg', title: 'Chicken Wings 10kg', excerpts: ['Price £31.49'] },
  ];
  assert.deepEqual(pickPrice(results, WINGS, 'jjfoodservice.com'), { price: 31.49, url: 'https://www.jjfoodservice.com/product/chicken-wings-10kg' });
});

// ---- times
t('findTimes reads 24h, dotted and 12h times', () => {
  const got = findTimes('KO 17:30, then 5.30pm, then 8pm, then 19.45. Price £19.45 and 28.11.2026').map((x) => x.minutes);
  assert.deepEqual(got, [17 * 60 + 30, 17 * 60 + 30, 20 * 60, 19 * 60 + 45]);
});
t('findTimes does not read "17:30 Liverpool" or "20:00 Amazon" as other things', () => {
  assert.deepEqual(findTimes('17:30 Liverpool, 20:00 Amazon Prime').map((x) => x.minutes), [1050, 1200]);
});

// ---- fixture
const D = '2026-11-28';
t('fixture: listing with date headings, match-time-channel lines', () => {
  const r = [{
    url: 'https://example.org/football-on-tv',
    title: 'Premier League on TV this week',
    excerpts: ['Friday 27 November 2026\nWolves v Fulham\n20:00\nSky Sports\n\nSaturday 28 November 2026\nEverton v Brentford\n15:00\nArsenal v Tottenham Hotspur\n17:30\nSky Sports Main Event\n\nSunday 29 November 2026\nChelsea v Liverpool\n16:30 Sky Sports'],
  }];
  assert.deepEqual(parseFixture(r, D), { found: true, headline: 'Arsenal v Spurs tonight, 5:30pm', kickoff: '17:30', source: 'https://example.org/football-on-tv' });
});
t('fixture: one-line style with vs and 8pm', () => {
  const r = [{ url: 'https://x.test/a', title: 'TV picks', excerpts: ['Sat 28th Nov: Man City vs Newcastle United (8pm, TNT Sports)'] }];
  assert.deepEqual(parseFixture(r, D), { found: true, headline: 'Man City v Newcastle tonight, 8pm', kickoff: '20:00', source: 'https://x.test/a' });
});
t('fixture: time-first layout', () => {
  const r = [{ url: 'https://x.test/b', title: 'Live football on TV', excerpts: ['Saturday 28 November\n12:30\nLeeds v Burnley\nTNT Sports\n17:30\nAston Villa v Man Utd\nSky Sports Premier League'] }];
  assert.equal(parseFixture(r, D)?.headline, 'Aston Villa v Man Utd tonight, 5:30pm');
});
t('fixture: BBC style "Team 17:30 Team"', () => {
  const r = [{ url: 'https://x.test/c', title: 'Premier League fixtures', excerpts: ['Saturday 28th November\nArsenal 17:30 Tottenham Hotspur\nSky Sports'] }];
  assert.equal(parseFixture(r, D)?.kickoff, '17:30');
});
t('fixture: England men', () => {
  const r = [{ url: 'https://x.test/d', title: 'England news', excerpts: ['England v Wales, Saturday 28 November, kick-off 7.45pm, live on ITV1.'] }];
  assert.deepEqual(parseFixture(r, D), { found: true, headline: 'England v Wales tonight, 7:45pm', kickoff: '19:45', source: 'https://x.test/d' });
});
t('fixture: other day only, or daytime only, gives null', () => {
  const r = [{ url: 'https://x.test/e', title: 'Fixtures', excerpts: ['Friday 27 November\nWolves v Fulham 20:00 Sky Sports\nSaturday 28 November\nEverton v Brentford 15:00'] }];
  assert.equal(parseFixture(r, D), null);
});
t('fixture: women\'s match is ignored', () => {
  const r = [{ url: 'https://x.test/f', title: 'TV', excerpts: ['Saturday 28 November\nArsenal v Chelsea (WSL) 18:45 Sky Sports'] }];
  assert.equal(parseFixture(r, D), null);
});
t('fixture: clear "no match" gives found=false', () => {
  const r = [{ url: 'https://x.test/g', title: 'Football on TV', excerpts: ['There is no Premier League football on TV tonight, 28 November, due to the international break.'] }];
  assert.deepEqual(parseFixture(r, D), { found: false, headline: 'No big match tonight', kickoff: null, source: 'https://x.test/g' });
});
t('fixture: "tonight" page published on the date', () => {
  const r = [{ url: 'https://x.test/h', title: 'What to watch', publish_date: D, excerpts: ['Tonight: Liverpool v Everton, 8pm on Sky Sports Main Event.'] }];
  assert.equal(parseFixture(r, D)?.headline, 'Liverpool v Everton tonight, 8pm');
});
t('fixture: "tonight" page from another day is ignored', () => {
  const r = [{ url: 'https://x.test/i', title: 'What to watch', publish_date: '2026-11-27', excerpts: ['Tonight: Liverpool v Everton, 8pm on Sky Sports Main Event.'] }];
  assert.equal(parseFixture(r, D), null);
});
t('fixture: no results gives null', () => {
  assert.equal(parseFixture([], D), null);
  assert.equal(parseFixture(undefined, D), null);
});

t('fixture: "Arsenal v Tottenham, 17:30, TNT Sports" under a date heading', () => {
  const r = [{ url: 'https://x.test/j', title: 'Football on TV', excerpts: ['Saturday 28 November\nArsenal v Tottenham, 17:30, TNT Sports'] }];
  assert.equal(parseFixture(r, D)?.headline, 'Arsenal v Spurs tonight, 5:30pm');
});
t('fixture: "Kick-off 8pm on Sky Sports Main Event" on the next line', () => {
  const r = [{ url: 'https://x.test/k', title: 'Big match', excerpts: ['Arsenal v Tottenham Hotspur - Saturday, November 28\nKick-off 8pm on Sky Sports Main Event'] }];
  assert.equal(parseFixture(r, D)?.kickoff, '20:00');
});
t('fixture: "no Premier League games today" on a page published that day gives found=false', () => {
  const r = [{ url: 'https://x.test/l', title: 'Football on TV today', publish_date: D, excerpts: ['There are no Premier League games today.'] }];
  assert.equal(parseFixture(r, D)?.found, false);
});
t('fixture: last year\'s page (wrong weekday, wrong year, old publish date) is ignored', () => {
  const line = 'Arsenal v Tottenham, 17:30, TNT Sports';
  assert.equal(parseFixture([{ url: 'u', title: 'TV', excerpts: [`Friday 28 November\n${line}`] }], D), null);
  assert.equal(parseFixture([{ url: 'u', title: 'TV', excerpts: [`28 November 2025\n${line}`] }], D), null);
  assert.equal(parseFixture([{ url: 'u', title: 'TV', excerpts: [`28/11/2025\n${line}`] }], D), null);
  assert.equal(parseFixture([{ url: 'u', title: 'TV', publish_date: '2025-11-20', excerpts: [`Saturday 28 November\n${line}`] }], D), null);
});
t('fixture: rugby with football team names is ignored', () => {
  assert.equal(parseFixture([{ url: 'u', title: 'Autumn Nations Series on TV', excerpts: ['Saturday 28 November\nEngland v Argentina, kick-off 5.40pm, TNT Sports'] }], D), null);
  assert.equal(parseFixture([{ url: 'u', title: 'Sport on TV', excerpts: ['Saturday 28 November\nNewcastle v Leicester Tigers, 7.45pm, TNT Sports'] }], D), null);
});
t('fixture: the word "may" is not read as a date', () => {
  const r = [{ url: 'u', title: 'Football on TV', excerpts: ['Saturday 28 November\nThe top 4 may change.\nArsenal v Tottenham, 17:30, TNT Sports'] }];
  assert.equal(parseFixture(r, D)?.kickoff, '17:30');
});
t('fixture: a match on the next day is not tonight', () => {
  const r = [{ url: 'u', title: 'Football on TV', excerpts: ['Saturday 28 November\nEverton v Brentford 15:00 Sky Sports\nSunday 29 November\nChelsea v Liverpool 17:30 Sky Sports'] }];
  assert.equal(parseFixture(r, D), null);
});

// ---- request shapes against a stubbed fetch (nothing leaves the machine)
t('runLiveChecks sends documented /v1 requests with a timeout and never leaks the key', async () => {
  const fakeKey = 'selftest-not-a-real-key';
  const realFetch = globalThis.fetch;
  const hadKey = Object.hasOwn(process.env, 'PARALLEL_API_KEY');
  const oldKey = process.env.PARALLEL_API_KEY;
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push({ url: String(url), opts });
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
    if (String(url).startsWith('https://api.open-meteo.com/')) {
      return json({ hourly: { time: Array.from({ length: 24 }, (_, h) => `${D}T${String(h).padStart(2, '0')}:00`), precipitation_probability: Array.from({ length: 24 }, (_, h) => (h >= 18 ? 70 : 10)) } });
    }
    const body = JSON.parse(opts.body);
    if (String(url).endsWith('/v1/search') && body.search_queries.some((q) => /on tv/i.test(q))) {
      return json({ search_id: 's', session_id: 's', results: [{ url: 'https://x.test/tv', title: 'Football on TV', publish_date: null, excerpts: ['Saturday 28 November\nArsenal v Tottenham, 17:30, TNT Sports'] }] });
    }
    if (String(url).endsWith('/v1/search')) {
      const domain = body.advanced_settings.source_policy.include_domains[0];
      if (domain === 'jjfoodservice.com' && /wings/.test(body.objective)) {
        return json({ search_id: 's', session_id: 's', results: [{ url: 'https://www.jjfoodservice.com/product/chicken-wings-10kg', title: 'Chicken Wings 10kg', excerpts: ['Chicken Wings 10kg £30.99'] }] });
      }
      return json({ type: 'error', error: { ref_id: 'r', message: `bad request ${fakeKey}` } }, 422);
    }
    return json({ extract_id: 'e', session_id: 's', results: [], errors: [] });
  };
  process.env.PARALLEL_API_KEY = fakeKey;
  try {
    const out = await runLiveChecks({ seed: null, date: D });
    for (const c of calls) assert.ok(c.opts.signal instanceof AbortSignal, `no timeout signal on ${c.url}`);
    const par = calls.filter((c) => c.url.startsWith('https://api.parallel.ai/'));
    assert.ok(par.length >= 7, 'expected 6 price searches and 1 fixture search');
    for (const c of par) {
      assert.equal(c.opts.method, 'POST');
      assert.equal(c.opts.headers['x-api-key'], fakeKey);
      const b = JSON.parse(c.opts.body);
      if (c.url === 'https://api.parallel.ai/v1/search') {
        assert.equal(b.mode, 'fast');
        assert.ok(typeof b.objective === 'string' && b.objective.length > 0);
        assert.ok(Array.isArray(b.search_queries) && b.search_queries.length >= 1);
        for (const k of ['max_results', 'source_policy', 'fetch_policy', 'location']) assert.ok(!(k in b), `${k} must sit inside advanced_settings`);
      } else {
        assert.equal(c.url, 'https://api.parallel.ai/v1/extract');
      }
    }
    assert.deepEqual(out.prices.wings, [{ supplier: 'JJ Foodservice', price: 30.99, url: 'https://www.jjfoodservice.com/product/chicken-wings-10kg' }]);
    assert.equal(out.fixture?.headline, 'Arsenal v Spurs tonight, 5:30pm');
    assert.equal(out.weather?.headline, 'Rain from 6pm');
    assert.equal(out.usedParallel, true);
    assert.ok(!JSON.stringify(out).includes(fakeKey), 'key leaked into the result or log');
  } finally {
    globalThis.fetch = realFetch;
    if (hadKey) process.env.PARALLEL_API_KEY = oldKey; else delete process.env.PARALLEL_API_KEY;
  }
});

// ---- weather
const hourly = (probs) => ({
  hourly: {
    time: Array.from({ length: 24 }, (_, h) => `${D}T${String(h).padStart(2, '0')}:00`),
    precipitation_probability: probs,
  },
});
t('weather: rain from first evening hour >= 50', () => {
  const p = Array(24).fill(10); p[18] = 49; p[19] = 55; p[21] = 80;
  assert.deepEqual(weatherFromHourly(hourly(p), D), { rainProb: 80, rainFromHour: 19, headline: 'Rain from 7pm', source: 'https://open-meteo.com/' });
});
t('weather: dry evening', () => {
  const p = Array(24).fill(20); p[12] = 90;
  assert.deepEqual(weatherFromHourly(hourly(p), D), { rainProb: 20, rainFromHour: null, headline: 'Dry evening', source: 'https://open-meteo.com/' });
});
t('weather: bad payload gives null', () => {
  assert.equal(weatherFromHourly({ error: true }, D), null);
});

async function runParserTests() {
  let failed = 0;
  for (const { name, fn } of tests) {
    try { await fn(); console.log(`ok   ${name}`); } catch (err) { failed++; console.log(`FAIL ${name}\n     ${err.message.split('\n').join('\n     ')}`); }
  }
  console.log(`\n${tests.length - failed}/${tests.length} passed`);
  process.exitCode = failed ? 1 : 0;
}

async function runLive() {
  const seed = JSON.parse(await readFile(new URL('../data/seed.json', import.meta.url), 'utf8'));
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  console.log(`Parallel key present: ${process.env.PARALLEL_API_KEY ? 'yes' : 'no'}`);
  const t0 = performance.now();
  const result = await runLiveChecks({ seed, date });
  const ms = Math.round(performance.now() - t0);
  console.log(JSON.stringify(result, null, 2));
  console.log(`runLiveChecks for ${date} took ${ms} ms`);
  if (process.argv.includes('--weather')) {
    const later = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    console.log(`weatherForDate(${later}):`, JSON.stringify(await weatherForDate(later)));
  }
}

if (process.argv.includes('--parsers')) await runParserTests();
else await runLive();
