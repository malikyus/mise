// Looks: each one is ported from one of the owner's own GitHub builds.
// A look is web/src/looks/<id>.js (name, source repo, fonts, motion values taken from that repo)
// plus the <id>.css it imports (token overrides under :root[data-theme="<id>"]).
// Pick with ?theme=<id>, the picker beside the phone, or the T key. The choice is remembered.
import { useSyncExternalStore } from 'react';

const GF = 'https://fonts.googleapis.com/css2?display=swap&family=';

// The current look (tokens in index.css, carried over from the old Mise site).
const STUDIO = {
  id: 'studio',
  name: 'Studio',
  note: 'Current look (old Mise site)',
  source: 'https://github.com/malikyus/mise',
  order: 0,
  fonts: 'DM+Sans:opsz,wght@9..40,400..700',
  motion: {
    screen: {
      initial: { opacity: 0, x: 18 },
      animate: { opacity: 1, x: 0 },
      exit: { opacity: 0, x: -18 },
      transition: { duration: 0.18 },
    },
    list: {
      container: { hidden: {}, show: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } } },
      item: { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.3 } } },
    },
    spring: { type: 'spring', damping: 34, stiffness: 340 },
    tap: 0.98,
  },
};

const found = Object.values(import.meta.glob('./looks/*.js', { eager: true }))
  .map((m) => m.default)
  .filter((l) => l && l.id && l.motion);

export const LOOKS = [STUDIO, ...found.sort((a, b) => (a.order ?? 99) - (b.order ?? 99) || a.name.localeCompare(b.name))];

const KEY = 'mise-look-v3'; // v3: earlier visits remembered other looks; the landing look (mise) is the default now
const DEFAULT = 'mise';
const listeners = new Set();
let current = DEFAULT;

function find(id) {
  return LOOKS.find((l) => l.id === id) ?? LOOKS.find((l) => l.id === DEFAULT) ?? STUDIO;
}

function loadFonts(look) {
  if (!look.fonts) return;
  const id = `font-${look.id}`;
  if (document.getElementById(id)) return;
  const link = document.createElement('link');
  link.id = id;
  link.rel = 'stylesheet';
  link.href = look.fonts.startsWith('http') ? look.fonts : GF + look.fonts;
  document.head.appendChild(link);
}

// remember: false for the default or a stored value, so only a real pick (picker, T key, ?theme=) is saved.
export function setLook(id, remember = true) {
  const look = find(id);
  current = look.id;
  loadFonts(look);
  document.documentElement.dataset.theme = look.id;
  if (remember && look.id === id) {
    try {
      localStorage.setItem(KEY, look.id);
    } catch {
      // private mode: the look just isn't remembered
    }
  }
  listeners.forEach((fn) => fn());
}

export function stepLook(dir = 1) {
  const i = LOOKS.findIndex((l) => l.id === current);
  setLook(LOOKS[(i + dir + LOOKS.length) % LOOKS.length].id);
}

export function initLook() {
  let id = new URLSearchParams(window.location.search).get('theme');
  const fromUrl = Boolean(id);
  if (!id) {
    try {
      id = localStorage.getItem(KEY);
    } catch {
      id = null;
    }
  }
  setLook(id || DEFAULT, fromUrl);
}

const store = {
  subscribe: (fn) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  get: () => current,
};

// Current look plus its motion values, ready for motion/react props.
export function useLook() {
  const id = useSyncExternalStore(store.subscribe, store.get);
  const look = find(id);
  const m = { ...STUDIO.motion, ...look.motion };
  return { look, spring: m.spring, tap: m.tap, screen: m.screen, list: m.list };
}
