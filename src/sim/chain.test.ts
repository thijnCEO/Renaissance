// Loose lines (owner #136) as chains with their own weight, against known answers.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { emptyProject, ROOT, type Part, type Project, type Line } from '../core/model';
import { LINES } from '../components/specs';
import * as THREE from 'three';
import { hang } from './lines';
const await_hang = { hang };

beforeAll(async () => { await initPhysics(); });
const g = 9.80665;
const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'ss-304', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};
const ceiling = (p: Project, y = 1200) => part(p, { id: 'ceiling', shape: { kind: 'box', width: 600, height: 20, depth: 100, fillet: 0 }, position: [0, y + 10, 0], anchored: true });
const line = (p: Project, l: Omit<Line, 'id'>) => (p.lines ??= []).push({ id: `l${(p.lines?.length ?? 0) + 1}`, name: 'Line', ...l });
const made: Simulation[] = [];
afterEach(() => { for (const s of made.splice(0)) s.dispose(); });
const sim = (p: Project, o: { chain?: boolean; ground?: boolean } = {}) => {
  const sc = buildSimScene(p); if (o.chain) for (const l of sc.lines ?? []) l.chain = true;
  const s = new Simulation(sc, { gravity: g, ground: o.ground ?? false }); made.push(s); return s;
};
const run = (s: Simulation, seconds: number, each?: (s: Simulation) => void) => { for (let i = 0; i < seconds * 240; i++) { s.advance(1 / 240); each?.(s); } return s; };
const y = (s: Simulation, id: string) => s.bodyState(s.scene.bodyOfPart.get(id)!).pos[1];

describe('loose lines: chains with their own weight', () => {
  it('20 kg on 1 m of 2 mm Dyneema run as a chain: carries exactly the weight, stretches F·L/EA, stays calm', () => {
    const p = emptyProject(); ceiling(p);
    part(p, { id: 'ball', shape: { kind: 'sphere', radius: 20 }, position: [0, 1200 - 1000 - 20, 0], massOverride: 20 });
    line(p, { spec: 'dyneema-2', a: { part: 'ceiling', point: [0, -10, 0] }, b: { part: 'ball', point: [0, 20, 0] }, length: 1000 });
    const s = sim(p, { chain: true }), W = 20 * g + LINES['dyneema-2'].kgPerM * g;
    let mid = [Infinity, -Infinity], late = [Infinity, -Infinity]; const t0 = performance.now();
    run(s, 5, (q) => { const v = y(q, 'ball'); if (q.time > 2 && q.time < 2.5) mid = [Math.min(mid[0], v), Math.max(mid[1], v)]; if (q.time > 4.5) late = [Math.min(late[0], v), Math.max(late[1], v)]; });
    console.log('ring', (mid[1] - mid[0]) * 1000, (late[1] - late[0]) * 1000);
    const r = s.lineReadings()[0];
    expect(Math.abs(r.stretch - 1.43) / 1.43).toBeLessThan(0.05);
    console.log('20kg chain', { T: r.tension, W, stretch: r.stretch, want: (20 * g / LINES['dyneema-2'].EA) * 1000, shakeMm: (late[1] - late[0]) * 1000, ms: performance.now() - t0, broken: r.broken });
    expect(Math.abs(r.tension - W) / W).toBeLessThan(0.01);
    expect((late[1] - late[0]) * 1000).toBeLessThan(0.02);   // its ringing dies away: nothing keeps it shaking
  });

  const beads = (s: Simulation) => s.lineReadings()[0].path.map((v) => v.slice() as [number, number, number]);

  it('hung from one point, a loose line hangs straight down, its full length', () => {
    const p = emptyProject(); ceiling(p);
    // laid out in a short zigzag under its tie: it falls open to its full length, straight down
    line(p, { spec: 'paracord-550', a: { part: 'ceiling', point: [0, -10, 0] }, b: { part: '', point: [0, 900, 0], free: true }, length: 500, lay: [[20, 1100, 0], [-20, 1000, 0]] });
    // it keeps swinging gently about straight down (no air here): averaged over the last 2 s it is straight under the tie
    const s = sim(p); let sx = 0, far = 0, k = 0, sT = 0;
    run(s, 8, (x) => { if (x.time > 4) { const q = beads(x), e = q[q.length - 1]; sx += e[0]; far = Math.max(far, Math.hypot(e[0], e[1] - 1200, e[2])); sT += x.lineReadings()[0].tension; k++; } });
    console.log('hang', sx / k, far, sT / k, LINES['paracord-550'].kgPerM * 0.5 * g);
    expect(Math.abs(sx / k)).toBeLessThan(8);
    expect(Math.abs(far - 500)).toBeLessThan(3);   // opened out to its full length, straight
    // pull at the top = the line's own weight (5.5 g → 0.054 N)
    expect(Math.abs(sT / k - LINES['paracord-550'].kgPerM * 0.5 * g) / (LINES['paracord-550'].kgPerM * 0.5 * g)).toBeLessThan(0.1);
  });

  it('tied at both ends with slack it hangs in the catenary, and laid there it stays', () => {
    const p = emptyProject(); ceiling(p);
    const L = 1200, span = 1000, A = new THREE.Vector3(-span / 2, 1200, 0), Z = new THREE.Vector3(span / 2, 1200, 0);
    const c = hang(A, Z, L, 64), want = Math.min(...c.map((v) => v.y));   // sag 293 mm
    line(p, { spec: 'paracord-550', a: { part: 'ceiling', point: [-span / 2, -10, 0] }, b: { part: 'ceiling', point: [span / 2, -10, 0] }, length: L, lay: c.slice(1, -1).map((v) => v.toArray() as [number, number, number]) });
    const s = sim(p, { chain: true }); let lo = Infinity, hi = -Infinity;
    run(s, 3, (x) => { if (x.time > 1) { const m = Math.min(...beads(x).map((v) => v[1])); lo = Math.min(lo, m); hi = Math.max(hi, m); } });
    console.log('catenary', lo, hi, want);
    expect(Math.abs(lo - want)).toBeLessThan(3);
    expect(hi - lo).toBeLessThan(2);
    // dropped from straight between its ties it falls, swings and settles about the same curve (averaged, 10–14 s)
    const p2 = emptyProject(); ceiling(p2);
    line(p2, { spec: 'paracord-550', a: { part: 'ceiling', point: [-span / 2, -10, 0] }, b: { part: 'ceiling', point: [span / 2, -10, 0] }, length: L });
    const s2 = sim(p2, { chain: true }); let sum = 0, k = 0;
    run(s2, 14, (x) => { if (x.time > 10) { sum += Math.min(...beads(x).map((v) => v[1])); k++; } });
    console.log('dropped catenary', sum / k);
    expect(Math.abs(sum / k - want)).toBeLessThan(20);
  });

  it('dropped across a peg, it drapes evenly: both halves hang the same', () => {
    const p = emptyProject();
    part(p, { id: 'peg', shape: { kind: 'cylinder', radius: 5, length: 100 }, rotation: [90, 0, 0], position: [0, 1000, 0], anchored: true });
    line(p, { spec: 'paracord-550', a: { part: '', point: [-300, 1010, 0], free: true }, b: { part: '', point: [300, 1010, 0], free: true }, length: 600 });
    // its ends swing down, meet under the peg (a rope can't pass through itself) and settle hanging side by side
    const s = run(sim(p), 4), q = beads(s), a = q[0], b = q[q.length - 1], top = Math.max(...q.map((v) => v[1]));
    console.log('drape', a, b, top);
    expect(Math.abs(top - (1000 + 5 + 2))).toBeLessThan(1);   // still on the peg: its middle rests on top (r 5 + its own 2)
    expect(Math.abs(a[1] - b[1])).toBeLessThan(15);
    expect(Math.max(a[1], b[1])).toBeLessThan(1000 - 250);
  });

  it('a hanging loose line swings with a uniform rope’s period, 2π√(2L/3g)', () => {
    const p = emptyProject(); ceiling(p);
    const L = 600, th = (8 * Math.PI) / 180;
    line(p, { spec: 'steel-7x7-1', a: { part: 'ceiling', point: [0, -10, 0] }, b: { part: '', point: [L * Math.sin(th), 1200 - L * Math.cos(th), 0], free: true }, length: L });
    const s = sim(p); const cross: number[] = []; let last = 1;
    run(s, 4, (q) => { const e = beads(q); const v = e[e.length - 1][0]; if (last > 0 && v <= 0) cross.push(q.time); last = v; });
    const T = (cross[cross.length - 1] - cross[0]) / (cross.length - 1), want = 2 * Math.PI * Math.sqrt((2 * L) / 1000 / 3 / g);
    console.log('period', T, want, cross.length);
    expect(Math.abs(T - want) / want).toBeLessThan(0.05);
  });

  it('dropped on the floor it lies still', () => {
    const p = emptyProject();
    const lay: [number, number, number][] = []; for (let i = 0; i <= 40; i++) { const a = (i / 40) * 4 * Math.PI, r = 40 + 6 * (a / (2 * Math.PI)); lay.push([r * Math.cos(a), 20, r * Math.sin(a)]); }
    part(p, { id: 'floor', shape: { kind: 'box', width: 600, height: 10, depth: 600, fillet: 0 }, position: [0, -5, 0], anchored: true });
    let L = 0; for (let i = 1; i < lay.length; i++) L += Math.hypot(lay[i][0] - lay[i - 1][0], lay[i][1] - lay[i - 1][1], lay[i][2] - lay[i - 1][2]);
    line(p, { spec: 'paracord-550', a: { part: '', point: lay[0], free: true }, b: { part: '', point: lay[lay.length - 1], free: true }, length: L, lay: lay.slice(1, -1) });
    const s = run(sim(p, { ground: true }), 2); const before = beads(s); run(s, 1); const after = beads(s);
    const moved = Math.max(...after.map((v, i) => Math.hypot(v[0] - before[i][0], v[1] - before[i][1], v[2] - before[i][2])));
    console.log('floor', moved, Math.min(...after.map((v) => v[1])), Math.max(...after.map((v) => v[1])));
    expect(moved).toBeLessThan(0.5);
    expect(Math.max(...after.map((v) => v[1]))).toBeLessThan(5);
  });
});
