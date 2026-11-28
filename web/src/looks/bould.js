import './bould.css';
// Ported from https://github.com/malikyus/Bould (the "Beta Review" climbing app: README.md,
// app/layout.tsx metadata title). Every value below cites the file it came from.
// Bould has no motion library (package.json: next, react, react-dom only): all of its motion is
// CSS, from the @theme keyframes in app/globals.css and Tailwind transition utilities. Those
// curves and durations are translated into motion values here.
export default {
  id: 'bould',
  order: 2,
  name: 'Beta Review',
  note: 'Strava for climbing',
  source: 'https://github.com/malikyus/Bould',
  // app/layout.tsx: next/font/google Geist (--font-geist-sans), the body font via
  // app/globals.css --font-sans. Weights used across the app run 400 (body) to 800 (font-extrabold).
  fonts: 'Geist:wght@400..800',
  motion: {
    // app/globals.css: --animate-fade-up: fade-up 0.35s ease-out both;
    // @keyframes fade-up { 0% { transform: translateY(8px); opacity: 0 } 100% { transform: translateY(0); opacity: 1 } }
    // CSS `ease-out` = cubic-bezier(0, 0, 0.58, 1). Bould has no route exit animation (Next.js
    // swaps the page at once), so the old screen leaves instantly and the new one fades up.
    screen: {
      initial: { opacity: 0, y: 8 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, transition: { duration: 0 } },
      transition: { duration: 0.35, ease: [0, 0, 0.58, 1] },
    },
    list: {
      // components/save/SaveToProfile.tsx: the two stat tiles use animate-fade-up with
      // animationDelay "250ms" then "350ms": first item at 250ms, 100ms apart.
      container: { hidden: {}, show: { transition: { staggerChildren: 0.1, delayChildren: 0.25 } } },
      // app/globals.css fade-up (see screen): translateY(8px) + opacity, 0.35s ease-out.
      item: {
        hidden: { opacity: 0, y: 8 },
        show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0, 0, 0.58, 1] } },
      },
    },
    // Mise uses this slot for its bottom sheet and toast. components/save/BottomSheet.tsx: the sheet
    // slides on `transition-transform ease-out` with DURATION = 280 (ms). Bould has no springs, so
    // this is that exact tween: 0.28s, CSS ease-out.
    spring: { type: 'tween', duration: 0.28, ease: [0, 0, 0.58, 1] },
    // app/page.tsx, components/leaderboard/Leaderboard.tsx and others: buttons use
    // `transition active:scale-[0.98]` (22 uses; the centre FAB in components/BottomNav.tsx uses 0.95).
    tap: 0.98,
  },
};
