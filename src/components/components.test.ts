// Do the components do what their datasheets say? (owner #99: "ACTUALLY work like real life counterparts")
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { useStore } from '../app/store';
import { componentsExample } from '../app/examples';
import { massOf } from '../app/derived';
import { emptyProject, descendantParts, type Device, type Part, type Project } from '../core/model';
import { buildSimScene } from '../sim/simScene';
import { initPhysics, Simulation } from '../sim/runtime';
import { initCuts } from '../core/cuts';
import { nodeBounds } from '../viewport/explode';
import { checkInterference, splitJoined } from '../viewport/interference';
import { brokenJoints } from '../viewport/contacts';
import * as THREE from 'three';
import type { Vec3 } from '../core/math';
import { CATALOG, specOf } from './catalog';
import { BEARINGS, ROTARY, SERVO_EASE } from './specs';

beforeAll(async () => { await initCuts(); await initPhysics(); });
const st = () => useStore.getState();
const place = (cid: string) => { const g = st().addComponent(cid)!, parts = descendantParts(st().project, g), by = (re: RegExp) => parts.find((id) => re.test(st().project.nodes[id].name))!; return { g, parts, by, dev: st().project.devices!.find((d) => parts.includes(d.a))! }; };
const anchor = (id: string) => st().updateNode(id, { anchored: true });
const sim = (gravity = 9.80665, p: Project = st().project) => new Simulation(buildSimScene(p), { gravity, ground: false, air: null });
const run = (s: Simulation, t: number) => { for (let k = 0; k < t / 0.1 - 1e-9; k++) s.advance(0.1); };
const read = (s: Simulation, d: Device) => s.driveReadings().find((r) => r.id === d.id)!;
const mid = (id: string) => nodeBounds(st().project, id).getCenter(new THREE.Vector3()).toArray() as Vec3;
/** a light bar fixed to the turning part, with a weight `kg` whose middle is `out` from the axis (world directions) */
const arm = (shaft: string, dir: Vec3, out: number, kg: number) => {
  const c = mid(shaft), at = (d: number): Vec3 => [c[0] + dir[0] * d, c[1] + dir[1] * d, c[2] + dir[2] * d], size = dir.map((v) => (v ? out + 4 : 2)) as Vec3;
  const bar = st().addPart('box', { parentId: null, name: 'Bar', shape: { kind: 'box', width: size[0], height: size[1], depth: size[2], fillet: 0 }, position: at(out / 2), massOverride: 1e-5 });
  const w = st().addPart('box', { parentId: null, name: 'Weight', shape: { kind: 'box', width: 6, height: 6, depth: 6, fillet: 0 }, position: at(out), massOverride: kg });
  st().connect(shaft, bar, 'fused'); st().connect(bar, w, 'fused');
  expect(brokenJoints(st().project)).toEqual([]);
};

describe('the component list', () => {
  beforeEach(() => st().loadProject(emptyProject()));
  it('everything has its real weight, is one unit, holds together, and says where its numbers come from', () => {
    for (const c of CATALOG) {
      st().loadProject(emptyProject());
      const { g, dev } = place(c.id), grams = massOf(st().project).total.mass * 1000, said = Number(/([\d.]+) g\b/.exec(c.facts.join(' '))![1]);
      expect(grams / said, c.name).toBeGreaterThan(0.98); expect(grams / said, c.name).toBeLessThan(1.02);
      expect(brokenJoints(st().project).length, c.name).toBe(0); expect(splitJoined(st().project, checkInterference(st().project)).overlaps, c.name).toEqual([]);
      expect(specOf(dev)!.source.length).toBeGreaterThan(0);
      const bodies = buildSimScene(st().project).bodies; expect(bodies.length, c.name).toBe(dev.kind === 'gyro' ? 1 : 2);
      st().select([g]); st().duplicate([g]); expect(st().project.devices, c.name).toHaveLength(2);
      st().deleteNodes([g]); expect(st().project.devices, c.name).toHaveLength(1);
    }
  });
  it('real outside sizes', () => {
    const size = (cid: string) => { st().loadProject(emptyProject()); const { g } = place(cid), b = nodeBounds(st().project, g); return [b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z]; };
    const b = size('608-2rs'); expect(b[0]).toBeCloseTo(22, 1); expect(b[2]).toBeCloseTo(7, 1);
    const s = size('sg90'); expect(s[0]).toBeCloseTo(32.2, 0); expect(s[2]).toBeCloseTo(11.8, 1); expect(s[1]).toBeGreaterThan(28); expect(s[1]).toBeLessThan(33);
  });

  it('a motor runs at its datasheet speed with nothing on it, and at the datasheet line under load', () => {
    const { by, dev } = place('pololu-1101'); anchor(by(/Motor/));
    const s = sim(0); run(s, 1);
    expect(read(s, dev).rpm).toBeGreaterThan(305); expect(read(s, dev).rpm).toBeLessThan(311); expect(read(s, dev).amps).toBeLessThan(0.13); s.dispose();
    // half the voltage: half the speed
    st().updateDevice(dev.id, { set: -0.5 }); const h = sim(0); run(h, 1); expect(read(h, dev).rpm).toBeCloseTo(-155, -1); h.dispose(); st().updateDevice(dev.id, { set: 1 });
  });
  it('it lifts what its torque can lift and stalls on more, drawing its stall current; the speed follows its line', () => {
    const T = ROTARY['pololu-1101'].stall;
    const lift = (share: number) => {
      st().loadProject(emptyProject()); const { by, dev } = place('pololu-1101'); anchor(by(/Motor/));
      arm(by(/Shaft/), [0, 0, -1], 50, (share * T) / (9.80665 * 0.05));             // turning about +X lifts what sticks out to −Z
      const s = sim(), r: ReturnType<typeof read>[] = []; for (let i = 0; i < 100; i++) { s.advance(0.01); r.push(read(s, dev)); } s.dispose(); return r;
    };
    const light = lift(0.3), heavy = lift(1.2);
    expect(light[99].angle).toBeGreaterThan(360);                                      // goes round and round
    // on the way up it carries up to 0.3 T: held still there it would turn at 70 % of the no-load speed; its spinning rotor
    // (felt 100² × at the shaft) carries it through the slow part, so it dips less (session 10: 87 %)
    const slowest = Math.min(...light.slice(40).map((r) => r.rpm)) / 310; expect(slowest).toBeGreaterThan(0.6); expect(slowest).toBeLessThan(0.92);
    expect(heavy[99].angle).toBeLessThan(5); expect(heavy[99].angle).toBeGreaterThan(-95); // too heavy: it hangs where the motor can just hold it
    expect(heavy[99].stalled).toBe(true); expect(heavy[99].amps).toBeGreaterThan(1.5); expect(heavy[99].amps).toBeLessThan(1.65);
    const held = 1.2 * Math.cos((heavy[99].angle * Math.PI) / 180); expect(held).toBeGreaterThan(0.95); expect(held).toBeLessThan(1.05);
  });
  it('in free space the housing turns the other way: nothing turns by itself', () => {
    const { by, dev } = place('pololu-25d-4'); void dev; const s = sim(0), A = s.scene.bodyOfPart.get(by(/Motor/))!, B = s.scene.bodyOfPart.get(by(/Shaft/))!;
    run(s, 1); const ia = s.scene.bodies.find((b) => b.id === A)!, ib = s.scene.bodies.find((b) => b.id === B)!, wa = s.bodyState(A).omega[0], wb = s.bodyState(B).omega[0];
    // turning inertia about the shaft (world X), from each body's principal moments and axes (the shaft carries the rotor's)
    const I = (b: typeof ia) => { const q = new THREE.Quaternion(...b.frame); return [0, 1, 2].reduce((a, i) => { const e = new THREE.Vector3(i === 0 ? 1 : 0, i === 1 ? 1 : 0, i === 2 ? 1 : 0).applyQuaternion(q); return a + b.principal[i] * e.x * e.x; }, 0); };
    expect(Math.abs(wb - wa) * 9.549).toBeGreaterThan(2100);
    expect(Math.abs(I(ia) * wa + I(ib) * wb)).toBeLessThan(0.02 * Math.abs(I(ib) * wb)); s.dispose();
  });

  it('a servo goes to the angle asked for in the time its datasheet gives, and holds it', () => {
    const { by, dev } = place('sg90'); anchor(by(/Case/)); st().updateDevice(dev.id, { set: 60 });
    const s = sim(0); let reached = 0;
    for (let t = 0; t < 0.5; t += 0.005) { s.advance(0.005); if (!reached && read(s, dev).angle > 57) reached = t + 0.005; }
    expect(reached).toBeGreaterThan(0.085); expect(reached).toBeLessThan(0.125);                        // 60° in 0.1 s
    expect(read(s, dev).angle).toBeCloseTo(60, 0); expect(Math.abs(read(s, dev).rpm)).toBeLessThan(0.5);
    s.drive(dev.id, -200, true); run(s, 0.6); expect(read(s, dev).angle).toBeCloseTo(-90, 0); s.dispose();   // its own end stop
  });
  it('with a weight on its arm a servo sags a little; with more than its 1.8 kg·cm it gives way', () => {
    const T = ROTARY.sg90.stall;
    const hold = (share: number) => {
      st().loadProject(emptyProject()); const { g, by, dev } = place('sg90'); st().updateNode(g, { rotation: [90, 0, 0] }); anchor(by(/Case/)); st().updateDevice(dev.id, { set: 0 });
      arm(by(/Horn/), [1, 0, 0], 50 - 6.5, (share * T) / (9.80665 * 0.05)); const s = sim(); run(s, 1.5); const r = read(s, dev); s.dispose(); return r;
    };
    const half = hold(0.5), over = hold(1.4), sag = (Math.abs(half.angle) * Math.PI) / 180;
    expect(sag / (0.5 * SERVO_EASE)).toBeGreaterThan(0.85); expect(sag / (0.5 * SERVO_EASE)).toBeLessThan(1.2);
    expect(Math.abs(half.torque) / T).toBeCloseTo(0.5, 1); expect(half.stalled).toBe(false);
    expect(Math.abs(over.angle)).toBeGreaterThan(35);
  });

  it('a wheel on a ball bearing runs on for as long as the bearing’s friction says', () => {
    const { by, dev } = place('608-2rs'); anchor(by(/Inner/));
    const wheel = st().addPart('cylinder', { parentId: null, name: 'Wheel', shape: { kind: 'cylinder', radius: 40, length: 7 }, shell: { hollow: true, wall: 29.1, openEnds: true }, position: mid(by(/Outer/)), rotation: [90, 0, 0] });
    st().commit((p) => { (p.joints ??= []).push({ id: 'w', a: by(/Outer/), b: wheel, kind: 'press', point: [11, 0, 0] }); });
    const s = sim(), B = s.scene.bodyOfPart.get(wheel)!, b = s.scene.bodies.find((x) => x.id === B)!, I = Math.max(...b.principal), w0 = 50, spec = BEARINGS['608-2rs'], M = spec.idle + 0.5 * spec.mu * b.mass * 9.80665 * spec.bore;
    s.spin(B, [0, 0, w0]); run(s, 1); const w1 = s.bodyState(B).omega[2];
    expect((w0 - w1) / (M / I)).toBeGreaterThan(0.9); expect((w0 - w1) / (M / I)).toBeLessThan(1.1);
    expect(read(s, dev).load / (b.mass * 9.80665)).toBeGreaterThan(0.9); expect(read(s, dev).load / (b.mass * 9.80665)).toBeLessThan(1.1); s.dispose();
  });
  it('a spinning wheel held at one end doesn’t fall: it walks round, at the textbook rate', () => {
    // a post with a bearing on top (turns about Y), in it a fork whose bearing lets the axle tip (Z), at the axle's end a wheel
    const rings = (id: string, at: Vec3, axis: Vec3, a: string, b: string): Device => ({ id, kind: 'bearing', spec: '608-2rs', a, b, point: at, axis, set: 0, on: false });
    const go = (w: number) => {
      const p = emptyProject(), put = (id: string, shape: Part['shape'], position: Vec3, o: Partial<Part> = {}) => { p.nodes[id] = { id, name: id, type: 'part', parentId: null, position, rotation: [0, 0, 0], visible: true, shape, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'ss-304', massOverride: null, ...o } as Part; p.children.root.push(id); };
      put('post', { kind: 'box', width: 6, height: 50, depth: 6, fillet: 0 }, [0, -40, 0], { anchored: true });
      put('fork', { kind: 'box', width: 3, height: 3, depth: 3, fillet: 0 }, [0, 0, 0], { massOverride: 1e-4 });
      put('axle', { kind: 'box', width: 70, height: 3, depth: 3, fillet: 0 }, [45, 0, 0], { massOverride: 1e-3 });
      put('wheel', { kind: 'cylinder', radius: 35, length: 8 }, [80, 0, 0], { rotation: [0, 0, 90] });
      p.devices = [rings('y', [0, 40, 0], [0, 1, 0], 'post', 'fork'), rings('z', [0, 0, 0], [0, 0, 1], 'fork', 'axle'), rings('x', [35, 0, 0], [1, 0, 0], 'axle', 'wheel')];
      const sc = buildSimScene(p), s = new Simulation(sc, { gravity: 9.80665, ground: false, air: null }), B = sc.bodyOfPart.get('wheel')!, b = sc.bodies.find((x) => x.id === B)!, A = sc.bodyOfPart.get('axle')!;
      if (w) s.spin(B, [w, 0, 0]);
      let turned = 0, last = 0, low = 0;
      for (let i = 0; i < 100; i++) { s.advance(0.01); const t = s.bodyState(B).pos, a = Math.atan2(-t[2], t[0]); turned += Math.atan2(Math.sin(a - last), Math.cos(a - last)); last = a; low = Math.min(low, t[1]); }
      const I = Math.max(...b.principal), mgr = 9.80665 * (b.mass * 0.08 + 0.001 * 0.045), want = w ? mgr / (I * w) : 0; s.dispose(); void A;
      return { turned, low, want };
    };
    const still = go(0), fast = go(400), faster = go(800);
    expect(still.low).toBeLessThan(-0.05);                                             // not spinning: it drops
    // it nods a little as it starts off (textbook 14 and 3.5 mm at the wheel)
    expect(fast.low).toBeGreaterThan(-0.021); expect(faster.low).toBeGreaterThan(-0.009);
    for (const g of [fast, faster]) { expect(Math.abs(g.turned) / g.want).toBeGreaterThan(0.93); expect(Math.abs(g.turned) / g.want).toBeLessThan(1.07); }
    expect(Math.sign(fast.turned)).toBe(1);                                            // the way the textbook says: torque pulls L round
  });
  it('what you fix to the shaft moves along when you move the motor', () => {
    const { g, by } = place('pololu-25d-4'); const b = nodeBounds(st().project, by(/Shaft/)), w = st().addPart('cylinder', { parentId: null, name: 'Wheel', shape: { kind: 'cylinder', radius: 20, length: 8 }, position: [(b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, (b.min.z + b.max.z) / 2], rotation: [0, 0, 90] });
    st().connect(by(/Shaft/), w, 'press'); st().select([g]); const x = (st().project.nodes[w] as Part).position[0]; st().turnSelection(1, 90); expect((st().project.nodes[w] as Part).position[0]).not.toBeCloseTo(x, 1);
  });
});

it('the example holds together: every connection touches', () => {
  const p = componentsExample();
  expect(p.joints!.length).toBeGreaterThanOrEqual(5);
  expect(brokenJoints(p)).toHaveLength(0);
});

it('in the example, the gyro on the wheel reads the wheel’s speed (rpm × 6 = °/s) and the one on the arm feels its swing', () => {
  const p = componentsExample(), sc = buildSimScene(p), s = new Simulation(sc, { gravity: 9.80665, ground: true, air: null });
  const motor = p.devices!.find((d) => d.kind === 'motor')!, [board, icm] = p.devices!.filter((d) => d.kind === 'gyro');
  const r = (d: Device) => s.driveReadings().find((x) => x.id === d.id)!;
  let peak = 0; for (let i = 0; i < 150; i++) { s.advance(0.01); peak = Math.max(peak, Math.abs(r(icm).rates![2])); }
  const rpm = r(motor).rpm, z: number[] = []; for (let i = 0; i < 100; i++) { s.advance(0.001); z.push(r(board).rates![2]); }
  expect(Math.abs(rpm)).toBeGreaterThan(100);
  expect(Math.abs(z.reduce((a, b) => a + b) / z.length) / (Math.abs(rpm) * 6)).toBeCloseTo(1, 2);
  expect(peak).toBeGreaterThan(100);                                                   // the arm swung to 40° in a fraction of a second
  expect(Math.abs(r(icm).rates![2])).toBeLessThan(5);                                   // and now holds still
  s.dispose();
});
