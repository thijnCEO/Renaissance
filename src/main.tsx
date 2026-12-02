import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { useStore } from './app/store';

// Dev only: lets browser checks (Playwright) read and drive the app state. Not in production builds.
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__renaissance = { store: useStore };

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
