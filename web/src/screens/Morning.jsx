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
import { LoadingBubble, Sender, Stepper, TypingDots } from '../components/ui.jsx';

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
      <div className="flex flex-wrap gap-2">
        {signals.map((sig, i) => {
          const on = open === i;
          const pct = Number(sig.effectPct) || 0;
          return (
            <button
              key={`${sig.type}-${i}`}
              type="button"
              aria-expanded={on}
              onClick={() => setOpen(on ? null : i)}
              className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-2 text-left text-[15px] font-medium transition-colors ${
                on ? 'border-ink bg-ink text-paper' : 'border-line bg-soft text-ink'
              }`}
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

function StockRow({ line, busy, onStock }) {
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
      <div className="mt-3 rounded-2xl bg-soft p-3">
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
      <div className="mt-3 flex items-center gap-2 rounded-2xl bg-soft py-2 pl-3 pr-2">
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
    <div className="mt-3 flex items-center gap-2 rounded-2xl bg-soft py-2 pl-3 pr-2">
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

function OrderLine({ line, pool, busy, onStock, onEdit }) {
  const noun = shortNoun(line.unit);
  // Once joined, this line goes through the group buy; the polled pool price is the freshest.
  const viaPool = Boolean(pool?.joined && pool.itemId === line.itemId);
  const price = viaPool ? pool.currentPrice : line.price;
  const supplier =
    viaPool && !/group buy/i.test(line.supplier) ? `${capitalise(pool.itemId)} group buy` : line.supplier;
  const changed = line.finalQty !== line.suggestedQty;

  return (
    <div className="border-t border-line py-4 first:border-t-0">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-[19px] font-semibold leading-tight">{line.name}</h3>
        {line.saving > 0 && (
          <span className="shrink-0 rounded-full bg-paid-soft px-2.5 py-1 text-[14px] font-semibold text-paid">
            Save {money(line.saving)}
          </span>
        )}
      </div>

      <button
        type="button"
        onClick={() => onEdit(line.itemId)}
        className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-left text-[20px]"
      >
        <span>Order</span>
        <span className="inline-flex min-w-[44px] items-center justify-center rounded-xl border-2 border-ink bg-paper px-2.5 py-0.5 font-semibold tabular-nums">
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

      <StockRow line={line} busy={busy} onStock={onStock} />
    </div>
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

  return (
    <>
      <header className="relative z-10 grid grid-cols-[1fr_auto] items-center gap-x-3 border-b border-line bg-paper px-4 pb-3 pt-4">
        <h1 className="min-w-0 truncate text-[22px] font-semibold leading-tight tracking-tight">
          {order?.shop?.name ?? 'Mise'}
        </h1>
        <button
          type="button"
          onClick={onRefresh}
          disabled={!order || Boolean(checking)}
          className="btn btn-soft h-10 shrink-0 px-3.5 text-[15px]"
        >
          <RefreshIcon spinning={Boolean(checking)} />
          Refresh
        </button>
        <div className="col-span-2 mt-1 flex flex-wrap items-center gap-x-2 text-[15px] text-muted">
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

      <div className="min-h-0 flex-1 scroll px-4 pb-10 pt-5">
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

        {order && (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
            <div
              className={`rounded-bubble rounded-tl-md bg-paper p-4 shadow-sm transition-opacity duration-300 ${
                checking ? 'opacity-50' : ''
              }`}
            >
              <p className="text-[18px] leading-snug">Morning. Here's today's order.</p>
              <Signals signals={order.signals} />

              <div className="mt-2">
                {order.lines.map((line) => (
                  <OrderLine
                    key={line.itemId}
                    line={line}
                    pool={pool}
                    busy={Boolean(pending[`stock:${line.itemId}`])}
                    onStock={onStock}
                    onEdit={onEdit}
                  />
                ))}
              </div>

              <div className="border-t border-line pt-4">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-[17px] text-muted">Order total</span>
                  <span className="text-[34px] font-semibold leading-none tracking-tight tabular-nums">
                    {money(order.total)}
                  </span>
                </div>
                <p className="mt-3 text-[22px] font-semibold leading-tight text-paid">
                  Saving vs usual: {money(order.savingTotal)}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              <button type="button" onClick={onSend} className="btn btn-dark h-14 w-full text-[18px]">
                Send order
              </button>
              {pool && (
                <button type="button" onClick={onPool} className="btn btn-soft h-14 w-full px-4 text-[18px]">
                  {pool.joined ? `In the ${poolWord} pool` : `Join ${poolWord} pool`}: {pool.shopsIn}{' '}
                  {pool.shopsIn === 1 ? 'shop' : 'shops'} in
                </button>
              )}
            </div>
          </motion.div>
        )}
      </div>
    </>
  );
}
