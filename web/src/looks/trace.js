import './trace.css';
// Ported from https://github.com/malikyus/trace — cite source files for each value below.
// Trace's motion is CSS-only (public/tokens.css, case.css, landing.css, landing.js);
// its two curves are --ease: cubic-bezier(.2, .8, .2, 1) and --ease-spring: cubic-bezier(.34, 1.56, .64, 1).
const EASE = [0.2, 0.8, 0.2, 1]; // tokens.css --ease

export default {
  id: 'trace',
  order: 3,
  name: 'Trace',
  note: 'Seapoint FinOps hack, 1st place',
  source: 'https://github.com/malikyus/trace',
  // tokens.css: @import ... family=Inter+Tight:wght@400;500;600;700;800
  fonts: 'Inter+Tight:wght@400;500;600;700;800',
  motion: {
    // case.css .screen / .screen.on: the phone screens inside Trace's demo.
    // opacity 0 + translate3d(0, 22px, 0) scale(.96) -> none; opacity .55s var(--ease), transform .7s var(--ease).
    screen: {
      initial: { opacity: 0, y: 22, scale: 0.96 },
      animate: { opacity: 1, y: 0, scale: 1 },
      // Mise waits for the exit (AnimatePresence mode="wait"), so the exit runs at the .btn
      // transform duration (.35s, tokens.css) instead of the full .7s.
      exit: { opacity: 0, y: 22, scale: 0.96, transition: { duration: 0.35, ease: EASE } },
      transition: { duration: 0.7, ease: EASE, opacity: { duration: 0.55, ease: EASE } },
    },
    list: {
      // landing.js: [data-stagger] children get --d = index * 70ms; index.html first reveal is --d:80ms.
      container: { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0.08 } } },
      // landing.css .reveal: translate3d(0, 16px, 0), filter none, transition-duration .65s, var(--ease).
      item: {
        hidden: { opacity: 0, y: 16 },
        show: { opacity: 1, y: 0, transition: { duration: 0.65, ease: EASE } },
      },
    },
    // Derived: a spring matching tokens.css --ease-spring cubic-bezier(.34, 1.56, .64, 1) at the
    // .5s Trace uses for its chat bubbles (case.css .from-trace / bubble-left): ~10% overshoot
    // peaking at ~59% of the duration -> damping ratio 0.59, natural frequency 13.25 rad/s (mass 1).
    spring: { type: 'spring', stiffness: 176, damping: 16 },
    // tokens.css .btn:active { transform: scale(.97) }
    tap: 0.97,
  },
};
