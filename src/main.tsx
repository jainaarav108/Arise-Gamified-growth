import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

// Check for a new version on start, when the app comes back to the foreground, and every 30 minutes.
// A new version installs itself and the page reloads into it (autoUpdate).
registerSW({
  immediate: true,
  onRegisteredSW(_url, reg) {
    if (!reg) return;
    const check = () => void reg.update().catch(() => {});
    setInterval(check, 30 * 60 * 1000);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && check());
  },
});

// Dev only (removed from production builds): lets the video recorder in /video drive demo moments.
if (import.meta.env.DEV) {
  void Promise.all([import('./store'), import('./lib/demo')]).then(([store, demo]) => {
    Object.assign(window, { __arise: { useGame: store.useGame, ...demo } });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
