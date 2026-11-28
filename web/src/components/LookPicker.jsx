import { motion } from 'motion/react';
import { LOOKS, setLook, useLook } from '../theme.js';

// Beside the phone on a wide screen only: pick one of the looks. T = next look, L = hide this.
// Its own fixed styling, so it reads the same whichever look is on.
export default function LookPicker() {
  const { look } = useLook();
  return (
    <nav
      aria-label="Looks"
      className="no-bar fixed left-6 top-1/2 z-50 hidden max-h-[calc(100dvh-32px)] w-[250px] -translate-y-1/2 overflow-y-auto rounded-[22px] p-3 min-[1100px]:block"
      style={{
        background: 'rgb(255 255 255 / 0.9)',
        color: '#111',
        boxShadow: '0 20px 60px rgb(0 0 0 / 0.18)',
        backdropFilter: 'blur(14px)',
        fontFamily: 'Inter, "DM Sans", system-ui, sans-serif',
      }}
    >
      <p className="px-2 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-[#777]">Pick a look · from your GitHub</p>
      <ul className="space-y-0.5">
        {LOOKS.map((l, i) => {
          const on = l.id === look.id;
          return (
            <li key={l.id} className="relative">
              {on && (
                <motion.span
                  layoutId="look-on"
                  className="absolute inset-0 rounded-[14px]"
                  style={{ background: '#111' }}
                  transition={{ type: 'spring', stiffness: 500, damping: 38 }}
                />
              )}
              <button
                type="button"
                onClick={() => setLook(l.id)}
                aria-pressed={on}
                className="relative flex w-full items-baseline gap-2.5 rounded-[14px] px-2.5 py-1.5 text-left"
                style={{ color: on ? '#fff' : '#111' }}
              >
                <span className="w-5 text-[12px] tabular-nums opacity-50">{i}</span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold leading-tight">{l.name}</span>
                  <span className="block truncate text-[11.5px] leading-tight opacity-60">{l.source ? `github.com/malikyus/${l.source.split('/').pop()}` : l.note}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="px-2 pb-1 pt-2 text-[11px] text-[#888]">T next look · L hide</p>
    </nav>
  );
}
