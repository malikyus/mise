import './femur.css';
// Ported from https://github.com/malikyus/FEMUR (product name: Legwork) — cite source files for each value below.
// FEMUR has no motion library: its motion is CSS only (app/globals.css, components/ui/*.tsx,
// components/state-chip.tsx) and BUILD_PLAN.md §4 Motion says "One orchestrated moment: the receipt
// prints ... Nothing animates on page load". The values below translate those CSS curves 1:1.
export default {
  id: 'femur',
  order: 8,
  name: 'Legwork', // app/layout.tsx metadata.title
  note: 'Agent tasks paid in USDC', // app/layout.tsx metadata.description, shortened
  source: 'https://github.com/malikyus/FEMUR',
  // app/layout.tsx: IBM_Plex_Sans + IBM_Plex_Mono from next/font/google, weights 400/500/600
  fonts: 'IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500;600',
  motion: {
    // No page transitions in FEMUR. The only cross-screen motion is the 150 ms cross-fade
    // (components/state-chip.tsx "transition-colors duration-150"; Tailwind v4 default
    // timing function cubic-bezier(0.4, 0, 0.2, 1)).
    screen: {
      initial: { opacity: 0 },
      animate: { opacity: 1 },
      exit: { opacity: 0 },
      transition: { duration: 0.15, ease: [0.4, 0, 0.2, 1] },
    },
    list: {
      // No stagger anywhere in FEMUR: everything appears at once (BUILD_PLAN.md §4 Motion).
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // app/globals.css --animate-receipt-print:
      // receipt-print 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
      // from { clip-path: inset(0 0 100% 0) } to { clip-path: inset(0 0 0 0) }
      // (clip-path dropped once printed so focus rings are not clipped; inset 0 is the same box)
      item: {
        hidden: { clipPath: 'inset(0% 0% 100% 0%)' },
        show: {
          clipPath: 'inset(0% 0% 0% 0%)',
          transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] },
          transitionEnd: { clipPath: 'none' },
        },
      },
    },
    // components/ui/sheet.tsx: "transition duration-200 ease-in-out" (Tailwind v4 --ease-in-out
    // cubic-bezier(0.4, 0, 0.2, 1)). FEMUR has no springs, so the sheet and toast use that tween as is.
    spring: { type: 'tween', duration: 0.2, ease: [0.4, 0, 0.2, 1] },
    // components/ui/button.tsx presses with "active:translate-y-px", never a scale,
    // so the motion scale stays 1 and femur.css applies the 1px press.
    tap: 1,
  },
};
