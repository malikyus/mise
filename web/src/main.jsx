import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.jsx';
import GuestJoin from './screens/GuestJoin.jsx';
import { initLook } from './theme.js';

initLook();

// "/?join=<poolId>" is a shop nearby that scanned the QR: show only the guest join screen.
const joinId = new URLSearchParams(window.location.search).get('join');

createRoot(document.getElementById('root')).render(
  <StrictMode>{joinId ? <GuestJoin poolId={joinId} /> : <App />}</StrictMode>,
);
