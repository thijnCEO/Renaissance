// Lines against known answers: stretch = F·L/EA, a pendulum's period, snapping at the breaking load (and the snatch of a
// suddenly loaded line), free fall while slack, the capstan law over a fixed post, a 2:1 pulley block.
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { emptyProject, ROOT, type Part, type Project, type Line } from '../core/model';
import { LINES, ROTARY } from '../components/specs';
import { hang, DAMPING_RATIO } from './lines';
import * as THREE from 'three';
import { linesExample } from '../app/examples';
import { checkInterference } from '../viewport/interference';

beforeAll(async () => { await initPhysics(); });
const g = 9.80665;

const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'ss-304', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};
const ceiling = (p: Project, y = 1200) => part(p, { id: 'ceiling', shape: { kind: 'box', width: 600, height: 20, depth: 100, fillet: 0 }, position: [0, y + 10, 0], anchored: true });
const ball = (p: Project, id: string, at: [number, number, number], kg: number, r = 20) => part(p, { id, shape: { kind: 'sphere', radius: r }, position: at, massOverride: kg });
const line = (p: Project, l: Omit<Line, 'id'> & { id?: string }) => (p.lines ??= []).push({ id: l.id ?? `l${(p.lines?.length ?? 0) + 1}`, ...l });
// every engine world holds its own memory until disposed: free them after each test
const made: Simulation[] = [];
afterEach(() => { for (const s of made.splice(0)) s.dispose(); });
const run = (p: Project, seconds: number, each?: (s: Simulation) => void) => {
  const sim = new Simulation(buildSimScene(p), { gravity: g, ground: false });
  made.push(sim);
  for (let i = 0; i < seconds * 240; i++) { sim.advance(1 / 240); each?.(sim); }
  return sim;
};
const y = (s: Simulation, id: string) => s.bodyState(s.scene.bodyOfPart.get(id)!).pos[1];
const x = (s: Simulation, id: string) => s.bodyState(s.scene.bodyOfPart.get(id)!).pos[0];

/** a ball of `kg` hanging on `L` mm of line from the ceiling at y = 1200, line `slack` mm longer than the gap */
const hanging = (spec: string, kg: number, L = 1000, o: { slack?: number; r?: number; x0?: number } = {}) => {
  const p = emptyProject(); const r = o.r ?? 20;
  ceiling(p);
  const x0 = o.x0 ?? 0, dy = Math.sqrt(L * L - x0 * x0);
  ball(p, 'ball', [x0, 1200 - dy - r, 0], kg, r);
  line(p, { spec, a: { part: 'ceiling', point: [0, -10, 0] }, b: { part: 'ball', point: [-(x0 / L) * r, (dy / L) * r, 0] }, length: L + (o.slack ?? 0) });
  return p;
};

describe('lines (thread, cord, rope, wire)', () => {
  it('stretches by F·L/EA under a hanging load, and pulls exactly the weight (20 kg on 1 m of 2 mm Dyneema)', () => {
    const s = LINES['dyneema-2'], W = 20 * g;
    let late = [Infinity, -Infinity];
    const sim = run(hanging('dyneema-2', 20), 2.5, (q) => { if (q.time > 2) { const v = y(q, 'ball'); late = [Math.min(late[0], v), Math.max(late[1], v)]; } });
    const r = sim.lineReadings()[0];
    expect(r.tension).toBeCloseTo(W, -1);
    expect(Math.abs(r.tension - W) / W).toBeLessThan(0.01);
    expect(Math.abs(r.stretch - (W * 1) / s.EA * 1000) / ((W / s.EA) * 1000)).toBeLessThan(0.03);   // 1.43 mm
    expect((late[1] - late[0]) * 1000).toBeLessThan(0.05);   // calm: no shaking left
  });

  it('a 1 kg ball on 1 m swings with the pendulum’s period, 2π√(L/g)', () => {
    const p = hanging('dyneema-2', 1, 1000, { x0: 1000 * Math.sin((5 * Math.PI) / 180) });
    const cross: number[] = []; let last = 1;
    run(p, 6.5, (q) => { const v = x(q, 'ball'); if (last > 0 && v <= 0) cross.push(q.time); last = v; });
    const T = (cross[cross.length - 1] - cross[0]) / (cross.length - 1);
    const Lc = 1.02, rr = 0.02, T0 = 2 * Math.PI * Math.sqrt((Lc * Lc + 0.4 * rr * rr) / (g * Lc));
    expect(cross.length).toBeGreaterThanOrEqual(3);
    expect(Math.abs(T - T0) / T0).toBeLessThan(0.005);
  });

  it('while slack it doesn’t hold anything: the ball falls freely until the line is tight', () => {
    const sim = run(hanging('dyneema-2', 1, 1000, { slack: 100 }), 0.1);
    expect(sim.lineReadings()[0].tension).toBe(0);
    expect(Math.abs((1200 - 1000 - 20) / 1000 - 0.5 * g * 0.01 - y(sim, 'ball')) * 1000).toBeLessThan(0.5);
  });

  it('snaps at its breaking load: 1 mm steel wire (560 N) holds 55 kg hung gently, snaps with 60 kg', () => {
    const s = LINES['steel-7x7-1'];
    // gently = the line starts already stretched by the weight, so there is no jerk
    const gentle = (kg: number) => { const p = hanging('steel-7x7-1', kg); p.lines![0].length = 1000 / (1 + (kg * g) / s.EA); return run(p, 1).lineReadings()[0]; };
    const held = gentle(55), snapped = gentle(60);
    expect(held.broken).toBe(false);
    expect(Math.abs(held.tension - 55 * g) / (55 * g)).toBeLessThan(0.01);
    expect(snapped.broken).toBe(true);
    expect(snapped.brokeAt).toBeGreaterThan(s.breaking);
    expect(snapped.brokeAt).toBeLessThan(60 * g * 1.02);
  });

  it('a load let go on a line pulls up to twice its weight (the snatch): 30 kg snaps the 560 N wire, 27 kg doesn’t', () => {
    let peak = 0;
    const a = run(hanging('steel-7x7-1', 27), 0.5, (q) => { peak = Math.max(peak, q.lineReadings()[0].tension); });
    expect(a.lineReadings()[0].broken).toBe(false);
    // undamped it would be exactly 2 × the weight; the line's own damping takes off e^(−πζ)
    const top = 27 * g * (1 + Math.exp(-Math.PI * DAMPING_RATIO));
    expect(Math.abs(peak - top) / top).toBeLessThan(0.02);
    expect(run(hanging('steel-7x7-1', 30), 0.5).lineReadings()[0].broken).toBe(true);
  });

  /** a line over a fixed round post (half a turn), m1 on the left, m2 on the right */
  const overPost = (m1: number, m2: number) => {
    const p = emptyProject();
    part(p, { id: 'post', shape: { kind: 'cylinder', radius: 20, length: 60 }, position: [0, 1000, 0], rotation: [90, 0, 0], anchored: true });
    ball(p, 'left', [-21, 600, 0], m1); ball(p, 'right', [21, 600, 0], m2);
    // the post's axis is its own Y (turned to world Z); line centre at r = 20 + 1 mm
    line(p, { spec: 'dyneema-2', a: { part: 'left', point: [0, 20, 0] }, b: { part: 'right', point: [0, 20, 0] }, over: [{ part: 'post', point: [0, 0, 0], axis: [0, 1, 0], radius: 21, side: -1 }], length: 2 * 380 + Math.PI * 21 });
    return p;
  };
  it('over a fixed post it holds while one side pulls less than e^(μθ) times the other (capstan), and slides beyond', () => {
    const s = LINES['dyneema-2'], grip = Math.exp(s.mu.static * Math.PI);   // 1.46 for half a turn
    // 1.2: below even the sliding ratio (1.29), so the jerk of letting go can't start it sliding for good
    const held = run(overPost(1, 1.2), 1.5);
    const r = held.lineReadings()[0];
    expect(Math.abs(r.sections[0] / r.sections[1] - 1 / 1.2)).toBeLessThan(0.02);
    expect(Math.abs(y(held, 'right') - 0.6)).toBeLessThan(0.005);    // hasn't moved: friction holds it
    // sliding: a = g (m₂ − r m₁) / (m₂ + r m₁) with r = e^(μ_kinetic·θ); after 0.4 s it has run ½ a t² down
    const r1 = Math.exp(s.mu.kinetic * Math.PI), a = (g * (1.7 - r1)) / (1.7 + r1);
    const slid = run(overPost(1, 1.7), 0.4);
    expect(Math.abs(0.6 - y(slid, 'right') - 0.5 * a * 0.16) / (0.5 * a * 0.16)).toBeLessThan(0.05);
    const q = slid.lineReadings()[0];
    expect(q.sections[1] / q.sections[0]).toBeLessThan(grip);       // sliding: kinetic friction, below the grip ratio
    expect(q.sections[1] / q.sections[0]).toBeGreaterThan(1.1);
  });

  it('a 2:1 pulley block: a hanging wheel on a doubled line puts half its weight in each side', () => {
    const p = emptyProject();
    ceiling(p);
    // a 2 kg wheel (Ø40 mm, axis Z) hanging in a loop of line tied to the ceiling 42 mm either side of it
    part(p, { id: 'wheel', shape: { kind: 'cylinder', radius: 20, length: 10 }, position: [0, 700, 0], rotation: [90, 0, 0], massOverride: 2 });
    const gap = 1200 - 700;
    line(p, { spec: 'dyneema-2', a: { part: 'ceiling', point: [-21, -10, 0] }, b: { part: 'ceiling', point: [21, -10, 0] }, over: [{ part: 'wheel', point: [0, 0, 0], axis: [0, 1, 0], radius: 21, side: 1 }], length: 2 * gap + Math.PI * 21 });
    const sim = run(p, 1.5);
    const r = sim.lineReadings()[0];
    for (const T of r.sections) expect(Math.abs(T - g) / g).toBeLessThan(0.02);
    expect(Math.abs(x(sim, 'wheel')) * 1000).toBeLessThan(1);
  });

  /** a 40 mm aluminium pulley wheel on a 608 ball bearing, a line over it, m1 on the left and m2 on the right (Atwood) */
  const atwood = (m1: number, m2: number) => {
    const p = emptyProject();
    part(p, { id: 'frame', shape: { kind: 'box', width: 60, height: 60, depth: 10, fillet: 0 }, position: [0, 1000, -10], anchored: true });
    part(p, { id: 'wheel', shape: { kind: 'cylinder', radius: 20, length: 8 }, position: [0, 1000, 0.5 + 4 - 5 + 5], rotation: [90, 0, 0], materialId: 'al-6061-t6' });
    (p.devices ??= []).push({ id: 'brg', kind: 'bearing', spec: '608-2rs', a: 'frame', b: 'wheel', point: [0, 0, 10], axis: [0, 0, 1], set: 0, on: true });
    ball(p, 'left', [-21, 600, 4.5], m1); ball(p, 'right', [21, 600, 4.5], m2);
    line(p, { spec: 'dyneema-2', a: { part: 'left', point: [0, 20, 0] }, b: { part: 'right', point: [0, 20, 0] }, over: [{ part: 'wheel', point: [0, 0, 0], axis: [0, 1, 0], radius: 21, side: -1 }], length: 2 * 380 + Math.PI * 21 });
    return p;
  };
  it('over a pulley wheel on a ball bearing the line grips and turns the wheel (Atwood machine: a = g (m₂ − m₁)/(m₁ + m₂ + I/r²))', () => {
    const p = atwood(1, 1.5);
    const sim = run(p, 0.4);
    const wheel = sim.scene.bodies.find((b) => b.id === sim.scene.bodyOfPart.get('wheel'))!;
    const r = 0.021, Iaxis = Math.max(...wheel.principal);   // a flat disc turns hardest about its own axis
    const a = (g * 0.5) / (2.5 + Iaxis / (r * r));
    const drop = 0.6 - y(sim, 'right');
    expect(Math.abs(drop - 0.5 * a * 0.16) / (0.5 * a * 0.16)).toBeLessThan(0.03);
    // no slip: the wheel's rim has moved as far as the line (the bearing counts how far the wheel turned)
    const turned = (Math.abs(sim.driveReadings()[0].angle) * Math.PI) / 180;
    expect(Math.abs(turned * r - drop) / drop).toBeLessThan(0.02);
  });

  it('a stiff line on a very light part stays calm: a 5 g arm on a bearing holding a 2 kg weight', () => {
    const p = emptyProject();
    part(p, { id: 'frame', shape: { kind: 'box', width: 30, height: 30, depth: 10, fillet: 0 }, position: [0, 1000, -10], anchored: true });
    // hanging straight down from its pivot, the weight below it on 300 mm of line: at rest, nothing should move
    part(p, { id: 'arm', shape: { kind: 'box', width: 6, height: 60, depth: 3, fillet: 0 }, position: [0, 970, 0], massOverride: 0.005 });
    (p.devices ??= []).push({ id: 'brg', kind: 'bearing', spec: '608-2rs', a: 'frame', b: 'arm', point: [0, 0, 6.5], axis: [0, 0, 1], set: 0, on: true });
    ball(p, 'w', [0, 940 - 300 - 20, 0], 2);
    line(p, { spec: 'dyneema-2', a: { part: 'arm', point: [0, -30, 0] }, b: { part: 'w', point: [0, 20, 0] }, length: 300 });
    const ys: number[] = [];
    const sim = run(p, 2, (q) => { if (q.time > 1) ys.push(y(q, 'w')); });
    expect(sim.lineReadings()[0].broken).toBe(false);
    expect(Math.abs(x(sim, 'w')) * 1000).toBeLessThan(2);
    expect((Math.max(...ys) - Math.min(...ys)) * 1000).toBeLessThan(0.1);
    expect(Math.abs(sim.lineReadings()[0].tension - 2 * g) / (2 * g)).toBeLessThan(0.02);
  });

  it('the example plays as it should: the post holds 1.2 kg against 1 kg, the block shares 2 kg between its sides', () => {
    // nothing in it overlaps (the weights once did, shoved each other apart and crossed their lines)
    expect(checkInterference(linesExample())).toEqual([]);
    const sim = run(linesExample(), 1.5);
    expect(Math.abs(x(sim, 'w1') - 0.068) * 1000).toBeLessThan(1);
    expect(Math.abs(x(sim, 'w2') - 0.132) * 1000).toBeLessThan(1);
    const r = Object.fromEntries(sim.lineReadings().map((l) => [l.id, l]));
    expect(r['over-post'].broken).toBe(false);
    expect(Math.abs(r['over-post'].sections[1] - 1.2 * g) / (1.2 * g)).toBeLessThan(0.03);
    for (const T of r.block.sections) expect(Math.abs(T - g) / g).toBeLessThan(0.03);
    expect(r.pendulum.tension).toBeGreaterThan(9);
  });

  /** a 20 mm drum on a Pololu 47:1 gearmotor (axis Z), a weight hanging from it on Dyneema wound on the drum */
  const winch = (kg: number) => {
    const p = emptyProject();
    part(p, { id: 'frame', shape: { kind: 'box', width: 40, height: 40, depth: 10, fillet: 0 }, position: [0, 1000, -12], anchored: true });
    // 200 g (a drum with flanges, or a flywheel on it). Why not a bare 8.5 g drum: our motors carry no rotor inertia yet (a real
    // 47:1 gearmotor's rotor, sped up 47×, feels far heavier than the drum), and on so light a drum the torque line, looked up
    // once per step, leaves it at 108 rpm instead of 188 (session 10, HANDOFF §0). With 200 g it is exact.
    part(p, { id: 'drum', shape: { kind: 'cylinder', radius: 10, length: 10 }, position: [0, 1000, 0], rotation: [90, 0, 0], materialId: 'al-6061-t6', massOverride: 0.2 });
    (p.devices ??= []).push({ id: 'motor', kind: 'motor', spec: 'pololu-25d-47', a: 'frame', b: 'drum', point: [0, 0, 12], axis: [0, 0, 1], set: 1, on: true });
    ball(p, 'w', [11, 1000 - 300 - 20, 0], kg);
    line(p, { spec: 'dyneema-2', a: { part: 'w', point: [0, 20, 0] }, b: { part: 'drum', point: [0, 0, 0] }, drum: { part: 'drum', point: [0, 0, 0], axis: [0, 1, 0], radius: 11, side: 1 }, length: 300 });
    return p;
  };
  it('a gearmotor winds the line on a drum and lifts the weight at the speed its torque line allows: v = r ω_free (1 − m g r / T_stall)', () => {
    const s = ROTARY['pololu-25d-47'], r = 0.011, m = 2;
    const v = r * s.free * (1 - (m * g * r) / s.stall);
    const y0 = 1000 - 300 - 20;
    const sim = run(winch(m), 1);
    const rise = (y(sim, 'w') - y0 / 1000);
    expect(Math.abs(sim.lineReadings()[0].wound / 1000 - rise)).toBeLessThan(0.002);
    // it takes a few hundredths of a second to get up to speed: the steady speed over the last half second
    const a = y(sim, 'w'); for (let i = 0; i < 120; i++) sim.advance(1 / 240);
    const v2 = (y(sim, 'w') - a) / 0.5;
    expect(Math.abs(v2 - v) / v).toBeLessThan(0.05);
  });
  it('too heavy for the motor (stalls below m g r): the weight doesn’t go up', () => {
    const sim = run(winch(15), 1);
    expect(y(sim, 'w')).toBeLessThan((1000 - 300 - 20) / 1000 + 0.001);
  });

  /** pull-pull: an MG996R's horn (arms 20 mm up and down) and a flap's horn 200 mm away (same arms) on a 608 bearing, joined
   *  by two Dyneema lines, a little tight; the flap sticks out 60 mm with `kg` at its middle (gravity pulls it round) */
  const pullPull = (kg: number, set: number) => {
    const p = emptyProject();
    part(p, { id: 'case', shape: { kind: 'box', width: 30, height: 30, depth: 10, fillet: 0 }, position: [0, 500, -12], anchored: true });
    part(p, { id: 'horn', shape: { kind: 'box', width: 4, height: 44, depth: 3, fillet: 0 }, position: [0, 500, 0], massOverride: 0.003 });
    part(p, { id: 'frame', shape: { kind: 'box', width: 30, height: 30, depth: 10, fillet: 0 }, position: [200, 500, -12], anchored: true });
    part(p, { id: 'fhorn', shape: { kind: 'box', width: 4, height: 44, depth: 3, fillet: 0 }, position: [200, 500, 0], massOverride: 0.003 });
    part(p, { id: 'flap', shape: { kind: 'box', width: 60, height: 4, depth: 3, fillet: 0 }, position: [232, 500, 0], massOverride: kg });
    (p.joints ??= []).push({ id: 'f', a: 'fhorn', b: 'flap', kind: 'fused', point: [2, 0, 0] });
    (p.devices ??= []).push({ id: 'servo', kind: 'servo', spec: 'mg996r', a: 'case', b: 'horn', point: [0, 0, 12], axis: [0, 0, 1], set, on: true },
      { id: 'brg', kind: 'bearing', spec: '608-2rs', a: 'frame', b: 'fhorn', point: [0, 0, 12], axis: [0, 0, 1], set: 0, on: true });
    for (const yy of [20, -20]) line(p, { spec: 'dyneema-2', a: { part: 'horn', point: [2, yy, 0] }, b: { part: 'fhorn', point: [-2, yy, 0] }, length: 195.8 });
    return p;
  };
  it('pull-pull lines: the flap follows the servo’s horn turn for turn and holds against a load (control lines, measured for loop steps)', () => {
    const turn = (sim: Simulation, id: string) => { const q = sim.partMatrix(id)!, up = new THREE.Vector3(0, 1, 0).transformDirection(q); return (Math.atan2(-up.x, up.y) * 180) / Math.PI; };
    const sim = run(pullPull(0.1, 20), 1.5);
    const h = turn(sim, 'horn'), f = turn(sim, 'fhorn');
    // the lines hold the flap to the horn within 0.5° (measured 0.15°: the loop of servo, lines, flap and bearing is stiff at the
    // normal step, no loop substeps needed). The servo itself sags 2.8° short of 20° here: a 3 g horn between the motor and a
    // stiff line is more than the engine's solver pushes through in its passes; real servos have a heavy geared rotor behind
    // the horn (not modelled yet: HANDOFF §0).
    expect(Math.abs(h - 20)).toBeLessThan(3.5);
    expect(Math.abs(f - h)).toBeLessThan(0.5);
    expect(sim.lineReadings().every((r) => !r.broken && !r.slack)).toBe(true);
  });

  it('a slack line is drawn as a hanging chain of its real length (catenary)', () => {
    const a = new THREE.Vector3(0, 0, 0), b = new THREE.Vector3(1, 0.2, 0), L = 1.4;
    const pts = hang(a, b, L, 400);
    let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
    expect(Math.abs(len - L)).toBeLessThan(1e-3);
    expect(pts[0].distanceTo(a)).toBeLessThan(1e-6);
    expect(pts[pts.length - 1].distanceTo(b)).toBeLessThan(1e-6);
  });
});
