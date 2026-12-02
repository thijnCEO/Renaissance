import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { useStore } from './app/store';
import { initCuts } from './core/cuts';
import { startShelf } from './app/shelf';
import { airInBackground } from './sim/airReadout';
import * as sim from './sim/controller';
import manifoldWasm from 'manifold-3d/manifold.wasm?url';

// Dev only: lets browser checks (Playwright) read and drive the app state. Not in production builds.
if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__renaissance = { store: useStore, sim };

airInBackground(sim.newSimWorker);

// The geometry kernel (holes & cuts, WebAssembly) loads before the first frame, so every part is
// measured and drawn with its holes from the start.
initCuts({ wasmUrl: manifoldWasm }).finally(() => { startShelf(); }).finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
));
