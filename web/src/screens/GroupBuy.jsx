import { motion } from 'motion/react';
import { plural, shortNoun } from '../format.js';
import { useLook } from '../theme.js';
import { LoadingBubble, ScreenHeader } from '../components/ui.jsx';
import { CutoffCard, PoolStats, PriceCard, useNow } from '../components/pool.jsx';
import JoinQr from '../components/JoinQr.jsx';
import { useDesktop } from '../useDesktop.js';

export default function GroupBuy({ pool, line, joining, joinedCases, onJoin, onBack, onSavings }) {
  const now = useNow(1000);
  const { look, list, tap } = useLook();
  const desktop = useDesktop();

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

  const actions = (
    <motion.div className="mt-5 space-y-3" variants={list.item}>
      {pool.joined ? (
        <div className="flex h-14 w-full items-center justify-center t-save rounded-full text-[18px] font-semibold">
          You're in with {joinedCases ?? cases} {plural(noun, joinedCases ?? cases)}
        </div>
      ) : (
        <motion.button
          type="button"
          whileTap={{ scale: tap }}
          onClick={onJoin}
          data-tour="join"
          disabled={joining || !line || cases < 1}
          className="btn btn-dark h-14 w-full text-[18px]"
        >
          {joining ? 'Joining' : `Join with ${cases} ${plural(noun, cases)}`}
        </motion.button>
      )}
      <button type="button" onClick={onSavings} className="btn btn-soft h-14 w-full text-[18px]">
        See the savings
      </button>
    </motion.div>
  );

  const title = (
    <motion.div variants={list.item}>
      <p className="t-eyebrow">Shops nearby, buying together</p>
      <h1 className="t-display mt-1 text-[28px] font-semibold leading-tight tracking-tight">{pool.itemName}</h1>
    </motion.div>
  );

  if (desktop) {
    return (
      <>
        <ScreenHeader title="Group buy" onBack={onBack} />
        <motion.div
          key={look.id}
          className="min-h-0 flex-1 scroll px-8 pb-8 pt-5"
          variants={list.container}
          initial="hidden"
          animate="show"
        >
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,400px)] items-start gap-6">
            <div>
              {title}
              <motion.div className="mt-4" variants={list.item}>
                <PoolStats pool={pool} noun={noun} />
              </motion.div>
              <motion.div variants={list.item} data-tour="price" className="mt-3">
                <PriceCard pool={pool} noun={noun} usual={line?.usualPrice} />
              </motion.div>
              <motion.div variants={list.item}>
                <CutoffCard cutoff={pool.cutoff} now={now} className="mt-3" />
              </motion.div>
            </div>
            <div>
              <motion.div variants={list.item} data-tour="qr">
                <JoinQr poolId={pool.id} className="qr-big" />
              </motion.div>
              {actions}
            </div>
          </div>
        </motion.div>
      </>
    );
  }

  return (
    <>
      <ScreenHeader title="Group buy" onBack={onBack} />
      <motion.div
        key={look.id}
        className="min-h-0 flex-1 scroll px-4 pb-10 pt-5"
        variants={list.container}
        initial="hidden"
        animate="show"
      >
        {title}

        <motion.div className="mt-4" variants={list.item}>
          <PoolStats pool={pool} noun={noun} />
        </motion.div>

        <motion.div variants={list.item} data-tour="qr" className="mt-3">
          <JoinQr poolId={pool.id} />
        </motion.div>

        <motion.div variants={list.item} data-tour="price" className="mt-3">
          <PriceCard pool={pool} noun={noun} usual={line?.usualPrice} />
        </motion.div>

        <motion.div variants={list.item}>
          <CutoffCard cutoff={pool.cutoff} now={now} className="mt-3" />
        </motion.div>

        {actions}
      </motion.div>
    </>
  );
}
