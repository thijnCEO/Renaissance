// Wind tunnel, first half (owner #139, #156): the model held at one point, wind blowing past, readouts checked against
// answers known from outside this code: textbook drag coefficients, the standard atmosphere, a weathervane turning into the
// wind, and the stand's own push (what a real tunnel balance measures) against the readouts.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project, type Joint } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { atmosphere } from '../core/atmosphere';
import { attitudeOf, turnFor, type TunnelSetup } from './windTunnel';

beforeAll(async () => { await initPhysics(); });

const G = 9.80665;
const LOCKED: TunnelSetup['free'] = { roll: false, pitch: false, yaw: false };

function part(p: Project, id: string, shape: Part['shape'], position: [number, number, number], materialId = 'al-6061-t6', rotation: [number, number, number] = [0, 0, 0]) {
  p.nodes[id] = { id, name: id, type: 'part', parentId: null, position, rotation, visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId, massOverride: null, shape } as Part;
  p.children[ROOT].push(id);
}
function one(shape: Part['shape']): Project { const p = emptyProject(); part(p, 'x', shape, [0, 1000, 0]); return p; }

function tunnel(p: Project, speed: number, free = LOCKED, altitude = 0, at?: TunnelSetup['at']) {
  const a = atmosphere(altitude);
  const sim = new Simulation(buildSimScene(p), { gravity: G, ground: false, air: { rho: a.density, mu: a.dynamicViscosity, wind: [0, 0, 0] } });
  expect(sim.holdInTunnel({ speed, free, at })).toBe(true);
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

describe('wind tunnel: held at a chosen attitude', () => {
  it('turnFor undoes attitudeOf (any mix of roll, pitch and yaw)', () => {
    for (const a of [{ roll: 10, pitch: 0, yaw: 0 }, { roll: 0, pitch: -7, yaw: 0 }, { roll: 0, pitch: 0, yaw: 25 }, { roll: 12, pitch: 8, yaw: -30 }]) {
      const b = attitudeOf(turnFor(a));
      expect(b.roll).toBeCloseTo(a.roll, 6); expect(b.pitch).toBeCloseTo(a.pitch, 6); expect(b.yaw).toBeCloseTo(a.yaw, 6);
    }
  });

  it('a vane built straight and held at yaw −20° feels the same push back as one built turned 20° (within 1 %)', () => {
    const vane = (turned: number): Project => {
      const p = emptyProject(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (turned * Math.PI) / 180);
      const at = (x: number): [number, number, number] => { const v = new THREE.Vector3(x, 0, 0).applyQuaternion(q); return [v.x, 1000 + v.y, v.z]; };
      part(p, 'nose', { kind: 'sphere', radius: 25 }, at(-220), 'steel-1018', [0, turned, 0]);
      part(p, 'rod', { kind: 'box', width: 400, height: 8, depth: 8, fillet: 0 }, at(0), 'al-6061-t6', [0, turned, 0]);
      part(p, 'fin', { kind: 'box', width: 120, height: 120, depth: 2, fillet: 0 }, at(140), 'al-6061-t6', [0, turned, 0]);
      p.joints = [{ id: 'j1', a: 'rod', b: 'nose', kind: 'bonded', point: [-200, 0, 0] }, { id: 'j2', a: 'rod', b: 'fin', kind: 'bonded', point: [140, 0, 0] }];
      return p;
    };
    const built = tunnel(vane(20), 15), held = tunnel(vane(0), 15, LOCKED, 0, { roll: 0, pitch: 0, yaw: -20 });
    built.sim.advance(0.25); held.sim.advance(0.25);
    const a = built.sim.tunnelReading()!, b = held.sim.tunnelReading()!;
    // (a turn of +20° about the up axis puts the nose to the left: yaw −20°)
    expect(b.attitude.yaw).toBeCloseTo(-20, 2);
    expect(Math.abs(b.yaw / a.yaw - 1)).toBeLessThan(0.01);
    expect(Math.abs(b.drag / a.drag - 1)).toBeLessThan(0.01);
    built.sim.dispose(); held.sim.dispose();
  });

  it('a thin plate held 6° nose-up reads exactly as one built 6° nose-up; nose-down mirrors it', () => {
    // 300 mm chord (nose to tail, X), 900 mm span (Z), 3 mm thick. Built turned −6° about Z = nose up 6°.
    const wing = (rz = 0) => { const p = emptyProject(); part(p, 'x', { kind: 'box', width: 300, height: 3, depth: 900, fillet: 0 }, [0, 1000, 0], 'al-6061-t6', [0, 0, rz]); return p; };
    const read = (p: Project, at?: TunnelSetup['at']) => { const { sim } = tunnel(p, 15, LOCKED, 0, at); sim.advance(0.25); const r = sim.tunnelReading()!; sim.dispose(); return r; };
    const up = read(wing(), { roll: 0, pitch: 6, yaw: 0 }), built = read(wing(-6)), down = read(wing(), { roll: 0, pitch: -6, yaw: 0 }), zero = read(wing());
    expect(up.attitude.pitch).toBeCloseTo(6, 2);
    expect(up.lift).toBeGreaterThan(0);
    for (const k of ['lift', 'drag', 'pitch'] as const) expect(Math.abs(up[k] - built[k])).toBeLessThan(1e-6 * Math.abs(built.lift));
    // mirrored about the plate's own lift at 0° (measured 0.42 N: its triangles are not laid out symmetrically, a known
    // flaw of the air model, not of the tunnel): +11.08 N and −10.90 N, within 3 %
    expect(Math.abs((down.lift - zero.lift) / (up.lift - zero.lift) + 1)).toBeLessThan(0.03);
  });
});
