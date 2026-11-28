import './swypr.css';

// Ported from https://github.com/malikyus/swypr (Vite + framer-motion 11 + Tailwind 3).
// Fonts: src/styles.css line 1 (@import of DM Sans + Manrope, same weights).
// Motion: src/App.jsx (screen change, toast) and src/Queue.jsx (message card entrance spring).
export default {
  id: 'swypr',
  order: 5,
  name: 'swypr',
  note: 'DM inbox you swipe through',
  source: 'https://github.com/malikyus/swypr',
  // src/styles.css: @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;450;...&family=Manrope:...')
  fonts: 'DM+Sans:wght@400;450;500;550;600;650;700;750;800&family=Manrope:wght@400;500;600;650;700;750;800',
  motion: {
    // src/App.jsx: <motion.div className="screen-content" key={view} initial={{ opacity: 0, y: 8 }}
    //   animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: .15 }}> inside AnimatePresence mode="wait"
    screen: {
      initial: { opacity: 0, y: 8 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0 },
      transition: { duration: 0.15 },
    },
    list: {
      // swypr has no stagger anywhere (no staggerChildren / delayChildren in src/*.jsx): everything enters together.
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // src/Queue.jsx message-card: initial={{ opacity: 0, y: 18, scale: .98 }} animate={{ opacity: 1, y: 0, scale: 1 }}
      //   transition={{ type: 'spring', stiffness: 340, damping: 29 }}
      item: {
        hidden: { opacity: 0, y: 18, scale: 0.98 },
        show: { opacity: 1, y: 0, scale: 1, transition: { type: 'spring', stiffness: 340, damping: 29 } },
      },
    },
    // src/Queue.jsx: transition={{ type: 'spring', stiffness: 340, damping: 29 }} (the app's only spring)
    spring: { type: 'spring', stiffness: 340, damping: 29 },
    // swypr has no whileTap; presses come from src/styles.css `button:active{transform:translateY(1px)}`,
    // reproduced in swypr.css, so the motion scale stays at 1.
    tap: 1,
  },
};
