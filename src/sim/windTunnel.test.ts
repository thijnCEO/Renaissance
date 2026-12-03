// Wind tunnel, first half (owner #139, #156): the model held at one point, wind blowing past, readouts checked against
// answers known from outside this code: textbook drag coefficients, the standard atmosphere, a weathervane turning into the
// wind, and the stand's own push (what a real tunnel balance measures) against the readouts.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project, type Joint } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { atmosphere } from '../core/atmosphere';
import { attitudeOf, type TunnelSetup } from './windTunnel';

beforeAll(async () => { await initPhysics(); });

const G = 9.80665;
const LOCKED: TunnelSetup['free'] = { roll: false, pitch: false, yaw: false };

function part(p: Project, id: string, shape: Part['shape'], position: [number, number, number], materialId = 'al-6061-t6', rotation: [number, number, number] = [0, 0, 0]) {
  p.nodes[id] = { id, name: id, type: 'part', parentId: null, position, rotation, visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId, massOverride: null, shape } as Part;
  p.children[ROOT].push(id);
}
function one(shape: Part['shape']): Project { const p = emptyProject(); part(p, 'x', shape, [0, 1000, 0]); return p; }

function tunnel(p: Project, speed: number, free = LOCKED, altitude = 0) {
  const a = atmosphere(altitude);
  const sim = new Simulation(buildSimScene(p), { gravity: G, ground: false, air: { rho: a.density, mu: a.dynamicViscosity, wind: [0, 0, 0] } });
  expect(sim.holdInTunnel({ speed, free })).toBe(true);
  return { sim, rho: a.density };
}

const BALL_R = 0.05, BALL_A = Math.PI * BALL_R ** 2;
const ball = () => one({ kind: 'sphere', radius: BALL_R * 1000 });
// a 200 × 200 mm square plate, 2 mm thick, face-on to the wind (its thin side along X)
const PLATE_A = 0.2 * 0.2;
const plate = () => one({ kind: 'box', width: 2, height: 200, depth: 200, fillet: 0 });

describe('wind tunnel: held at one point', () => {
  it('holds the model where it was built and keeps a locked attitude', () => {
    const { sim } = tunnel(ball(), 20);
    const id = [...sim.bodies.keys()][0], p0 = sim.bodyState(id).pos;
    sim.advance(1);
    const p1 = sim.bodyState(id).pos, r = sim.tunnelReading()!;
    // gravity and 1 N of drag pull on it for a second: it stays within 0.1 mm and turns less than 0.01°
    expect(Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) * 1000).toBeLessThan(0.1);
    expect(Math.max(Math.abs(r.attitude.roll), Math.abs(r.attitude.pitch), Math.abs(r.attitude.yaw))).toBeLessThan(0.01);
    sim.dispose();
  });

  it('a ball: drag = ½ρv²·C_d·A with C_d ≈ 0.47 (textbook, smooth sphere at Re ≈ 10⁵); no lift, no moments', () => {
    const { sim } = tunnel(ball(), 20);
    sim.advance(0.25);
    const r = sim.tunnelReading()!;
    expect(r.q).toBeCloseTo(0.5 * 1.225 * 400, 3);           // ISA sea level: ρ = 1.225 kg/m³
    const cd = r.drag / (r.q * BALL_A);
    // measured: 0.508, 8 % above the textbook 0.47 (the air model's per-face push; see air.test.ts #59)
    expect(cd).toBeGreaterThan(0.47 * 0.95); expect(cd).toBeLessThan(0.47 * 1.12);
    expect(Math.abs(r.lift)).toBeLessThan(1e-3 * r.drag);
    expect(Math.abs(r.side)).toBeLessThan(1e-3 * r.drag);
    for (const m of [r.roll, r.pitch, r.yaw]) expect(Math.abs(m)).toBeLessThan(1e-6);
    sim.dispose();
  });

  it('a square plate face-on: C_d ≈ 1.17 in the textbook (Hoerner); this air model gives 1.00', () => {
    const { sim } = tunnel(plate(), 20);
    sim.advance(0.25);
    const r = sim.tunnelReading()!, cd = r.drag / (r.q * PLATE_A);
    // measured 1.000: 15 % under the wind-tunnel value. The face model knows the push on the front face (stagnation, C_p = 1)
    // but not the suction behind a plate (C_p ≈ −0.2 to −0.4): that needs the flow to separate, plan step 5 (#59).
    expect(cd).toBeGreaterThan(0.98); expect(cd).toBeLessThan(1.05);
    sim.dispose();
  });

  it('altitude thins the air as the standard atmosphere says: drag at 5 km ÷ sea level = ρ(5 km) ÷ ρ(0) = 0.601', () => {
    const at = (h: number) => { const { sim, rho } = tunnel(ball(), 20, LOCKED, h); sim.advance(0.25); const r = sim.tunnelReading()!; sim.dispose(); return { drag: r.drag, rho, q: r.q }; };
    const s = at(0), h5 = at(5000), h11 = at(11000);
    // US Standard Atmosphere 1976, by geometric height (what the World tab's altitude is): 1.2250, 0.73643 at 5 km,
    // 0.36480 at 11 km (the often-quoted 0.3639 is for 11 km geopotential, 19 m higher)
    expect(s.rho).toBeCloseTo(1.225, 4); expect(h5.rho).toBeCloseTo(0.73643, 4); expect(h11.rho).toBeCloseTo(0.3648, 4);
    // the skin friction changes a little with the thinner, colder air (Reynolds number), so within 1 %
    expect(Math.abs(h5.drag / s.drag / (0.73643 / 1.225) - 1)).toBeLessThan(0.01);
    // at 11 km the Reynolds number is 2.5× lower, so skin friction is a larger share: C_d a touch higher (measured +1.05 %),
    // never lower (thinner air can't make a laminar skin rub less per unit of ½ρv²)
    const ratio = h11.drag / s.drag / (0.3648 / 1.225);
    expect(ratio).toBeGreaterThan(1); expect(ratio).toBeLessThan(1.02);
  });

  it('doubling the wind speed makes four times the drag (½ρv²)', () => {
    const d = (v: number) => { const { sim } = tunnel(ball(), v); sim.advance(0.25); const r = sim.tunnelReading()!.drag; sim.dispose(); return r; };
    expect(Math.abs(d(30) / d(15) / 4 - 1)).toBeLessThan(0.03);
  });

  it('the stand pushes back with exactly the air plus the weight (what a real tunnel balance measures)', () => {
    // held at its centre of mass: the stand carries the weight (up) and the drag (upwind)
    const { sim } = tunnel(plate(), 20);
    sim.advance(0.5);
    const r = sim.tunnelReading()!, s = sim.standLoad()!;
    const sum = [s.F[0] + r.drag, s.F[1] + r.lift - r.weight, s.F[2] + (-r.side)];
    // the joint's push is the engine's own number, not ours: it must cancel what the readouts say acts on the model
    expect(Math.abs(sum[0])).toBeLessThan(0.01 * Math.max(r.drag, r.weight));
    expect(Math.abs(sum[1])).toBeLessThan(0.01 * Math.max(r.drag, r.weight));
    expect(Math.abs(sum[2])).toBeLessThan(0.01 * Math.max(r.drag, r.weight));
    sim.dispose();
  });
});

describe('wind tunnel: free to turn', () => {
  // A weathervane from parts: a steel ball nose (−X), an aluminium rod, a thin fin at the tail (+X). Built turned 20° about
  // the vertical, held at its centre of mass. Known answer: free to yaw, it turns until the fin is straight downwind (0°);
  // locked, the air pushes it back toward 0° (yaw moment against the yaw).
  function vane(turned: number): Project {
    const p = emptyProject(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (turned * Math.PI) / 180);
    const at = (x: number): [number, number, number] => { const v = new THREE.Vector3(x, 0, 0).applyQuaternion(q); return [v.x, 1000 + v.y, v.z]; };
    part(p, 'nose', { kind: 'sphere', radius: 25 }, at(-220), 'steel-1018', [0, turned, 0]);
    part(p, 'rod', { kind: 'box', width: 400, height: 8, depth: 8, fillet: 0 }, at(0), 'al-6061-t6', [0, turned, 0]);
    part(p, 'fin', { kind: 'box', width: 120, height: 120, depth: 2, fillet: 0 }, at(140), 'al-6061-t6', [0, turned, 0]);
    const j = (id: string, a: string, b: string, x: number): Joint => ({ id, a, b, kind: 'bonded', point: [x, 0, 0] });
    p.joints = [j('j1', 'rod', 'nose', -200), j('j2', 'rod', 'fin', 140)];
    return p;
  }

  it('the vane is one body (the joints hold), built at yaw −20° (turned nose-left)', () => {
    const s = buildSimScene(vane(20));
    expect(s.bodies.length).toBe(1);
    const { sim } = tunnel(vane(20), 15);
    sim.advance(1 / 60);
    // bodies start unturned in the engine: the built-in turn is in the parts, so the held body reads 0 at the start
    expect(Math.abs(sim.tunnelReading()!.attitude.yaw)).toBeLessThan(0.01);
    sim.dispose();
  });

  it('locked, the air pushes the vane back toward the wind: a yaw moment against its turn', () => {
    const { sim } = tunnel(vane(20), 15);
    sim.advance(0.25);
    const r = sim.tunnelReading()!;
    // built nose-left (yaw −20°): the moment turns it nose-right (+)
    expect(r.yaw).toBeGreaterThan(0);
    // and the stand holds exactly that moment (the joint's own number)
    const s = sim.standLoad()!;
    // yaw is the air's moment about −Y; the stand pushes back about +Y by the same amount
    expect(Math.abs(s.M[1] - r.yaw)).toBeLessThan(0.01 * Math.abs(r.yaw));
    sim.dispose();
  });

  it('free to yaw, it swings into the wind and settles straight downstream (turns +20° back to the wind)', { timeout: 60000 }, () => {
    const { sim } = tunnel(vane(20), 15, { roll: false, pitch: false, yaw: true });
    let most = 0;
    for (let t = 0; t < 6; t += 0.25) { sim.advance(0.25); most = Math.max(most, sim.tunnelReading()!.attitude.yaw); }
    const r = sim.tunnelReading()!;
    // it started 20° nose-left of the wind; aligned with the wind = +20° from where it started
    expect(most).toBeGreaterThan(15);
    expect(Math.abs(r.attitude.yaw - 20)).toBeLessThan(2);
    // locked roll and pitch stay where they were
    expect(Math.abs(r.attitude.roll)).toBeLessThan(0.05); expect(Math.abs(r.attitude.pitch)).toBeLessThan(0.05);
    sim.dispose();
  });
});

describe('attitude (aircraft signs, nose = −X)', () => {
  const turn = (axis: [number, number, number], deg: number) => attitudeOf(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(...axis), (deg * Math.PI) / 180));
  it('nose up, right wing down, nose right each read +', () => {
    expect(turn([0, 0, -1], 10).pitch).toBeCloseTo(10, 6);   // about the right-hand axis (−Z): nose (−X) goes up
    expect(turn([-1, 0, 0], 10).roll).toBeCloseTo(10, 6);    // about the nose axis: right wing (−Z) goes down
    expect(turn([0, -1, 0], 10).yaw).toBeCloseTo(10, 6);     // about the down axis: nose goes right (−Z)
    const t = turn([0, 0, -1], 10);
    expect(Math.abs(t.roll) + Math.abs(t.yaw)).toBeLessThan(1e-6);
  });
});
