// First-run walkthrough: a coach-mark tour over the real app, for judges opening Mise on a laptop.
// Mounted by App as <Tour screen={screen} go={go} ready={Boolean(order)} />.
// Targets are elements carrying data-tour="<id>" in the screens. A missing target just centres the card.
// Starts once on first load (localStorage 'mise-tour-done'), again on window event 'mise:tour' (the ? key).
// URL: ?tour=off never auto-starts (screenshots), ?tour=1 always does.
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useLook } from '../theme.js';

const DONE_KEY = 'mise-tour-done';
const PAD = 8; // space between the target and the spotlight edge
const RADIUS = 18;
const GAP = 14; // space between the spotlight and the card
const EDGE = 16; // card never closer than this to the window edge
const CARD_MAX = 340;
const SWITCH_MS = 450; // screen transition before measuring on the new screen
const TICK_MS = 300; // re-measure while open: layout shifts as data polls
const START_DELAY_MS = 700; // let the morning order settle before the first card
const DIM = 'rgb(0 0 0 / 0.55)';

const Key = ({ children }) => (
  <kbd
    style={{
      fontFamily: 'inherit',
      fontWeight: 700,
      fontSize: '0.9em',
      border: '1.5px solid currentColor',
      borderRadius: 6,
      padding: '0 6px',
    }}
  >
    {children}
  </kbd>
);

const STEPS = [
  {
    // No screen: the welcome card sits over whatever is open (?screen=group stays on group).
    title: 'This is Mise',
    body: "Every morning it tells Ali's Chicken what to order, how much and from whom. Here's the 60-second tour.",
  },
  {
    screen: 'morning',
    target: 'signals',
    title: "Tonight's signals",
    body: "Two things move a chicken shop's night: football on TV and rain. Mise checks both every morning.",
  },
  {
    screen: 'morning',
    target: 'line',
    title: "Today's order",
    body: 'Five items, no more. Each line says how many, from which supplier, and why.',
  },
  {
    screen: 'morning',
    target: 'qty',
    title: 'Change any number',
    body: 'Disagree? Tap the number, change it, give a reason. Mise learns your shop from every edit.',
  },
  {
    screen: 'morning',
    target: 'stock',
    title: "What's left?",
    body: "Confirm what's left in one tap and the order adjusts.",
  },
  {
    screen: 'morning',
    target: 'refresh',
    title: 'Live checks',
    body: "Refresh runs the live checks: Parallel finds today's delivered prices at JJ, Booker and Brakes, plus tonight's televised match.",
  },
  {
    screen: 'morning',
    target: 'total',
    title: 'The money',
    body: "Today's total, and what you save against your usual supplier.",
  },
  {
    screen: 'morning',
    target: 'send',
    title: 'Send it',
    body: 'Send drafts one WhatsApp per supplier. Nothing goes until you press send in WhatsApp.',
  },
  {
    screen: 'morning',
    target: 'pool',
    title: 'Buy together',
    body: 'Shops nearby can pool their wings order to unlock a cheaper price.',
  },
  {
    screen: 'group',
    target: 'qr',
    title: 'Join from your phone',
    body: 'Got your phone? Scan this and join as your own shop. Watch the price drop here.',
  },
  {
    screen: 'group',
    target: 'price',
    title: 'Price tiers',
    body: 'Every shop that joins pushes the whole group toward the next price tier.',
  },
  {
    title: "That's Mise",
    body: (
      <>
        Press <Key>?</Key> any time to see this again.
      </>
    ),
  },
];
const LAST = STEPS.length - 1;

function isDone() {
  try {
    return localStorage.getItem(DONE_KEY) === '1';
  } catch {
    return false;
  }
}

function markDone() {
  try {
    localStorage.setItem(DONE_KEY, '1');
  } catch {
    // private mode: the tour may show again next time
  }
}

function tourParam() {
  try {
    return new URLSearchParams(window.location.search).get('tour');
  } catch {
    return null;
  }
}

// First visible element for a tour id (a screen may render a desktop and a phone copy).
function findTarget(id) {
  const els = document.querySelectorAll(`[data-tour="${id}"]`);
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) return el;
  }
  return null;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));

// Card below the spotlight if it fits, else above, else beside it, else pinned to the roomier edge.
function placeCard(hole, cw, ch, vw, vh) {
  if (!hole) return { x: Math.max(EDGE, (vw - cw) / 2), y: Math.max(EDGE, (vh - ch) / 2) };
  const x = clamp(hole.x + hole.w / 2 - cw / 2, EDGE, vw - cw - EDGE);
  const below = vh - (hole.y + hole.h) - GAP - EDGE;
  const above = hole.y - GAP - EDGE;
  if (below >= ch) return { x, y: hole.y + hole.h + GAP };
  if (above >= ch) return { x, y: hole.y - GAP - ch };
  const yMid = clamp(hole.y + hole.h / 2 - ch / 2, EDGE, vh - ch - EDGE);
  if (vw - (hole.x + hole.w) - GAP - EDGE >= cw) return { x: hole.x + hole.w + GAP, y: yMid };
  if (hole.x - GAP - EDGE >= cw) return { x: hole.x - GAP - cw, y: yMid };
  return { x, y: clamp(below >= above ? vh - ch - EDGE : EDGE, EDGE, vh - ch - EDGE) };
}

const near = (a, b) => Math.abs(a - b) < 0.5;
function sameLayout(prev, next) {
  if (!prev) return false;
  if (!near(prev.vw, next.vw) || !near(prev.vh, next.vh)) return false;
  if (!near(prev.card.x, next.card.x) || !near(prev.card.y, next.card.y)) return false;
  if (!prev.hole !== !next.hole) return false;
  if (!prev.hole) return true;
  return ['x', 'y', 'w', 'h'].every((k) => near(prev.hole[k], next.hole[k]));
}

function centred() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cw = Math.min(CARD_MAX, vw - EDGE * 2);
  return { hole: null, card: placeCard(null, cw, 260, vw, vh), vw, vh };
}

export default function Tour({ screen, go, ready }) {
  const { spring: lookSpring } = useLook();
  const reduce = useReducedMotion();
  const spring = reduce ? { duration: 0 } : lookSpring;
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);
  const [layout, setLayout] = useState(null);

  const cardRef = useRef(null);
  const primaryRef = useRef(null);
  const openRef = useRef(false);
  const indexRef = useRef(0);
  const screenRef = useRef(screen);
  const goRef = useRef(go);
  const switchingRef = useRef(false);
  const scrolledRef = useRef(-1); // step whose target was already scrolled into view
  const autoRef = useRef(false);
  const returnFocus = useRef(null);
  openRef.current = open;
  indexRef.current = index;
  screenRef.current = screen;
  goRef.current = go;

  const ids = useId();
  const titleId = `${ids}-title`;
  const bodyId = `${ids}-body`;

  const measure = useCallback(() => {
    if (!openRef.current) return;
    const i = indexRef.current;
    const step = STEPS[i];
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    let hole = null;
    if (step.target && !switchingRef.current) {
      const el = findTarget(step.target);
      if (el) {
        if (scrolledRef.current !== i) {
          scrolledRef.current = i;
          try {
            el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
          } catch {
            el.scrollIntoView();
          }
        }
        const r = el.getBoundingClientRect();
        const x = Math.max(4, r.left - PAD);
        const y = Math.max(4, r.top - PAD);
        hole = {
          x,
          y,
          w: Math.max(0, Math.min(vw - 4, r.right + PAD) - x),
          h: Math.max(0, Math.min(vh - 4, r.bottom + PAD) - y),
        };
      }
    }
    const card = cardRef.current;
    const cw = card?.offsetWidth || Math.min(CARD_MAX, vw - EDGE * 2);
    const ch = card?.offsetHeight || 260;
    const next = { hole, card: placeCard(hole, cw, ch, vw, vh), vw, vh };
    setLayout((prev) => (sameLayout(prev, next) ? prev : next));
  }, []);

  const start = useCallback(() => {
    setLayout((prev) => (openRef.current && prev ? prev : centred()));
    setIndex(0);
    setOpen(true);
    goRef.current?.(screenRef.current); // same screen, but closes any open sheet
  }, []);

  const finish = useCallback(() => {
    markDone();
    setOpen(false);
  }, []);

  const next = useCallback(() => {
    if (indexRef.current >= LAST) finish();
    else setIndex((i) => Math.min(i + 1, LAST));
  }, [finish]);

  const back = useCallback(() => setIndex((i) => Math.max(0, i - 1)), []);

  // Auto-start once, after the first order has loaded.
  useEffect(() => {
    if (!ready || autoRef.current) return undefined;
    const param = tourParam();
    if (param === 'off' || param === '0') return undefined;
    if (param !== '1' && param !== 'on' && isDone()) return undefined;
    const t = setTimeout(() => {
      autoRef.current = true;
      start();
    }, START_DELAY_MS);
    return () => clearTimeout(t);
  }, [ready, start]);

  // Replay: the ? key in App dispatches 'mise:tour'; this also covers ? if App doesn't bind it.
  useEffect(() => {
    const onTour = () => start();
    const onKey = (e) => {
      if (openRef.current || e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      start();
    };
    window.addEventListener('mise:tour', onTour);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mise:tour', onTour);
      window.removeEventListener('keydown', onKey);
    };
  }, [start]);

  // Each step: switch screen if it lives elsewhere, then measure.
  useEffect(() => {
    if (!open) return undefined;
    const step = STEPS[index];
    scrolledRef.current = -1;
    let timer;
    if (step.screen && step.screen !== screenRef.current && goRef.current) {
      switchingRef.current = true; // spotlight closes to the centre while the screen changes
      goRef.current(step.screen);
      measure();
      timer = setTimeout(() => {
        switchingRef.current = false;
        measure();
      }, SWITCH_MS);
    } else {
      switchingRef.current = false;
      measure();
    }
    return () => {
      clearTimeout(timer);
      switchingRef.current = false;
    };
  }, [open, index, measure]);

  // Keep following the target: resize, any scroll container, card size, and a steady tick.
  useEffect(() => {
    if (!open) return undefined;
    let raf = 0;
    const schedule = () => {
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        measure();
      });
    };
    const timer = setInterval(measure, TICK_MS);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    let ro = null;
    if (typeof ResizeObserver !== 'undefined' && cardRef.current) {
      ro = new ResizeObserver(schedule);
      ro.observe(cardRef.current);
    }
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      ro?.disconnect();
    };
  }, [open, measure]);

  // Focus: Next on every step, back where it was when the tour closes.
  useEffect(() => {
    if (!open) return undefined;
    const raf = requestAnimationFrame(() => primaryRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(raf);
  }, [open, index]);

  useEffect(() => {
    if (open) {
      returnFocus.current = document.activeElement;
      return undefined;
    }
    const el = returnFocus.current;
    returnFocus.current = null;
    if (el instanceof HTMLElement && el.isConnected && el !== document.body) el.focus({ preventScroll: true });
    return undefined;
  }, [open]);

  // Keys while open. Capture phase, so the demo keys and sheet handlers never see them.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      e.stopPropagation();
      const card = cardRef.current;
      const t = e.target;
      const onControl = Boolean(card && t instanceof HTMLElement && card.contains(t) && /^(BUTTON|A)$/.test(t.tagName));
      if (e.key === 'Tab') {
        if (!card) return;
        const items = [...card.querySelectorAll('button:not(:disabled), a[href]')];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const inside = card.contains(document.activeElement);
        if (e.shiftKey && (!inside || document.activeElement === first)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        finish();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        back();
      } else if (e.key === 'Enter') {
        if (!onControl) {
          e.preventDefault();
          next();
        }
      } else if (e.key === ' ' && !onControl) {
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [open, next, back, finish]);

  if (typeof document === 'undefined') return null;

  const step = STEPS[index];
  const view = layout ?? { hole: null, card: { x: 0, y: 0 }, vw: 1024, vh: 768 };
  const hole = view.hole ?? { x: view.vw / 2, y: view.vh / 2, w: 0, h: 0 };
  const cardW = Math.min(CARD_MAX, view.vw - EDGE * 2);
  const isFirst = index === 0;
  const isLast = index === LAST;

  // Keep focus in the card when the dimmed area is clicked; the click itself does nothing.
  const holdFocus = (e) => {
    if (!cardRef.current?.contains(e.target)) e.preventDefault();
  };

  // Inline styles only: new Tailwind classes in this file may not be generated by a running dev server.
  const fill = { position: 'absolute', inset: 0 };
  const btn = { height: 48, fontSize: 16 };

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          key="mise-tour"
          style={{ position: 'fixed', inset: 0, zIndex: 60, fontFamily: 'var(--font-body)' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reduce ? 0 : 0.2 }}
          onMouseDown={holdFocus}
        >
          {/* Spotlight: a rounded hole, the rest of the window dimmed by its huge shadow. */}
          <motion.div
            aria-hidden="true"
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              borderRadius: RADIUS,
              boxShadow: `0 0 0 9999px ${DIM}`,
              pointerEvents: 'none',
            }}
            initial={{ x: hole.x, y: hole.y, width: hole.w, height: hole.h }}
            animate={{ x: hole.x, y: hole.y, width: hole.w, height: hole.h }}
            transition={spring}
          >
            <motion.div
              style={{ ...fill, borderRadius: 'inherit', boxShadow: '0 0 0 3px var(--focus)' }}
              initial={{ opacity: 0 }}
              animate={{ opacity: view.hole ? 1 : 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }}
            />
          </motion.div>

          <motion.div
            ref={cardRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={bodyId}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: cardW,
              boxSizing: 'border-box',
              background: 'var(--paper)',
              color: 'var(--ink)',
              borderRadius: 'var(--r-sheet)',
              border: '2px solid var(--card-border)',
              boxShadow: 'var(--phone-shadow)',
              fontFamily: 'var(--font-body)',
              padding: '20px 22px',
            }}
            initial={{ opacity: 0, scale: 0.96, x: view.card.x, y: view.card.y }}
            animate={{ opacity: 1, scale: 1, x: view.card.x, y: view.card.y }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={spring}
          >
            <div
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, minHeight: 24 }}
            >
              <span className="t-eyebrow">{isFirst ? 'Welcome' : `${index + 1} of ${STEPS.length}`}</span>
              {!isFirst && !isLast && (
                <button
                  type="button"
                  onClick={finish}
                  style={{
                    background: 'none',
                    border: 0,
                    padding: '2px 4px',
                    color: 'var(--muted)',
                    font: 'inherit',
                    fontSize: 14,
                    fontWeight: 500,
                    textDecoration: 'underline',
                    textUnderlineOffset: 4,
                    borderRadius: 999,
                  }}
                >
                  Skip tour
                </button>
              )}
            </div>

            <div aria-live="polite">
              <motion.div
                key={index}
                initial={reduce ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
              >
                <h2 id={titleId} className="t-display" style={{ margin: '8px 0 0', fontSize: 23, lineHeight: 1.2 }}>
                  {step.title}
                </h2>
                <p id={bodyId} style={{ margin: '8px 0 0', fontSize: 16, lineHeight: 1.4 }}>
                  {step.body}
                </p>
              </motion.div>
            </div>

            <div aria-hidden="true" style={{ display: 'flex', alignItems: 'center', gap: 5, marginTop: 16 }}>
              {STEPS.map((s, i) => (
                <span
                  key={s.title}
                  style={{
                    display: 'block',
                    height: 6,
                    width: i === index ? 18 : 6,
                    borderRadius: 999,
                    background: i <= index ? 'var(--ink)' : 'var(--line)',
                    opacity: i < index ? 0.35 : 1,
                    transition: 'width 0.3s, background-color 0.3s, opacity 0.3s',
                  }}
                />
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
              {isFirst && (
                <>
                  <button ref={primaryRef} type="button" onClick={next} className="btn btn-dark" style={{ ...btn, flex: 1 }}>
                    Show me
                  </button>
                  <button type="button" onClick={finish} className="btn btn-soft" style={{ ...btn, padding: '0 20px' }}>
                    Skip
                  </button>
                </>
              )}
              {!isFirst && !isLast && (
                <>
                  <button type="button" onClick={back} className="btn btn-soft" style={{ ...btn, padding: '0 20px' }}>
                    Back
                  </button>
                  <button ref={primaryRef} type="button" onClick={next} className="btn btn-dark" style={{ ...btn, flex: 1 }}>
                    Next
                  </button>
                </>
              )}
              {isLast && (
                <button ref={primaryRef} type="button" onClick={finish} className="btn btn-dark" style={{ ...btn, flex: 1 }}>
                  Done
                </button>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
