import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { article, countdown, money, plural, shortNoun } from '../format.js';
import { LoadingBubble, ScreenHeader } from '../components/ui.jsx';

function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

function Stat({ value, label }) {
  return (
    <div className="flex-1 rounded-tile bg-paper px-4 py-3.5 shadow-sm">
      <div className="text-[36px] font-semibold leading-none tracking-tight tabular-nums">{value}</div>
      <div className="mt-1.5 text-[16px] text-muted">{label}</div>
    </div>
  );
}

function TierBar({ pool, tiers, noun }) {
  const last = tiers[tiers.length - 1];
  const scaleMax = Math.max(last ? last.cases * 1.15 : 1, pool.casesIn);
  const pct = (n) => Math.min(100, (n / scaleMax) * 100);

  return (
    <div className="mt-5 pb-[60px]">
      <div className="relative h-4 rounded-full bg-soft">
        <motion.div
          className="absolute inset-y-0 left-0 rounded-full bg-ink"
          initial={false}
          animate={{ width: `${pct(pool.casesIn)}%` }}
          transition={{ type: 'spring', damping: 26, stiffness: 160 }}
        />
        {tiers.map((t) => {
          const reached = pool.casesIn >= t.cases;
          return (
            <div key={t.cases} className="absolute top-1/2" style={{ left: `${pct(t.cases)}%` }}>
              <div
                className={`h-7 w-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full ${
                  reached ? 'bg-paid' : 'bg-muted'
                }`}
              />
              <div className="absolute left-0 top-4 -translate-x-1/2 whitespace-nowrap text-center leading-tight">
                <div className={`text-[15px] font-semibold tabular-nums ${reached ? 'text-ink' : 'text-muted'}`}>
                  {money(t.price)}
                </div>
                <div className="text-[13px] text-muted">
                  {t.cases} {plural(noun, t.cases)}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function GroupBuy({ pool, line, joining, joinedCases, onJoin, onBack, onSavings }) {
  const now = useNow(1000);
  const tiers = useMemo(() => [...(pool?.tiers ?? [])].sort((a, b) => a.cases - b.cases), [pool?.tiers]);

  // Flash the price when it drops.
  const prevPrice = useRef(pool?.currentPrice);
  const [drop, setDrop] = useState(null);
  useEffect(() => {
    const price = pool?.currentPrice;
    if (price == null) return;
    if (prevPrice.current != null && price < prevPrice.current) {
      setDrop({ from: prevPrice.current, id: Date.now() });
    }
    prevPrice.current = price;
  }, [pool?.currentPrice]);
  useEffect(() => {
    if (!drop) return undefined;
    const t = setTimeout(() => setDrop(null), 3500);
    return () => clearTimeout(t);
  }, [drop]);

  if (!pool) {
    return (
      <>
        <ScreenHeader title="Group buy" onBack={onBack} />
        <div className="flex-1 px-4 pt-5">
          <LoadingBubble text="Getting the group buy" />
        </div>
      </>
    );
  }

  const noun = shortNoun(line?.unit ?? 'case');
  const cases = line?.finalQty ?? 0;
  const next = tiers.find((t) => t.cases > pool.casesIn);
  const left = countdown(pool.cutoff, now);
  const usual = line?.usualPrice;

  return (
    <>
      <ScreenHeader title="Group buy" onBack={onBack} />
      <div className="min-h-0 flex-1 scroll px-4 pb-10 pt-5">
        <p className="text-[15px] font-medium uppercase tracking-[0.08em] text-muted">Shops nearby, buying together</p>
        <h1 className="mt-1 text-[26px] font-semibold leading-tight tracking-tight">{pool.itemName}</h1>

        <div className="mt-4 flex gap-3">
          <Stat value={pool.shopsIn} label={pool.shopsIn === 1 ? 'shop in' : 'shops in'} />
          <Stat value={pool.casesIn} label={`${plural(noun, pool.casesIn)} in`} />
        </div>

        <div className="relative mt-3 overflow-hidden rounded-tile bg-paper px-4 pt-4 shadow-sm">
          <AnimatePresence>
            {drop && (
              <motion.div
                key={drop.id}
                className="pointer-events-none absolute inset-0 bg-accent"
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 1, 1, 0] }}
                exit={{ opacity: 0 }}
                transition={{ duration: 2.4, times: [0, 0.15, 0.6, 1] }}
              />
            )}
          </AnimatePresence>

          <div className="relative">
            <div className="flex h-8 items-center justify-between gap-2">
              <span className="text-[16px] text-muted">Price now</span>
              <AnimatePresence>
                {drop && (
                  <motion.span
                    key={drop.id}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0 }}
                    className="rounded-full bg-ink px-3 py-1 text-[14px] font-semibold text-paper"
                  >
                    Down from {money(drop.from)}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>

            <div className="mt-1 flex items-end gap-2">
              <div className="relative h-[60px] overflow-hidden">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.div
                    key={pool.currentPrice}
                    initial={{ y: 48, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: -48, opacity: 0 }}
                    transition={{ type: 'spring', damping: 20, stiffness: 220 }}
                    className="text-[52px] font-semibold leading-[60px] tracking-tight tabular-nums"
                  >
                    {money(pool.currentPrice)}
                  </motion.div>
                </AnimatePresence>
              </div>
              <span className="pb-2 text-[17px] text-muted">
                {article(noun)} {noun}
              </span>
            </div>
            {usual != null && <p className="text-[16px] text-muted">Usual price {money(usual)}</p>}

            <TierBar pool={pool} tiers={tiers} noun={noun} />

            <p className="pb-4 text-[16px] font-medium">
              {next
                ? `${next.cases - pool.casesIn} more ${plural(noun, next.cases - pool.casesIn)} and it drops to ${money(next.price)} for everyone.`
                : 'Best price reached.'}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between rounded-tile bg-paper px-4 py-3.5 shadow-sm">
          <span className="text-[16px] text-muted">{left?.closed ? 'Order window' : 'Closes in'}</span>
          {left?.closed ? (
            <span className="text-[26px] font-semibold text-danger">Closed</span>
          ) : left ? (
            <span className="flex items-baseline gap-1.5">
              <span className="text-[30px] font-semibold tabular-nums tracking-tight">{left.value}</span>
              <span className="text-[15px] text-muted">{left.unit}</span>
            </span>
          ) : (
            <span className="text-[16px] text-muted">Today</span>
          )}
        </div>

        <div className="mt-5 space-y-3">
          {pool.joined ? (
            <div className="flex h-14 w-full items-center justify-center rounded-full bg-paid-soft text-[18px] font-semibold text-paid">
              You're in with {joinedCases ?? cases} {plural(noun, joinedCases ?? cases)}
            </div>
          ) : (
            <button
              type="button"
              onClick={onJoin}
              disabled={joining || !line || cases < 1}
              className="btn btn-dark h-14 w-full text-[18px]"
            >
              {joining ? 'Joining' : `Join with ${cases} ${plural(noun, cases)}`}
            </button>
          )}
          <button type="button" onClick={onSavings} className="btn btn-soft h-14 w-full text-[18px]">
            See the savings
          </button>
        </div>
      </div>
    </>
  );
}
