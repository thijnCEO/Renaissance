// The jet-engine layout example (owner #91): built from parts, the rotor must be one rigid body that sits
// clear of everything fixed, turns in its bearings when air blows through, and stays still in still air.
import { describe, it, expect, beforeAll } from 'vitest';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';
import { jetEngineExample } from '../app/examples';
import { checkInterference, splitJoined } from '../viewport/interference';

beforeAll(async () => { await initPhysics(); });
const AIR = { rho: 1.225, mu: 1.789e-5 };
const proc = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;

describe('jet engine layout from parts (#91)', () => {
  it('the rotor is one body and touches nothing fixed', () => {
    const p = jetEngineExample();
    const scene = buildSimScene(p);
    const rotor = scene.bodyOfPart.get('shaft')!;
    for (const id of ['spinner', 'c1Hub', 'c1B0', 'c2B7', 't1Hub', 't1B15', 'stopA']) expect(scene.bodyOfPart.get(id)).toBe(rotor);
    for (const id of ['casing', 'nozzle', 'bearingF', 'liner']) expect(scene.bodyOfPart.get(id)).not.toBe(rotor);
    // fixed parts may touch each other (struts on the casing, stands on the floor); the rotor must touch nothing fixed
    const { overlaps } = splitJoined(p, checkInterference(p));
    const rubbing = overlaps.filter(([a, b]) => (scene.bodyOfPart.get(a) === rotor) !== (scene.bodyOfPart.get(b) === rotor));
    expect(rubbing.map(([a, b]) => `${a}×${b}`)).toEqual([]);
    expect(overlaps.filter(([a, b]) => a.startsWith('vR') || b.startsWith('vR'))).toEqual([]);   // rear struts clear of the nozzle wall
  });

  // Known answer (blade theory, flat blades): a row pitched one way is pushed round one way; the
  // compressor rows and the turbine row are pitched opposite, so in plain wind they push against each
  // other. A real jet's turbine wins only because burning fuel makes the gas reaching it hotter and faster.
  it('in plain wind the compressor and the turbine push opposite ways; still air leaves it still', { timeout: 600000 }, () => {
    const spin = (wind: number, stages?: ('c1' | 'c2' | 't1')[]) => {
      const scene = buildSimScene(jetEngineExample({ wind, stages }));
      const sim = new Simulation(scene, { gravity: 9.80665, ground: false, air: { ...AIR, wind: [wind, 0, 0] } });
      const rotor = scene.bodyOfPart.get('shaft')!;
      const t0 = performance.now();
      sim.advance(2);
      const w = sim.bodyState(rotor).omega[0] * 60 / (2 * Math.PI);
      if (proc?.env.REPORT) console.log(`jet layout ${stages?.join('+') ?? 'all'}, wind ${wind} m/s: ${w.toFixed(1)} rpm after 2 s (CPU ${(performance.now() - t0).toFixed(0)} ms)`);
      sim.dispose();
      return w;
    };
    const comp = spin(15, ['c1', 'c2']), turb = spin(15, ['t1']), all = spin(15);
    expect(Math.sign(comp)).toBe(-Math.sign(turb));             // opposite ways
    expect(Math.abs(comp)).toBeGreaterThan(20);
    expect(Math.abs(turb)).toBeGreaterThan(10);
    expect(Math.abs(all)).toBeLessThan(Math.max(Math.abs(comp), Math.abs(turb)));
    expect(Math.abs(spin(0))).toBeLessThan(2);
  });
});
