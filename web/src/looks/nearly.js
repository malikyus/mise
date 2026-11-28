import './nearly.css';
// Ported from https://github.com/malikyus/nearly — cite source files for each value below.
// Every value here is copied from the repo's own motion/react props (web/src/screens, web/src/components)
// or its CSS. The repo has no stagger: its cards enter one by one as shelf events arrive.
const ease = [0.22, 1, 0.36, 1]; // web/src/screens/Shopper.jsx: const ease = [0.22, 1, 0.36, 1]

export default {
  id: 'nearly',
  order: 4,
  name: 'nearly',
  note: 'Shelf moments to shopping lists',
  source: 'https://github.com/malikyus/nearly',
  // web/public/tokens.css --font: 'Inter', 'Segoe UI', Arial, sans-serif (the repo names Inter but
  // never loads it; loaded here so the look renders in Inter on every machine). Weights 400 to 720 in styles.css.
  fonts: 'Inter:wght@400..800',
  motion: {
    // web/src/screens/Shopper.jsx stateMotion (the state blocks that swap in the phone)
    screen: {
      initial: { opacity: 0, y: 14 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, y: -8, transition: { duration: 0.15 } },
      transition: { duration: 0.32, ease },
    },
    list: {
      // No staggerChildren anywhere in the repo: everything in a list enters together (derived 0).
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // web/src/screens/Shopper.jsx .shopper-card entrance:
      // initial { opacity: 0, y: 30, scale: 0.96 }, spring stiffness 260 damping 21, opacity 0.3s
      item: {
        hidden: { opacity: 0, y: 30, scale: 0.96 },
        show: {
          opacity: 1,
          y: 0,
          scale: 1,
          transition: { type: 'spring', stiffness: 260, damping: 21, opacity: { duration: 0.3 } },
        },
      },
    },
    // web/src/components/EvidenceDrawer.jsx: the evidence drawer, spring damping 32 stiffness 280
    spring: { type: 'spring', stiffness: 280, damping: 32 },
    // web/src/screens/Optin.css .optin-save:active { transform: scale(.985) }
    tap: 0.985,
  },
};
