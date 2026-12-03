// A helper thread that only does the air's slow work for the Play thread (a body's panels, its flow solves), so the
// physics never waits for it. Several run side by side; the work itself is sim/solvePool.ts `answer`.

import { initCuts } from '../core/cuts';
import manifoldWasm from 'manifold-3d/manifold.wasm?url';
import { answer, transfers, type HelperRequest } from './solvePool';

// one message at a time, in order (making panels needs the geometry engine loaded first)
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<HelperRequest>) => {
  const r = e.data;
  queue = queue.then(async () => {
    if (r.kind === 'panels') await initCuts({ wasmUrl: manifoldWasm });
    const out = answer(r);
    (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(out, transfers(out));
  });
};
