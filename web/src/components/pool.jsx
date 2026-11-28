// Pool parts shared by the presenter's Group buy screen and the guest join screen.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { article, countdown, money, plural } from '../format.js';

export function useNow(ms = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return now;
}

export function useSortedTiers(pool) {
  return useMemo(() => [...(pool?.tiers ?? [])].sort((a, b) => a.cases - b.cases), [pool?.tiers]);
}

export function Stat({ value, label }) {
  return (
    <div className="flex-1 t-card rounded-tile px-4 py-3.5">
      <div className="t-display text-[36px] font-semibold leading-none tracking-tight tabular-nums">{value}</div>
      <div className="mt-1.5 text-[16px] text-muted">{label}</div>
    </div>
  );
}

// Shops in, cases in.
export function PoolStats({ pool, noun }) {
  return (
    <div className="flex gap-3">
      <Stat value={pool.shopsIn} label={pool.shopsIn === 1 ? 'shop in' : 'shops in'} />
      <Stat value={pool.casesIn} label={`${plural(noun, pool.casesIn)} in`} />
    </div>
  );
}

export function TierBar({ pool, tiers, noun }) {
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

// Price now, with the price-drop flash, the tier bar and how far the next tier is.
export function PriceCard({ pool, noun, usual, className = '' }) {
  const tiers = useSortedTiers(pool);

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

  const next = tiers.find((t) => t.cases > pool.casesIn);

  return (
    <div className={`relative overflow-hidden t-card rounded-tile px-4 pt-4 ${className}`}>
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
                className="t-display text-[52px] font-semibold leading-[60px] tracking-tight tabular-nums"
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
  );
}

// "Closes in 2:45 hrs left", or "Closed" once the cutoff has passed.
export function CutoffCard({ cutoff, now, className = '' }) {
  const left = countdown(cutoff, now);
  return (
    <div className={`flex items-center justify-between t-card rounded-tile px-4 py-3.5 ${className}`}>
      <span className="text-[16px] text-muted">{left?.closed ? 'Order window' : 'Closes in'}</span>
      {left?.closed ? (
        <span className="t-display text-[26px] font-semibold text-danger">Closed</span>
      ) : left ? (
        <span className="flex items-baseline gap-1.5">
          <span className="t-display text-[30px] font-semibold tabular-nums tracking-tight">{left.value}</span>
          <span className="text-[15px] text-muted">{left.unit}</span>
        </span>
      ) : (
        <span className="text-[16px] text-muted">Today</span>
      )}
    </div>
  );
}
