// The background thread: physics and air run here, so the page keeps drawing and reacting however heavy the
// model is (session 7: on a 129-part model the first moment of Play froze the page for 8 s).
// The physics itself is src/sim/runtime.ts, unchanged: same steps, same answers.

import { initCuts } from '../core/cuts';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { modelFlow } from './airFaces';
import type { FromWorker, ToWorker } from './protocol';
import { setFlowSolver } from '../core/flow';
import { SolvePool } from './solvePool';
import manifoldWasm from 'manifold-3d/manifold.wasm?url';
import joltWasm from 'jolt-physics/jolt-physics.wasm.wasm?url';

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as { postMessage: (m: unknown, t: Transferable[]) => void }).postMessage(m, transfer);

// flow solves run in helper threads (sim/solvePool.ts), so the physics never waits for one; where this browser can't
// start a thread from a thread, they run here as before
try {
  if (typeof Worker !== 'undefined') setFlowSolver((new SolvePool(() => new Worker(new URL('./solveWorker.ts', import.meta.url), { type: 'module' }))));
} catch { setFlowSolver(null); }

let sim: Simulation | null = null;
let run = 0;
let held: { shape: string; project: import('../core/model').Project } | null = null;
/** how long one 'advance' may take, ms: a model too heavy for real time then moves slowly but smoothly */
const BUDGET_MS = 14;
/** simulated time between looks at the clock, s */
const SLICE = 1 / 240;

function poses(s: Simulation): Float32Array {
  const out = new Float32Array(s.scene.bodies.length * 7);
  s.scene.bodies.forEach((b, i) => s.bodyPose(b.id, out, i * 7));
  return out;
}

async function handle(m: ToWorker) {
  switch (m.t) {
    case 'play': {
      run = m.run;
      sim?.dispose(); sim = null;
      post({ t: 'progress', run, text: 'Building the world…' });
      await Promise.all([initCuts({ wasmUrl: manifoldWasm }), initPhysics({ wasmUrl: joltWasm })]);
      const scene = buildSimScene(m.project);
      const s = new Simulation(scene, { gravity: m.gravity, ground: m.ground, air: m.air });
      // the air of every moving body is prepared before the clock starts, not in the middle of the first step
      const moving = scene.bodies.filter((b) => b.makeFlow);
      if (m.air && m.air.rho > 0) moving.forEach((b, i) => {
        post({ t: 'progress', run: m.run, text: moving.length > 1 ? `Working out the air: ${i + 1} of ${moving.length}…` : 'Working out the air…' });
        s.prepareAir(b.id);
      });
      sim = s;
      const index = new Map(scene.bodies.map((b, i) => [b.id, i]));
      const p = poses(s);
      post({
        t: 'ready', run: m.run, poses: p,
        info: {
          bodies: scene.bodies.map((b) => ({ id: b.id, anchored: b.anchored })),
          parts: scene.bodies.flatMap((b) => [...b.partLocal].map(([id, mx]) => ({ id, body: index.get(b.id)!, local: mx.elements.slice() }))),
          warnings: s.warnings,
        },
      }, [p.buffer]);
      break;
    }
    case 'advance': {
      if (!sim) return;
      const t0 = performance.now(), before = sim.time;
      for (let left = m.dt; left > 1e-9 && performance.now() - t0 < BUDGET_MS; left -= SLICE) sim.advance(Math.min(left, SLICE));
      const p = poses(sim), h = sim.handPoint();
      post({ t: 'poses', run, poses: p, time: sim.time, did: sim.time - before, ms: performance.now() - t0, hand: h && sim.hand ? { from: [h.x, h.y, h.z], force: sim.hand.force } : null, drives: sim.driveReadings(), lines: sim.lines.length ? sim.lineReadings() : [], springs: sim.springs.length ? sim.springReadings() : [], torsions: sim.torsions.length ? sim.torsionReadings() : [] }, [p.buffer]);
      break;
    }
    case 'grab': sim?.grab(m.part, m.point); break;
    case 'pull': sim?.pull(m.target); break;
    case 'release': sim?.release(); break;
    case 'drive': sim?.drive(m.id, m.set, m.on); break;
    case 'reset': sim?.dispose(); sim = null; break;
    case 'air': {
      await initCuts({ wasmUrl: manifoldWasm });
      // several questions about one model (each arrives with its own copy): prepare its air once
      if (held?.shape !== m.shape) held = { shape: m.shape, project: m.project };
      const l = modelFlow(held.project).load(m.air, m.wind, [0, 0, 0], [0, 0, 0], m.about);
      post({ t: 'airResult', key: m.key, load: { F: l.F, M: l.M } });
      break;
    }
  }
}

// one message at a time, in order (loading the engines takes a moment)
let queue: Promise<void> = Promise.resolve();
self.onmessage = (e: MessageEvent<ToWorker>) => {
  const m = e.data;
  queue = queue.then(() => handle(m)).catch((err) => {
    if (m.t === 'air') post({ t: 'airResult', key: m.key, load: null });
    else post({ t: 'error', run, message: (err as Error).message ?? String(err) });
  });
};
