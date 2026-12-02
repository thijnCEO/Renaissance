// Vitest setup: load the WASM geometry kernel (holes & cuts) before any test evaluates parts.
import { initCuts } from './core/cuts';
await initCuts();
