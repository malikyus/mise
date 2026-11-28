// Guest join screen: another chicken shop scanned the QR on the presenter's screen.
// Real backend only (no offline data), polled every 2s. No demo keys, no other screens.
import { useCallback, useEffect, useRef, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { guestApi, kindOf } from '../api.js';
import { countdown, money, plural } from '../format.js';
import { guestId, saveCases, saveName, savedCases, savedName } from '../guest.js';
import { LoadingBubble, Orb, Stepper } from '../components/ui.jsx';
import { CutoffCard, PoolStats, PriceCard, useNow, useSortedTiers } from '../components/pool.jsx';
import ErrorBoundary from '../components/ErrorBoundary.jsx';

const POLL_MS = 2000;
const NOUN = 'case';
const MIN_CASES = 1;
const MAX_CASES = 20;
const DEFAULT_CASES = 3;
const NAME_MAX = 40;
const SHOW_PROBLEM_AFTER = 2; // failed polls in a row before the "can't reach" banner shows

const UNREACHABLE = "Can't reach the group buy right now. Try again in a moment.";
const MISSING = "Can't find this group buy. Scan the code again.";
const JOIN_FAILED = "That didn't go through. Try again.";
const POOL_FULL = 'The group buy is full. Thanks for trying.';

const problemFor = (err) => (kindOf(err) === 'http' && err.status === 404 ? 'missing' : 'unreachable');

function Header() {
  return (
    <header className="t-header px-5 pb-3.5 pt-4">
      <div className="flex items-center gap-2">
        <Orb size={22} />
        <span className="text-[15px] font-semibold">Mise</span>
      </div>
      <h1 className="t-display mt-2.5 text-[28px] font-semibold leading-tight tracking-tight">Wings group buy</h1>
      <p className="mt-0.5 text-[17px] text-muted">Shops near Ali's Chicken, E1</p>
    </header>
  );
}

function Problem({ kind, onRetry, compact = false }) {
  const text = kind === 'missing' ? MISSING : UNREACHABLE;
  if (compact) {
    return (
      <div role="alert" className="mt-4 flex items-center gap-3 t-card rounded-tile px-4 py-3">
        <p className="flex-1 text-[16px] font-medium leading-snug">{text}</p>
        <button type="button" onClick={onRetry} className="btn btn-soft h-12 flex-none px-5 text-[16px]">
          Retry
        </button>
      </div>
    );
  }
  return (
    <div role="alert" className="mt-6 flex flex-col items-start gap-4">
      <p className="text-[21px] font-semibold leading-snug">{text}</p>
      <button type="button" onClick={onRetry} className="btn btn-dark h-14 px-8 text-[18px]">
        Try again
      </button>
    </div>
  );
}

function JoinForm({ name, setName, cases, setCases, joining, closed, error, onSubmit }) {
  return (
    <form onSubmit={onSubmit} className="mt-3 t-card rounded-tile px-4 pb-4 pt-4">
      <label htmlFor="guest-name" className="block text-[17px] font-semibold">
        Your shop's name
      </label>
      <input
        id="guest-name"
        type="text"
        value={name}
        onChange={(e) => setName(e.target.value.slice(0, NAME_MAX))}
        placeholder="e.g. Dave's Chicken"
        maxLength={NAME_MAX}
        autoComplete="organization"
        autoCapitalize="words"
        enterKeyHint="go"
        className="mt-2 h-14 w-full rounded-2xl border border-line bg-soft px-4 text-[18px] outline-none placeholder:text-muted focus:border-ink"
      />

      <div className="mt-4 flex items-center justify-between gap-3">
        <span className="text-[17px] font-semibold">Cases of wings</span>
        <Stepper value={cases} onChange={setCases} min={MIN_CASES} max={MAX_CASES} label="Cases of wings" big />
      </div>

      <button
        type="submit"
        disabled={joining || closed}
        className="btn btn-dark mt-5 h-16 w-full text-[20px]"
      >
        {closed ? 'This group buy has closed' : joining ? 'Joining' : `Join with ${cases} ${plural(NOUN, cases)}`}
      </button>

      {error && (
        <p role="alert" className="mt-3 text-[16px] font-medium text-danger">
          {error}
        </p>
      )}
    </form>
  );
}

function Joined({ cases, pool, nextTier }) {
  return (
    <div role="status" className="mt-3 rounded-tile bg-paid-soft px-5 py-5">
      <p className="text-[24px] font-semibold leading-tight text-paid">
        {cases ? `You're in with ${cases} ${plural(NOUN, cases)}` : "You're in"}
      </p>
      <p className="mt-2 text-[18px] leading-snug">
        Price now <span className="font-semibold tabular-nums">{money(pool.currentPrice)}</span> a {NOUN}.
      </p>
      <p className="mt-1 text-[16px] leading-snug text-muted">
        {nextTier ? 'Keep this page open to watch it drop.' : 'Best price reached.'}
      </p>
    </div>
  );
}

function GuestScreen({ poolId }) {
  const me = guestId();
  const now = useNow(1000);
  const [pool, setPool] = useState(null);
  const [problem, setProblem] = useState(null); // null | 'unreachable' | 'missing'
  const [name, setName] = useState(savedName);
  const [cases, setCases] = useState(DEFAULT_CASES);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState(null);
  const [joinedCases, setJoinedCases] = useState(() => savedCases(poolId));
  const tiers = useSortedTiers(pool);

  const seq = useRef(0); // bumps on our own join, so a poll that started before it is dropped
  const inFlight = useRef(false);
  const failures = useRef(0);
  const hasPool = useRef(false);
  const joinLock = useRef(false);

  const tick = useCallback(async () => {
    if (inFlight.current) return;
    inFlight.current = true;
    const started = seq.current;
    try {
      const p = await guestApi.pool(poolId, me);
      failures.current = 0;
      if (started === seq.current && p) {
        hasPool.current = true;
        setPool(p);
      }
      setProblem(null);
      setJoinError((e) => (e === UNREACHABLE ? null : e)); // back online: the old "can't reach" no longer holds
    } catch (err) {
      console.warn('[mise] guest poll failed', err);
      failures.current += 1;
      if (!hasPool.current || failures.current >= SHOW_PROBLEM_AFTER) setProblem(problemFor(err));
    } finally {
      inFlight.current = false;
    }
  }, [poolId, me]);

  useEffect(() => {
    tick();
    const timer = setInterval(tick, POLL_MS);
    return () => clearInterval(timer);
  }, [tick]);

  const retry = () => {
    if (!hasPool.current) setProblem(null); // back to "Getting the group buy" while it tries
    tick();
  };

  const left = pool ? countdown(pool.cutoff, now) : null;
  const closed = Boolean(left?.closed);

  const onJoin = async (e) => {
    e.preventDefault();
    if (joinLock.current || joining || closed || !pool) return; // a double tap sends one request
    joinLock.current = true;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur(); // drop the keyboard
    const clean = name.trim().slice(0, NAME_MAX);
    saveName(clean);
    setJoining(true);
    setJoinError(null);
    seq.current += 1;
    try {
      const p = await guestApi.join(poolId, me, cases, clean);
      seq.current += 1; // a poll sent while the join was in flight may predate it: drop it
      hasPool.current = true;
      setPool(p);
      setProblem(null);
      setJoinedCases(cases);
      saveCases(poolId, cases);
    } catch (err) {
      console.warn('[mise] guest join failed', err);
      if (kindOf(err) !== 'http') setJoinError(UNREACHABLE);
      else setJoinError(/full/i.test(err.detail ?? '') ? POOL_FULL : JOIN_FAILED);
    } finally {
      joinLock.current = false;
      setJoining(false);
    }
  };

  let body;
  if (!pool) {
    body = problem ? (
      <Problem kind={problem} onRetry={retry} />
    ) : (
      <div className="mt-5">
        <LoadingBubble text="Getting the group buy" />
      </div>
    );
  } else {
    const nextTier = tiers.find((t) => t.cases > pool.casesIn);
    body = (
      <>
        {problem && <Problem kind={problem} onRetry={retry} compact />}

        <div className="mt-4">
          <PoolStats pool={pool} noun={NOUN} />
        </div>

        {pool.joined ? (
          <Joined cases={joinedCases} pool={pool} nextTier={nextTier} />
        ) : (
          <JoinForm
            name={name}
            setName={setName}
            cases={cases}
            setCases={setCases}
            joining={joining}
            closed={closed}
            error={joinError}
            onSubmit={onJoin}
          />
        )}

        <PriceCard pool={pool} noun={NOUN} className="mt-3" />

        <CutoffCard cutoff={pool.cutoff} now={now} className="mt-3" />

        <p className="mt-5 text-center text-[14px] text-muted">Nothing is ordered or paid for here.</p>
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="min-h-0 flex-1 scroll px-4 pb-10 pt-4">
        <p className="text-[17px] leading-snug">
          Chicken shops nearby are buying wings together. The more cases, the lower the price for everyone.
        </p>
        {body}
      </main>
    </>
  );
}

export default function GuestJoin({ poolId }) {
  useEffect(() => {
    document.title = 'Wings group buy | Mise';
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="stage">
        <div className="phone">
          <ErrorBoundary>
            <GuestScreen poolId={poolId} />
          </ErrorBoundary>
        </div>
      </div>
    </MotionConfig>
  );
}
