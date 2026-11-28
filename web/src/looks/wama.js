import './wama.css';
// Ported from https://github.com/malikyus/Wama-AI (the "Lumen x Maya" negotiation demo).
// Every value below cites the file it came from. Wama-AI has no motion library: all of its
// motion is CSS (@keyframes and Tailwind transitions in app/globals.css), translated here.
export default {
  id: 'wama',
  order: 9,
  name: 'Wama-AI',
  note: 'Creator deal negotiation agent',
  source: 'https://github.com/malikyus/Wama-AI',
  // app/layout.tsx: next/font/google Bricolage_Grotesque (headings) + Instrument_Sans (body),
  // no `axes` option, so only the weight axis loads.
  fonts: 'Bricolage+Grotesque:wght@200..800&family=Instrument+Sans:wght@400..700',
  motion: {
    // app/globals.css: --animate-rise-in: rise-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both;
    // @keyframes rise-in { from { transform: translateY(6px) } } (transform only, no fade).
    // Exit = --animate-quick-in: fade-in 150ms ease-out, played backwards.
    screen: {
      initial: { y: 6 },
      animate: { y: 0 },
      exit: { opacity: 0, transition: { duration: 0.15, ease: 'easeOut' } },
      transition: { duration: 0.32, ease: [0.22, 1, 0.36, 1] },
    },
    list: {
      // components/MessageBubble.tsx: the typing dots step by 150ms
      // ([animation-delay:150ms], [animation-delay:300ms]); it is the repo's only stagger step.
      container: { hidden: {}, show: { transition: { staggerChildren: 0.15, delayChildren: 0 } } },
      // app/globals.css: --animate-msg-in: msg-in 380ms cubic-bezier(0.22, 1, 0.36, 1) both;
      // @keyframes msg-in { from { opacity: 0; transform: translateY(8px) scale(0.985) } }
      item: {
        hidden: { opacity: 0, y: 8, scale: 0.985 },
        show: { opacity: 1, y: 0, scale: 1, transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] } },
      },
    },
    // Used by Mise for sheets and toasts. The repo has no spring; its one panel that slides in
    // from off-screen is the phone sticky meter in components/NegotiationApp.tsx:
    // -translate-y-full -> translate-y-0 with transition-[translate,opacity] duration-200 ease-soft
    // (--ease-soft: cubic-bezier(0.22, 1, 0.36, 1) in app/globals.css). Same tween here.
    spring: { duration: 0.2, ease: [0.22, 1, 0.36, 1] },
    // components/Controls.tsx: BTN_BASE has no press scale, only transition-colors duration-150.
    tap: 1,
  },
};
