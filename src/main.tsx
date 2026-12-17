import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

if (typeof window !== 'undefined') {
  registerSW({ immediate: true });
}

// Google Maps Demo Key quota / auth error listeners (Case A handling)
if (typeof window !== 'undefined') {
  const win = window as Window & { gm_authFailure?: () => void };
  const prevAuthFailure = win.gm_authFailure;
  win.gm_authFailure = () => {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded', { detail: { source: 'gm_authFailure' } }));
    if (typeof prevAuthFailure === 'function') {
      prevAuthFailure();
    }
  };

  const origConsoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    const joined = args.map((a) => String(a ?? '')).join(' ');
    if (
      joined.includes('OverQuotaMapError') ||
      joined.includes('QuotaExceededError') ||
      joined.includes('RESOURCE_EXHAUSTED')
    ) {
      window.dispatchEvent(
        new CustomEvent('gmp-quota-exceeded', { detail: { source: 'console', message: joined } })
      );
    }
    origConsoleError(...args);
  };
}

createRoot(document.getElementById('root')!).render(<App />);
