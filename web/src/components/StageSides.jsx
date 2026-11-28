// Story panel beside the desktop window, in the landing hero's format: a mono eyebrow with a coloured
// block, a two-tone serif statement, and pixel-mosaic tiles with mono labels sitting in the blueprint grid
// cells (the grid itself is the stage backdrop, see looks/mise.css). Decorative only.
import { motion, useReducedMotion } from 'motion/react';

const COLORS = ['#f7931e', '#ff6a00', '#8f8ff7', '#f4a3c4', '#f5b400']; // Landing.jsx COLORS
const EASE = [0.22, 1, 0.36, 1];

function rng(seed) {
  let s = (seed * 7919 + 104729) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function Pixels({ seed }) {
  const r = rng(seed + 3);
  const base = COLORS[seed % COLORS.length];
  const cells = Array.from({ length: 16 }, () => (r() < 0.45 ? base : COLORS[Math.floor(r() * COLORS.length)]));
  return (
    <div className="ms-pix">
      {cells.map((c, i) => (
        <span
          key={i}
          className={i % 3 === seed % 3 ? 'ms-shim' : ''}
          style={{ background: c, animationDelay: `${((i * 0.73 + seed) % 5).toFixed(2)}s` }}
        />
      ))}
    </div>
  );
}

// c, r: grid cell (96px) from the panel's top-left, which the backdrop grid starts at.
const TILES = [
  { label: 'JJ Foodservice £17.99', c: 0, r: 3, seed: 1, from: [-120, -60] },
  { label: "Tonight's match 5:30pm", c: 1, r: 4, seed: 3, from: [120, -40] },
  { label: 'Rain from 5pm', c: 0, r: 6, seed: 5, from: [-120, 60] },
  { label: 'Group buy 9 shops', c: 1, r: 7, seed: 7, from: [120, 80], low: true },
];

const NUMS = [
  [1, 3],
  [2, 3],
  [0, 4],
  [2, 5],
  [1, 5],
  [1, 6],
  [2, 7],
  [0, 7],
];

export default function StageSides() {
  const reduce = useReducedMotion();
  return (
    <aside className="stage-side ms-side" aria-hidden="true">
      <div className="ms-canvas">
        {NUMS.map(([c, r], i) => (
          <span
            key={i}
            className="ms-num"
            style={{ left: `calc(var(--cell) * ${c + 0.5})`, top: `calc(var(--cell) * ${r + 0.5})` }}
          >
            {String(i + 1).padStart(3, '0')}
          </span>
        ))}
        {TILES.map((t, i) => (
          <motion.div
            key={t.label}
            className={`ms-tile${t.low ? ' ms-tile--low' : ''}`}
            style={{ left: `calc(var(--cell) * ${t.c})`, top: `calc(var(--cell) * ${t.r})` }}
            initial={reduce ? false : { x: t.from[0], y: t.from[1], opacity: 0, rotate: i % 2 ? 8 : -8 }}
            animate={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 110, damping: 16, delay: 0.3 + i * 0.12 }}
          >
            <span className="ms-tag">{t.label}</span>
            <Pixels seed={t.seed} />
          </motion.div>
        ))}
      </div>

      <motion.p
        className="ms-eyebrow"
        initial={reduce ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.7, ease: EASE }}
      >
        <i />
        For chicken shops · E1
      </motion.p>
      <h2 className="ms-statement">
        <motion.span
          className="ms-grey"
          initial={reduce ? false : { opacity: 0, y: 24, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.15 }}
        >
          One message.
        </motion.span>
        <motion.span
          initial={reduce ? false : { opacity: 0, y: 24, filter: 'blur(10px)' }}
          animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
          transition={{ duration: 0.7, ease: EASE, delay: 0.33 }}
        >
          Every morning.
        </motion.span>
      </h2>
      <p className="ms-note">Wings, oil, chips, buns, boxes. What to order, how much, and from whom.</p>
    </aside>
  );
}
