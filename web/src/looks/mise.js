import './mise.css';
// The Mise landing page look (web/src/screens/Landing.jsx + landing.css), so the app reads as the same
// product: Instrument Serif headlines, Inter body, Geist Mono labels and buttons, ink on white,
// a faint blueprint grid with pixel-mosaic tiles, and a soft pink-to-peach glow.
const EASE = [0.22, 1, 0.36, 1]; // Landing.jsx const EASE

export default {
  id: 'mise',
  order: 0,
  name: 'Mise',
  note: 'The landing page look',
  source: 'https://github.com/malikyus/mise',
  // Landing.jsx FONT_HREF
  fonts: 'Geist+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Instrument+Serif:ital@0;1',
  motion: {
    // Landing.jsx Rise: from opacity 0, y 28; 0.7s EASE. Screens are swapped often, so a shorter rise.
    screen: {
      initial: { opacity: 0, y: 12 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: -8 },
      transition: { duration: 0.35, ease: EASE },
    },
    list: {
      // Landing.jsx step cards: staggerChildren 0.08, each card y 10 -> 0 over 0.45s EASE
      container: { hidden: {}, show: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } } },
      item: {
        hidden: { opacity: 0, y: 10 },
        show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
      },
    },
    // Sheets and toasts: the landing's arriving cards (0.45s EASE)
    spring: { type: 'tween', duration: 0.45, ease: EASE },
    tap: 0.98,
  },
};
