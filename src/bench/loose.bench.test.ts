import { it } from 'vitest';
import { bladedRotorExample } from '../app/examples';
import { useStore } from '../app/store';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import { initCuts } from '../core/cuts';
// the worst case an owner can build: 30 blades round a cone, nothing connected yet (REPORT=1)
const on = (globalThis as { process?: { env: Record<string, string> } }).process?.env.REPORT ? it : it.skip;
on('loose parts', async () => {
  await initCuts(); await initPhysics();
  useStore.getState().loadProject(bladedRotorExample({ joined: false }));
  const p = useStore.getState().project;
  for (const air of [null, { rho: 1.225, mu: 1.81e-5, wind: [8, 0, 0] as [number, number, number] }]) {
    const t = performance.now(), sc = buildSimScene(p), s = new Simulation(sc, { gravity: 9.80665, ground: true, air });
    const t1 = performance.now(); if (air) for (const b of sc.bodies) s.prepareAir(b.id);
    const t2 = performance.now();
    const row: string[] = [];
    for (let i = 0; i < 5; i++) { const a = performance.now(); s.advance(0.02); row.push((performance.now() - a).toFixed(0)); }
    console.log(air ? 'AIR' : 'NOAIR', 'bodies', sc.bodies.filter((b) => !b.anchored).length, 'scene', (t1 - t).toFixed(0), 'prepare', (t2 - t1).toFixed(0), 'ms per 20 ms simulated:', row.join(' '), 'solves', [...s.flows.values()].reduce((n, f) => n + f.solves, 0), 'solveMs', [...s.flows.values()].reduce((n, f) => n + f.solveMs, 0).toFixed(0));
  }
}, 300000);
