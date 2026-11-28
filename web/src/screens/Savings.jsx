import { motion } from 'motion/react';
import { itemWord, money, plural, round2, shortNoun } from '../format.js';
import { AnimatedMoney, LoadingBubble, ScreenHeader } from '../components/ui.jsx';

// Biggest type that still fits the phone width for this amount.
function heroSize(value) {
  const len = money(value).length;
  if (len <= 6) return 'text-[88px]';
  if (len <= 7) return 'text-[78px]';
  if (len <= 8) return 'text-[68px]';
  return 'text-[58px]';
}

export default function Savings({ order, pool, line, weekSaving, days, onBack }) {
  if (!order) {
    return (
      <>
        <ScreenHeader title="Savings" onBack={onBack} />
        <div className="flex-1 px-4 pt-5">
          <LoadingBubble text="Adding it up" />
        </div>
      </>
    );
  }

  const noun = shortNoun(line?.unit ?? 'case');
  const groupSaving =
    pool && line ? Math.max(0, round2((line.usualPrice - pool.currentPrice) * pool.casesIn)) : null;

  return (
    <>
      <ScreenHeader title="Savings" onBack={onBack} />
      <div className="min-h-0 flex-1 scroll flex flex-col justify-center-safe px-4 py-8">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35 }}
          className="rounded-tile bg-paper px-5 pb-7 pt-6 shadow-sm"
        >
          <p className="text-[19px] font-medium text-muted">Saved this week</p>
          <AnimatedMoney
            value={weekSaving}
            className={`mt-1 block font-semibold leading-[1.05] tracking-[-0.045em] text-paid tabular-nums ${heroSize(weekSaving)}`}
          />
          <p className="mt-3 text-[17px]">
            {order.shop?.name}, from {days} {days === 1 ? 'order' : 'orders'}
          </p>
        </motion.div>

        {groupSaving != null && (
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.12 }}
            className="mt-3 rounded-tile bg-paper px-5 pb-5 pt-5 shadow-sm"
          >
            <p className="text-[18px] font-medium text-muted">The group saved</p>
            <AnimatedMoney
              value={groupSaving}
              className="mt-1 block text-[48px] font-semibold leading-tight tracking-[-0.03em] tabular-nums"
            />
            <p className="mt-1 text-[17px]">
              {pool.casesIn} {plural(noun, pool.casesIn)} of {itemWord(line.name)} at {money(pool.currentPrice)}, not{' '}
              {money(line.usualPrice)}
            </p>
            <p className="mt-1 text-[16px] text-muted">
              {pool.shopsIn} {pool.shopsIn === 1 ? 'shop' : 'shops'} in
            </p>
          </motion.div>
        )}

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: 0.24 }}
          className="mt-3 rounded-tile bg-accent px-5 py-5 text-[22px] font-semibold leading-snug tracking-tight"
        >
          Every shop that joins makes the price better for all of them.
        </motion.p>
      </div>
    </>
  );
}
