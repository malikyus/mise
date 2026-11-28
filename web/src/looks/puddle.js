import './puddle.css';
// Ported from https://github.com/malikyus/puddle-squad — cite source files for each value below.
// The repo's motion is CSS-only (app/web/src/index.css); each value is that CSS translated to motion props.
//   --ease-glide: cubic-bezier(0.22, 1, 0.36, 1)   "things that arrive glide"
//   --ease-spring: cubic-bezier(0.34, 1.56, 0.64, 1) "things kids touch spring"
const GLIDE = [0.22, 1, 0.36, 1]; // app/web/src/index.css @theme --ease-glide

export default {
  id: 'puddle',
  order: 10,
  name: 'Puddle Squad', // app/web/index.html <title>
  note: 'Classroom AI microscope', // README.md / Meta hackathon build
  source: 'https://github.com/malikyus/puddle-squad',
  // app/web/src/index.css @imports: @fontsource unbounded 700+800, lexend 400/500/600, gochi-hand 400
  fonts: 'Unbounded:wght@700;800&family=Lexend:wght@400;500;600&family=Gochi+Hand',
  motion: {
    // app/web/src/index.css .fade: full-screen overlays fade, 280ms var(--ease-glide)
    screen: {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.28, ease: GLIDE },
    },
    list: {
      // app/web/src/components/Join.jsx: .enter blocks with animationDelay 0, 80, 160, 240ms
      container: { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0 } } },
      // app/web/src/index.css .enter: from opacity 0, translate 0 14px; 420ms var(--ease-glide)
      item: {
        hidden: { opacity: 0, y: 14 },
        show: { opacity: 1, y: 0, transition: { duration: 0.42, ease: GLIDE } },
      },
    },
    // Sheets and toasts arrive, and in the repo "things that arrive glide" (index.css @theme comment).
    // The repo has no springs, so this is the exact .enter tween: 420ms var(--ease-glide).
    spring: { type: 'tween', duration: 0.42, ease: GLIDE },
    // Mise only puts whileTap on its big buttons, which this look draws as Bits.jsx BigButton:
    // "sticker-sm sticker-press", no .press. A sticker-press button sinks 3px into its shadow
    // (puddle.css, index.css .sticker-press:active) and never scales; .press { scale: 0.94 } is only
    // on the non-sticker buttons (RoundButton tone dark, the dice). So no scale here.
    tap: 1,
  },
};
