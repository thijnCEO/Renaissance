// Acceptance test #45 (owner): a turbine built from plain parts spins in the wind only because air pushes
// on its pitched blades. No turbine feature, no spin rule.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { turbineExample } from '../app/examples';
import { panelPressures, type PanelMesh, type PanelSolution } from '../core/panel';
import { physical } from '../core/flow';
import * as THREE from 'three';
import { v3, type Vec3 } from '../core/math';

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

beforeAll(async () => { await initPhysics(); });
const proc = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;
const AIR = { rho: 1.225, mu: 1.789e-5 };

function run(pitchDeg: number, seconds: number, wind = 8, startRpm = 0) {
  const scene = buildSimScene(turbineExample({ pitchDeg, wind }));
  const sim = new Simulation(scene, { gravity: 9.80665, ground: false, air: { ...AIR, wind: [wind, 0, 0] } });
  const rotor = scene.bodyOfPart.get('hub')!;
  if (startRpm) sim.spin(rotor, [(startRpm * 2 * Math.PI) / 60, 0, 0]);
  const trace: { t: number; w: number; off: number }[] = [];
  for (let i = 0; i < seconds * 10; i++) {
    sim.advance(0.1);
    const s = sim.bodyState(rotor);
    trace.push({ t: sim.time, w: s.omega[0], off: Math.hypot(s.omega[1], s.omega[2]) });
  }
  return { sim, rotor, trace };
}

describe.runIf(!!proc?.env.REPORT)('turbine report', () => {
  it('prints spin-up', { timeout: 300000 }, () => {
    for (const pitch of [30, -30, 0, 90]) {
      const t0 = performance.now();
      const { trace, sim } = run(pitch, 6);
      console.log(`pitch ${pitch}°: ` + trace.filter((_, i) => i % 6 === 5).map((r) => `${r.t.toFixed(1)}s ${(r.w * 60 / (2 * Math.PI)).toFixed(0)}rpm`).join(' '), ` | CPU ${(performance.now() - t0).toFixed(0)} ms, solves ${[...sim.flows.values()].map((f) => f.solves)}`);
      sim.dispose();
    }
  });
});

const rpm = (w: number) => (w * 60) / (2 * Math.PI);
const endRpm = (r: ReturnType<typeof run>) => { const v = rpm(r.trace[r.trace.length - 1].w); r.sim.dispose(); return v; };

describe.runIf(!!proc?.env.REPORT)('turbine report: flicked into the attached range', () => {
  it('prints where it settles from a fast start', { timeout: 600000 }, () => {
    for (const start of [700, 1000, 1400]) {
      const t0 = performance.now();
      const { trace, sim } = run(30, 6, 8, start);
      const f = [...sim.flows.values()][0];
      console.log(`start ${start} rpm: ` + trace.filter((_, i) => i % 6 === 5).map((r) => `${r.t.toFixed(1)}s ${rpm(r.w).toFixed(0)}`).join(' '), ` | λmid ${(trace[trace.length - 1].w * 0.112 / 8).toFixed(2)} | CPU ${(performance.now() - t0).toFixed(0)} ms, solves ${f?.solves} (${f?.solveMs.toFixed(0)} ms)`);
      sim.dispose();
    }
  });
});

describe('turbine from parts (#45): it spins only because air pushes on pitched blades', () => {
  it('pitched blades spin up; reversing the pitch reverses the spin', { timeout: 120000 }, () => {
    const a = endRpm(run(30, 5)), b = endRpm(run(-30, 5));
    expect(a).toBeGreaterThan(100);
    expect(b).toBeLessThan(-100);
    expect(Math.abs(a + b) / a).toBeLessThan(0.1);
  });

  it('flat blades (facing the wind) and edge-on blades do not spin', { timeout: 120000 }, () => {
    expect(Math.abs(endRpm(run(0, 5)))).toBeLessThan(5);
    expect(Math.abs(endRpm(run(90, 5)))).toBeLessThan(5);
  });

  it('more wind, faster spin', { timeout: 120000 }, () => {
    expect(endRpm(run(30, 6, 10))).toBeGreaterThan(endRpm(run(30, 6, 6)) * 1.5);
  });

  it('it starts by itself, the air grips the blades, and it settles where blade theory says', { timeout: 180000 }, () => {
    const r = run(30, 18);
    const rpm = (t: number) => (r.trace.find((x) => x.t >= t - 1e-6)!.w * 60) / (2 * Math.PI);
    // blade-element theory for three flat 40 × 200 mm blades at 30° in 8 m/s: no more torque at 850–880 rpm.
    // Measured 838 rpm (session 7; before, the blades stayed stalled and it crept to 350).
    expect(rpm(17)).toBeGreaterThan(760); expect(rpm(17)).toBeLessThan(900);
    expect(Math.abs(rpm(17) - rpm(14)) / rpm(17)).toBeLessThan(0.03);          // steady
    r.sim.setWind([0, 0, 0]);
    r.sim.advance(5);
    expect((r.sim.bodyState(r.rotor).omega[0] * 60) / (2 * Math.PI)).toBeLessThan(rpm(17) * 0.9);
    r.sim.dispose();
  });
});

// Session 5b: the rotor's coupled air was unphysical (doublets 10⁶–10⁸ × size; flat blades ran away to
// −4934 rpm). Three causes, each measured and fixed; these pin them down on the real rotor.
describe('turbine rotor: the coupled air is physical (session 5b)', () => {
  const rotor = (pitchDeg: number) => {
    const scene = buildSimScene(turbineExample({ pitchDeg, wind: 8 }));
    const b = scene.bodies.find((x) => x.id === scene.bodyOfPart.get('hub'))!;
    // the flow's insides (private): its panels, wind/spin bins and solves
    const f = b.makeFlow!() as unknown as { mesh: PanelMesh; bin: (d: number[], s: number[]) => unknown; solution: (b: unknown) => PanelSolution | null };
    // the air lives in the frame of the body's first part (SimBody.airFrame): the world's axes seen from there
    const un = new THREE.Quaternion(...b.airFrame!).invert();
    const seen = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyQuaternion(un).toArray() as Vec3;
    return { f, m: f.mesh, names: b.parts, X: seen(1, 0, 0), Y: seen(0, 1, 0) };
  };
  const at = (a: Float64Array, i: number): Vec3 => [a[3 * i], a[3 * i + 1], a[3 * i + 2]];
  /** torque about the shaft (N·m) from the attached-flow pressure on all panels, wind 8 m/s, at rpm */
  const torque = (r: ReturnType<typeof rotor>, rpm: number) => {
    const w = (rpm * 2 * Math.PI) / 60;
    const sol = r.f.solution(r.f.bin(r.X, v3.scale(r.X, w / 8)))!;
    expect(sol).not.toBeNull();
    expect(physical(sol, r.m)).toBe(true);
    const p = panelPressures(r.m, sol, 1.225, v3.scale(r.X, 8), v3.scale(r.X, w));
    let M = 0;
    for (let i = 0; i < r.m.count; i++) M += -p[i] * r.m.a[i] * v3.dot(r.X, cross(at(r.m.c, i), at(r.m.n, i)));
    return M;
  };

  it('every panel belongs to the part it lies on, and a flat blade stays flat', { timeout: 60000 }, () => {
    const r = rotor(0);
    // blades are 40 × 200 × 2 mm boxes: each of their panels faces along one of the blade's own axes
    // (simplifying used to bridge the 2 mm sheet: half the panels tilted up to 42°, 230 counted as shaft)
    const counts = new Map<number, number>();
    for (let i = 0; i < r.m.count; i++) counts.set(r.m.part[i], (counts.get(r.m.part[i]) ?? 0) + 1);
    const blades = r.names.map((id, k) => [id, k] as const).filter(([id]) => id.startsWith('blade')).map(([, k]) => k);
    const shaft = r.names.indexOf('shaft');
    for (const k of blades) expect(counts.get(k)).toBeGreaterThan(130);
    expect(counts.get(shaft) ?? 0).toBeLessThan(150);
    for (let i = 0; i < r.m.count; i++) if (blades.includes(r.m.part[i]) && Math.abs(v3.dot(r.Y, at(r.m.c, i))) > 0.03) {
      // pitch 0: blade faces are along the shaft (x), along the blade, or across it — never in between
      const nx = Math.abs(v3.dot(r.X, at(r.m.n, i)));
      expect(nx > 0.9985 || nx < 0.05).toBe(true);       // within 3° (a corner may shift by the 0.05–0.25 mm simplifying allows)
    }
  });

  it('flat blades in the wind at rest feel no torque; the doublets stay near 1 × size (were 10⁷)', { timeout: 60000 }, () => {
    expect(Math.abs(torque(rotor(0), 0))).toBeLessThan(0.012);       // measured 0.0087 N·m: panel noise, 2 % of what 30° blades feel at rest (0.39); was 22 000
  });

  it('30° blades: torque from the attached air falls with speed and crosses zero near blade-element theory', { timeout: 60000 }, () => {
    const r = rotor(30);
    const t500 = torque(r, 500), t900 = torque(r, 900), t1100 = torque(r, 1100);
    // measured 0.083 / −0.010 / … N·m (three blades); blade-element theory: zero ≈ 920 rpm
    expect(t500).toBeGreaterThan(0.05); expect(t500).toBeLessThan(0.12);
    expect(Math.abs(t900)).toBeLessThan(0.03);
    expect(t1100).toBeLessThan(0);
  });
});
