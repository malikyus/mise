// Telegram bot (@mise_helper_bot). Judges message it on their phones: it replies
// with Ali's Chicken's morning order and lets each of them join the wings group
// buy as their own shop. It uses the engine in-process, so a join shows on the
// presenter's group buy screen straight away and /api/demo/reset clears it.
//
// Plain text replies only (no parse_mode), so nothing needs escaping. It only
// replies to chats that messaged it. The token is never logged: log lines name
// the Telegram method and status, nothing else.
import { cleanGuestName, GUEST_MAX_CASES, HttpError, isGuestId } from './engine.js';

const API_TIMEOUT_MS = 6000;
const POLL_TIMEOUT_S = 25;
const POLL_ABORT_MS = 35000;
const BACKOFF_MS = 3000;
const CASE_BUTTONS = [2, 3, 4, 6, 8];
const MAX_PENDING_NAMES = 500;

export class TelegramError extends Error {
  constructor(method, status) {
    super(`${method} failed (${status})`);
    this.method = method;
    this.status = status;
  }
}

const money = (n) => `£${Number(n).toFixed(2)}`;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const capitalise = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** "2026-11-28" -> "Sat 28 Nov". */
function dateLabel(date) {
  const d = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(d.getTime())) return String(date);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short' }).format(d);
}

/** The next tier that would make the price cheaper, or null at the best price. */
export function nextTier(pool) {
  const sorted = [...pool.tiers].sort((a, b) => a.cases - b.cases);
  return sorted.find((t) => t.cases > pool.casesIn && t.price < pool.currentPrice) ?? null;
}

const groupName = (pool) => `${capitalise(pool.itemId)} group buy`;

function dropText(pool) {
  const next = nextTier(pool);
  if (!next) return 'That is the best price.';
  return `${plural(next.cases - pool.casesIn, 'more case', 'more cases')} and it drops to ${money(next.price)} for everyone.`;
}

export function poolText(pool) {
  return (
    `${groupName(pool)}: ${plural(pool.shopsIn, 'shop', 'shops')}, ${plural(pool.casesIn, 'case', 'cases')}. ` +
    `Price now ${money(pool.currentPrice)} a case. ${dropText(pool)}`
  );
}

export function orderText(order) {
  const signals = order.signals.map((s) => `${s.type === 'football' ? 'Football' : 'Weather'}: ${s.headline}`);
  const lines = order.lines.map((l) => {
    const head =
      l.finalQty > 0
        ? `${l.name}: ${l.finalQty} x ${l.unit} from ${l.supplier}, ${money(l.price)} each`
        : `${l.name}: nothing today, you've got enough`;
    return l.adjustedNote ? `${head}\n  ${l.adjustedNote}` : head;
  });
  const p = order.pool;
  const poolLine = p.joined
    ? `${order.shop.name} is in the ${groupName(p).toLowerCase()}: ${plural(p.shopsIn, 'shop', 'shops')}, ${money(p.currentPrice)} a case now.`
    : `Got a shop nearby? Join the ${groupName(p).toLowerCase()}: ${plural(p.shopsIn, 'shop', 'shops')} in, ${money(p.currentPrice)} a case now.`;
  return [
    signals.join('\n'),
    `Order for ${dateLabel(order.date)}:\n${lines.join('\n')}`,
    `Total ${money(order.total)}. Saving vs usual ${money(order.savingTotal)}.\n` +
      (order.live ? 'Prices and fixtures checked live.' : 'Prices from last check.'),
    poolLine,
  ].join('\n\n');
}

/** "/Join@mise_helper_bot 3 Dave's" -> { cmd: 'join', args: "3 Dave's", slash: true }. */
export function parseCommand(text) {
  const m = String(text ?? '')
    .trim()
    .match(/^(\/?)([A-Za-z]+)(?:@\w+)?[.!?]*(?:\s+([\s\S]*))?$/);
  if (!m) return { cmd: '', args: '', slash: false };
  return { cmd: m[2].toLowerCase(), args: (m[3] ?? '').trim(), slash: m[1] === '/' };
}

/** "3 Dave's Chicken" -> { cases: 3, name: "Dave's Chicken" }; "25" -> { bad: true }; "Dave's" -> { cases: null, name: "Dave's" }. */
export function parseJoinArgs(args) {
  const m = String(args ?? '').trim().match(/^(\S+)(?:\s+([\s\S]*))?$/);
  if (!m) return { cases: null, name: null, bad: false };
  const rest = (m[2] ?? '').trim() || null;
  if (/^[+-]?\d+(\.\d+)?$/.test(m[1])) {
    const n = Number(m[1]);
    if (!Number.isInteger(n) || n < 1 || n > GUEST_MAX_CASES) return { cases: null, name: rest, bad: true };
    return { cases: n, name: rest, bad: false };
  }
  return { cases: null, name: m[0].trim(), bad: false };
}

/**
 * One guest id per Telegram chat, always matching ^guest-[a-z0-9-]{4,40}$.
 * Group chats have negative ids, so they get a "g" to stay apart from a person with the same digits.
 */
export function guestIdForChat(chatId) {
  const s = String(chatId ?? '').trim();
  const digits = s.replace(/\D/g, '').slice(0, 30) || '0';
  return `guest-tg-${s.startsWith('-') ? 'g' : ''}${digits}`;
}

function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const done = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, ms);
    signal?.addEventListener('abort', done, { once: true });
  });
}

export function createTelegramBot({ engine, token, fetchImpl = fetch, log = console, backoffMs = BACKOFF_MS } = {}) {
  if (!engine) throw new Error('telegram: engine is missing');
  if (typeof token !== 'string' || !token.trim()) throw new Error('telegram: token is missing');
  const apiBase = `https://api.telegram.org/bot${token}/`;
  const pendingNames = new Map(); // chat id -> shop name typed with /join before the cases were picked

  let running = false;
  let stopper = null;
  let loopDone = Promise.resolve();
  let ready = null;

  // Belt and braces: nothing we log is built from the token, but scrub it anyway.
  const safe = (s) => String(s ?? '').split(token).join('[token]');
  const info = (msg) => (log.log ?? log.info ?? (() => {})).call(log, safe(msg));
  const warn = (msg) => (log.warn ?? log.log ?? (() => {})).call(log, safe(msg));
  const why = (err) => (err instanceof TelegramError ? err.message : safe(err?.message ?? 'error'));

  async function api(method, params = {}, { timeoutMs = API_TIMEOUT_MS, signal } = {}) {
    const timeout = AbortSignal.timeout(timeoutMs);
    let res;
    try {
      res = await fetchImpl(apiBase + method, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(params),
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
      });
    } catch (err) {
      // Never pass the fetch error on: it can carry the request URL, which holds the token.
      const kind = err?.name === 'TimeoutError' ? 'timeout' : err?.name === 'AbortError' ? 'stopped' : 'network';
      throw new TelegramError(method, kind);
    }
    let data = null;
    try {
      data = await res.json();
    } catch {
      data = null;
    }
    if (!res.ok || !data || data.ok !== true) throw new TelegramError(method, res.status ?? 'error');
    return data.result;
  }

  // ---------- replies ----------

  const item = () => engine.seed?.pool?.itemId ?? 'wings';
  const guestIdFor = guestIdForChat;
  const currentPool = (viewer) => {
    const id = engine.today().pool.id;
    return engine.pool(id, viewer);
  };

  const joinButton = () => [{ text: `Join the ${item()} group buy`, callback_data: 'join' }];
  const poolButton = [{ text: 'Group buy status', callback_data: 'pool' }];
  const todayButton = [{ text: "Today's order", callback_data: 'today' }];
  const mainKeyboard = () => [joinButton(), poolButton, todayButton];

  function send(chatId, text, keyboard) {
    const params = { chat_id: chatId, text, link_preview_options: { is_disabled: true } };
    if (keyboard) params.reply_markup = { inline_keyboard: keyboard };
    return api('sendMessage', params);
  }

  function sendOrder(chatId, { greet }) {
    const order = engine.today();
    const head = greet ? `Morning. This is Mise for ${order.shop.name}, ${order.shop.area}.\n\n` : '';
    return send(chatId, head + orderText(order), mainKeyboard());
  }

  function sendPool(chatId) {
    const p = currentPool(guestIdFor(chatId));
    const text = p.joined ? `${poolText(p)}\nYou're in.` : poolText(p);
    return send(chatId, text, p.joined ? [poolButton] : [joinButton(), poolButton]);
  }

  function askCases(chatId, { withPool = false } = {}) {
    const p = currentPool(guestIdFor(chatId));
    if (p.joined) return send(chatId, `You're already in. ${poolText(p)}`, [poolButton]);
    const ask =
      `How many cases of ${item()}? (1 to ${GUEST_MAX_CASES})\n` +
      `Or type /join 5 Your Shop Name to pick your own number and name.`;
    const keyboard = [CASE_BUTTONS.map((n) => ({ text: String(n), callback_data: `join:${n}` }))];
    return send(chatId, withPool ? `${poolText(p)}\n\n${ask}` : ask, keyboard);
  }

  function rememberName(chatId, name) {
    pendingNames.delete(chatId);
    pendingNames.set(chatId, name);
    while (pendingNames.size > MAX_PENDING_NAMES) pendingNames.delete(pendingNames.keys().next().value);
  }

  async function join(chatId, from, cases, name) {
    const guestId = guestIdFor(chatId);
    if (!isGuestId(guestId)) return send(chatId, "Sorry, I can't add this chat to the group buy.");
    const before = currentPool(guestId);
    if (before.joined) {
      pendingNames.delete(chatId);
      return send(
        chatId,
        `You're already in. Price now ${money(before.currentPrice)} a case for everyone. ` +
          `${plural(before.shopsIn, 'shop', 'shops')}, ${plural(before.casesIn, 'case', 'cases')}.`,
        [poolButton],
      );
    }
    const typed = name ?? pendingNames.get(chatId) ?? null;
    const shopName = cleanGuestName(typed ?? (from?.first_name ? `${from.first_name}'s shop` : undefined));
    let after;
    try {
      after = engine.joinPool(guestId, { poolId: before.id, cases, name: shopName });
    } catch (err) {
      if (!(err instanceof HttpError)) throw err;
      if (/full/i.test(err.message)) return send(chatId, 'Sorry, the group buy is full today. Try again tomorrow.');
      return send(chatId, `Pick a whole number of cases from 1 to ${GUEST_MAX_CASES}, like /join 3.`);
    }
    pendingNames.delete(chatId);
    let text =
      `You're in with ${plural(cases, 'case', 'cases')} as ${shopName}. ` +
      `Price now ${money(after.currentPrice)} a case for everyone. ` +
      `${plural(after.shopsIn, 'shop', 'shops')}, ${plural(after.casesIn, 'case', 'cases')}.`;
    if (after.currentPrice < before.currentPrice) text += ` You just knocked it down from ${money(before.currentPrice)}.`;
    const next = nextTier(after);
    if (next) text += ` ${plural(next.cases - after.casesIn, 'more case', 'more cases')} and it drops to ${money(next.price)}.`;
    return send(chatId, text, [poolButton]);
  }

  function sendHelp(chatId) {
    const order = engine.today();
    return send(
      chatId,
      `Mise sends ${order.shop.name} its order every morning and runs a ${item()} group buy with shops nearby.\n\n` +
        `/today - today's order\n` +
        `/pool - how the group buy is doing\n` +
        `/join 3 Your Shop Name - join the group buy with 3 cases`,
      mainKeyboard(),
    );
  }

  // ---------- updates ----------

  async function onMessage(msg) {
    const chatId = msg.chat?.id;
    if (chatId === undefined || chatId === null || msg.chat?.type === 'channel' || msg.from?.is_bot) return;
    const { cmd, args, slash } = parseCommand(typeof msg.text === 'string' ? msg.text : '');
    switch (cmd) {
      case 'start': {
        const payload = args.toLowerCase();
        const m = payload.match(/^join(?:[-_:](\d{1,2}))?$/);
        if (m) {
          const n = Number(m[1]);
          if (m[1] && Number.isInteger(n) && n >= 1 && n <= GUEST_MAX_CASES) return join(chatId, msg.from, n, null);
          return askCases(chatId, { withPool: true });
        }
        return sendOrder(chatId, { greet: true });
      }
      case 'today':
        return sendOrder(chatId, { greet: false });
      case 'pool':
        return sendPool(chatId);
      case 'join': {
        const j = parseJoinArgs(args);
        if (j.bad) return send(chatId, `Pick a whole number of cases from 1 to ${GUEST_MAX_CASES}, like /join 3.`);
        if (j.cases === null) {
          // "join me in" without a slash is chat, not a shop name.
          if (j.name && slash) rememberName(chatId, j.name);
          return askCases(chatId);
        }
        return join(chatId, msg.from, j.cases, j.name);
      }
      default:
        return sendHelp(chatId);
    }
  }

  async function onCallback(cq) {
    try {
      await api('answerCallbackQuery', { callback_query_id: cq.id });
    } catch (err) {
      warn(`telegram: ${why(err)}`);
    }
    const chatId = cq.message?.chat?.id;
    if (chatId === undefined || chatId === null) return;
    const data = String(cq.data ?? '');
    if (data === 'today') return sendOrder(chatId, { greet: false });
    if (data === 'pool') return sendPool(chatId);
    if (data === 'join') return askCases(chatId);
    const m = data.match(/^join:(\d{1,2})$/);
    if (m) {
      const n = Number(m[1]);
      if (n >= 1 && n <= GUEST_MAX_CASES) return join(chatId, cq.from, n, null);
    }
    return sendHelp(chatId);
  }

  async function handleUpdate(update) {
    try {
      if (update?.callback_query) return await onCallback(update.callback_query);
      if (update?.message) return await onMessage(update.message);
    } catch (err) {
      warn(`telegram: update ${Number(update?.update_id) || '?'} not handled, ${why(err)}`);
    }
  }

  // ---------- long polling ----------

  function start() {
    if (running) return ready;
    running = true;
    stopper = new AbortController();
    const signal = stopper.signal;
    let resolveReady;
    let rejectReady;
    ready = new Promise((resolve, reject) => {
      resolveReady = resolve;
      rejectReady = reject;
    });
    ready.catch(() => {}); // the caller decides whether to handle it

    loopDone = (async () => {
      try {
        await pollLoop();
      } catch (err) {
        // Should never happen, but the bot must never take the HTTP server down with it.
        running = false;
        warn(`telegram: stopped, ${why(err)}`);
      }
      rejectReady(new TelegramError('start', 'stopped')); // no-op once ready
    })();
    return ready;

    async function pollLoop() {
      let me = null;
      let offset = null;
      let lastError = null;
      while (running) {
        try {
          if (!me) me = await api('getMe', {}, { signal });
          if (offset === null) {
            // Drop the backlog: offset -1 returns only the newest update and forgets the rest.
            const last = await api('getUpdates', { offset: -1, timeout: 0 }, { signal });
            const ids = (Array.isArray(last) ? last : []).map((u) => u?.update_id).filter(Number.isInteger);
            offset = ids.length ? Math.max(...ids) + 1 : 0;
            resolveReady({ username: me?.username ?? null });
          }
          const updates = await api(
            'getUpdates',
            { offset, timeout: POLL_TIMEOUT_S, allowed_updates: ['message', 'callback_query'] },
            { timeoutMs: POLL_ABORT_MS, signal },
          );
          if (lastError) info('telegram: polling again');
          lastError = null;
          for (const u of Array.isArray(updates) ? updates : []) {
            if (!running) break;
            if (Number.isInteger(u?.update_id)) offset = Math.max(offset, u.update_id + 1);
            await handleUpdate(u);
          }
        } catch (err) {
          if (!running) break;
          if (!me && (err?.status === 401 || err?.status === 404)) {
            // Bad token: no point retrying.
            running = false;
            rejectReady(err);
            break;
          }
          const msg = why(err);
          if (msg !== lastError) {
            const hint = err?.status === 409 ? ', another copy of the bot is polling or a webhook is set' : '';
            warn(`telegram: ${msg}${hint}, trying again every ${backoffMs / 1000}s`);
          }
          lastError = msg;
          await sleep(backoffMs, signal);
        }
      }
    }
  }

  async function stop() {
    running = false;
    stopper?.abort();
    await loopDone;
  }

  return { handleUpdate, start, stop };
}
