// Where the time goes on a model the size the owner builds (session 7, #87). Not a pass/fail test:
// REPORT=1 npx vitest run src/bench --reporter=verbose
import { describe, it } from 'vitest';
import { bladedRotorExample } from '../app/examples';
import { useStore, materialLookup } from '../app/store';
import { buildKernel } from '../kernel/world';
import { computeAllParts } from '../core/massProperties';
import { checkInterference, worldMatrix } from '../viewport/interference';
import { suggestConnections } from '../viewport/contacts';
import { partGeometry } from '../viewport/geometry';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import { initCuts } from '../core/cuts';
import { nodeBounds } from '../viewport/explode';
import type { Part, Project } from '../core/model';

const run = (globalThis as { process?: { env: Record<string, string> } }).process?.env.REPORT ? describe : describe.skip;
const ms = (label: string, f: () => unknown, n = 10) => {
  f();
  const t = performance.now(); for (let i = 0; i < n; i++) f();
  console.log(`${label.padEnd(58)} ${((performance.now() - t) / n).toFixed(2)} ms`);
};

run('speed', () => {
  it('editing', async () => {
    await initCuts();
    const p = bladedRotorExample();
    console.log('parts', Object.keys(p.nodes).length, 'joints', p.joints!.length);
    const fresh = () => structuredClone(p);
    ms('structuredClone(project)', fresh);
    ms('computeAllParts', () => computeAllParts(p, materialLookup(p)));
    ms('buildKernel (no reads)', () => buildKernel(p));
    ms('kernel + attached for every part', () => { const k = buildKernel(p); for (const id in p.nodes) k.tryGet(id, 'attached'); });
    ms('partGeometry lookup, all parts', () => { for (const n of Object.values(p.nodes)) if (n.type === 'part') partGeometry(p, n as Part); });
    ms('worldMatrix, all parts', () => { for (const id in p.nodes) worldMatrix(p, id); });
    ms('nodeBounds, all parts', () => { const c = new Map(); for (const id in p.nodes) nodeBounds(p, id, c); });
    ms('suggestConnections(blade0)', () => suggestConnections(p, 'blade0'), 3);
    ms('suggestConnections(cone)', () => suggestConnections(p, 'cone'), 3);
    ms('checkInterference', () => checkInterference(p), 3);
    const st = useStore.getState(); st.loadProject(p);
    ms('store.live (move one blade)', () => useStore.getState().live((q: Project) => { q.nodes.blade0.position[0] += 0.1; }));
    ms('store.updateNode (move one blade)', () => useStore.getState().updateNode('blade0', { position: [1, 2, 3] }));
    let x = 0;
    ms('moving the cone: cut recomputed + mass', () => { const q = fresh(); q.nodes.bore.position[0] += (x += 0.01); computeAllParts(q, materialLookup(q)); });
  }, 120000);

  it('play', async () => {
    await initCuts(); await initPhysics();
    const p = bladedRotorExample();
    const t0 = performance.now();
    const scene = buildSimScene(p);
    console.log('buildSimScene', (performance.now() - t0).toFixed(0), 'ms; bodies', scene.bodies.map((b) => `${b.id}:${b.colliders.length}`).join(' '));
    for (const air of [null, { rho: 1.225, mu: 1.81e-5, wind: [8, 0, 0] as [number, number, number] }]) {
      const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true, air });
      const worst: number[] = []; const t = performance.now();
      for (let i = 0; i < 120; i++) { const a = performance.now(); sim.advance(1 / 60); worst.push(performance.now() - a); }
      const total = performance.now() - t; const sorted = [...worst].sort((a, b) => b - a);
      console.log(air ? 'with air' : 'no air', `2 s simulated in ${total.toFixed(0)} ms; first frame ${worst[0].toFixed(0)}, worst ${sorted.slice(0, 4).map((v) => v.toFixed(0)).join('/')}, median ${sorted[60].toFixed(1)} ms`,
        [...sim.flows].map(([id, f]) => `${id} faces ${(f as unknown as { faces?: { count: number } }).faces?.count} solves ${f.solves}`).join(' '));
      sim.dispose();
    }
  }, 300000);
});
