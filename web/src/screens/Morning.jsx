import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  article,
  capitalise,
  hostOf,
  itemWord,
  longDate,
  money,
  plural,
  shortNoun,
  stockConfirmedText,
  stockQuestion,
} from '../format.js';
import { BallIcon, CheckIcon, RefreshIcon, WeatherIcon } from '../components/icons.jsx';
import { AnimatedMoney, LoadingBubble, Sender, Stepper, TypingDots } from '../components/ui.jsx';
import { useLook } from '../theme.js';
import { useDesktop } from '../useDesktop.js';

function LiveTag({ live }) {
  if (live) {
    return (
      <span className="inline-flex items-center gap-2 font-semibold text-paid">
        <span className="live-dot" aria-hidden="true" />
        Live
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2 w-2 rounded-full border-2 border-muted" aria-hidden="true" />
      Last check
    </span>
  );
}

function CheckingStrip({ messages }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    setI(0);
    if (messages.length < 2) return undefined;
    const t = setInterval(() => setI((n) => (n + 1) % messages.length), 1300);
    return () => clearInterval(t);
  }, [messages]);

  return (
    <motion.div
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      className="overflow-hidden border-b border-line bg-paper"
      role="status"
      aria-live="polite"
    >
      <div className="flex items-center gap-3 px-4 py-3 text-[17px] font-medium">
        <TypingDots />
        <AnimatePresence mode="wait" initial={false}>
          <motion.span
            key={i}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18 }}
          >
            {messages[i % messages.length]}
          </motion.span>
        </AnimatePresence>
      </div>
    </motion.div>
  );
}

function Signals({ signals }) {
  const [open, setOpen] = useState(null);
  if (!signals?.length) return null;
  const active = open != null ? signals[open] : null;

  return (
    <div className="mt-4">
      <div className="flex flex-wrap gap-2" data-tour="signals">
        {signals.map((sig, i) => {
          const on = open === i;
          const pct = Number(sig.effectPct) || 0;
          return (
            <button
              key={`${sig.type}-${i}`}
              type="button"
              aria-expanded={on}
              onClick={() => setOpen(on ? null : i)}
              className="t-chip inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-left text-[15px] font-medium transition-colors"
            >
              {sig.type === 'football' ? <BallIcon /> : <WeatherIcon rain={pct > 0} />}
              <span>{sig.headline}</span>
              {pct !== 0 && <span className="opacity-60">{pct > 0 ? `+${pct}%` : `${pct}%`}</span>}
            </button>
          );
        })}
      </div>
      <AnimatePresence initial={false}>
        {active && (
          <motion.div
            key={open}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="mt-2 rounded-2xl bg-soft px-4 py-3 text-[15px]">
              {active.source ? (
                <>
                  Source:{' '}
                  <a
                    href={active.source}
                    target="_blank"
                    rel="noreferrer"
                    className="break-all font-semibold underline underline-offset-2"
                  >
                    {hostOf(active.source)}
                  </a>
                </>
              ) : (
                'Source: last check'
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StockRow({ line, busy, onStock, tour }) {
  const [changing, setChanging] = useState(false);
  const [value, setValue] = useState(line.stockEstimate);
  const noun = shortNoun(line.unit);

  useEffect(() => {
    if (!changing) setValue(line.stockEstimate);
  }, [line.stockEstimate, changing]);

  const save = async (n) => {
    const ok = await onStock(line.itemId, n);
    if (ok) setChanging(false);
  };

  if (changing) {
    return (
      <div className="t-stock mt-3 rounded-2xl p-3" data-tour={tour}>
        <p className="text-[16px] font-medium">How many {plural(noun, 2)} left?</p>
        <div className="mt-2 flex items-center gap-2">
          <Stepper value={value} onChange={setValue} label={`${plural(noun, 2)} left`} />
          <button
            type="button"
            onClick={() => save(value)}
            disabled={busy}
            className="btn btn-dark h-12 flex-1 text-[16px]"
          >
            {busy ? 'Saving' : 'Save'}
          </button>
        </div>
        <button type="button" onClick={() => setChanging(false)} className="mt-1 h-10 px-1 text-[15px] text-muted">
          Cancel
        </button>
      </div>
    );
  }

  if (line.stockConfirmed) {
    return (
      <div className="t-stock mt-3 flex items-center gap-2 rounded-2xl py-2 pl-3 pr-2" data-tour={tour}>
        <span className="text-paid">
          <CheckIcon />
        </span>
        <span className="flex-1 text-[16px]">{stockConfirmedText(line.stockEstimate, line.unit)}</span>
        <button
          type="button"
          onClick={() => setChanging(true)}
          className="h-10 rounded-full px-3 text-[15px] font-medium underline underline-offset-2"
        >
          Change
        </button>
      </div>
    );
  }

  return (
    <div className="t-stock mt-3 flex items-center gap-2 rounded-2xl py-2 pl-3 pr-2" data-tour={tour}>
      <span className="flex-1 text-[16px] font-medium">{stockQuestion(line.stockEstimate, line.unit)}</span>
      <button
        type="button"
        onClick={() => save(line.stockEstimate)}
        disabled={busy}
        className="btn btn-dark h-10 px-4 text-[15px]"
      >
        Yes
      </button>
      <button
        type="button"
        onClick={() => setChanging(true)}
        disabled={busy}
        className="btn btn-soft h-10 px-4 text-[15px]"
      >
        Change
      </button>
    </div>
  );
}

function OrderLine({ line, pool, busy, onStock, onEdit, variants, first }) {
  const noun = shortNoun(line.unit);
  // Once joined, this line goes through the group buy; the polled pool price is the freshest.
  const viaPool = Boolean(pool?.joined && pool.itemId === line.itemId);
  const price = viaPool ? pool.currentPrice : line.price;
  const supplier =
    viaPool && !/group buy/i.test(line.supplier) ? `${capitalise(pool.itemId)} group buy` : line.supplier;
  const changed = line.finalQty !== line.suggestedQty;

  return (
    <motion.div className="t-line" variants={variants} data-tour={first ? 'line' : undefined}>
      <div className="flex items-start justify-between gap-3">
        <h3 className="t-display text-[19px] leading-tight">{line.name}</h3>
        {line.saving > 0 && (
          <span className="t-save shrink-0 rounded-full px-2.5 py-1 text-[14px] font-semibold">
            Save {money(line.saving)}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => onEdit(line.itemId)}
        data-tour={first ? 'qty' : undefined}
        className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-left text-[20px]"
      >
        <span>Order</span>
        <span className="t-qty inline-flex min-w-[44px] items-center justify-center rounded-xl border-2 px-2.5 py-0.5 font-semibold tabular-nums">
          {line.finalQty}
        </span>
        <span>x {line.unit}</span>
        <span className="sr-only">. Tap to change.</span>
      </button>
      {changed && <p className="mt-1 text-[14px] text-muted">Mise said {line.suggestedQty}</p>}

      <p className="mt-2 text-[16px]">
        {supplier}, {money(price)} {article(noun)} {noun}
      </p>
      <p className="mt-0.5 text-[16px] text-muted">{line.reason}</p>

      {line.adjustedNote && (
        <div className="mt-3 rounded-2xl bg-accent px-3.5 py-2.5 text-[16px] font-medium leading-snug">
          {line.adjustedNote}
        </div>
      )}

      <StockRow line={line} busy={busy} onStock={onStock} tour={first ? 'stock' : undefined} />
    </motion.div>
  );
}

export default function Morning({
  order,
  pool,
  loadError,
  onRetry,
  checking,
  onRefresh,
  onStock,
  onEdit,
  onSend,
  onPool,
  pending,
}) {
  const poolLine = order && pool ? order.lines.find((l) => l.itemId === pool.itemId) : null;
  const poolWord = itemWord(poolLine?.name ?? 'wings');
  const { look, list, tap } = useLook();
  const desktop = useDesktop();

  return (
    <>
      <header className="t-header relative z-10 grid grid-cols-[1fr_auto] items-center gap-x-3 px-4 pb-4 pt-4 lg:px-8 lg:pt-5">
        <p className="t-eyebrow col-span-2 mb-1">Morning order</p>
        <h1 className="t-display min-w-0 truncate text-[26px] leading-tight">
          {order?.shop?.name ?? 'Mise'}
        </h1>
        <button
          type="button"
          onClick={onRefresh}
          data-tour="refresh"
          disabled={!order || Boolean(checking)}
          className="btn btn-soft h-10 shrink-0 px-3.5 text-[15px]"
        >
          <RefreshIcon spinning={Boolean(checking)} />
          Refresh
        </button>
        <div className="t-sub col-span-2 mt-1 flex flex-wrap items-center gap-x-2 text-[15px]">
          {order ? (
            <>
              <span>{longDate(order.date)}</span>
              <span aria-hidden="true">·</span>
              <LiveTag live={order.live} />
            </>
          ) : (
            <span>Today</span>
          )}
        </div>
      </header>

      <AnimatePresence>{checking && <CheckingStrip key="checking" messages={checking} />}</AnimatePresence>

      <div className="min-h-0 flex-1 scroll px-4 pb-10 pt-5 lg:px-8 lg:pt-6">
        <Sender />

        {!order && !loadError && <LoadingBubble text="Getting today's order" />}

        {!order && loadError && (
          <div className="rounded-bubble rounded-tl-md bg-paper p-5 shadow-sm">
            <p className="text-[17px]">Couldn't get today's order.</p>
            <button type="button" onClick={onRetry} className="btn btn-dark mt-3 h-12 px-6 text-[16px]">
              Try again
            </button>
          </div>
        )}

        {order && desktop && (
          <motion.div
            key={look.id}
            variants={list.container}
            initial="hidden"
            animate="show"
            className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6"
          >
            <motion.div variants={list.item}>
              <div
                className={`t-card rounded-bubble rounded-tl-md p-5 transition-opacity duration-300 ${
                  checking ? 'opacity-50' : ''
                }`}
              >
                <p className="text-[18px] leading-snug">Morning. Here's today's order.</p>
                <motion.div className="t-lines desk-lines mt-2" variants={list.container}>
                  {order.lines.map((line, i) => (
                    <OrderLine
                      key={line.itemId}
                      first={i === 0}
                      variants={list.item}
                      line={line}
                      pool={pool}
                      busy={Boolean(pending[`stock:${line.itemId}`])}
                      onStock={onStock}
                      onEdit={onEdit}
                    />
                  ))}
                </motion.div>
              </div>
            </motion.div>

            <motion.div variants={list.item} className="sticky top-0 space-y-4">
              <div className={`t-card rounded-tile p-4 transition-opacity duration-300 ${checking ? 'opacity-50' : ''}`}>
                <p className="t-eyebrow">Why today is different</p>
                <Signals signals={order.signals} />
              </div>
              <div className="t-card rounded-tile px-4 pb-4">
                <div className="t-total" data-tour="total">
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="t-muted text-[17px]">Order total</span>
                    <AnimatedMoney value={order.total} className="t-display text-[36px] leading-none tabular-nums" />
                  </div>
                  <p className="t-saving mt-3 text-[22px] font-semibold leading-tight">
                    Saving vs usual: <AnimatedMoney value={order.savingTotal} />
                  </p>
                </div>
              </div>
              <motion.button
                type="button"
                whileTap={{ scale: tap }}
                onClick={onSend}
                data-tour="send"
                className="btn btn-dark h-14 w-full text-[18px]"
              >
                Send order
              </motion.button>
              {pool && (
                <motion.button
                  type="button"
                  whileTap={{ scale: tap }}
                  onClick={onPool}
                  data-tour="pool"
                  className="btn btn-soft h-14 w-full px-4 text-[18px]"
                >
                  {pool.joined ? `In the ${poolWord} pool` : `Join ${poolWord} pool`}: {pool.shopsIn}{' '}
                  {pool.shopsIn === 1 ? 'shop' : 'shops'} in
                </motion.button>
              )}
            </motion.div>
          </motion.div>
        )}

        {order && !desktop && (
          <motion.div key={look.id} variants={list.container} initial="hidden" animate="show">
            <motion.div variants={list.item}>
            <div
              className={`t-card rounded-bubble rounded-tl-md p-4 transition-opacity duration-300 ${
                checking ? 'opacity-50' : ''
              }`}
            >
              <p className="text-[18px] leading-snug">Morning. Here's today's order.</p>
              <Signals signals={order.signals} />

              <motion.div className="t-lines mt-3" variants={list.container}>
                {order.lines.map((line, i) => (
                  <OrderLine
                    key={line.itemId}
                    first={i === 0}
                    variants={list.item}
                    line={line}
                    pool={pool}
                    busy={Boolean(pending[`stock:${line.itemId}`])}
                    onStock={onStock}
                    onEdit={onEdit}
                  />
                ))}
              </motion.div>

              <motion.div className="t-total" variants={list.item} data-tour="total">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="t-muted text-[17px]">Order total</span>
                  <AnimatedMoney
                    value={order.total}
                    className="t-display text-[36px] leading-none tabular-nums"
                  />
                </div>
                <p className="t-saving mt-3 text-[22px] font-semibold leading-tight">
                  Saving vs usual: <AnimatedMoney value={order.savingTotal} />
                </p>
              </motion.div>
            </div>
            </motion.div>

            <motion.div className="mt-4 space-y-3" variants={list.item}>
              <motion.button
                type="button"
                whileTap={{ scale: tap }}
                onClick={onSend}
                data-tour="send"
                className="btn btn-dark h-14 w-full text-[18px]"
              >
                Send order
              </motion.button>
              {pool && (
                <motion.button
                  type="button"
                  whileTap={{ scale: tap }}
                  onClick={onPool}
                  data-tour="pool"
                  className="btn btn-soft h-14 w-full px-4 text-[18px]"
                >
                  {pool.joined ? `In the ${poolWord} pool` : `Join ${poolWord} pool`}: {pool.shopsIn}{' '}
                  {pool.shopsIn === 1 ? 'shop' : 'shops'} in
                </motion.button>
              )}
            </motion.div>
          </motion.div>
        )}
      </div>
    </>
  );
}
