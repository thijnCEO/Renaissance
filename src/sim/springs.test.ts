// Coil springs against known answers: the rate formula against a maker's catalogue, how far a weight squashes it (F / k),
// how fast it bounces (2π√(m/k)), stopping dead at solid length, and how high it throws a weight (½ k x² = m g h).
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { SPRINGS, coil } from '../components/specs';
import { springsExample } from '../app/examples';

beforeAll(async () => { await initPhysics(); });
const g = 9.80665;
const made: Simulation[] = [];
afterEach(() => { for (const s of made.splice(0)) s.dispose(); });
const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'ss-304', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};
const C = SPRINGS['century-71491'], mm = (m: number) => m * 1000;
/** a weight (a 30 mm cube of `kg`) resting on the 71491CS standing on an anchored base; `at` = spring length to start at (mm) */
const onSpring = (kg: number, at = mm(C.free)) => {
  const p = emptyProject();
  part(p, { id: 'base', shape: { kind: 'box', width: 60, height: 10, depth: 60, fillet: 0 }, position: [0, -5, 0], anchored: true });
  part(p, { id: 'w', shape: { kind: 'box', width: 30, height: 30, depth: 30, fillet: 0 }, position: [0, at + 15, 0], massOverride: kg });
  p.springs = [{ id: 's', catalogue: 'century-71491', wire: C.wire, d: mm(C.d), OD: mm(C.OD), total: C.total, free: mm(C.free), ends: C.ends, a: { part: 'base', point: [0, 5, 0] }, b: { part: 'w', point: [0, -15, 0] } }];
  return p;
};
const run = (p: Project, seconds: number, each?: (s: Simulation) => void) => {
  const sim = new Simulation(buildSimScene(p), { gravity: g, ground: false });
  made.push(sim);
  for (let i = 0; i < seconds * 480; i++) { sim.advance(1 / 480); each?.(sim); }
  return sim;
};
const y = (s: Simulation) => s.bodyState(s.scene.bodyOfPart.get('w')!).pos[1];

describe('coil springs', () => {
  it('rate from wire and coils, k = G d⁴ / (8 D³ n), matches the maker’s catalogue', () => {
    for (const s of Object.values(SPRINGS)) expect(Math.abs(coil(s).k - s.rate) / s.rate).toBeLessThan(0.05);
    // 71491CS: catalogue solid length 0.19 in
    expect(Math.abs(coil(C).solid - 0.19 * 0.0254) / (0.19 * 0.0254)).toBeLessThan(0.02);
  });

  it('a weight squashes it by F / k and it pushes back exactly the weight', () => {
    // let go at its free length it rings (steel springs do, for seconds): averaged over whole bounces (period 0.1 s)
    const k = coil(C).k, F: number[] = [], L: number[] = [], avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    run(onSpring(1), 1.5, (q) => { if (q.time > 1.2) { const r = q.springReadings()[0]; F.push(r.force); L.push(r.length); } });
    const r = { length: avg(L), force: avg(F) };
    expect(Math.abs(mm(C.free) - r.length - mm(g / k)) / mm(g / k)).toBeLessThan(0.02);   // 2.55 mm
    expect(Math.abs(r.force - g) / g).toBeLessThan(0.01);
  });

  it('a weight on it bounces with the period 2π√(m/k)', () => {
    const k = coil(C).k, cross: number[] = [], rest = mm(C.free) - mm(g / k) + 15;
    let last = 1;
    run(onSpring(1), 0.6, (s) => { const v = mm(y(s)) - rest; if (last > 0 && v <= 0) cross.push(s.time); last = v; });
    const T = (cross[cross.length - 1] - cross[0]) / (cross.length - 1), T0 = 2 * Math.PI * Math.sqrt(1 / k);
    expect(cross.length).toBeGreaterThanOrEqual(4);
    expect(Math.abs(T - T0) / T0).toBeLessThan(0.02);
  });

  it('too heavy a weight squashes it solid: it stops dead at its solid length (and says it is overloaded)', () => {
    const sim = run(onSpring(8), 1);
    const r = sim.springReadings()[0];
    expect(r.solid).toBe(true);
    expect(Math.abs(r.length - mm(coil(C).solid))).toBeLessThan(0.1);
    expect(r.overloaded).toBe(true);
  });

  it('pushes, never pulls: squashed 8 mm and let go, it throws a 50 g weight up ½ k x² / m g', () => {
    const k = coil(C).k, x = 0.008, m = 0.05;
    let top = -Infinity;
    run(onSpring(m, mm(C.free) - mm(x)), 0.5, (s) => { top = Math.max(top, y(s)); });
    const h = (0.5 * k * x * x) / (m * g);   // how far above where it sat (gravity takes its toll from the start)
    const start = (mm(C.free) - mm(x) + 15) / 1000;
    expect(Math.abs(top - start - h) / h).toBeLessThan(0.04);
  });

  it('a stiff spring under a very light part stays steady (the engine’s soft limit takes over): 5 g on the 71491CS', () => {
    const k = coil(C).k, L: number[] = [];
    const sim = run(onSpring(0.005), 1, (q) => { if (q.time > 0.8) L.push(q.springReadings()[0].length); });
    expect(sim.springReadings()[0].solid).toBe(false);
    expect(Math.abs(mm(C.free) - L[L.length - 1] - mm((0.005 * g) / k))).toBeLessThan(0.01);
    expect(Math.max(...L) - Math.min(...L)).toBeLessThan(0.01);
  });

  it('the example: the block settles squashed by its weight / k, the puck is thrown about ½ k x² / m g high', () => {
    const b = SPRINGS['century-1503'], kb = coil(b).k;
    let top = 0;
    const sim = run(springsExample(), 1.2, (q) => { top = Math.max(top, q.bodyState(q.scene.bodyOfPart.get('puck')!).pos[1]); });
    const h = (0.5 * kb * 0.006 * 0.006) / (0.02 * g), start = (20 + mm(b.free) - 6 + 4) / 1000;
    expect(Math.abs(top - start - h) / h).toBeLessThan(0.05);
    expect(sim.springReadings()[0].solid).toBe(false);
  });
});
