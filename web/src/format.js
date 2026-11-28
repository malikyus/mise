// Small formatting helpers shared by every screen.

export const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

export function money(n) {
  const v = round2(Number(n) || 0);
  return `£${v.toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

// "2026-11-28" -> "Saturday 28 November"
export function longDate(iso) {
  const [y, m, d] = String(iso || '').slice(0, 10).split('-').map(Number);
  if (!y || !m || !d) return '';
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${DAYS[day]} ${d} ${MONTHS[m - 1]}`;
}

// "pack of 48" -> "pack", "10kg case" -> "case", "20L drum" -> "drum"
export function shortNoun(unit) {
  const u = String(unit || '').trim().toLowerCase();
  if (u.startsWith('pack of')) return 'pack';
  const words = u.split(/\s+/).filter(Boolean);
  return words[words.length - 1] || 'case';
}

export function plural(noun, n) {
  if (n === 1) return noun;
  if (/(s|x|z|ch|sh)$/.test(noun)) return `${noun}es`;
  return `${noun}s`;
}

export const article = (word) => (/^[aeiou]/i.test(word) ? 'an' : 'a');

export const capitalise = (word) => {
  const s = String(word || '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// Stock question under each line: "About 3 cases left?"
export function stockQuestion(n, unit) {
  const noun = shortNoun(unit);
  if (n === 0) return `No ${plural(noun, 0)} left?`;
  return `About ${n} ${plural(noun, n)} left?`;
}

export function stockConfirmedText(n, unit) {
  const noun = shortNoun(unit);
  if (n === 0) return `No ${plural(noun, 0)} left`;
  return `${n} ${plural(noun, n)} left`;
}

// "Chicken wings" -> "wings"
export const itemWord = (name) => String(name || '').trim().split(/\s+/).pop().toLowerCase();

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

// Countdown to the pool cutoff: h:mm when an hour or more is left, else mm:ss.
export function countdown(cutoff, now) {
  const ms = Date.parse(cutoff) - now;
  if (!Number.isFinite(ms)) return null;
  if (ms <= 0) return { closed: true };
  const total = Math.floor(ms / 1000);
  if (total >= 3600) {
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    return { value: `${h}:${String(m).padStart(2, '0')}`, unit: h === 1 && m === 0 ? 'hour left' : 'hrs left' };
  }
  const m = Math.floor(total / 60);
  const s = total % 60;
  return { value: `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`, unit: 'mins left' };
}
