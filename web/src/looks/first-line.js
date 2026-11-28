import './first-line.css';
// Ported from https://github.com/malikyus/First-Line-AI — cite source files for each value below.
//
// Motion: the repo has exactly one animated moment, the dose press in components/patient/DoseCell.tsx.
// Its comment: "The press is the only orchestrated animation in the product". Sheets in
// components/patient/PatientScreen.tsx "Appear still", and screens in app/page.tsx swap with setScreen
// (no AnimatePresence, no page transition). So screens and lists here appear still, and the
// only curve used is DoseCell's tween.
export default {
  id: 'first-line',
  order: 6,
  name: 'First Line AI', // app/layout.tsx metadata.title
  note: 'Medication check-ins for GPs', // components/gp/GPDashboard.tsx header "Medication check-ins"
  source: 'https://github.com/malikyus/First-Line-AI',
  // app/layout.tsx: next/font/google Instrument_Sans (--font-instrument) is font-sans, the body font of the
  // phone app (app/page.tsx, PatientScreen inside PhoneFrame). Inter_Tight is font-gp, used only on the GP
  // desktop dashboard (components/gp/GPDashboard.tsx), never on the phone, so it is not loaded here.
  fonts: 'Instrument+Sans:wght@400..700',
  motion: {
    // app/page.tsx: screens change by setScreen with no transition, so the swap is instant.
    screen: {
      initial: { opacity: 1 },
      animate: { opacity: 1 },
      exit: { opacity: 1 },
      transition: { duration: 0 },
    },
    list: {
      // No stagger anywhere in the repo (grep: no staggerChildren / delayChildren).
      container: { hidden: {}, show: { transition: { staggerChildren: 0, delayChildren: 0 } } },
      // components/patient/PatientScreen.tsx: "Appears still". Items render in place, no entrance.
      item: { hidden: { opacity: 1 }, show: { opacity: 1, transition: { duration: 0 } } },
    },
    // Mise uses this slot only for the bottom sheet and the toast. The repo has no spring, and both
    // appear still: components/patient/PatientScreen.tsx ReasonSheet "Appears still — the press is the
    // only animated moment in the product"; MedicineSheet and the "Logged." toast mount by a plain
    // conditional render ({logged && ...}) with no transition. So they appear and leave instantly.
    spring: { type: 'tween', duration: 0 },
    // components/patient/DoseCell.tsx whileTap={{ scale: status === 'due' ? 0.9 : 0.96 }} (0.96 for every non-due press),
    // pressed with DoseCell's transition { type: 'tween', duration: 0.09, ease: 'easeOut' } (see .btn in first-line.css)
    tap: 0.96,
  },
};
