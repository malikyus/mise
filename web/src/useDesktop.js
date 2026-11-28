import { useSyncExternalStore } from 'react';

// True when the app runs as a desktop window (min-width 1024px). Below that the phone layout is unchanged.
const QUERY = '(min-width: 1024px)';

function subscribe(cb) {
  if (typeof window === 'undefined' || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
}

function get() {
  return typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(QUERY).matches : false;
}

export function useDesktop() {
  return useSyncExternalStore(subscribe, get, () => false);
}
