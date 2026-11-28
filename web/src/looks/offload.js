import './offload.css';
// Ported from https://github.com/malikyus/Offload — cite source files for each value below.
// Offload's motion system is one easing and one spring (src/components/motion.tsx):
//   EASE = [0.22, 1, 0.36, 1], SPRING = { stiffness: 380, damping: 32, mass: 0.8 }.
const EASE = [0.22, 1, 0.36, 1]; // src/components/motion.tsx EASE (also --ease in src/styles/app.css)

export default {
  id: 'offload',
  order: 1,
  name: 'Offload',
  note: 'Less wardrobe. More life.', // index.html <title> and og:title, verbatim
  source: 'https://github.com/malikyus/Offload',
  // index.html: fonts.googleapis.com/css2?family=DM+Sans:wght@400;450;500;550;600;650;700
  fonts: 'DM+Sans:wght@400;450;500;550;600;650;700',
  motion: {
    // src/components/motion.tsx PageTransition: y 14 in, y -10 out, 0.45s on EASE
    screen: {
      initial: { opacity: 0, y: 14 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: -10 },
      transition: { duration: 0.45, ease: EASE },
    },
    list: {
      // src/components/motion.tsx Stagger: gap 0.07, delay 0 (defaults)
      container: { hidden: {}, show: { transition: { staggerChildren: 0.07, delayChildren: 0 } } },
      // src/components/motion.tsx rise: opacity 0, y 18 -> 0 over 0.55s on EASE
      item: { hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.55, ease: EASE } } },
    },
    // src/components/motion.tsx SPRING (used by press, pop, the topbar pill and buttons)
    spring: { type: 'spring', stiffness: 380, damping: 32, mass: 0.8 },
    // src/components/motion.tsx press / src/components/ui.tsx Button: whileTap { scale: 0.97 }
    tap: 0.97,
  },
};
