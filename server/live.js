// Live checks for Mise: supplier prices and tonight's fixture via Parallel,
// and the evening weather via Open-Meteo. No npm dependencies (global fetch).
// Every network call has a 6 second timeout. Any failure leaves that part
// null (or omits the price) so the caller falls back to cached values.
// The Parallel key is read from process.env at call time and never logged.

const PARALLEL_BASE = 'https://api.parallel.ai';
const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const CALL_TIMEOUT_MS = 6000;
const BUDGET_MS = 7500; // whole refresh: search then an optional extract must fit in this
const MIN_EXTRACT_MS = 2500; // only start an extract if at least this much budget is left

const WHITECHAPEL = { lat: 51.5194, lon: -0.0612 };

const DEFAULT_SUPPLIERS = [
  { supplier: 'JJ Foodservice', url: 'https://www.jjfoodservice.com/' },
  { supplier: 'Booker', url: 'https://www.booker.co.uk/' },
  { supplier: 'Brakes', url: 'https://www.brake.co.uk/' },
];

// Products checked live. Bounds are per case / per drum in pounds.
export const PRODUCTS = {
  wings: {
    label: 'wings',
    product: 'chicken wings',
    pack: '10kg case',
    packShort: '10kg',
    min: 15,
    max: 60,
    packRe: /\b10\s?kg\b|\b10\s?kilo(?:gram)?s?\b|\b(?:2|two)\s?x\s?5\s?kg\b|\b(?:4|four)\s?x\s?2\.5\s?kg\b|\b5\s?x\s?2\s?kg\b|\b10\s?x\s?1\s?kg\b/i,
    keywordRe: /\bwings?\b/i,
  },
  oil: {
    label: 'oil',
    product: 'vegetable frying oil',
    pack: '20 litre drum',
    packShort: '20L',
    min: 15,
    max: 60,
    packRe: /\b20\s?(?:l|lt|ltr|ltrs|litres?|liters?)\b|\b(?:2|two)\s?x\s?10\s?(?:l|ltr|litres?)\b|\b(?:4|four)\s?x\s?5\s?(?:l|ltr|litres?)\b/i,
    keywordRe: /\boil\b/i,
  },
};

// ---------------------------------------------------------------- helpers

const round2 = (n) => Math.round(n * 100) / 100;

function londonToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

function isIsoDate(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./i, '').toLowerCase(); } catch { return null; }
}

function onDomain(url, domain) {
  const h = hostOf(url);
  return !!h && (h === domain || h.endsWith('.' + domain));
}

// 17 -> "5pm", 1050 minutes -> "5:30pm"
function time12(minutes) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? 'pm' : 'am';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12}${suffix}` : `${h12}:${String(m).padStart(2, '0')}${suffix}`;
}

function hhmm(minutes) {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

function errText(err) {
  if (!err) return 'failed';
  if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'timed out';
  const msg = String(err.message || '').slice(0, 80);
  return msg ? `failed (${msg})` : 'failed';
}

function lineStartAt(text, pos) {
  const i = text.lastIndexOf('\n', pos - 1);
  return i === -1 ? 0 : i + 1;
}

function lineEndAt(text, pos) {
  const i = text.indexOf('\n', pos);
  return i === -1 ? text.length : i;
}

function resultText(r) {
  const title = r && typeof r.title === 'string' ? r.title : '';
  const ex = r && Array.isArray(r.excerpts) ? r.excerpts.filter((e) => typeof e === 'string') : [];
  return { title, body: ex.join('\n\n') };
}

// ---------------------------------------------------------------- Parallel

async function parallelPost(path, body, key, budgetLeftMs, notes) {
  const ms = Math.max(500, Math.min(CALL_TIMEOUT_MS, budgetLeftMs));
  const res = await fetch(PARALLEL_BASE + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(ms),
  });
  let data = null;
  try { data = await res.json(); } catch { data = null; }
  if (!res.ok) {
    const raw = data && data.error && typeof data.error.message === 'string' ? data.error.message : '';
    const msg = raw ? `: ${raw.split(key).join('***').slice(0, 60)}` : '';
    throw new Error(`HTTP ${res.status}${msg}`);
  }
  if (data && Array.isArray(data.warnings)) {
    for (const w of data.warnings.slice(0, 2)) {
      if (w && typeof w.message === 'string') notes.push(`Parallel warning: ${w.message.slice(0, 100)}`);
    }
  }
  if (data && Array.isArray(data.errors)) {
    for (const e of data.errors.slice(0, 2)) {
      if (e && e.error_type) notes.push(`Parallel could not read a page (${String(e.error_type).slice(0, 40)})`);
    }
  }
  return data;
}

// ---------------------------------------------------------------- price parsing

const PRICE_RE = /(?:£|&pound;|\bGBP\s?)\s*(\d{1,4}(?:\.\d{1,2})?)(?!\d)/gi;
const OTHER_SIZE_RE = /\b\d+(?:\.\d+)?\s?(?:kg|kilos?|l|lt|ltr|ltrs|litres?|liters?)\b/i;
// A shop gets deliveries: skip collection prices and multi-case volume tiers ("Buy 10+: £13.99").
const PRICE_BEFORE_BAD = /(?:\b(?:over|above|min(?:imum)?|spend|spending|save|saving|savings|orders?|was|rrp|up to|collection|collect)\b[^£\d]{0,12}|\bbuy\s*\d+\s*\+?\s*:?\s*)$/i;
const PRICE_AFTER_BAD = /^\s*(?:off\b|\/\s?(?:kg|kilo|l|lt|ltr|litre|liter|g|100g|each|unit|ea)\b|per\s?(?:kg|kilo|kilogram|l|lt|ltr|litre|liter|100g|unit|each|bag|portion)\b|each\b|a\s?kg\b|min(?:imum)?\b)/i;

function findPrices(text) {
  const out = [];
  PRICE_RE.lastIndex = 0;
  let m;
  while ((m = PRICE_RE.exec(text))) {
    const value = Number(m[1]);
    const before = text.slice(Math.max(0, m.index - 30), m.index);
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 16);
    const bad = PRICE_BEFORE_BAD.test(before) || PRICE_AFTER_BAD.test(after);
    out.push({ value, start: m.index, end: m.index + m[0].length, bad });
  }
  return out;
}

function allMatches(re, text) {
  const g = new RegExp(re.source, re.flags.includes('g') ? re.flags : re.flags + 'g');
  const out = [];
  let m;
  while ((m = g.exec(text))) {
    out.push({ start: m.index, end: m.index + m[0].length, text: m[0] });
    if (m[0].length === 0) g.lastIndex++;
  }
  return out;
}

// Pull a GBP pack price out of text. spec: { packRe, keywordRe, min, max }.
// Picks the in-bounds price closest to a pack-size mention, with the product
// word nearby, and no other pack size sitting between them. Returns a number or null.
export function parsePackPrice(text, spec, title = '') {
  if (typeof text !== 'string' || !text) return null;
  const clean = text.replace(/\u00a0/g, ' ');
  const packs = allMatches(spec.packRe, clean);
  const prices = findPrices(clean).filter((p) => !p.bad && p.value >= spec.min && p.value <= spec.max);
  if (!prices.length) return null;
  const titleKw = spec.keywordRe.test(title);
  const titlePack = spec.packRe.test(title);

  let best = null;
  for (const p of prices) {
    for (const k of packs) {
      let gap;
      let penalty = 0;
      if (p.start >= k.end) gap = clean.slice(k.end, p.start);
      else if (p.end <= k.start) { gap = clean.slice(p.end, k.start); penalty = 30; }
      else continue;
      if (gap.length > 200) continue;
      if (OTHER_SIZE_RE.test(gap)) continue;
      const around = clean.slice(Math.max(0, k.start - 250), k.end + 100);
      if (!titleKw && !spec.keywordRe.test(around)) continue;
      const score = gap.length + penalty;
      if (!best || score < best.score) best = { value: p.value, score };
    }
  }
  if (best) return round2(best.value);

  // Product page whose title carries the pack and product: take the first
  // in-bounds price that is not preceded by a different pack size.
  if (titlePack && titleKw) {
    for (const p of prices) {
      const lead = clean.slice(Math.max(0, p.start - 200), p.start);
      const sizes = allMatches(OTHER_SIZE_RE, lead);
      const foreign = sizes.some((s) => !spec.packRe.test(lead.slice(Math.max(0, s.start - 6), s.end + 1)));
      if (!foreign) return round2(p.value);
    }
  }
  return null;
}

// From Parallel results, the first result on the supplier's domain with a price.
export function pickPrice(results, spec, domain) {
  if (!Array.isArray(results)) return null;
  for (const r of results) {
    if (!r || typeof r.url !== 'string') continue;
    if (domain && !onDomain(r.url, domain)) continue;
    const { title, body } = resultText(r);
    const price = parsePackPrice(`${title}\n${body}`, spec, title);
    if (price != null) return { price, url: r.url };
  }
  return null;
}

// Best page to Extract when excerpts had no price: on-domain, mentions the
// product, ideally the pack too, and is not a search or listing URL.
function bestProductUrl(results, spec, domain) {
  if (!Array.isArray(results)) return null;
  let best = null;
  for (const r of results) {
    if (!r || typeof r.url !== 'string' || !onDomain(r.url, domain)) continue;
    if (/[?&](?:q|query|search|text)=|\/search\b/i.test(r.url)) continue;
    const { title, body } = resultText(r);
    const all = `${title}\n${r.url.replace(/[-_/]/g, ' ')}\n${body}`;
    if (!spec.keywordRe.test(all)) continue;
    let score = 1;
    if (spec.packRe.test(title) || spec.packRe.test(r.url.replace(/[-_]/g, ' '))) score += 2;
    else if (spec.packRe.test(body)) score += 1;
    if (spec.keywordRe.test(title)) score += 1;
    if (!best || score > best.score) best = { url: r.url, score };
  }
  return best ? best.url : null;
}

// ---------------------------------------------------------------- fixture parsing

const TEAMS = [
  ['Arsenal', ['Arsenal']],
  ['Aston Villa', ['Aston Villa']],
  ['Bournemouth', ['AFC Bournemouth', 'Bournemouth']],
  ['Brentford', ['Brentford']],
  ['Brighton', ['Brighton & Hove Albion', 'Brighton and Hove Albion', 'Brighton']],
  ['Burnley', ['Burnley']],
  ['Chelsea', ['Chelsea']],
  ['Crystal Palace', ['Crystal Palace']],
  ['Everton', ['Everton']],
  ['Fulham', ['Fulham']],
  ['Leeds', ['Leeds United', 'Leeds Utd', 'Leeds']],
  ['Liverpool', ['Liverpool']],
  ['Man City', ['Manchester City', 'Man City', 'Man. City']],
  ['Man Utd', ['Manchester United', 'Manchester Utd', 'Man United', 'Man Utd', 'Man. Utd']],
  ['Newcastle', ['Newcastle United', 'Newcastle Utd', 'Newcastle']],
  ['Forest', ['Nottingham Forest', "Nott'm Forest", 'Nottm Forest', 'Forest']],
  ['Spurs', ['Tottenham Hotspur', 'Tottenham', 'Spurs']],
  ['Sunderland', ['Sunderland']],
  ['West Ham', ['West Ham United', 'West Ham Utd', 'West Ham']],
  ['Wolves', ['Wolverhampton Wanderers', 'Wolverhampton', 'Wolves']],
  ['Coventry', ['Coventry City', 'Coventry']],
  ['Ipswich', ['Ipswich Town', 'Ipswich']],
  ['Leicester', ['Leicester City', 'Leicester']],
  ['Middlesbrough', ['Middlesbrough']],
  ['Southampton', ['Southampton']],
  ['Sheffield Utd', ['Sheffield United', 'Sheffield Utd']],
  ['Norwich', ['Norwich City', 'Norwich']],
  ['Hull', ['Hull City']],
  ['Millwall', ['Millwall']],
  ['West Brom', ['West Bromwich Albion', 'West Brom']],
  ['Wrexham', ['Wrexham']],
  ['England', ['England']],
];

const ALIAS_TO_SHORT = new Map();
for (const [short, aliases] of TEAMS) for (const a of aliases) ALIAS_TO_SHORT.set(a.toLowerCase().replace(/\s+/g, ' '), short);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s+');
const TEAM_ALT = [...ALIAS_TO_SHORT.keys()]
  .sort((a, b) => b.length - a.length)
  .map(escapeRe)
  .join('|');
const SEP = '\\s+(?:v|vs\\.?|versus)\\s+';
const CLUB_MATCH_RE = new RegExp(`(?<![A-Za-z'])(${TEAM_ALT})${SEP}(${TEAM_ALT})(?![A-Za-z'])`, 'gi');
// BBC-style "Arsenal 17:30 Tottenham Hotspur" (time sits between the teams)
const CLUB_TIME_RE = new RegExp(`(?<![A-Za-z'])(${TEAM_ALT})\\s+([01]?\\d|2[0-3])[:.]([0-5]\\d)\\s+(${TEAM_ALT})(?![A-Za-z'])`, 'gi');
const NATION = '[A-Z][a-z]+(?:[ \\t]+[A-Z][a-z]+){0,2}';
const ENGLAND_HOME_RE = new RegExp(`\\bEngland${SEP}(${NATION})`, 'g');
const ENGLAND_AWAY_RE = new RegExp(`(${NATION})${SEP}England\\b`, 'g');
const NATION_NOISE = new Set(['live', 'watch', 'football', 'international', 'friendly', 'qualifier', 'nations', 'league', 'uefa', 'fifa', 'world', 'cup', 'mens', 'men', 'today', 'tonight', 'kick', 'off', 'tv', 'on', 'the', 'saturday', 'sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'sky', 'sports', 'itv', 'bbc', 'tnt', 'channel']);
const NOT_LIVE_MENS_RE = /\b(?:women|women's|wsl|lionesses|u-?\d{2}s?|under-?\d{2}s?|highlights|youth|academy|reserves)\b/i;
const BROADCASTER_RE = /\b(?:Sky\s?Sports|Sky\s?Showcase|TNT\s?Sports|Amazon\s?Prime|Prime\s?Video|BBC(?:\s?One|\s?Two|\s?iPlayer)?|ITV(?:1|4|X)?|Channel\s?4)\b/i;
const NO_MATCH_RE = /\bno\s+(?:live\s+|televised\s+)?(?:premier\s+league\s+|top-flight\s+|england\s+)?(?:football|games?|matches|fixtures|action)\b|\binternational\s+break\b|\bnothing\s+on\s+tv\b/i;
// Same team names turn up in rugby and cricket listings (England v Argentina,
// Newcastle v Leicester Tigers). A match near any of these words is not ours.
const OTHER_SPORT_RE = /\b(?:rugby|six\s+nations|autumn\s+nations|nations\s+series|gallagher|tigers|sharks|chiefs|harlequins|quins|red\s+bulls|falcons|cricket|ashes|t20|odi|test\s+match|netball|darts|snooker|nfl|nba|boxing|ufc|tennis|golf)\b/i;
const FOOTBALL_RE = /\b(?:football|premier\s+league|soccer|epl)\b/i;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MON_ANY = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\\.?';
const ANY_DATE_RE = new RegExp(`\\b\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MON_ANY}(?![a-z])|\\b${MON_ANY}\\s+\\d{1,2}(?:st|nd|rd|th)?\\b|\\b\\d{1,2}\\/\\d{1,2}(?:\\/\\d{2,4})?\\b|\\b\\d{4}-\\d{2}-\\d{2}\\b`, 'gi');
const STALE_PAGE_DAYS = 120;

function targetDateRe(date) {
  const [y, mo, d] = date.split('-').map(Number);
  const full = MONTHS[mo - 1];
  const abbr = full.slice(0, 3);
  const mon = `(?:${full}|${abbr}${full === 'September' ? '|Sept' : ''})\\.?`;
  const dd = String(d).padStart(2, '0');
  const mm = String(mo).padStart(2, '0');
  const yy = String(y).slice(2);
  return new RegExp(
    `\\b0?${d}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${mon}(?![a-z])` +
    `|\\b${mon}\\s+0?${d}(?:st|nd|rd|th)?\\b` +
    `|\\b0?${d}\\/0?${mo}(?:\\/(?:${y}|${yy}))?\\b` +
    `|\\b${y}-${mm}-${dd}\\b`,
    'gi',
  );
}

// Times as minutes after midnight with positions. Handles 17:30, 17.30, 5.30pm, 8pm.
export function findTimes(text) {
  const out = [];
  const taken = [];
  const re12 = /(?<![\d£$.:,])(1[0-2]|0?[1-9])(?:[:.]([0-5]\d))?\s?(am|pm|a\.m\.|p\.m\.)(?![a-z])/gi;
  let m;
  while ((m = re12.exec(text))) {
    let h = Number(m[1]) % 12;
    if (/^p/i.test(m[3])) h += 12;
    out.push({ minutes: h * 60 + Number(m[2] || 0), start: m.index, end: m.index + m[0].length });
    taken.push([m.index, m.index + m[0].length]);
  }
  const re24 = /(?<![\d£$.:,\/])([01]?\d|2[0-3])[:.]([0-5]\d)(?!\d|[.:\/]\d|\s?(?:am|pm)\b|\s?(?:a\.m\.|p\.m\.)|\s?(?:kg|g|l|ltr|litres?)\b|\s?%)/gi;
  while ((m = re24.exec(text))) {
    const s = m.index;
    if (taken.some(([a, b]) => s >= a && s < b)) continue;
    out.push({ minutes: Number(m[1]) * 60 + Number(m[2]), start: s, end: s + m[0].length });
  }
  return out.sort((a, b) => a.start - b.start);
}

const isEvening = (min) => min >= 17 * 60 && min <= 21 * 60 + 59;

function findMatchesIn(text) {
  const out = [];
  CLUB_MATCH_RE.lastIndex = 0;
  let m;
  while ((m = CLUB_MATCH_RE.exec(text))) {
    const a = ALIAS_TO_SHORT.get(m[1].toLowerCase().replace(/\s+/g, ' '));
    const b = ALIAS_TO_SHORT.get(m[2].toLowerCase().replace(/\s+/g, ' '));
    if (a && b && a !== b) out.push({ home: a, away: b, start: m.index, end: m.index + m[0].length, england: a === 'England' || b === 'England' });
  }
  const vsMatches = out.slice();
  CLUB_TIME_RE.lastIndex = 0;
  while ((m = CLUB_TIME_RE.exec(text))) {
    const s = m.index;
    const e = s + m[0].length;
    if (vsMatches.some((o) => o.start < e && o.end > s)) { CLUB_TIME_RE.lastIndex = s + 1; continue; }
    const a = ALIAS_TO_SHORT.get(m[1].toLowerCase().replace(/\s+/g, ' '));
    const b = ALIAS_TO_SHORT.get(m[4].toLowerCase().replace(/\s+/g, ' '));
    if (a && b && a !== b) {
      out.push({
        home: a, away: b, start: m.index, end: m.index + m[0].length,
        england: a === 'England' || b === 'England',
        minutes: Number(m[2]) * 60 + Number(m[3]),
      });
    }
  }
  for (const [re, englandHome] of [[ENGLAND_HOME_RE, true], [ENGLAND_AWAY_RE, false]]) {
    re.lastIndex = 0;
    while ((m = re.exec(text))) {
      const words = m[1].split(/\s+/);
      while (words.length && NATION_NOISE.has(words[0].toLowerCase())) words.shift();
      while (words.length && NATION_NOISE.has(words[words.length - 1].toLowerCase())) words.pop();
      if (!words.length) continue;
      const other = words.join(' ');
      if (ALIAS_TO_SHORT.has(other.toLowerCase())) continue; // already covered by club regex
      const start = m.index;
      if (out.some((o) => Math.abs(o.start - start) < 3)) continue;
      out.push({ home: englandHome ? 'England' : other, away: englandHome ? other : 'England', start, end: start + m[0].length, england: true });
    }
  }
  return out.sort((x, y) => x.start - y.start);
}

// Kick-off time for one match inside a window: same line first; otherwise the
// nearest time within 150 chars, preferring the side the page's layout uses
// (time above the match, or time below it).
function kickoffFor(mt, times, win, timeFirst) {
  if (typeof mt.minutes === 'number') return mt.minutes;
  const ls = lineStartAt(win, mt.start);
  const le = lineEndAt(win, mt.end);
  const sameLine = times
    .filter((x) => x.start >= ls && x.end <= le)
    .sort((x, y) => Math.abs(x.start - mt.end) - Math.abs(y.start - mt.end))[0];
  if (sameLine) return sameLine.minutes;
  const before = times.filter((x) => x.end <= mt.start && mt.start - x.end <= 150).pop();
  const after = times.find((x) => x.start >= mt.end && x.start - mt.end <= 150);
  const pick = timeFirst ? (before || after) : (after || before);
  return pick ? pick.minutes : null;
}

// Windows of text tied to the target date: from the line holding a target
// date mention up to the next mention of some other date (max 1500 chars).
// A target date mention that names another weekday or year ("Friday 28
// November" or "28 November 2025") is last year's page, not today.
function wrongDayOrYear(text, t, date) {
  const [y, mo, d] = date.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(Date.UTC(y, mo - 1, d)).getUTCDay()];
  const lead = text.slice(Math.max(0, t.start - 16), t.start);
  const wd = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\.?,?\s*$/i.exec(lead);
  if (wd && wd[1].toLowerCase() !== weekday) return true;
  const tail = text.slice(t.end, t.end + 8);
  const yr = /^(?:\/(\d{4}|\d{2})(?!\d)|,?\s+(20\d{2})(?![\d:.]))/.exec(tail);
  if (yr) {
    const got = yr[1] || yr[2];
    if (got.length === 4 ? Number(got) !== y : Number(got) !== y % 100) return true;
  }
  return false;
}

function daysBetween(a, b) {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);
}

function dateWindows(text, date) {
  const tRe = targetDateRe(date);
  const targets = allMatches(tRe, text).filter((t) => !wrongDayOrYear(text, t, date));
  if (!targets.length) return [];
  const others = allMatches(ANY_DATE_RE, text)
    .filter((o) => !/\bmay\b/.test(o.text)) // lower-case "may" is the verb, not the month
    .filter((o) => !targets.some((t) => o.start < t.end && o.end > t.start));
  const wins = [];
  for (const t of targets) {
    const prevOther = others.filter((o) => o.end <= t.start).pop();
    const start = Math.max(lineStartAt(text, t.start), prevOther ? prevOther.end : 0);
    const nextOther = others.find((o) => o.start >= t.end);
    const end = Math.min(nextOther ? nextOther.start : text.length, t.end + 1500);
    wins.push({ start, end, anchor: t.start });
  }
  return wins;
}

function tonightWindows(text) {
  return allMatches(/\b(?:tonight|today|this\s+evening)\b/i, text).map((t) => ({
    start: Math.max(lineStartAt(text, t.start), t.start - 300),
    end: Math.min(text.length, t.end + 800),
    anchor: t.start,
  }));
}

// Deterministic fixture read from Parallel search results.
// Returns { found: true, headline, kickoff, source } for a televised evening
// match tied to the date, { found: false, headline: "No big match tonight", ... }
// only when a page tied to the date says there is none, else null.
export function parseFixture(results, date) {
  if (!Array.isArray(results) || !isIsoDate(date)) return null;
  const candidates = [];
  let saysNone = null;

  results.forEach((r, rank) => {
    if (!r || typeof r.url !== 'string') return;
    const { title, body } = resultText(r);
    const text = `${title}\n${body}`.replace(/\u00a0/g, ' ').replace(/\*\*|__/g, '');
    // A page published months before the date is a past season's listing.
    const pub = isIsoDate(r.publish_date) ? r.publish_date : null;
    if (pub && daysBetween(pub, date) > STALE_PAGE_DAYS) return;
    let wins = dateWindows(text, date);
    if (pub === date) wins = wins.concat(tonightWindows(text));
    const titleTv = BROADCASTER_RE.test(title) || /\bon\s+tv\b|\btelevised\b|\blive\s+on\b/i.test(title);
    const titleOtherSport = OTHER_SPORT_RE.test(title) && !FOOTBALL_RE.test(title);

    for (const w of wins) {
      const win = text.slice(w.start, w.end);
      const nearAnchor = text.slice(Math.max(w.start, w.anchor - 200), Math.min(w.end, w.anchor + 300));
      if (!saysNone && NO_MATCH_RE.test(nearAnchor)) saysNone = { source: r.url };
      const times = findTimes(win);
      const matches = findMatchesIn(win);
      if (!matches.length) continue;
      // Layout: does the first time near a match sit above the first match?
      const nearTimes = times.filter((x) => matches.some((mt) => (x.start >= mt.end && x.start - mt.end <= 150) || (x.end <= mt.start && mt.start - x.end <= 150)));
      const timeFirst = nearTimes.length > 0 && nearTimes[0].end <= matches[0].start;
      for (const mt of matches) {
        const line = win.slice(lineStartAt(win, mt.start), lineEndAt(win, mt.end));
        if (NOT_LIVE_MENS_RE.test(line)) continue;
        if (titleOtherSport) continue;
        const ctx = win.slice(Math.max(0, mt.start - 120), Math.min(win.length, mt.end + 120));
        if (OTHER_SPORT_RE.test(ctx) || OTHER_SPORT_RE.test(line)) continue;
        const minutes = kickoffFor(mt, times, win, timeFirst);
        if (minutes == null || !isEvening(minutes)) continue;
        const near = win.slice(Math.max(0, mt.start - 250), Math.min(win.length, mt.end + 250));
        if (!BROADCASTER_RE.test(near) && !titleTv) continue;
        let score = 1;
        if (w.start + mt.start >= w.anchor) score += 1;
        if (/premier\s+league/i.test(win) || /premier\s+league/i.test(title)) score += 1;
        if (mt.england) score += 1;
        candidates.push({ ...mt, minutes, score, rank, url: r.url });
      }
    }
  });

  if (candidates.length) {
    candidates.sort((a, b) => b.score - a.score || a.rank - b.rank);
    const c = candidates[0];
    return {
      found: true,
      headline: `${c.home} v ${c.away} tonight, ${time12(c.minutes)}`,
      kickoff: hhmm(c.minutes),
      source: c.url,
    };
  }
  if (saysNone) return { found: false, headline: 'No big match tonight', kickoff: null, source: saysNone.source };
  return null;
}

// ---------------------------------------------------------------- weather

// Pure: Open-Meteo hourly JSON -> weather shape for the date, or null.
export function weatherFromHourly(json, date) {
  const hourly = json && json.hourly;
  if (!hourly || !Array.isArray(hourly.time) || !Array.isArray(hourly.precipitation_probability)) return null;
  const evening = [];
  hourly.time.forEach((t, i) => {
    if (typeof t !== 'string' || !t.startsWith(date)) return;
    const hour = Number(t.slice(11, 13));
    const p = hourly.precipitation_probability[i];
    if (hour >= 17 && hour <= 23 && typeof p === 'number' && Number.isFinite(p)) evening.push({ hour, p });
  });
  if (!evening.length) return null;
  const rainProb = Math.round(Math.max(...evening.map((e) => e.p)));
  const first = evening.find((e) => e.p >= 50);
  const rainFromHour = first ? first.hour : null;
  return {
    rainProb,
    rainFromHour,
    headline: rainFromHour != null ? `Rain from ${time12(rainFromHour * 60)}` : 'Dry evening',
    source: 'https://open-meteo.com/',
  };
}

export async function weatherForDate(date) {
  const day = isIsoDate(date) ? date : londonToday();
  try {
    const qs = new URLSearchParams({
      latitude: String(WHITECHAPEL.lat),
      longitude: String(WHITECHAPEL.lon),
      hourly: 'precipitation_probability',
      timezone: 'Europe/London',
      start_date: day,
      end_date: day,
    });
    const res = await fetch(`${OPEN_METEO}?${qs}`, { signal: AbortSignal.timeout(CALL_TIMEOUT_MS) });
    if (!res.ok) return null;
    const json = await res.json();
    if (json && json.error) return null;
    return weatherFromHourly(json, day);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- live checks

function supplierList(seed, itemId) {
  const list = seed && seed.suppliers && Array.isArray(seed.suppliers[itemId]) ? seed.suppliers[itemId] : DEFAULT_SUPPLIERS;
  return list
    .map((s) => ({ supplier: s.supplier, domain: hostOf(s.url) }))
    .filter((s) => s.supplier && s.domain);
}

async function checkPrice(key, itemId, spec, sup, deadline) {
  const lines = [];
  const notes = [];
  const label = `${sup.supplier} ${spec.label}`;
  try {
    const search = await parallelPost('/v1/search', {
      objective: `Find the current price in pounds of a ${spec.pack} of ${spec.product} on ${sup.supplier}'s UK website (${sup.domain}), as shown on the product page without logging in.`,
      search_queries: [`${sup.supplier} ${spec.product} ${spec.packShort}`, `${spec.product} ${spec.packShort} price`],
      mode: 'fast',
      max_chars_total: 8000,
      advanced_settings: {
        source_policy: { include_domains: [sup.domain] },
        location: 'gb',
        max_results: 5,
      },
    }, key, deadline - Date.now(), notes);

    const results = search && Array.isArray(search.results) ? search.results : [];
    let hit = pickPrice(results, spec, sup.domain);

    if (!hit) {
      const url = bestProductUrl(results, spec, sup.domain);
      const left = deadline - Date.now();
      if (url && left >= MIN_EXTRACT_MS) {
        try {
          const ex = await parallelPost('/v1/extract', {
            urls: [url],
            objective: `Price in pounds of the ${spec.pack} of ${spec.product} on this page.`,
            search_queries: [`${spec.product} ${spec.packShort} price`],
            max_chars_total: 6000,
            advanced_settings: { fetch_policy: { timeout_seconds: Math.max(2, Math.floor(left / 1000) - 1) } },
          }, key, left, notes);
          const exResults = ex && Array.isArray(ex.results) ? ex.results : [];
          hit = pickPrice(exResults.map((r) => ({ ...r, url: r.url || url })), spec, sup.domain);
          if (hit) hit.url = url;
        } catch (err) {
          notes.push(`${label}: page read ${errText(err)}`);
        }
      }
    }

    if (hit) {
      lines.push(`Checked ${label}: £${hit.price.toFixed(2)}`);
      return { itemId, entry: { supplier: sup.supplier, price: hit.price, url: hit.url }, lines: lines.concat(notes) };
    }
    lines.push(`${label}: no price found`);
  } catch (err) {
    lines.push(`${label}: check ${errText(err)}`);
  }
  return { itemId, entry: null, lines: lines.concat(notes) };
}

async function checkFixture(key, date, deadline) {
  const notes = [];
  const d = new Date(`${date}T12:00:00Z`);
  const human = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d);
  const dayMonth = new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(d);
  try {
    const search = await parallelPost('/v1/search', {
      objective: `Find which Premier League or England men's football match is shown live on UK TV (Sky Sports, TNT Sports, Amazon Prime Video, BBC or ITV) on the evening of ${human}, UK time, and its kick-off time.`,
      search_queries: [`Premier League on TV ${dayMonth}`, `football on TV tonight UK`, `Sky Sports TNT kick-off ${dayMonth}`],
      mode: 'fast',
      max_chars_total: 12000,
      advanced_settings: { location: 'gb', max_results: 10 },
    }, key, deadline - Date.now(), notes);
    const fixture = parseFixture(search && search.results, date);
    if (!fixture) return { fixture: null, lines: ['Fixture: not sure, keeping last check', ...notes] };
    const line = fixture.found ? `Fixture: ${fixture.headline}` : 'Fixture: no big match tonight';
    return { fixture, lines: [line, ...notes] };
  } catch (err) {
    return { fixture: null, lines: [`Fixture check ${errText(err)}, keeping last check`, ...notes] };
  }
}

export async function runLiveChecks({ seed, date } = {}) {
  const day = isIsoDate(date) ? date : londonToday();
  const deadline = Date.now() + BUDGET_MS;
  const key = (process.env.PARALLEL_API_KEY || '').trim();
  const log = [];

  const weatherTask = weatherForDate(day);
  const priceTasks = [];
  let fixtureTask = Promise.resolve(null);

  if (key) {
    for (const [itemId, spec] of Object.entries(PRODUCTS)) {
      for (const sup of supplierList(seed, itemId)) priceTasks.push(checkPrice(key, itemId, spec, sup, deadline));
    }
    fixtureTask = checkFixture(key, day, deadline);
  } else {
    log.push('No Parallel key: prices and fixture from last check');
  }

  const [weatherR, fixtureR, ...priceRs] = await Promise.allSettled([weatherTask, fixtureTask, ...priceTasks]);

  const prices = {};
  for (const r of priceRs) {
    if (r.status !== 'fulfilled' || !r.value) continue;
    log.push(...r.value.lines);
    if (r.value.entry) (prices[r.value.itemId] ||= []).push(r.value.entry);
  }

  let fixture = null;
  if (fixtureR.status === 'fulfilled' && fixtureR.value) {
    fixture = fixtureR.value.fixture;
    log.push(...fixtureR.value.lines);
  }

  const weather = weatherR.status === 'fulfilled' ? weatherR.value : null;
  log.push(weather
    ? `Weather: ${weather.headline} (rain chance up to ${weather.rainProb}% this evening)`
    : 'Weather: check failed, keeping last check');

  const usedParallel = Object.keys(prices).length > 0 || fixture !== null;
  const safeLog = key ? log.map((l) => String(l).split(key).join('***')) : log;
  return { prices, fixture, weather, usedParallel, log: safeLog };
}
