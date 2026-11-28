import './meta-hack.css';
// Ported from https://github.com/malikyus/Meta-Hackathon-2026 — cite source files for each value below.
// This is the first Puddle Squad build (app/web). It has no motion library: its motion is CSS only
// (app/web/src/index.css @keyframes pop / bob, Tailwind transitions), translated to motion props here.
//   .pop { animation: pop 220ms ease-out both }
//   @keyframes pop { from { opacity: 0; transform: translate(-50%, 8px) scale(0.96) } to { opacity: 1; transform: translate(-50%, 0) scale(1) } }
// CSS `ease-out` = cubic-bezier(0, 0, 0.58, 1).
const EASE_OUT = [0, 0, 0.58, 1]; // app/web/src/index.css .pop: 220ms ease-out

export default {
  id: 'meta-hack',
  order: 11,
  // The repo name: its product is also called Puddle Squad (app/web/index.html <title>,
  // App.jsx APP_NAME), and the picker already has a "Puddle Squad" look from the later repo.
  name: 'Meta-Hackathon-2026',
  note: 'Puddle Squad: kids AI microscope', // README.md: "A kids' AI microscope"
  source: 'https://github.com/malikyus/Meta-Hackathon-2026',
  // app/web/src/index.css @imports: @fontsource/unbounded 700 + 800, @fontsource/lexend 400/500/600,
  // @fontsource/gochi-hand 400. All three are on Google Fonts.
  fonts: 'Unbounded:wght@700;800&family=Lexend:wght@400;500;600&family=Gochi+Hand',
  motion: {
    // app/web/src/index.css .pop (the only entrance in the app: LiveView messages and toasts).
    // No exit: LiveView.jsx swaps messages with key={message}, so the old one unmounts at once
    // and the new one pops in. Same here: the old screen goes instantly, the new one pops.
    screen: {
      initial: { opacity: 0, y: 8, scale: 0.96 },
      animate: { opacity: 1, y: 0, scale: 1 },
      exit: { opacity: 0, transition: { duration: 0 } },
      transition: { duration: 0.22, ease: EASE_OUT },
    },
    list: {
      // The repo has no stagger: every .pop element enters on its own, at once (LiveView.jsx key={message}).
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // app/web/src/index.css @keyframes pop: opacity 0, 8px down, scale 0.96 -> rest, 220ms ease-out
      item: {
        hidden: { opacity: 0, y: 8, scale: 0.96 },
        show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.22, ease: EASE_OUT } },
      },
    },
    // The repo has no springs (no motion library). Sheets and toasts use .pop's own curve:
    // App.jsx toasts arrive with `pop 220ms ease-out`, so this is a tween, not a spring.
    spring: { type: 'tween', duration: 0.22, ease: EASE_OUT },
    // Bits.jsx presses by colour, never by scale (BigButton active:bg-black, RoundButton
    // active:brightness-95 / active:bg-mint / active:bg-white), so taps do not shrink.
    tap: 1,
  },
};
