import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'motion/react';
import { useDesktop } from '../useDesktop.js';
import { money } from '../format.js';
import { BackIcon } from './icons.jsx';
import { useLook } from '../theme.js';

export function Orb({ size = 30 }) {
  return <span className="orb" style={{ width: size, height: size }} aria-hidden="true" />;
}

export function TypingDots() {
  return (
    <span className="typing" aria-hidden="true">
      <span />
      <span />
      <span />
    </span>
  );
}

// "Mise" sender label above a chat bubble.
export function Sender() {
  return (
    <div className="mb-2 flex items-center gap-2 pl-1">
      <Orb size={28} />
      <span className="text-[15px] font-semibold">Mise</span>
    </div>
  );
}

// A chat bubble that says Mise is working on something.
export function LoadingBubble({ text }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="t-card inline-flex items-center gap-3 rounded-bubble rounded-tl-md px-5 py-4 text-[17px] font-medium"
    >
      <TypingDots />
      {text}
    </div>
  );
}

export function ScreenHeader({ title, onBack, backLabel = "Today's order" }) {
  return (
    <header className="t-header flex items-center gap-2 px-2 py-2.5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex h-11 items-center gap-1 rounded-full pl-2 pr-3 text-[16px] font-medium hover:bg-soft"
      >
        <BackIcon />
        {backLabel}
      </button>
      <span className="t-display ml-auto pr-3 text-[17px]">{title}</span>
    </header>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99, label, big = false }) {
  const set = (n) => onChange(Math.max(min, Math.min(max, n)));
  const btn = big ? 'h-14 w-14 text-[28px]' : 'h-12 w-12 text-[24px]';
  return (
    <div className="inline-flex items-center rounded-full border border-line bg-paper">
      <button
        type="button"
        aria-label="One less"
        onClick={() => set(value - 1)}
        disabled={value <= min}
        className={`${btn} rounded-full leading-none disabled:opacity-30`}
      >
        −
      </button>
      <input
        aria-label={label}
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = parseInt(e.target.value.replace(/\D/g, ''), 10);
          set(Number.isNaN(n) ? 0 : n);
        }}
        onFocus={(e) => e.target.select()}
        className={`${big ? 'w-16 text-[30px]' : 'w-12 text-[22px]'} bg-transparent text-center font-semibold tabular-nums outline-none`}
      />
      <button
        type="button"
        aria-label="One more"
        onClick={() => set(value + 1)}
        disabled={value >= max}
        className={`${btn} rounded-full leading-none disabled:opacity-30`}
      >
        +
      </button>
    </div>
  );
}

// Bottom sheet. Render it inside <AnimatePresence> so it can slide out.
export function Sheet({ onClose, label, children }) {
  const { spring } = useLook();
  const desktop = useDesktop();
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <motion.div className="absolute inset-0 z-40" initial="hidden" animate="shown" exit="hidden">
      <motion.button
        type="button"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
        className="absolute inset-0 h-full w-full bg-scrim"
        variants={{ hidden: { opacity: 0 }, shown: { opacity: 1 } }}
        transition={{ duration: 0.2 }}
      />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={
          desktop
            ? 'no-bar absolute left-1/2 top-1/2 max-h-[86%] w-[min(520px,calc(100%-48px))] overflow-y-auto overscroll-contain rounded-sheet bg-paper px-6 pb-7 pt-6 shadow-sheet'
            : 'no-bar absolute inset-x-0 bottom-0 max-h-[90%] overflow-y-auto overscroll-contain rounded-t-sheet bg-paper px-5 pb-8 pt-3 shadow-sheet'
        }
        style={desktop ? { x: '-50%', y: '-50%' } : undefined}
        variants={
          desktop
            ? { hidden: { opacity: 0, scale: 0.96 }, shown: { opacity: 1, scale: 1 } }
            : { hidden: { y: '100%' }, shown: { y: 0 } }
        }
        transition={spring}
      >
        {!desktop && <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-line" />}
        {children}
      </motion.div>
    </motion.div>
  );
}

// Money that counts up to its value.
export function AnimatedMoney({ value, className }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? value : 0);
  const from = useRef(reduced ? value : 0);

  useEffect(() => {
    if (reduced || document.hidden) {
      from.current = value;
      setShown(value);
      return undefined;
    }
    const controls = animate(from.current, value, {
      duration: 1.1,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        from.current = v;
        setShown(v);
      },
    });
    // Background tabs pause animation frames: always land on the real number.
    const settle = setTimeout(() => {
      controls.stop();
      from.current = value;
      setShown(value);
    }, 1300);
    return () => {
      clearTimeout(settle);
      controls.stop();
    };
  }, [value, reduced]);

  return <span className={className}>{money(shown)}</span>;
}

export function Toast({ toast, onDone }) {
  const { spring } = useLook();
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [toast, onDone]);

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-6 z-50 flex justify-center px-4" aria-live="assertive">
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 24, scale: 0.92 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.96 }}
            transition={spring}
            className="rounded-full bg-ink px-5 py-3 text-[15px] font-medium text-paper shadow-lg"
          >
            {toast.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
