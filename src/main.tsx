import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import './index.css';

registerSW({ immediate: true });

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
