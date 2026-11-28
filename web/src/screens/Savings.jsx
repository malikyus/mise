import { motion } from 'motion/react';
import { itemWord, money, plural, round2, shortNoun } from '../format.js';
import { AnimatedMoney, LoadingBubble, ScreenHeader } from '../components/ui.jsx';
import { useLook } from '../theme.js';

// Biggest type that still fits the phone width for this amount.
function heroSize(value) {
  const len = money(value).length;
  if (len <= 6) return 'text-[88px]';
  if (len <= 7) return 'text-[78px]';
  if (len <= 8) return 'text-[68px]';
  return 'text-[58px]';
}

export default function Savings({ order, pool, line, weekSaving, days, onBack }) {
  const { look, list } = useLook();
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
      <motion.div
        key={look.id}
        className="min-h-0 flex-1 scroll flex flex-col justify-center-safe px-4 py-8 lg:mx-auto lg:w-full lg:max-w-[980px] lg:px-8"
        variants={list.container}
        initial="hidden"
        animate="show"
      >
        <div className="lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-4">
        <motion.div
          variants={list.item}
          className="t-card rounded-tile px-5 pb-7 pt-6"
        >
          <p className="t-eyebrow">Saved this week</p>
          <AnimatedMoney
            value={weekSaving}
            className={`t-display mt-1 block font-semibold leading-[1.05] tracking-[-0.045em] text-paid tabular-nums ${heroSize(weekSaving)}`}
          />
          <p className="mt-3 text-[17px]">
            {order.shop?.name}, from {days} {days === 1 ? 'order' : 'orders'}
          </p>
        </motion.div>

        {groupSaving != null && (
          <motion.div
            variants={list.item}
            className="mt-3 t-card rounded-tile px-5 pb-5 pt-5 lg:mt-0"
          >
            <p className="t-eyebrow">The group saved</p>
            <AnimatedMoney
              value={groupSaving}
              className="t-display mt-1 block text-[48px] font-semibold leading-tight tracking-[-0.03em] tabular-nums"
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
        </div>

        <motion.p
          variants={list.item}
          className="mt-3 rounded-tile bg-accent px-5 py-5 lg:mt-4 text-[22px] font-semibold leading-snug tracking-tight"
        >
          Every shop that joins makes the price better for all of them.
        </motion.p>
      </motion.div>
    </>
  );
}
