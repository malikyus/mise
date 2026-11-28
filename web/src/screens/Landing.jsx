// Landing page judges see first. "Open the demo" hands off to the app (and its walkthrough).
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import './landing.css';

const EASE = [0.22, 1, 0.36, 1];
const COLORS = ['#f7931e', '#ff6a00', '#8f8ff7', '#f4a3c4', '#f5b400'];
const FONT_HREF =
  'https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&family=Inter:wght@400;500;600&family=Instrument+Serif:ital@0;1&display=swap';

function rng(seed) {
  let s = (seed * 7919 + 104729) % 233280;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

function Pixels({ seed, n = 4 }) {
  const r = rng(seed + 3);
  const base = COLORS[seed % COLORS.length];
  const cells = Array.from({ length: n * n }, () =>
    r() < 0.45 ? base : COLORS[Math.floor(r() * COLORS.length)],
  );
  return (
    <div className="ml-pix" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
      {cells.map((c, i) => (
        <span
          key={i}
          className={i % 3 === seed % 3 ? 'ml-shim' : ''}
          style={{ background: c, animationDelay: `${((i * 0.73 + seed) % 5).toFixed(2)}s` }}
        />
      ))}
    </div>
  );
}

const TILES = [
  { label: 'JJ Foodservice', c: 1, r: 1, seed: 1, from: [-260, -160] },
  { label: 'Booker', c: 2, r: 2, seed: 2, from: [-120, 220] },
  { label: 'Brakes', c: 5, r: 1, seed: 4, from: [80, -240] },
  { label: "Tonight's match", c: 9, r: 1, seed: 3, from: [260, -120], hideSm: true },
  { label: 'Weather', c: 13, r: 2, seed: 5, from: [300, 180], hideSm: true },
  { label: 'Group buy', c: 11, r: 3, seed: 7, from: [-200, 260], hideSm: true },
];

const NUMS = [
  [3, 0], [11, 1], [6, 2], [8, 0], [10, 3], [4, 4], [14, 0], [12, 5], [7, 6], [1, 7], [9, 7], [13, 7], [5, 7], [3, 2], [12, 3],
];

const FRAMES = [
  { c: 6.5, r: 0.5, w: 1.5, h: 1 },
  { c: 7, r: 1, w: 0.75, h: 0.5 },
  { c: 11.5, r: 4.5, w: 1, h: 0.75 },
  { c: 3.5, r: 3, w: 1, h: 0.5 },
];

const STEPS = [
  {
    tab: 'Check',
    cards: [
      { tag: 'PARALLEL', dot: '#f7931e', text: 'Parallel found JJ wings at £17.99 delivered' },
      { tag: 'FIXTURES', dot: '#8f8ff7', text: 'Televised tonight: Ipswich v Aston Villa, 5:30pm' },
      { tag: 'OPEN-METEO', dot: '#f4a3c4', text: 'Rain from 5pm' },
    ],
  },
  {
    tab: 'Order',
    cards: [
      { tag: 'LINE 1', dot: '#f7931e', text: 'Wings 6 x 10kg case · JJ Foodservice' },
      { tag: 'LINE 2', dot: '#f5b400', text: 'Frying oil 1 x 20L drum · Booker' },
      { tag: 'LEARNS', dot: '#8f8ff7', text: 'Edit any number, give a reason, Mise learns' },
    ],
  },
  {
    tab: 'Pool',
    cards: [
      { tag: 'WINGS POOL', dot: '#f4a3c4', text: '9 shops in · 31 cases' },
      { tag: 'PRICE NOW', dot: '#f7931e', text: '£15.49 a case now' },
      { tag: 'NEXT TIER', dot: '#f5b400', text: '40 cases and it drops to £12.99 for everyone' },
    ],
  },
];

function Arrow() {
  return (
    <span className="ml-arrow" aria-hidden="true">
      →
    </span>
  );
}

function Eyebrow({ children, color = '#ff6a00' }) {
  return (
    <div className="ml-eyebrow">
      <i style={{ background: color }} />
      {children}
    </div>
  );
}

function Rise({ children, className, delay = 0, as = 'div' }) {
  const reduce = useReducedMotion();
  const M = motion[as];
  return (
    <M
      className={className}
      initial={reduce ? false : { opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.25 }}
      transition={{ duration: 0.7, ease: EASE, delay }}
    >
      {children}
    </M>
  );
}

export default function Landing({ onEnter }) {
  const reduce = useReducedMotion();
  const scroller = useRef(null);
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (document.getElementById('mise-landing-fonts')) return;
    const link = document.createElement('link');
    link.id = 'mise-landing-fonts';
    link.rel = 'stylesheet';
    link.href = FONT_HREF;
    document.head.appendChild(link);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setStep((s) => (s + 1) % STEPS.length), 3200);
    return () => clearTimeout(t);
  }, [step]);

  const go = (id) => (e) => {
    e?.preventDefault();
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  const line = (i) => ({
    initial: reduce ? false : { opacity: 0, y: 24, filter: 'blur(10px)' },
    animate: { opacity: 1, y: 0, filter: 'blur(0px)' },
    transition: { duration: 0.7, ease: EASE, delay: 0.15 + i * 0.18 },
  });

  return (
    <div className="mland" ref={scroller}>
      <nav className="ml-nav">
        <a className="ml-logo" href="#top" onClick={go('top')}>
          <span className="ml-orb" />
          Mise
        </a>
        <div className="ml-links">
          <a href="#how" onClick={go('how')}>How it works</a>
          <a href="#pool" onClick={go('pool')}>Group buy</a>
          <a href="#shops" onClick={go('shops')}>For shops</a>
        </div>
        <button className="ml-btn" onClick={onEnter}>
          <Arrow /> Open the demo
        </button>
      </nav>

      {/* HERO */}
      <header id="top" className="ml-hero">
        <motion.div
          className="ml-grid"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1.2, ease: EASE }}
        />
        {FRAMES.map((f, i) => (
          <motion.div
            key={i}
            className="ml-frame"
            style={{
              left: `calc(var(--cell) * ${f.c})`,
              top: `calc(var(--cell) * ${f.r})`,
              width: `calc(var(--cell) * ${f.w})`,
              height: `calc(var(--cell) * ${f.h})`,
            }}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.6 + i * 0.1 }}
          />
        ))}
        {NUMS.map(([c, r], i) => (
          <motion.span
            key={i}
            className="ml-num"
            style={{ left: `calc(var(--cell) * ${c + 0.5})`, top: `calc(var(--cell) * ${r + 0.5})` }}
            initial={reduce ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.6, delay: 0.3 + i * 0.04 }}
          >
            {String(i + 1).padStart(3, '0')}
          </motion.span>
        ))}
        {TILES.map((t, i) => (
          <motion.div
            key={t.label}
            className={`ml-tile${t.hideSm ? ' ml-hide-sm' : ''}`}
            style={{ left: `calc(var(--cell) * ${t.c})`, top: `calc(var(--cell) * ${t.r})` }}
            initial={reduce ? false : { x: t.from[0], y: t.from[1], opacity: 0, rotate: i % 2 ? 8 : -8 }}
            animate={{ x: 0, y: 0, opacity: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 110, damping: 16, delay: 0.5 + i * 0.12 }}
          >
            <span className="ml-tag">{t.label}</span>
            <Pixels seed={t.seed} />
          </motion.div>
        ))}

        <div className="ml-hero-body">
          <div className="ml-hero-left">
            <motion.div {...line(0)}>
              <Eyebrow>MORNING ORDERS · WHITECHAPEL E1</Eyebrow>
            </motion.div>
            <h1 className="ml-h1">
              <motion.span className="ml-h1-grey" {...line(1)}>
                Know what tonight needs.
              </motion.span>
              <motion.span className="ml-h1-ink" {...line(2)}>
                Buy it together.
              </motion.span>
            </h1>
          </div>
          <motion.div className="ml-hero-right" {...line(3)}>
            <p>
              One message every morning: what to order, how much and from whom. Then the shops on your street buy as
              one.
            </p>
            <div className="ml-row">
              <button className="ml-btn" onClick={onEnter}>
                <Arrow /> See today's order
              </button>
              <a className="ml-btn ml-btn--ghost" href="#how" onClick={go('how')}>
                How it works
              </a>
            </div>
          </motion.div>
        </div>
      </header>

      {/* HOW IT WORKS */}
      <section id="how" className="ml-how">
        <div className="ml-glow" />
        <Rise className="ml-center">
          <Eyebrow>FROM SHELF TO ORDER</Eyebrow>
          <h2 className="ml-h2">Every morning, sorted</h2>
          <button className="ml-btn" onClick={onEnter}>
            <Arrow /> See today's order
          </button>
        </Rise>

        <Rise className="ml-prompt" delay={0.1}>
          <div className="ml-prompt-top">
            <span className="ml-orb ml-orb--sm" /> Mise <span className="ml-dim">· today, 6:00am</span>
            <span className="ml-pill">WHATSAPP</span>
          </div>
          <p>
            Morning. Order 6 cases of wings from JJ Foodservice, £17.99 a case. Ipswich v Aston Villa tonight, rain
            from 5pm.
          </p>
          <div className="ml-prompt-foot">
            <span className="ml-dim">5 items · 1 message</span>
            <span className="ml-send">
              <Arrow /> Send order
            </span>
          </div>
        </Rise>

        <div className="ml-stepcards">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              className="ml-stepcards-row"
              initial={reduce ? false : 'off'}
              animate="on"
              exit={reduce ? undefined : 'gone'}
              variants={{ on: { transition: { staggerChildren: 0.08 } } }}
            >
              {STEPS[step].cards.map((c) => (
                <motion.div
                  key={c.text}
                  className="ml-card"
                  variants={{
                    off: { opacity: 0, y: 18 },
                    on: { opacity: 1, y: 0, transition: { duration: 0.45, ease: EASE } },
                    gone: { opacity: 0, y: -10, transition: { duration: 0.2 } },
                  }}
                >
                  <span className="ml-card-tag">
                    <i style={{ background: c.dot }} />
                    {c.tag}
                  </span>
                  <span className="ml-card-text">{c.text}</span>
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="ml-tabs" role="tablist">
          {STEPS.map((s, i) => (
            <button
              key={s.tab}
              role="tab"
              aria-selected={i === step}
              className={`ml-tabbtn${i === step ? ' is-on' : ''}`}
              onClick={() => setStep(i)}
            >
              {String(i + 1).padStart(2, '0')} / {s.tab}
              {i === step && <motion.span layoutId="ml-underline" className="ml-underline" />}
            </button>
          ))}
        </div>
      </section>

      {/* FLOW */}
      <section id="shops" className="ml-flowsec">
        <Rise className="ml-center">
          <Eyebrow color="#8f8ff7">WHILE YOU SLEEP</Eyebrow>
          <h2 className="ml-h2">Close at midnight. Order sorted by 7.</h2>
        </Rise>
        <div className="ml-flow">
          <svg className="ml-lines" viewBox="0 0 1000 440" preserveAspectRatio="none" aria-hidden="true">
            {['M280 100 H500 V240', 'M630 300 H660', 'M860 150 V205 H790 V270'].map((d, i) => (
              <motion.path
                key={d}
                d={d}
                initial={reduce ? false : { pathLength: 0 }}
                whileInView={{ pathLength: 1 }}
                viewport={{ once: true, amount: 0.4 }}
                transition={{ duration: 0.9, ease: EASE, delay: 0.3 + i * 0.25 }}
              />
            ))}
          </svg>
          {[
            { k: 'a', tag: '06:00 · PARALLEL', title: 'Check prices · JJ, Booker, Brakes', row: ['Wings', '£17.99 delivered'], dot: '#f7931e' },
            { k: 'b', tag: 'FIXTURES', title: "Tonight's match", row: ['Ipswich v Aston Villa', '5:30pm'], dot: '#8f8ff7' },
            { k: 'c', tag: 'DRAFT ONLY', title: 'Draft the WhatsApp to each supplier', row: ['To', 'JJ Foodservice, Booker'], dot: '#f5b400' },
            { k: 'd', tag: 'GROUP BUY', title: 'Join the wings pool', row: ['In', '9 shops · 31 cases'], dot: '#f4a3c4' },
          ].map((c, i) => (
            <Rise key={c.k} className={`ml-fcard ml-fcard--${c.k}`} delay={0.1 + i * 0.12}>
              <div className="ml-fcard-top">
                <b>{c.title}</b>
                <span className="ml-pill ml-pill--ink">{c.tag}</span>
              </div>
              <div className="ml-fcard-row">
                <span className="ml-dim">{c.row[0]}</span>
                <span>{c.row[1]}</span>
              </div>
              <div className="ml-fcard-foot">
                <i style={{ background: c.dot }} />
                <span className="ml-toggle" />
              </div>
            </Rise>
          ))}
        </div>
      </section>

      {/* STATS */}
      <section id="pool" className="ml-stats">
        {[
          { big: '£30.96', small: 'saved vs usual today' },
          { big: '£21.49 → £12.99', small: 'a case, together' },
          { big: '5 items.', small: '1 message.' },
        ].map((s, i) => (
          <Rise key={s.big} className="ml-stat" delay={i * 0.1}>
            <span className="ml-num ml-num--static">{String(i + 1).padStart(3, '0')}</span>
            <div className="ml-stat-big">{s.big}</div>
            <div className="ml-stat-small">{s.small}</div>
          </Rise>
        ))}
      </section>

      {/* CLOSING */}
      <section className="ml-close">
        <div className="ml-grid ml-grid--soft" />
        <Rise className="ml-center">
          <Eyebrow>TONIGHT</Eyebrow>
          <h2 className="ml-h2 ml-h2--xl">Tonight's coming. Be ready.</h2>
          <div className="ml-row ml-row--center">
            <button className="ml-btn" onClick={onEnter}>
              <Arrow /> Open today's order
            </button>
            <a className="ml-btn ml-btn--ghost" href="/?join=wings-e1">
              Join as a shop nearby
            </a>
          </div>
          <div className="ml-mono-line">Live prices via Parallel · Weather via Open-Meteo</div>
        </Rise>
        <div className="ml-close-tiles" aria-hidden="true">
          {[11, 12, 13, 14, 15].map((s) => (
            <div className="ml-tile ml-tile--sm" key={s}>
              <Pixels seed={s} />
            </div>
          ))}
        </div>
      </section>

      <footer className="ml-foot">
        <span>
          <span className="ml-orb ml-orb--sm" /> Mise
        </span>
        <span>Built at Build Circuit · 2026</span>
      </footer>
    </div>
  );
}
