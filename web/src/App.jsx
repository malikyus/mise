import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { api, offlineStore } from './api.js';
import { plural, round2 } from './format.js';
import Morning from './screens/Morning.jsx';
import GroupBuy from './screens/GroupBuy.jsx';
import Savings from './screens/Savings.jsx';
import SendSheet from './components/SendSheet.jsx';
import EditSheet from './components/EditSheet.jsx';
import { Toast } from './components/ui.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import LookPicker from './components/LookPicker.jsx';
import { stepLook, useLook } from './theme.js';

const PICKER_KEY = 'mise-picker';
function pickerShown() {
  try {
    return localStorage.getItem(PICKER_KEY) !== 'off';
  } catch {
    return true;
  }
}

const CHECKS = ['Checking prices', "Checking tonight's fixtures", 'Checking the weather'];
const NEXT_DAY = ['Getting the next order'];
const CHECK_STEP_MS = 1300; // how long each "Checking ..." message shows
const MIN_CHECK_MS = CHECKS.length * CHECK_STEP_MS - 100; // every message shows once, even on a fast reply
const POLL_MS = 2000;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Toast for the presenter when another shop joins the pool: "Dave's Chicken joined with 3 cases".
function joinedText(lastJoined) {
  const name = String(lastJoined?.name || '').trim() || 'A shop nearby';
  const n = Number(lastJoined?.cases);
  return Number.isFinite(n) && n > 0 ? `${name} joined with ${n} ${plural('case', n)}` : `${name} joined`;
}

export default function App() {
  const offline = useSyncExternalStore(offlineStore.subscribe, offlineStore.get);
  const [order, setOrder] = useState(null);
  const [loadError, setLoadError] = useState(false);
  const [pool, setPool] = useState(null);
  // ?screen=group|savings opens straight on that screen (for screenshots and the backup video).
  const [screen, setScreen] = useState(() => {
    const s = new URLSearchParams(window.location.search).get('screen');
    return s === 'group' || s === 'savings' ? s : 'morning';
  });
  const [sheet, setSheet] = useState(null); // { type: 'send' } | { type: 'edit', itemId }
  const [savingsByDate, setSavingsByDate] = useState({});
  const [checking, setChecking] = useState(null); // list of "Checking ..." messages while busy
  const [pending, setPending] = useState({});
  const [joinedCases, setJoinedCases] = useState(null);
  const [toast, setToast] = useState(null);
  const [picker, setPicker] = useState(pickerShown);
  const { screen: screenMotion } = useLook();
  const poolSeq = useRef(0); // bumps on every pool change we cause, so stale polls are dropped
  // Last join seen on the group screen. Not ready until the first poll of each visit, so joins
  // from before the screen opened never toast.
  const joinWatch = useRef({ ready: false, at: null });

  const showToast = useCallback((text) => setToast({ text, id: Date.now() }), []);
  const clearToast = useCallback(() => setToast(null), []);
  const closeSheet = useCallback(() => setSheet(null), []);

  const applyOrder = useCallback((o) => {
    if (!o || !Array.isArray(o.lines)) return;
    setOrder(o);
    if (o.pool) setPool(o.pool);
    if (o.date) setSavingsByDate((m) => ({ ...m, [o.date]: Number(o.savingTotal) || 0 }));
  }, []);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      applyOrder(await api.today());
    } catch (err) {
      console.warn(err);
      setLoadError(true);
    }
  }, [applyOrder]);

  useEffect(() => {
    load();
  }, [load]);

  const act = useCallback(
    async (key, fn) => {
      setPending((p) => ({ ...p, [key]: true }));
      try {
        return await fn();
      } catch (err) {
        console.warn(err);
        showToast("That didn't go through. Try again.");
        return false;
      } finally {
        setPending((p) => {
          const next = { ...p };
          delete next[key];
          return next;
        });
      }
    },
    [showToast],
  );

  const poolLine = useMemo(
    () => order?.lines.find((l) => l.itemId === (pool?.itemId ?? 'wings')) ?? null,
    [order, pool?.itemId],
  );
  const poolId = pool?.id;

  const go = useCallback((next) => {
    setSheet(null);
    setScreen(next);
  }, []);

  // ---- actions ----
  const onStock = (itemId, cases) =>
    act(`stock:${itemId}`, async () => {
      applyOrder(await api.stock(itemId, cases));
      return true;
    });

  const onEdit = (itemId, finalQty, reason) =>
    act(`edit:${itemId}`, async () => {
      applyOrder(await api.edit(itemId, finalQty, reason));
      return true;
    });

  const onRefresh = async () => {
    if (checking || !order) return;
    setChecking(CHECKS);
    const started = Date.now();
    try {
      const o = await api.refresh();
      const left = MIN_CHECK_MS - (Date.now() - started);
      if (left > 0) await wait(left);
      applyOrder(o);
    } catch (err) {
      console.warn(err);
      showToast("Couldn't check just now. Prices from last check.");
    } finally {
      setChecking(null);
    }
  };

  const onJoin = () =>
    act('join', async () => {
      if (!pool || !poolLine) return false;
      const cases = poolLine.finalQty;
      poolSeq.current += 1;
      const p = await api.join(pool.id, cases);
      setPool(p);
      setJoinedCases(cases);
      try {
        applyOrder(await api.today()); // savings now use the pool price
      } catch (err) {
        console.warn(err);
      }
      return true;
    });

  // ---- demo keys (invisible) ----
  const keyActions = useRef({});
  keyActions.current = {
    p: async () => {
      poolSeq.current += 1;
      try {
        setPool(await api.poolStep());
      } catch (err) {
        console.warn(err);
      }
    },
    n: async () => {
      if (checking) return;
      setChecking(NEXT_DAY);
      try {
        poolSeq.current += 1;
        const o = await api.nextDay();
        setJoinedCases(null);
        applyOrder(o);
        go('morning');
      } catch (err) {
        console.warn(err);
        showToast("Couldn't get the next order.");
      } finally {
        setChecking(null);
      }
    },
    g: () => go('group'),
    t: () => stepLook(1),
    l: () =>
      setPicker((on) => {
        try {
          localStorage.setItem(PICKER_KEY, on ? 'off' : 'on');
        } catch {
          // not remembered
        }
        return !on;
      }),
    s: () => go('savings'),
    r: async () => {
      try {
        await api.reset();
      } catch (err) {
        console.warn(err);
      }
      window.location.reload();
    },
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      const fn = keyActions.current[String(e.key).toLowerCase()];
      if (fn) {
        e.preventDefault();
        fn();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // ---- pool polling while the group buy screen is open ----
  useEffect(() => {
    if (screen !== 'group' || !poolId) return undefined;
    let alive = true;
    let inFlight = false;
    joinWatch.current = { ready: false, at: null };
    const tick = async () => {
      if (inFlight) return;
      inFlight = true;
      const seq = poolSeq.current;
      try {
        const p = await api.pool(poolId);
        if (alive && p && !joinWatch.current.ready) joinWatch.current = { ready: true, at: p.lastJoined?.at ?? null };
        if (alive && seq === poolSeq.current && p) setPool(p);
      } catch {
        // keep the last pool we had
      } finally {
        inFlight = false;
      }
    };
    tick();
    const timer = setInterval(tick, POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [screen, poolId]);

  // A new join while the group screen is open (another shop, a demo step, or our own join).
  const lastJoined = pool?.lastJoined ?? null;
  useEffect(() => {
    const watch = joinWatch.current;
    const at = lastJoined?.at ?? null;
    if (screen !== 'group' || !watch.ready || at === watch.at) return;
    watch.at = at;
    if (at) showToast(joinedText(lastJoined));
  }, [screen, lastJoined, showToast]);

  // Once joined, a new pool price changes our own total and saving: fetch the order again.
  const syncedPrice = useRef(null);
  useEffect(() => {
    if (!pool?.joined || !order || order.pool?.currentPrice === pool.currentPrice) return;
    if (syncedPrice.current === pool.currentPrice) return;
    syncedPrice.current = pool.currentPrice;
    api.today().then(applyOrder).catch((err) => console.warn(err));
  }, [pool?.joined, pool?.currentPrice, order, applyOrder]);

  // Fresh pool numbers when the savings screen opens.
  useEffect(() => {
    if (screen !== 'savings' || !poolId) return undefined;
    let alive = true;
    const seq = poolSeq.current;
    api
      .pool(poolId)
      .then((p) => {
        if (alive && seq === poolSeq.current && p) setPool(p);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [screen, poolId]);

  const weekSaving = useMemo(
    () => round2(Object.values(savingsByDate).reduce((t, v) => t + v, 0)),
    [savingsByDate],
  );
  const editLine = sheet?.type === 'edit' ? order?.lines.find((l) => l.itemId === sheet.itemId) : null;

  let content;
  if (screen === 'group') {
    content = (
      <GroupBuy
        pool={pool}
        line={poolLine}
        joining={Boolean(pending.join)}
        joinedCases={joinedCases}
        onJoin={onJoin}
        onBack={() => go('morning')}
        onSavings={() => go('savings')}
      />
    );
  } else if (screen === 'savings') {
    content = (
      <Savings
        order={order}
        pool={pool}
        line={poolLine}
        weekSaving={weekSaving}
        days={Object.keys(savingsByDate).length}
        onBack={() => go('morning')}
      />
    );
  } else {
    content = (
      <Morning
        order={order}
        pool={pool}
        loadError={loadError}
        onRetry={load}
        checking={checking}
        onRefresh={onRefresh}
        onStock={onStock}
        onEdit={(itemId) => setSheet({ type: 'edit', itemId })}
        onSend={() => setSheet({ type: 'send' })}
        onPool={() => go('group')}
        pending={pending}
      />
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      {picker && <LookPicker />}
      <div className="stage">
        <div className="phone">
          {offline && (
            <div
              role="status"
              className="flex items-center justify-center gap-2 border-b border-line bg-soft py-1.5 text-[13px] font-medium text-muted"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-muted" aria-hidden="true" />
              Offline demo data
            </div>
          )}

          <div className="relative min-h-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={screen}
                className="absolute inset-0 flex flex-col"
                initial={screenMotion.initial}
                animate={screenMotion.animate}
                exit={screenMotion.exit}
                transition={screenMotion.transition}
              >
                <ErrorBoundary key={screen}>{content}</ErrorBoundary>
              </motion.div>
            </AnimatePresence>

            <AnimatePresence>
              {sheet?.type === 'send' && <SendSheet key="send" onClose={closeSheet} />}
              {editLine && (
                <EditSheet key={`edit-${editLine.itemId}`} line={editLine} onClose={closeSheet} onSave={onEdit} />
              )}
            </AnimatePresence>

            <Toast toast={toast} onDone={clearToast} />
          </div>
        </div>
      </div>
    </MotionConfig>
  );
}
