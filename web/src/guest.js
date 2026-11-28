// Guest identity for shops that scan the QR. Kept in localStorage; if storage is blocked
// (private mode, cleared site data), it lives in memory for this visit.

const ID_KEY = 'mise-guest-id';
const NAME_KEY = 'mise-guest-name';
const casesKey = (poolId) => `mise-guest-cases:${poolId}`;
const VALID_ID = /^guest-[a-z0-9-]{4,40}$/;
const CHARS = 'abcdefghijklmnopqrstuvwxyz0123456789';

const memory = {};

function read(key) {
  try {
    const v = window.localStorage.getItem(key);
    if (v != null) return v;
  } catch {
    // storage blocked: memory below
  }
  return memory[key] ?? null;
}

function write(key, value) {
  memory[key] = value;
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // storage blocked: memory only
  }
}

function newGuestId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return `guest-${Array.from(bytes, (b) => CHARS[b % CHARS.length]).join('')}`;
}

let cachedId = null;

export function guestId() {
  if (cachedId) return cachedId;
  let id = read(ID_KEY);
  if (!id || !VALID_ID.test(id)) {
    id = newGuestId();
    write(ID_KEY, id);
  }
  cachedId = id;
  return id;
}

export const savedName = () => read(NAME_KEY) ?? '';
export const saveName = (name) => write(NAME_KEY, name);

export function savedCases(poolId) {
  const n = parseInt(read(casesKey(poolId)) ?? '', 10);
  return Number.isInteger(n) && n > 0 ? n : null;
}
export const saveCases = (poolId, cases) => write(casesKey(poolId), String(cases));
