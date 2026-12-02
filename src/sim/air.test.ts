// Layer 2 air, acceptance test #59 (owner): a flat panel and a ball dropped from the same height.
// Nothing in the code knows "panel" or "ball": both are parts with faces, and air pushes on faces.
import { describe, it, expect, beforeAll } from 'vitest';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { airLoad, type AirProps } from '../core/air';

beforeAll(async () => { await initPhysics(); });

const SEA: AirProps = { rho: 1.225, mu: 1.789e-5 };
const ALT10KM: AirProps = { rho: 0.4135, mu: 1.458e-5 };   // ISA 10 km
const MARS: AirProps = { rho: 0.020, mu: 1.08e-5 };         // CO₂ near the Martian surface
const G = 9.80665, H = 5;                                    // drop height, m

function one(part: Partial<Part> & Pick<Part, 'shape'>): Project {
  const p = emptyProject();
  p.nodes.x = { id: 'x', name: 'x', type: 'part', parentId: null, position: [0, H * 1000, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push('x');
  return p;
}
const panel = (extra: Partial<Part> = {}) => one({ shape: { kind: 'box', width: 300, height: 1, depth: 300, fillet: 0 }, ...extra });
const ball = () => one({ shape: { kind: 'sphere', radius: 20 } });

/** Drop it: time (s) to fall H, and how far it drifted sideways (m). */
function drop(p: Project, air: AirProps | null, g = G) {
  const sim = new Simulation(buildSimScene(p), { gravity: g, ground: false, air: air && { ...air, wind: [0, 0, 0] } });
  const id = [...sim.bodies.keys()][0];
  const y0 = sim.bodyState(id).pos[1];
  let prev = sim.bodyState(id).pos, t = 0;
  const dt = 1 / 480;
  for (;;) {
    sim.advance(dt);
    const s = sim.bodyState(id);
    if (y0 - s.pos[1] >= H) {
      // interpolate the crossing inside the last step
      const f = (y0 - H - prev[1]) / (s.pos[1] - prev[1]);
      t = sim.time - dt + f * dt;
      const drift = Math.hypot(s.pos[0], s.pos[2]);
      sim.dispose();
      return { t, drift };
    }
    prev = s.pos;
    if (sim.time > 30) throw new Error('never landed');
  }
}

/** C_d·A of a part in its starting orientation, falling straight down at `v` m/s (from the face forces). */
function cdA(p: Project, air: AirProps, v = 8) {
  const b = buildSimScene(p).bodies[0];
  const l = airLoad(b.makeFlow!().faces, air, [0, 0, 0], [0, -v, 0], [0, 0, 0], [0, 0, 0]);
  return { cdA: (2 * l.F[1]) / (air.rho * v * v), mass: b.mass };
}
/** Fall time from rest through H with drag ½ρv²·C_dA: H = (v_t²/g)·ln cosh(g·t/v_t). */
const analyticTime = (m: number, CdA: number, rho: number, g = G) => {
  const vt = Math.sqrt((2 * m * g) / (rho * CdA));
  return (vt / g) * Math.acosh(Math.exp((H * g) / (vt * vt)));
};
const vacuumTime = (g = G) => Math.sqrt((2 * H) / g);

describe('air: panel vs ball (#59)', () => {
  it('face-down, the panel lands well after the ball', () => {
    const tp = drop(panel(), SEA).t, tb = drop(ball(), SEA).t;
    expect(tp).toBeGreaterThan(tb * 1.15);
  });

  it('their fall times follow ½ρv²·C_d·A (terminal speed √(2mg/ρC_dA))', { timeout: 30000 }, () => {
    for (const p of [panel(), ball()]) {
      const { cdA: CdA, mass } = cdA(p, SEA);
      expect(drop(p, SEA).t).toBeCloseTo(analyticTime(mass, CdA, SEA.rho), 1);
      expect(Math.abs(drop(p, SEA).t / analyticTime(mass, CdA, SEA.rho) - 1)).toBeLessThan(0.02);
    }
  });

  it('the faces give a ball C_d ≈ 0.5 and a face-on plate C_d ≈ 1.0 (measured: 0.47 and 1.17)', () => {
    const b = cdA(ball(), SEA).cdA / (Math.PI * 0.02 ** 2);
    const pl = cdA(panel(), SEA).cdA / (0.3 * 0.3);
    expect(b).toBeGreaterThan(0.47); expect(b).toBeLessThan(0.53);
    expect(pl).toBeGreaterThan(0.98); expect(pl).toBeLessThan(1.05);
  });

  it('with the air law off both land together (Galileo)', () => {
    const tp = drop(panel(), null).t, tb = drop(ball(), null).t;
    expect(Math.abs(tp - tb)).toBeLessThan(0.002);
    expect(tp).toBeCloseTo(vacuumTime(), 2);
  });

  it('edge-down, the panel falls nearly as fast as the ball', () => {
    const te = drop(panel({ rotation: [90, 0, 0] }), SEA).t, tb = drop(ball(), SEA).t;
    expect(Math.abs(te / tb - 1)).toBeLessThan(0.03);
  });

  it('tilted, it drifts sideways by itself', () => {
    const r = drop(panel({ rotation: [0, 0, 30] }), SEA);
    expect(r.drift).toBeGreaterThan(0.1);
    expect(drop(panel(), SEA).drift).toBeLessThan(0.01);
  });

  it('a heavier panel of the same shape falls faster', () => {
    expect(drop(panel({ materialId: 'steel-1018' }), SEA).t).toBeLessThan(drop(panel(), SEA).t);
  });

  it('thinner air makes everything fall faster (altitude, Mars)', () => {
    expect(drop(panel(), ALT10KM).t).toBeLessThan(drop(panel(), SEA).t);
    expect(drop(ball(), ALT10KM).t).toBeLessThan(drop(ball(), SEA).t);
    // on Mars gravity is weaker too, so compare with each world's vacuum time: air slows it far less there
    const gM = 3.721;
    expect(drop(panel(), MARS, gM).t / vacuumTime(gM)).toBeLessThan(drop(panel(), SEA).t / vacuumTime());
  });
});

const proc = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;
describe.runIf(!!proc?.env.REPORT)('air: report', () => {
  it('prints the drop times', () => {
    const rows: [string, Project, AirProps | null, number][] = [
      ['panel face-down, sea level', panel(), SEA, G], ['ball, sea level', ball(), SEA, G],
      ['panel, air off', panel(), null, G], ['ball, air off', ball(), null, G],
      ['panel edge-down', panel({ rotation: [90, 0, 0] }), SEA, G], ['panel tilted 30°', panel({ rotation: [0, 0, 30] }), SEA, G],
      ['steel panel', panel({ materialId: 'steel-1018' }), SEA, G], ['panel at 10 km', panel(), ALT10KM, G], ['panel on Mars', panel(), MARS, 3.721],
    ];
    for (const [name, p, air, g] of rows) { const r = drop(p, air, g); console.log(`${name.padEnd(28)} ${r.t.toFixed(3)} s  drift ${(r.drift * 1000).toFixed(0)} mm`); }
    console.log('Cd ball', (cdA(ball(), SEA).cdA / (Math.PI * 0.02 ** 2)).toFixed(3), ' Cd plate', (cdA(panel(), SEA).cdA / 0.09).toFixed(3), ' vacuum', vacuumTime().toFixed(3));
  });
});
