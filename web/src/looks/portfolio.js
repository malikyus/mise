import './portfolio.css';
// Ported from https://github.com/malikyus/malikyus.github.io — cite source files for each value below.
// The portfolio's motion is CSS-only (css/style.css, js/main.js). Its one curve is
// cubic-bezier(0.2, 0.7, 0.2, 1) (.name / .bio-line / .hero-nav rise, .reveal, .thumb, .hw-card),
// paired with plain CSS `ease` for opacity and colour.
const EASE = [0.2, 0.7, 0.2, 1]; // css/style.css @keyframes rise / .reveal transform curve
const CSS_EASE = [0.25, 0.1, 0.25, 1]; // css/style.css `ease` (.reveal opacity 0.9s ease) = CSS keyword ease

export default {
  id: 'portfolio',
  order: 14,
  name: 'malikyus.github.io',
  note: 'Personal portfolio, dark serif',
  source: 'https://github.com/malikyus/malikyus.github.io',
  // index.html: fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500
  fonts: 'EB+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500',
  motion: {
    // css/style.css html.js .reveal -> .reveal.visible: opacity 0 + translateY(26px) -> none;
    // transition: opacity 0.9s ease, transform 0.9s cubic-bezier(0.2, 0.7, 0.2, 1).
    screen: {
      initial: { opacity: 0, y: 26 },
      animate: { opacity: 1, y: 0 },
      // Derived: the site never animates anything out. Mise waits for the exit (AnimatePresence
      // mode="wait"), so it fades at the site's link transition (.hero-nav a: 0.35s ease).
      exit: { opacity: 0, transition: { duration: 0.35, ease: CSS_EASE } },
      transition: { duration: 0.9, ease: EASE, opacity: { duration: 0.9, ease: CSS_EASE } },
    },
    list: {
      // css/style.css hero entrance: .name 0s (no delay), .bio-line 0.15s, .bio-line + .bio-line 0.28s,
      // .hero-nav 0.42s -> first child at 0s, then 0.42 / 3 = 0.14s apart (0, 0.14, 0.28, 0.42).
      container: { hidden: {}, show: { transition: { staggerChildren: 0.14, delayChildren: 0 } } },
      // css/style.css @keyframes rise: from opacity 0, translateY(18px); animation 1.1s cubic-bezier(0.2, 0.7, 0.2, 1).
      item: {
        hidden: { opacity: 0, y: 18 },
        show: { opacity: 1, y: 0, transition: { duration: 1.1, ease: EASE } },
      },
    },
    // Derived: the site has no spring. This is a critically damped spring (no overshoot, like the
    // bezier) that settles in the 0.5s the site uses for its transform moves
    // (css/style.css .thumb / .hw-card transform 0.5s cubic-bezier(0.2, 0.7, 0.2, 1)):
    // natural frequency 11.7 rad/s -> stiffness 137, damping 2 * 11.7 = 23.
    spring: { type: 'spring', stiffness: 137, damping: 23 },
    // css/style.css: no press scale anywhere; links and cards answer with colour and border
    // transitions only (.hero-nav a, .linklike, .hw-card:hover). So taps do not scale.
    tap: 1,
  },
};
