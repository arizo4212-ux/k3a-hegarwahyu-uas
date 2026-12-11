import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Clear any stale Service Workers in dev preview so updated auth/UI code loads immediately
if (import.meta.env.DEV && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker
    .getRegistrations()
    .then((regs) => Promise.all(regs.map((r) => r.unregister())))
    .catch(() => {});
}

createRoot(document.getElementById('root')!).render(<App />);
