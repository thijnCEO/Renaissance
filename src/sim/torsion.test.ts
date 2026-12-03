// Torsion springs against known answers: rate from wire and coils vs a maker's catalogue, a weighted arm held where the spring's
// moment equals the weight's, the twisting period 2π√(I/k), a spring whose legs only rest letting go at free with ω = θ√(k/I).
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { TORSION_SPRINGS, torsionCoil } from '../components/specs';
import { springHingeExample } from '../app/examples';
import * as THREE from 'three';

beforeAll(async () => { await initPhysics(); });
const g = 9.80665;
const made: Simulation[] = [];
afterEach(() => { for (const s of made.splice(0)) s.dispose(); });
const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};
const T = TORSION_SPRINGS['century-to5080r'], mm = (m: number) => m * 1000;
/** an arm (60 × 6 × 3 mm, `kg`) along +X on a 608 bearing about Z at the origin, a TO-5080R between frame and arm */
const arm = (kg: number, o: { wind?: number; hooked?: boolean; droop?: number } = {}) => {
  const p = emptyProject();
  part(p, { id: 'frame', shape: { kind: 'box', width: 20, height: 20, depth: 10, fillet: 0 }, position: [0, 0, -10], anchored: true });
  const dr = ((o.droop ?? 0) * Math.PI) / 180;
  part(p, { id: 'arm', shape: { kind: 'box', width: 60, height: 6, depth: 3, fillet: 0 }, position: [30 * Math.cos(dr), -30 * Math.sin(dr), 0], rotation: [0, 0, -(o.droop ?? 0)], massOverride: kg });
  p.devices = [{ id: 'brg', kind: 'bearing', spec: '608-2rs', a: 'frame', b: 'arm', point: [0, 0, 10], axis: [0, 0, 1], set: 0, on: true }];
  p.torsions = [{ id: 't', catalogue: 'century-to5080r', wire: T.wire, d: mm(T.d), OD: mm(T.OD), coils: T.coils, a: 'frame', b: 'arm', point: [0, 0, 10], axis: [0, 0, 1], wind: o.wind ?? 0, hooked: o.hooked ?? true }];
  return p;
};
const run = (p: Project, seconds: number, gravity: number, each?: (s: Simulation) => void) => {
  const sim = new Simulation(buildSimScene(p), { gravity, ground: false });
  made.push(sim);
  for (let i = 0; i < seconds * 480; i++) { sim.advance(1 / 480); each?.(sim); }
  return sim;
};
/** the arm's turning inertia about the pin, kg·m² */
const Ipin = (sim: Simulation) => { const b = sim.scene.bodies.find((x) => x.id === sim.scene.bodyOfPart.get('arm'))!; return Math.max(...b.principal) + b.mass * 0.03 * 0.03; };   // a flat bar turns hardest about its thin side

describe('torsion springs', () => {
  it('rate from wire and coils, k = d⁴ E / (64 D N), matches the maker’s catalogue', () => {
    // TO-5080R within 1 %; TO-5031R is listed 8 % stiffer than the formula gives (the maker's rounding or a stiffer wire)
    expect(Math.abs(torsionCoil(T).k - T.rate) / T.rate).toBeLessThan(0.01);
    const S = TORSION_SPRINGS['century-to5031r'];
    expect(Math.abs(torsionCoil(S).k - S.rate) / S.rate).toBeLessThan(0.1);
  });

  it('holds a weighted arm where its moment equals the weight’s: k θ = m g r cos θ', () => {
    const k = torsionCoil(T).k, m = 0.5, r = 0.03;   // heavy enough that the bearing's own drag (0.6 mN·m) is < 0.5 % of it
    let th = 0.3; for (let i = 0; i < 50; i++) th = (m * g * r * Math.cos(th)) / k;
    // start it drooped by the answer and wound by as much: it should stay there (else it swings off and rings)
    const deg = (th * 180) / Math.PI, W: number[] = [];
    const sim = run(arm(m, { droop: deg, wind: deg }), 1, g, (s) => W.push(s.torsionReadings()[0].wound));
    const mean = Math.max(...W.map((w) => Math.abs(w - deg))) + deg;
    expect(Math.abs(mean - (th * 180) / Math.PI) / ((th * 180) / Math.PI)).toBeLessThan(0.02);
    expect(sim.torsionReadings()[0].overloaded).toBe(false);
  });

  it('wound 10° and let go (no gravity) it swings back and forth with the period 2π√(I/k)', () => {
    const k = torsionCoil(T).k, cross: number[] = [];
    let last = 1, I = 0;
    run(arm(0.05, { wind: 10 }), 0.6, 0, (s) => { if (!I) I = Ipin(s); const v = s.torsionReadings()[0].wound; if (last > 0 && v <= 0) cross.push(s.time); last = v; });
    const P = (cross[cross.length - 1] - cross[0]) / (cross.length - 1), P0 = 2 * Math.PI * Math.sqrt(I / k);
    expect(cross.length).toBeGreaterThanOrEqual(3);
    expect(Math.abs(P - P0) / P0).toBeLessThan(0.02);
  });

  it('legs only resting: it lets go at free and the arm spins on at ω = θ √(k/I)', () => {
    const k = torsionCoil(T).k, th = (30 * Math.PI) / 180;
    // its top speed, right as it lets go (after that the bearing's own drag slows so light an arm by ≈ 10 rad/s every second)
    let I = 0, w = 0;
    const sim = run(arm(0.05, { wind: 30, hooked: false }), 0.15, 0, (s) => { if (!I) I = Ipin(s); w = Math.max(w, Math.abs(s.bodyState(s.scene.bodyOfPart.get('arm')!).omega[2])); });
    expect(sim.torsionReadings()[0].moment).toBe(0);
    expect(Math.abs(w - th * Math.sqrt(k / I)) / (th * Math.sqrt(k / I))).toBeLessThan(0.03);
  });

  it('a stiff spring on a 1 g flap stays steady (worked out implicitly)', () => {
    const W: number[] = [];
    run(arm(0.001, { wind: 5 }), 1, 0, (s) => { if (s.time > 0.8) W.push(s.torsionReadings()[0].wound); });
    expect(Math.max(...W.map(Math.abs))).toBeLessThan(0.5);
  });

  it('the example: the spring on the pin hinge stands the leaning top leaf up (without it, it falls onto the post)', () => {
    const lean = (sim: Simulation) => { const up = new THREE.Vector3(0, 1, 0).transformDirection(sim.partMatrix('top')!); return (Math.atan2(-up.x, up.y) * 180) / Math.PI; };
    const sim = new Simulation(buildSimScene(springHingeExample()), { gravity: g, ground: true });
    made.push(sim);
    for (let i = 0; i < 3 * 120; i++) sim.advance(1 / 120);
    expect(Math.abs(lean(sim))).toBeLessThan(4);
  });
});
