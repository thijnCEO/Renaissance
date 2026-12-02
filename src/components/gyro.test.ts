// Gyro chips against their data sheets (owner #99: "gyros … ACTUALLY work like real life counterparts"; #112: "a gyro as in
// the one used in a drone. small. or planes").
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { useStore } from '../app/store';
import { m3 } from '../core/math';

import { emptyProject, descendantParts, worldTransform, type Device } from '../core/model';
import type { Vec3 } from '../core/math';
import { buildSimScene } from '../sim/simScene';
import { initPhysics, Simulation } from '../sim/runtime';
import { initCuts } from '../core/cuts';
import { GYROS } from './specs';

beforeAll(async () => { await initCuts(); await initPhysics(); });
beforeEach(() => st().loadProject(emptyProject()));
const st = () => useStore.getState();
const D = Math.PI / 180;

/** a gyro on its own in empty space, turned the way given (degrees) */
function chip(cid: string, o: { range?: number; filter?: number; rotation?: Vec3; gravity?: number; step?: number } = {}) {
  st().loadProject(emptyProject());
  const g = st().addComponent(cid)!, parts = descendantParts(st().project, g), d = st().project.devices!.find((x) => parts.includes(x.a))! as Device;
  if (o.rotation) st().updateNode(g, { rotation: o.rotation });
  st().updateDevice(d.id, { range: o.range, filter: o.filter });
  const sc = buildSimScene(st().project), s = new Simulation(sc, { gravity: o.gravity ?? 0, ground: false, air: null, step: o.step }), body = sc.bodyOfPart.get(d.a)!;
  const read = () => s.driveReadings().find((r) => r.id === d.id)!;
  return { s, body, read, part: d.a };
}
/** readings every 1 ms for t seconds */
const record = (s: Simulation, read: () => { rates?: Vec3 }, t: number) => { const out: Vec3[] = []; for (let i = 0; i < t * 1000; i++) { s.advance(0.001); out.push(read().rates!); } return out; };
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const rms = (xs: number[]) => { const m = mean(xs); return Math.sqrt(mean(xs.map((x) => (x - m) ** 2))); };

describe('gyro chips', () => {
  it('standing still they jitter by just what the data sheets say: 0.05 °/s (MPU-6050) and 0.028 °/s (ICM-42688-P) at 100 Hz', () => {
    for (const [cid, want, filter] of [['mpu-6050-adafruit', 0.05, 98], ['icm-42688-p', 0.028, 100]] as const) {
      const { s, read } = chip(cid, { range: 250, filter }), r = record(s, read, 4).slice(200); s.dispose();
      for (let i = 0; i < 3; i++) {
        const n = rms(r.map((v) => v[i])) / ((want * Math.sqrt(filter)) / 10);
        expect(n, `${cid} axis ${i}`).toBeGreaterThan(0.9); expect(n, `${cid} axis ${i}`).toBeLessThan(1.1);
        expect(Math.abs(mean(r.map((v) => v[i]))), cid).toBeLessThan(0.01);
      }
    }
  });
  it('turned any way, it reads the turning about its own axes, however they are tilted', () => {
    // a tilted board spun slowly in empty space wobbles (it isn't spun about one of its own balance axes, as in real life);
    // what the chip says must match how the board really turns, worked out here from the board's own turn and its axes
    const { s, body, read, part } = chip('mpu-6050-adafruit', { range: 250, filter: 98, rotation: [30, 40, 0], step: 1 / 7680 });
    s.spin(body, [0, 0, 10 * D]);
    const R = (v: Vec3) => { const q = s.bodyRotation(body), r = new THREE.Vector3(...v).applyQuaternion(q); return r; };
    const rest = worldTransform(st().project.nodes, part).R, axes: Vec3[] = [[1, 0, 0], [0, 0, -1], [0, 1, 0]].map((a) => m3.mulVec(rest, a as Vec3));
    let worst = 0, total = 0;
    for (let i = 0; i < 1000; i++) {
      s.advance(0.001); if (i < 50) continue;
      const w = s.bodyState(body).omega, got = read().rates!;
      for (let k = 0; k < 3; k++) { const a = R(axes[k]), want = ((w[0] * a.x + w[1] * a.y + w[2] * a.z) * 180) / Math.PI; worst = Math.max(worst, Math.abs(got[k] - want)); }
      total = Math.max(total, Math.abs(Math.hypot(...got) - (Math.hypot(...w) * 180) / Math.PI));
    }
    expect(worst).toBeLessThan(0.25); expect(total).toBeLessThan(0.25); s.dispose();   // noise 0.05 °/s rms: 5 × that
  });
  it('past its range it reads its maximum and says so; a smaller range gives finer steps', () => {
    const fast = chip('mpu-6050-adafruit', { range: 2000 }); fast.s.spin(fast.body, [0, 3000 * D, 0]); fast.s.advance(0.05);
    expect(fast.read().rates![2]).toBeCloseTo(32767 / 16.4, 3); expect(fast.read().saturated).toBe(true); fast.s.dispose();
    const slow = chip('mpu-6050-adafruit', { range: 250 }); slow.s.spin(slow.body, [0, 300 * D, 0]); slow.s.advance(0.05);
    expect(slow.read().rates![2]).toBeCloseTo(32767 / 131, 3); slow.s.dispose();
    const step = chip('mpu-6050-adafruit', { range: 250 }), r = record(step.s, step.read, 0.2).flat();
    for (const v of r) expect(Math.abs(v * 131 - Math.round(v * 131))).toBeLessThan(1e-6);       // whole counts of 1/131 °/s
    step.s.dispose();
  });
  it('it lags behind a sudden turn by the delay of its filter setting (register 26 of the MPU-6050)', () => {
    for (const { hz, ms } of GYROS['mpu-6050'].filters.filter((f) => f.hz <= 98)) {
      const { s, body, read } = chip('mpu-6050-adafruit', { range: 2000, filter: hz, step: 1 / 19200 });
      s.spin(body, [0, 500 * D, 0]);
      // a first-order filter is at 1 − 1/e = 63 % of the new value after its delay
      let t = 0; while (read().rates![2] < 0.632 * 500 && t < 0.2) { s.advance(1 / 19200); t += 1 / 19200; }
      expect(t * 1000 / ms!, `${hz} Hz`).toBeGreaterThan(0.9); expect(t * 1000 / ms!, `${hz} Hz`).toBeLessThan(1.1); s.dispose();
    }
  });
  it('falling or being pushed does not make it read a turn: it feels only turning', () => {
    const { s, body, read } = chip('icm-42688-p', { range: 250, gravity: 9.80665 });
    s.push(body, [1e-5, 0, 0]); const r = record(s, read, 1).slice(100); s.dispose();
    for (let i = 0; i < 3; i++) expect(Math.abs(mean(r.map((v) => v[i])))).toBeLessThan(0.01);
  });
});
