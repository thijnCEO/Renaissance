import { it } from 'vitest';
import { bladedRotorExample } from '../app/examples'; import { useStore } from '../app/store'; import { buildSimScene } from '../sim/simScene'; import { Simulation, initPhysics } from '../sim/runtime'; import { initCuts } from '../core/cuts';
const on = (globalThis as { process?: { env: Record<string, string> } }).process?.env.REPORT ? it : it.skip;
on('three rotors, 3 s', async () => { await initCuts(); await initPhysics(); const st = () => useStore.getState();
  st().loadProject(bladedRotorExample()); st().pattern(Object.keys(st().project.nodes), 3, { kind: 'linear', step: [0, 0, 600] });
  const sc = buildSimScene(st().project), moving = sc.bodies.filter((b) => !b.anchored);
  for (const air of [null, { rho: 1.225, mu: 1.81e-5, wind: [8, 0, 0] as [number, number, number] }]) { const s = new Simulation(sc, { gravity: 9.8, ground: true, air }); if (air) for (const b of moving) s.prepareAir(b.id);
  const r = [], rpm = []; for (let i = 0; i < 6; i++) { const t = performance.now(); s.advance(0.25); s.advance(0.25); r.push((performance.now() - t).toFixed(0)); rpm.push(moving.map((b) => (s.bodyState(b.id).omega[0] * 9.55).toFixed(0)).join('/')); } const f = [...s.flows.values()][0]; console.log('THREE', air ? 'air' : 'vacuum', 'ms per 500 ms:', r.join(' '), 'rpm', rpm.join(' '), f ? `solves ${f.solves} in ${f.solveMs | 0} ms` : ''); }
}, 100000);
