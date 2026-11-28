// Telegram bot: judges message @mise_helper_bot, get Ali's order and join the
// wings group buy as their own shop. A fake fetch records every call: no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, GUEST_MAX } from './engine.js';
import { createTelegramBot, guestIdForChat, parseCommand, parseJoinArgs, poolText } from './telegram.js';
import { GUEST_ID } from './engine.js';

const TOKEN = '1234567890:AAtest-token-that-is-not-real_XYZ';
const fixedNow = () => new Date('2026-11-28T10:00:00Z');

function ok(result) {
  return { ok: true, status: 200, json: async () => ({ ok: true, result }) };
}

/** Fake Telegram API. `handlers[method]` may return a value (wrapped as ok) or a full response, or throw. */
function fakeTelegram(handlers = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    const method = String(url).split('/').pop();
    const params = JSON.parse(init.body);
    calls.push({ url: String(url), method, params, init });
    const h = handlers[method];
    if (typeof h === 'function') {
      const r = await h(params, init, calls);
      return r && typeof r.json === 'function' ? r : ok(r ?? true);
    }
    if (h !== undefined) return ok(h);
    if (method === 'sendMessage') return ok({ message_id: calls.length });
    return ok(true);
  };
  return { calls, fetchImpl };
}

function fakeLog() {
  const lines = [];
  const rec = (...a) => lines.push(a.map(String).join(' '));
  return { lines, log: rec, info: rec, warn: rec, error: rec };
}

function setup(handlers, opts = {}) {
  const engine = createEngine({ now: fixedNow });
  const tg = fakeTelegram(handlers);
  const log = fakeLog();
  const bot = createTelegramBot({ engine, token: TOKEN, fetchImpl: tg.fetchImpl, log, ...opts });
  const sent = () => tg.calls.filter((c) => c.method === 'sendMessage');
  const lastText = () => sent().at(-1)?.params.text;
  return { engine, tg, log, bot, sent, lastText };
}

let uid = 100;
function msg(text, { chatId = 111, first = 'Dave', type = 'private' } = {}) {
  uid += 1;
  return {
    update_id: uid,
    message: {
      message_id: uid,
      date: 0,
      chat: { id: chatId, type },
      from: { id: Math.abs(chatId), is_bot: false, first_name: first },
      text,
    },
  };
}
function tap(data, { chatId = 111, first = 'Dave' } = {}) {
  uid += 1;
  return {
    update_id: uid,
    callback_query: {
      id: `cq-${uid}`,
      from: { id: chatId, is_bot: false, first_name: first },
      message: { message_id: 1, date: 0, chat: { id: chatId, type: 'private' } },
      data,
    },
  };
}
const callbacks = (kb) => kb.flat().map((b) => b.callback_data);

// ---------- parsing ----------

test('commands work with or without the slash, any case, with an @botname suffix', () => {
  assert.deepEqual(parseCommand('/start'), { cmd: 'start', args: '', slash: true });
  assert.deepEqual(parseCommand('POOL'), { cmd: 'pool', args: '', slash: false });
  assert.deepEqual(parseCommand("/Join@mise_helper_bot 3 Dave's Chicken"), { cmd: 'join', args: "3 Dave's Chicken", slash: true });
  assert.deepEqual(parseCommand('today?'), { cmd: 'today', args: '', slash: false });
  assert.equal(parseCommand('').cmd, '');
  assert.equal(parseCommand('£££').cmd, '');
});

test('join args: cases first, then the shop name', () => {
  assert.deepEqual(parseJoinArgs("3 Dave's Chicken"), { cases: 3, name: "Dave's Chicken", bad: false });
  assert.deepEqual(parseJoinArgs('4'), { cases: 4, name: null, bad: false });
  assert.deepEqual(parseJoinArgs(''), { cases: null, name: null, bad: false });
  assert.deepEqual(parseJoinArgs('Corner Grill'), { cases: null, name: 'Corner Grill', bad: false });
  assert.equal(parseJoinArgs('0').bad, true);
  assert.equal(parseJoinArgs('21').bad, true);
  assert.equal(parseJoinArgs('2.5').bad, true);
  assert.equal(parseJoinArgs('-3').bad, true);
});

// ---------- commands ----------

test('/start: greeting, the same order the app shows, total £252.12, three buttons', async () => {
  const { bot, sent, engine } = setup();
  await bot.handleUpdate(msg('/start'));
  assert.equal(sent().length, 1);
  const { params } = sent()[0];
  assert.equal(params.chat_id, 111);
  assert.equal(params.parse_mode, undefined);
  const t = params.text;
  assert.ok(t.startsWith("Morning. This is Mise for Ali's Chicken, E1."), t);
  assert.ok(t.includes('Chicken wings: 6 x 10kg case from JJ Foodservice, £17.99 each'), t);
  assert.ok(t.includes('Frying oil: 1 x 20L drum from Booker, £30.99 each'), t);
  assert.ok(t.includes('Football: Ipswich v Aston Villa tonight, 5:30pm'), t);
  assert.ok(t.includes('Weather: Rain from 5pm'), t);
  assert.ok(t.includes('Total £252.12. Saving vs usual £30.96.'), t);
  assert.ok(t.includes('Prices from last check.'), t);
  // Same numbers as the API.
  const order = engine.today('ali');
  assert.equal(order.total, 252.12);
  for (const l of order.lines) assert.ok(t.includes(`${l.name}: ${l.finalQty} x ${l.unit} from ${l.supplier}`), l.name);
  assert.deepEqual(callbacks(params.reply_markup.inline_keyboard), ['join', 'pool', 'today']);
  assert.deepEqual(
    params.reply_markup.inline_keyboard.flat().map((b) => b.text),
    ['Join the wings group buy', 'Group buy status', "Today's order"],
  );
  assert.ok(!/[\u{1F300}-\u{1FAFF}]/u.test(t), 'no emojis');
});

test('/today: the order without the greeting', async () => {
  const { bot, lastText } = setup();
  await bot.handleUpdate(msg('/today'));
  assert.ok(!lastText().startsWith('Morning'));
  assert.ok(lastText().includes('Order for Sat 28 Nov:'));
  assert.ok(lastText().includes('Total £252.12. Saving vs usual £30.96.'));
});

test('/pool: shops, cases, price and the next tier from the pool', async () => {
  const { bot, lastText, sent } = setup();
  await bot.handleUpdate(msg('/pool'));
  assert.equal(
    lastText(),
    'Wings group buy: 9 shops, 31 cases. Price now £15.49 a case. 9 more cases and it drops to £12.99 for everyone.',
  );
  assert.deepEqual(callbacks(sent()[0].params.reply_markup.inline_keyboard), ['join', 'pool']);
});

test('pool text at the top tier says it is the best price, and 1 case is singular', () => {
  const tiers = [{ cases: 20, price: 15.49 }, { cases: 40, price: 12.99 }, { cases: 60, price: 11.49 }];
  assert.ok(poolText({ itemId: 'wings', shopsIn: 20, casesIn: 61, tiers, currentPrice: 11.49 }).endsWith('That is the best price.'));
  assert.ok(poolText({ itemId: 'wings', shopsIn: 12, casesIn: 39, tiers, currentPrice: 15.49 }).includes('1 more case and it drops to £12.99'));
});

test("/join 3 Dave's Chicken joins the wings pool as a guest shop", async () => {
  const { bot, engine, lastText } = setup();
  await bot.handleUpdate(msg("/join 3 Dave's Chicken"));
  const p = engine.pool('wings-e1', 'ali');
  assert.equal(p.shopsIn, 10);
  assert.equal(p.casesIn, 34);
  assert.equal(p.lastJoined.name, "Dave's Chicken");
  assert.equal(p.lastJoined.cases, 3);
  assert.equal(p.joined, false, "Ali has not joined: only the guest has");
  assert.equal(engine.pool('wings-e1', 'guest-tg-111').joined, true);
  assert.equal(
    lastText(),
    "You're in with 3 cases as Dave's Chicken. Price now £15.49 a case for everyone. 10 shops, 34 cases. 6 more cases and it drops to £12.99.",
  );
  // The presenter's screen reads the same state.
  assert.equal(engine.today('ali').pool.casesIn, 34);
});

test('joining twice is idempotent and says so with the current price', async () => {
  const { bot, engine, lastText } = setup();
  await bot.handleUpdate(msg("/join 3 Dave's Chicken"));
  const at = engine.pool('wings-e1', 'ali').lastJoined.at;
  await bot.handleUpdate(msg('/join 5 Another Name'));
  const p = engine.pool('wings-e1', 'ali');
  assert.equal(p.shopsIn, 10);
  assert.equal(p.casesIn, 34);
  assert.equal(p.lastJoined.at, at);
  assert.equal(lastText(), "You're already in. Price now £15.49 a case for everyone. 10 shops, 34 cases.");
});

test('/join with no cases asks with buttons, then the join:4 button joins as "<first name>\'s shop"', async () => {
  const { bot, engine, sent, tg } = setup();
  await bot.handleUpdate(msg('/join', { chatId: 222, first: 'Sam' }));
  const ask = sent().at(-1).params;
  assert.ok(ask.text.startsWith('How many cases of wings? (1 to 20)'), ask.text);
  assert.deepEqual(callbacks(ask.reply_markup.inline_keyboard), ['join:2', 'join:3', 'join:4', 'join:6', 'join:8']);
  assert.equal(engine.pool('wings-e1', 'ali').shopsIn, 9);

  const cb = tap('join:4', { chatId: 222, first: 'Sam' });
  await bot.handleUpdate(cb);
  const answered = tg.calls.filter((c) => c.method === 'answerCallbackQuery');
  assert.equal(answered.length, 1);
  assert.equal(answered[0].params.callback_query_id, cb.callback_query.id);
  const p = engine.pool('wings-e1', 'ali');
  assert.equal(p.shopsIn, 10);
  assert.equal(p.casesIn, 35);
  assert.equal(p.lastJoined.name, "Sam's shop");
  assert.ok(sent().at(-1).params.text.startsWith("You're in with 4 cases as Sam's shop."));
  assert.equal(sent().at(-1).params.chat_id, 222);
});

test('a name typed before the cases is kept for the button join', async () => {
  const { bot, engine } = setup();
  await bot.handleUpdate(msg('/join Corner Grill', { chatId: 333, first: 'Jo' }));
  await bot.handleUpdate(tap('join:2', { chatId: 333, first: 'Jo' }));
  assert.equal(engine.pool('wings-e1', 'ali').lastJoined.name, 'Corner Grill');
});

test('buttons for today and pool reply, and every tap is answered', async () => {
  const { bot, tg, lastText } = setup();
  await bot.handleUpdate(tap('pool'));
  assert.ok(lastText().startsWith('Wings group buy: 9 shops, 31 cases.'));
  await bot.handleUpdate(tap('today'));
  assert.ok(lastText().includes('Total £252.12.'));
  await bot.handleUpdate(tap('join'));
  assert.ok(lastText().startsWith('How many cases of wings?'));
  assert.equal(tg.calls.filter((c) => c.method === 'answerCallbackQuery').length, 3);
});

test('no slash and any case: "POOL" and "Join 2 Corner Grill" work', async () => {
  const { bot, engine, lastText } = setup();
  await bot.handleUpdate(msg('POOL'));
  assert.ok(lastText().startsWith('Wings group buy: 9 shops, 31 cases.'));
  await bot.handleUpdate(msg('Join 2 Corner Grill', { chatId: 444 }));
  assert.equal(engine.pool('wings-e1', 'ali').lastJoined.name, 'Corner Grill');
  assert.equal(engine.pool('wings-e1', 'ali').casesIn, 33);
});

test('/start join goes straight to the join flow; /start join_3 joins', async () => {
  const { bot, engine, lastText } = setup();
  await bot.handleUpdate(msg('/start join'));
  assert.ok(lastText().startsWith('Wings group buy: 9 shops, 31 cases.'), lastText());
  assert.ok(lastText().includes('How many cases of wings? (1 to 20)'));
  await bot.handleUpdate(msg('/start join_3', { chatId: 555, first: 'Priya' }));
  assert.equal(engine.pool('wings-e1', 'ali').lastJoined.name, "Priya's shop");
  assert.equal(engine.pool('wings-e1', 'ali').casesIn, 34);
});

test('bad numbers get a plain error and change nothing', async () => {
  const { bot, engine, lastText } = setup();
  for (const t of ['/join 25', '/join 0', '/join 2.5']) {
    await bot.handleUpdate(msg(t));
    assert.equal(lastText(), 'Pick a whole number of cases from 1 to 20, like /join 3.');
  }
  await bot.handleUpdate(tap('join:99'));
  assert.equal(engine.pool('wings-e1', 'ali').shopsIn, 9);
  assert.equal(engine.pool('wings-e1', 'guest-tg-111').joined, false);
});

test('a full group buy says so', async () => {
  const { bot, engine, lastText } = setup();
  for (let i = 0; i < GUEST_MAX; i++) engine.joinPool(`guest-web-${String(i).padStart(4, '0')}`, { poolId: 'wings-e1', cases: 1 });
  await bot.handleUpdate(msg('/join 3'));
  assert.equal(lastText(), 'Sorry, the group buy is full today. Try again tomorrow.');
  assert.equal(engine.pool('wings-e1', 'guest-tg-111').joined, false);
});

test('a group chat with a negative id gets a valid guest id', async () => {
  const { bot, engine } = setup();
  await bot.handleUpdate(msg('/join 2 Team Shop', { chatId: -1001234567890, type: 'supergroup' }));
  assert.equal(engine.pool('wings-e1', 'guest-tg-g1001234567890').joined, true);
  // A person whose id has the same digits is a different shop.
  assert.equal(engine.pool('wings-e1', 'guest-tg-1001234567890').joined, false);
});

test('every Telegram chat id makes a valid guest id', () => {
  const ids = [1, 7, 123456789, 8879762921, -123456789, -1001234567890, Number.MAX_SAFE_INTEGER, -Number.MAX_SAFE_INTEGER, 1e25, '42', undefined, null, NaN];
  for (const id of ids) assert.match(guestIdForChat(id), GUEST_ID, String(id));
  assert.notEqual(guestIdForChat(-42), guestIdForChat(42));
  assert.equal(guestIdForChat(42), guestIdForChat(42));
});

test('long names are cut to 40 characters, emojis and new lines are kept tidy, no name falls back', async () => {
  const { bot, engine, lastText } = setup();
  const long = 'The Very Long Named Fried Chicken Shop Of Whitechapel Road';
  await bot.handleUpdate(msg(`/join 2 ${long}`, { chatId: 1001 }));
  const name = engine.pool('wings-e1', 'ali').lastJoined.name;
  assert.equal(name, long.slice(0, 40).trim());
  assert.ok(lastText().includes(`as ${name}.`));
  await bot.handleUpdate(msg('/join 2 Chicken \u{1F357}\nPalace', { chatId: 1002 }));
  assert.equal(engine.pool('wings-e1', 'ali').lastJoined.name, 'Chicken \u{1F357} Palace');
  // No name typed and no first name on the account: the default.
  await bot.handleUpdate({ update_id: 5, message: { chat: { id: 1003, type: 'private' }, from: { id: 1003 }, text: '/join 2' } });
  assert.equal(engine.pool('wings-e1', 'ali').lastJoined.name, 'A shop nearby');
  // Words instead of a number ask for the number and join nothing.
  await bot.handleUpdate(msg('/join lots', { chatId: 1004 }));
  assert.ok(lastText().startsWith('How many cases of wings?'));
  assert.equal(engine.pool('wings-e1', guestIdForChat(1004)).joined, false);
});

test('an engine error inside a reply is logged, not thrown', async () => {
  const { bot, engine, log } = setup();
  engine.today = () => {
    throw new Error('boom');
  };
  await assert.doesNotReject(bot.handleUpdate(msg('/today')));
  assert.ok(log.lines.some((l) => l.includes('not handled, boom')), log.lines.join('\n'));
});

test('demo reset clears Telegram joins like any other guest', async () => {
  const { bot, engine, lastText } = setup();
  await bot.handleUpdate(msg("/join 3 Dave's Chicken"));
  engine.reset();
  assert.equal(engine.pool('wings-e1', 'ali').shopsIn, 9);
  assert.equal(engine.pool('wings-e1', 'ali').lastJoined, null);
  await bot.handleUpdate(msg("/join 3 Dave's Chicken"));
  assert.ok(lastText().startsWith("You're in with 3 cases"));
  assert.equal(engine.pool('wings-e1', 'ali').casesIn, 34);
});

test('unknown text gets a short help with the commands', async () => {
  const { bot, lastText, sent } = setup();
  await bot.handleUpdate(msg('hello there'));
  const t = lastText();
  assert.ok(t.includes('/today'), t);
  assert.ok(t.includes('/pool'), t);
  assert.ok(t.includes('/join 3 Your Shop Name'), t);
  assert.deepEqual(callbacks(sent().at(-1).params.reply_markup.inline_keyboard), ['join', 'pool', 'today']);
  // A sticker (no text) also gets help; messages from bots and channel posts are ignored.
  await bot.handleUpdate({ update_id: 1, message: { chat: { id: 9, type: 'private' }, from: { first_name: 'X' }, sticker: {} } });
  assert.equal(sent().length, 2);
  await bot.handleUpdate({ update_id: 2, message: { chat: { id: 9, type: 'private' }, from: { is_bot: true }, text: '/start' } });
  await bot.handleUpdate({ update_id: 3, edited_message: { chat: { id: 9 }, text: '/start' } });
  assert.equal(sent().length, 2);
});

test('every API call uses a timeout signal and the bot URL; replies only go to the chat that wrote', async () => {
  const { bot, tg } = setup();
  await bot.handleUpdate(msg('/pool', { chatId: 777 }));
  await bot.handleUpdate(tap('today', { chatId: 888 }));
  for (const c of tg.calls) {
    assert.ok(c.init.signal instanceof AbortSignal);
    assert.equal(c.url, `https://api.telegram.org/bot${TOKEN}/${c.method}`);
  }
  assert.deepEqual(tg.calls.filter((c) => c.method === 'sendMessage').map((c) => c.params.chat_id), [777, 888]);
});

// ---------- the token never leaks ----------

test('the token never appears in anything logged, even when Telegram calls fail', async () => {
  const { bot, log } = setup({
    sendMessage: () => ({ ok: false, status: 403, json: async () => ({ ok: false, description: `Forbidden ${TOKEN}` }) }),
    answerCallbackQuery: () => {
      throw new TypeError(`fetch failed for https://api.telegram.org/bot${TOKEN}/answerCallbackQuery`);
    },
  });
  await bot.handleUpdate(msg('/start'));
  await bot.handleUpdate(tap('pool'));
  assert.ok(log.lines.length >= 3, log.lines.join('\n'));
  assert.ok(log.lines.some((l) => l.includes('sendMessage failed (403)')), log.lines.join('\n'));
  assert.ok(log.lines.some((l) => l.includes('answerCallbackQuery failed (network)')), log.lines.join('\n'));
  for (const l of log.lines) {
    assert.ok(!l.includes(TOKEN), l);
    assert.ok(!l.includes(TOKEN.split(':')[1]), l);
  }
});

test('a bad token stops start() with an error that holds no token', async () => {
  const { bot, log } = setup({
    getMe: () => ({ ok: false, status: 401, json: async () => ({ ok: false, description: 'Unauthorized' }) }),
  });
  await assert.rejects(bot.start(), (err) => {
    assert.equal(err.message, 'getMe failed (401)');
    assert.ok(!String(err.stack).includes(TOKEN));
    return true;
  });
  await bot.stop();
  for (const l of log.lines) assert.ok(!l.includes(TOKEN), l);
});

// ---------- long polling ----------

test('start(): drops the backlog, tracks the offset, and stop() ends the loop', async () => {
  let polls = 0;
  let hanging;
  const hung = new Promise((resolve) => {
    hanging = resolve;
  });
  const { bot, tg, sent } = setup({
    getMe: { id: 1, is_bot: true, username: 'mise_helper_bot' },
    getUpdates: (params, init) => {
      polls += 1;
      if (params.offset === -1) return [msg('/start', { chatId: 999 })]; // backlog: never answered
      if (polls === 2) return [msg('/pool', { chatId: 321 })];
      hanging();
      return new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
      });
    },
  });
  const backlogId = uid + 1;
  const started = await bot.start();
  assert.deepEqual(started, { username: 'mise_helper_bot' });
  await hung;
  const gets = tg.calls.filter((c) => c.method === 'getUpdates');
  assert.equal(gets[0].params.offset, -1);
  assert.equal(gets[0].params.timeout, 0);
  assert.equal(gets[1].params.offset, backlogId + 1);
  assert.equal(gets[1].params.timeout, 25);
  assert.equal(gets[2].params.offset, backlogId + 2);
  assert.deepEqual(sent().map((c) => c.params.chat_id), [321], 'the backlog message is not replayed');
  assert.ok(sent()[0].params.text.startsWith('Wings group buy:'));
  await bot.stop();
  assert.equal(tg.calls.filter((c) => c.method === 'getUpdates').length, 3);
});

test('the poll loop keeps going after network errors and logs each new error once', async () => {
  let polls = 0;
  let served;
  const servedP = new Promise((resolve) => {
    served = resolve;
  });
  const { bot, log, sent } = setup(
    {
      getMe: { id: 1, is_bot: true, username: 'mise_helper_bot' },
      getUpdates: (params, init) => {
        if (params.offset === -1) return [];
        polls += 1;
        if (polls <= 3) throw new TypeError(`fetch failed https://api.telegram.org/bot${TOKEN}/getUpdates`);
        if (polls === 4) return [msg('/pool', { chatId: 654 })];
        served();
        return new Promise((_, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason), { once: true });
        });
      },
    },
    { backoffMs: 1 },
  );
  await bot.start();
  await servedP;
  assert.deepEqual(sent().map((c) => c.params.chat_id), [654]);
  const errs = log.lines.filter((l) => l.includes('getUpdates failed (network)'));
  assert.equal(errs.length, 1, log.lines.join('\n'));
  assert.ok(log.lines.some((l) => l.includes('polling again')));
  for (const l of log.lines) assert.ok(!l.includes(TOKEN.split(':')[1]), l);
  await bot.stop();
});
