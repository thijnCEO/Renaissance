// Where Play's time goes (rollout-tailsitter plan step 1). Not a pass/fail test:
// REPORT=1 npx vitest run src/bench/play.bench.test.ts --reporter=verbose
// For each model: computing time per simulated second, split into the engine's step (contacts + solver), the friction
// callback inside it, the air, the drives, and how many small steps ran.
import { describe, it } from 'vitest';
import { bladedRotorExample, humboldtExample, jetEngineExample } from '../app/examples';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import { initCuts } from '../core/cuts';
import type { Project } from '../core/model';

const run = (globalThis as { process?: { env: Record<string, string> } }).process?.env.REPORT ? describe : describe.skip;
const AIR = { rho: 1.225, mu: 1.81e-5, wind: [0, 0, 0] as [number, number, number] };

type Timed = Record<string, number>;
/** Wrap an object's method so its total time lands in t[label]. */
const time = (o: Record<string, unknown>, name: string, t: Timed, label = name) => {
  const f = o[name] as (...a: unknown[]) => unknown;
  t[label] = 0;
  o[name] = function (this: unknown, ...a: unknown[]) { const s = performance.now(); try { return f.apply(this, a); } finally { t[label] += performance.now() - s; } };
};

const profile = (label: string, p: Project, simulated = 1, air = true) => {
  const scene = buildSimScene(p);
  const sim = new Simulation(scene, { gravity: 9.80665, ground: true, air: air ? AIR : null });
  for (const b of scene.bodies) sim.prepareAir(b.id);
  const t: Timed = {}, s = sim as unknown as Record<string, unknown>;
  const jolt = s.jolt as Record<string, unknown>;
  let steps = 0;
  const step = jolt.Step as (dt: number, n: number) => void;
  t.engine = 0;
  jolt.Step = (dt: number, n: number) => { steps++; const a = performance.now(); step.call(jolt, dt, n); t.engine += performance.now() - a; };
  time(s, 'onContact', t, 'friction callback');
  time(s, 'updateAir', t, 'air (solve)');
  time(s, 'applyAir', t, 'air (apply)');
  time(s, 'applyDrives', t, 'drives');
  time(s, 'finerSteps', t, 'spin check');
  const lt: Timed = {}; for (const f of sim.flows.values()) { const o = f as unknown as Record<string, unknown>; const k = 'air: layout'; const g = o.bin as (...a: unknown[]) => unknown; o.bin = (...a: unknown[]) => { const q = performance.now(); try { return g.apply(f, a); } finally { t[k] = (t[k] ?? 0) + performance.now() - q; } }; const h = o.solution as (...a: unknown[]) => unknown; o.solution = (...a: unknown[]) => { const q = performance.now(); try { return h.apply(f, a); } finally { t['air: solve lookup'] = (t['air: solve lookup'] ?? 0) + performance.now() - q; } }; void lt; }
  t['air: layout'] = 0; t['air: solve lookup'] = 0;
  const a = performance.now();
  for (let i = 0; i < simulated * 60; i++) sim.advance(1 / 60);
  const total = performance.now() - a;
  const cols = scene.bodies.reduce((n, b) => n + b.colliders.length, 0);
  console.log(`\n${label}: ${scene.bodies.length} bodies, ${cols} colliders, ${scene.devices.length} devices; ${(total / simulated / 1000).toFixed(2)} s computing per simulated s; ${(steps / simulated).toFixed(0)} engine steps per s`);
  for (const [k, v] of Object.entries(t)) console.log(`  ${k.padEnd(20)} ${(v / simulated).toFixed(0).padStart(6)} ms/s  ${((100 * v) / total).toFixed(0)} %`);
  for (const [id, f] of sim.flows) console.log(`  air ${id}: faces ${f.faces.count}, panels made in ${f.buildMs.toFixed(0)} ms, solves ${f.solves} (${f.solveMs.toFixed(0)} ms)${f.coupledOff ? ', coupled off: ' + f.coupledOff : ''}`);
  console.log('  colliders per body:', scene.bodies.map((b) => `${b.id}:${b.colliders.length}`).join(' '));
  sim.dispose();
};

run('play speed', () => {
  it('Humboldt folded, bench, jet engine', async () => {
    await initCuts(); await initPhysics();
    profile('Humboldt folded', humboldtExample({ wings: 'folded', cargo: false }), 2);
    profile('Humboldt folded, no air', humboldtExample({ wings: 'folded', cargo: false }), 0.5, false);
    profile('Humboldt out (locked, servos off), 2 beers', humboldtExample(), 1);
    profile('129-part bench (bladed rotor)', bladedRotorExample(), 1);
    profile('Jet engine', jetEngineExample(), 1);
  }, 600000);
});
