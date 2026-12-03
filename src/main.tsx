import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';
import { useStore } from './app/store';
import { initCuts } from './core/cuts';
import { startShelf } from './app/shelf';
import { EXAMPLES } from './app/examples';
import { airInBackground } from './sim/airReadout';
import * as sim from './sim/controller';
import manifoldWasm from 'manifold-3d/manifold.wasm?url';

// For browser checks (docs/bench): in development, or with #bench behind the address, the page's own state can be
// read and driven from its console.
if (import.meta.env.DEV || location.hash === '#bench') (window as unknown as Record<string, unknown>).__renaissance = { store: useStore, sim, examples: EXAMPLES };
// #speed: the Play speed check (src/bench/speedCheck.ts) runs in this browser once the page is up
if (location.hash === '#speed') setTimeout(() => void import('./bench/speedCheck').then((m) => m.speedCheck(EXAMPLES)), 2500);

airInBackground(sim.newSimWorker);

// The geometry kernel (holes & cuts, WebAssembly) loads before the first frame, so every part is
// measured and drawn with its holes from the start.
initCuts({ wasmUrl: manifoldWasm }).finally(() => { startShelf(); }).finally(() => createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
));
