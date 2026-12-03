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
let pool: SolvePool | null = null;
try {
  if (typeof Worker !== 'undefined') setFlowSolver((pool = new SolvePool(() => new Worker(new URL('./solveWorker.ts', import.meta.url), { type: 'module' }))));
} catch { setFlowSolver(null); pool = null; }

let sim: Simulation | null = null;
let run = 0;
// ─── Running by itself (engine track, owner #139) ─────────────────────────────
// While playing, this thread moves the world on by its own clock and sends the latest poses; the page draws whatever
// came last. Why: it used to move on only when the page asked, once per drawn frame, at most 14 ms of work and 1/20 s of
// simulated time per frame. On a complex model the page draws slowly (55–90 ms a frame in the container's browser), so
// the physics sat idle most of the time: the roll-out drone ran at 0.57× real time while its physics alone manages 2×.
let running = false, speed = 1, last = 0, owed = 0, lastPost = 0, postedAt = 0, scheduled = false, spent = 0;
/** most simulated time it tries to catch up at once, s: a model too heavy for real time just runs slower, it never jumps */
const MAX_OWED = 0.1;
/** how often poses go to the page at most, ms (it draws at most ≈ 60 frames a second) */
const POST_EVERY_MS = 15;
const wake = new MessageChannel();
wake.port1.onmessage = () => { scheduled = false; loop(); };
const later = (ms: number) => {
  if (scheduled) return;
  scheduled = true;
  if (ms > 0) setTimeout(() => { scheduled = false; loop(); }, ms); else wake.port2.postMessage(0);
};
function loop() {
  // runs outside the message queue: an error here must still reach the page with its reason (a thread that dies says
  // only "stopped unexpectedly", owner #149)
  try { step(); } catch (err) { running = false; post({ t: 'error', run, message: (err as Error).message ?? String(err) }); }
}
function step() {
  if (!running || !sim) return;
  const now = performance.now();
  owed = Math.min(owed + ((now - last) / 1000) * speed, MAX_OWED); last = now;
  const t0 = now;
  for (; owed > 1e-9 && performance.now() - t0 < BUDGET_MS; owed -= SLICE) sim.advance(Math.min(owed, SLICE));
  owed = Math.max(0, owed);
  spent += performance.now() - t0;
  if (performance.now() - lastPost >= POST_EVERY_MS) { sendPoses(sim, sim.time - postedAt, spent); postedAt = sim.time; spent = 0; lastPost = performance.now(); }
  if (sim.tunnel) smoke(sim);
  // behind: straight on (after any message from the page); caught up: look again shortly
  later(owed > 1e-9 ? 0 : 4);
}
function sendPoses(s: Simulation, did: number, ms: number) {
  const p = poses(s), h = s.handPoint();
  post({ t: 'poses', run, poses: p, time: s.time, did, ms, hand: h && s.hand ? { from: [h.x, h.y, h.z], force: s.hand.force } : null, drives: s.driveReadings(), lines: s.lines.length ? s.lineReadings() : [], springs: s.springs.length ? s.springReadings() : [], torsions: s.torsions.length ? s.torsionReadings() : [], tunnel: s.tunnelReading() }, [p.buffer]);
}
// ─── The wind tunnel's smoke (owner #139, #160 "keep it optimized") ─────────────────
// Traced in a helper thread (about a second of work), never here. The lines' shape depends only on where the air comes
// from, so they are traced again only when a body has turned more than SMOKE_TURN_DEG (or a spinning one's wind changed),
// or when another body's air has been solved; a free model swinging in the wind gets new lines as fast as one helper makes them.
let smokeBusy = false, smokeLooked = 0;
let smokeLast: { ids: string; q: number[][]; wind: number; spins: boolean } | null = null;
const SMOKE_LOOK_MS = 250, SMOKE_TURN_DEG = 1;
function smoke(s: Simulation) {
  const now = performance.now();
  if (smokeBusy || !pool || now - smokeLooked < SMOKE_LOOK_MS) return;
  smokeLooked = now;
  const air = s.solvedAir();
  if (!air.length) return;
  const wind = s.tunnel!.setup.speed, ids = air.map((b) => b.id).join('|');
  const spins = air.some((b) => Math.hypot(...b.w) > 0.1);
  const turned = (a: number[], b: number[]) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;
  const L = smokeLast;
  if (L && L.ids === ids && air.every((b, i) => turned(b.q, L.q[i]) < SMOKE_TURN_DEG) && !((spins || L.spins) && Math.abs(wind - L.wind) > 0.05 * L.wind)) return;
  smokeBusy = true; smokeLast = { ids, q: air.map((b) => b.q), wind, spins };
  const r = run;
  pool.trace([wind, 0, 0], air, (lines, ms) => {
    smokeBusy = false;
    if (r === run) post({ t: 'smoke', run: r, lines, wind, ms }, lines.flatMap((l) => [l.points.buffer, l.speed.buffer, l.time.buffer]));
  });
}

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
      run = m.run; running = false; smokeLast = null; smokeBusy = false;
      sim?.dispose(); sim = null;
      post({ t: 'progress', run, text: 'Building the world…' });
      await Promise.all([initCuts({ wasmUrl: manifoldWasm }), initPhysics({ wasmUrl: joltWasm })]);
      const scene = buildSimScene(m.project);
      const s = new Simulation(scene, { gravity: m.gravity, ground: m.ground, air: m.air });
      if (m.tunnel && !s.holdInTunnel(m.tunnel)) s.warnings.push('Wind tunnel: every part is fixed in place, so nothing can be held in the wind (fixed parts feel no air in Play). Untick “Fixed in place” on the model.');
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
      sendPoses(sim, sim.time - before, performance.now() - t0);
      postedAt = sim.time;
      break;
    }
    case 'run': {
      speed = m.speed;
      if (!running) { running = true; last = performance.now(); owed = 0; postedAt = sim?.time ?? 0; spent = 0; lastPost = 0; }
      loop();
      break;
    }
    case 'stop': running = false; break;
    case 'tunnelSpeed': sim?.setTunnelSpeed(m.speed); break;
    case 'setAir': sim?.setAir(m.rho, m.mu); break;
    case 'grab': sim?.grab(m.part, m.point); break;
    case 'pull': sim?.pull(m.target); break;
    case 'release': sim?.release(); break;
    case 'drive': sim?.drive(m.id, m.set, m.on, m.hold); break;
    case 'reset': running = false; sim?.dispose(); sim = null; break;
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
