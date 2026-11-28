import './fliq.css';
// Ported from https://github.com/malikyus/FLIQ_AI — cite source files for each value below.
// The repo's motion is CSS only (no motion/framer-motion, no @keyframes entrances): plain transitions with the
// browser default `ease` curve = cubic-bezier(0.25, 0.1, 0.25, 1). Those curves, durations and transforms are
// translated here into motion values.
const ease = [0.25, 0.1, 0.25, 1]; // CSS `ease` (site.css transitions name no curve, so they run on `ease`)

export default {
  id: 'fliq',
  order: 13,
  // index.html / play.html brand: "understudy" (repo FLIQ_AI)
  name: 'FLIQ_AI',
  note: 'Understudy: live film you play',
  source: 'https://github.com/malikyus/FLIQ_AI',
  // web/site.css line 1: @import DM Sans 400..750 (steps of 50) + Instrument Serif ital 0;1
  fonts: 'DM+Sans:wght@400;450;500;550;600;650;700;750&family=Instrument+Serif:ital@0;1',
  motion: {
    // site.css .character-card: transition transform 0.25s, lifts translateY(-7px) -> screens rise 7px over 0.25s
    screen: {
      initial: { opacity: 0, y: 7 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: -7 },
      transition: { duration: 0.25, ease },
    },
    list: {
      // No stagger anywhere in the repo (site.js / main.js set no delays): items enter together (derived 0)
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // site.css .button: transition transform 0.2s, :hover translateY(-3px) -> items rise 3px over 0.2s
      item: { hidden: { opacity: 0, y: 3 }, show: { opacity: 1, y: 0, transition: { duration: 0.2, ease } } },
    },
    // No spring anywhere in the repo (landing.css .landing-menu just toggles [hidden]), so sheets and toasts
    // use its own longest UI transition instead of an invented spring:
    // site.css .character-card `transition: transform 0.25s` on the default `ease` curve.
    spring: { type: 'tween', duration: 0.25, ease },
    // The repo has no press scale: buttons lift on hover instead (site.css .button:hover translateY(-3px)).
    tap: 1,
  },
};
