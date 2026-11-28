import './kairo.css';
// Ported from https://github.com/malikyus/Kairo-AI. Kairo's motion is CSS-only (Tailwind keyframes,
// no framer-motion), so its curves are translated 1:1 into motion values below.
// CSS keyword "ease-out" = cubic-bezier(0, 0, 0.58, 1).
export default {
  id: 'kairo',
  order: 7,
  name: 'Kairo',
  note: 'Clinical guideline re-check',
  source: 'https://github.com/malikyus/Kairo-AI',
  // app/globals.css: --font-sans: "Inter", system-ui, ... (weights used: 400, 500, 600, 700)
  fonts: 'Inter:wght@400..700',
  motion: {
    // components/patient/PatientPhone.tsx: <div key={phase} className="h-full animate-fade-up">
    // tailwind.config.ts: "fade-up": translateY(8px) -> 0, opacity 0 -> 1, "fade-up 0.4s ease-out both"
    // The old screen is swapped out instantly (key change), so exit takes no time.
    screen: {
      initial: { opacity: 0, y: 8 },
      animate: { opacity: 1, y: 0 },
      exit: { opacity: 0, transition: { duration: 0 } },
      transition: { duration: 0.4, ease: [0, 0, 0.58, 1] },
    },
    list: {
      // The repo has no stagger: rows (Worklist, PatientOffer cards) all fade up together.
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // tailwind.config.ts "fade-up 0.4s ease-out both" (GuidelinePanel, DecisionPanel, Delivery)
      item: {
        hidden: { opacity: 0, y: 8 },
        show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0, 0, 0.58, 1] } },
      },
    },
    // tailwind.config.ts "slide-in 0.35s ease-out both", the DecisionPanel drawer (animate-slide-in).
    // Kairo has no springs, so sheets and toasts use that exact tween: 0.35s, CSS ease-out.
    spring: { type: 'tween', duration: 0.35, ease: [0, 0, 0.58, 1] },
    // components/ui.tsx PrimaryButton / GhostButton: active:scale-[0.98]
    tap: 0.98,
  },
};
