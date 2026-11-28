import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AnimatePresence, motion } from 'motion/react';
import './index.css';
import App from './App.jsx';
import GuestJoin from './screens/GuestJoin.jsx';
import Landing from './screens/Landing.jsx';
import { initLook } from './theme.js';

initLook();

// "/?join=<poolId>" is a shop nearby that scanned the QR: show only the guest join screen.
const params = new URLSearchParams(window.location.search);
const joinId = params.get('join');

function readLanded() {
  try {
    return window.localStorage.getItem('mise-landed') === '1';
  } catch {
    return false;
  }
}

// First visit (or ?landing=1) opens on the landing page; entering runs the app's walkthrough.
function Root() {
  const startOnLanding = params.get('landing') === '1' || (!readLanded() && !params.get('screen'));
  const [phase, setPhase] = useState(startOnLanding ? 'landing' : 'app');
  const [fromLanding, setFromLanding] = useState(false);

  const enter = () => {
    try {
      window.localStorage.setItem('mise-landed', '1');
      window.localStorage.removeItem('mise-tour-done');
    } catch {
      /* storage blocked: still enter */
    }
    if (params.get('landing')) {
      try {
        const url = new URL(window.location.href);
        url.searchParams.delete('landing');
        window.history.replaceState(null, '', url.pathname + url.search + url.hash);
      } catch {
        /* ignore */
      }
    }
    setFromLanding(true);
    setPhase('app');
  };

  if (phase === 'app' && !fromLanding) return <App />;

  return (
    <AnimatePresence mode="wait">
      {phase === 'landing' ? (
        <motion.div
          key="landing"
          style={{ height: '100%' }}
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
        >
          <Landing onEnter={enter} />
        </motion.div>
      ) : (
        <motion.div
          key="app"
          style={{ height: '100%' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        >
          <App />
        </motion.div>
      )}
    </AnimatePresence>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>{joinId ? <GuestJoin poolId={joinId} /> : <Root />}</StrictMode>,
);
