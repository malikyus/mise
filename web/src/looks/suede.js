import './suede.css';
// Ported from https://github.com/malikyus/suede (SUEDE, the agency site). Every value cites its file.
// SUEDE has no motion library (package.json: no motion/framer-motion): its motion is CSS transitions
// and keyframes in src/assets/css/suede.css plus Web Animations calls in src/assets/js/suede.js.
// Those curves and durations are translated into motion values here.
const EASE = [0.16, 1, 0.3, 1]; // src/assets/css/suede.css :root --ease: cubic-bezier(.16, 1, .3, 1)

export default {
  id: 'suede',
  order: 12,
  name: 'SUEDE', // src/layout.mjs <title>, src/assets/css/suede.css header comment "SUEDE design system"
  note: 'Studio site: Anton, one pink', // src/assets/css/suede.css header comment
  source: 'https://github.com/malikyus/suede',
  // src/layout.mjs: <link href="https://fonts.googleapis.com/css2?family=Anton&family=Urbanist:wght@300;400;500;600;700&display=swap">
  fonts: 'Anton&family=Urbanist:wght@300;400;500;600;700',
  motion: {
    // src/assets/css/suede.css: html.enter main { animation: enter 1s var(--ease) both; }
    // @keyframes enter { from { opacity: 0; transform: translateY(26px); } }
    // SUEDE has no page exit; the exit is a fade over .35s var(--ease), the duration of the .tag
    // colour transition (src/assets/css/suede.css .tag: transition ... .35s var(--ease)).
    screen: {
      initial: { opacity: 0, y: 26 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, transition: { duration: 0.35, ease: EASE } },
      transition: { duration: 1, ease: EASE },
    },
    list: {
      // src/components.mjs workGrid: delay (i % cols) * 90 ms; why cards: --d: i * 90ms. First item at 0.
      container: { hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0 } } },
      // src/assets/css/suede.css reveals: [data-reveal] { opacity: 0; transform: translateY(30px);
      // transition: opacity 1s var(--ease) var(--d), transform 1.2s var(--ease) var(--d); }
      item: {
        hidden: { opacity: 0, y: 30 },
        show: {
          opacity: 1,
          y: 0,
          transition: { duration: 1.2, ease: EASE, opacity: { duration: 1, ease: EASE } },
        },
      },
    },
    // Sheets and the toast. SUEDE has no spring: its only drawer, .menu, slides in with
    // transition: clip-path .7s var(--ease-io), --ease-io: cubic-bezier(.76, 0, .24, 1)
    // (src/assets/css/suede.css), and src/assets/js/suede.js wipe() uses the same curve
    // (easing: 'cubic-bezier(.76,0,.24,1)'). So this is that exact tween, not a spring.
    spring: { type: 'tween', duration: 0.7, ease: [0.76, 0, 0.24, 1] },
    // SUEDE never scales on press: buttons answer with a colour flip (.btn--pink:hover, .tag:hover).
    tap: 1,
  },
};
