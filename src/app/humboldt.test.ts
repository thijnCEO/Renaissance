// "The Humboldt" (owner #105/#106): a diamond-wing drone built from parts — light carbon/foam airframe, outer
// wings that a servo swings out from under the main wing, a cargo rail under the balance point with bolted,
// swappable bottle brackets. Every number here comes from the parts' shapes and materials.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { humboldtExample } from './examples';
import { buildKernel } from '../kernel/world';
import { splitJoined, checkInterference } from '../viewport/interference';
import { profileSection } from '../core/shapes';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import type { Part } from '../core/model';
const proc = (globalThis as { process?: { env: Record<string, string | undefined> } }).process;
const REPORT = !!proc?.env.REPORT;
beforeAll(async () => { await initPhysics(); });

const planform = () => {
  const pts = profileSection((humboldtExample().nodes.wing as Part).shape as never);
  let S = 0; for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, d] = pts[(i + 1) % pts.length]; S += a * d - b * c; }
  return Math.abs(S) / 2 / 1e6;
};

describe('The Humboldt (#105, #106)', () => {
  it('folded and out, with and without cargo: one clean airframe (nothing overlaps unless joined)', () => {
    for (const o of [{}, { wings: 'folded' as const }, { cargo: false }]) {
      const p = humboldtExample(o);
      expect(splitJoined(p, checkInterference(p)).overlaps).toEqual([]);
    }
  });

  it('is printed from PLA only (LW-PLA shells, solid PLA where it must be stiff); only the cargo is glass and beer (#109)', () => {
    const mats = new Set(Object.values(humboldtExample().nodes).map((n) => (n as Part).materialId));
    expect([...mats].sort()).toEqual(['glass', 'lw-pla', 'pla', 'water']);
    expect([...new Set(Object.values(humboldtExample({ cargo: false }).nodes).map((n) => (n as Part).materialId))].sort()).toEqual(['lw-pla', 'pla']);
  });

  it('is light, and two beers sit under its balance point (they barely move it)', () => {
    const read = (cargo: boolean) => { const k = buildKernel(humboldtExample({ cargo })); return { M: k.get('model', 'M') as number, com: k.get('model', 'cg') as number[] }; };
    const empty = read(false), full = read(true);
    const shift = Math.abs(full.com[0] - empty.com[0]) * (Math.abs(full.com[0]) > 10 ? 1 : 1000);   // mm
    if (REPORT) console.log(`Humboldt mass: empty ${empty.M.toFixed(3)} kg, with 2 bottles ${full.M.toFixed(3)} kg (+${(full.M - empty.M).toFixed(3)}); balance point x ${JSON.stringify(empty.com)} → ${JSON.stringify(full.com)}`);
    expect(empty.M).toBeLessThan(1.5);                           // big fold-out wings (#114) cost ~0.4 kg
    expect(full.M - empty.M).toBeGreaterThan(0.9);                // two 330 ml bottles: ~2 × (0.32 kg beer + ~0.25 kg glass)
    expect(full.M - empty.M).toBeLessThan(1.4);
    expect(shift).toBeLessThan(40);
  });

  // KNOWN FAILING (#115): with axis [0,0,−side] the servo moves wing 2's centre 231 mm but it ends 370 mm from the
  // "out" pose (60° forward round the base hinge); with [0,0,+side] it stops after 74 mm. Trace the swing path
  // (what it touches, which way +set turns) before changing the geometry.
  it.fails('in Play the servo swings wing 2 forward round its base hinge to where the "out" build has it (#115, known failing)', { timeout: 120000 }, () => {
    // where the left panel sits relative to the main wing's body, in that body's own frame (mm)
    const rel = (sim: Simulation, scene: ReturnType<typeof buildSimScene>) => {
      const w = scene.bodyOfPart.get('wing')!, o = scene.bodyOfPart.get('outerL')!;
      const d = new THREE.Vector3(...sim.bodyState(o).pos).sub(new THREE.Vector3(...sim.bodyState(w).pos));
      return d.applyQuaternion(sim.bodyRotation(w).clone().invert()).multiplyScalar(1000);
    };
    const outScene = buildSimScene(humboldtExample({ wings: 'out', cargo: false }));
    const outSim = new Simulation(outScene, { gravity: 0, ground: false });
    const want = rel(outSim, outScene); outSim.dispose();
    const scene = buildSimScene(humboldtExample({ wings: 'folded', cargo: false }));
    const sim = new Simulation(scene, { gravity: 0, ground: false });
    expect(scene.bodyOfPart.get('outerL')).not.toBe(scene.bodyOfPart.get('wing'));
    const start = rel(sim, scene);
    sim.advance(3);
    const end = rel(sim, scene);
    if (REPORT) console.log(`wing 2 (left) centre moved ${start.distanceTo(end).toFixed(0)} mm; ${end.distanceTo(want).toFixed(1)} mm from where the "out" build has it`);
    expect(start.distanceTo(end)).toBeGreaterThan(150);
    expect(end.distanceTo(want)).toBeLessThan(15);
    sim.dispose();
  });

  // KNOWN FAILING (session 6): the app gives this airframe ~3 % of lifting-line lift. Attachment at a swept
  // trailing edge is judged by the full air direction, so the diamond's ~50° sweep reads as stall; judging
  // only the air square to the edge (swept-wing theory) attaches it — then the wing alone gives CL 0.057 /
  // 0.138 at 4° / 8°, but the fused airframe gives −171 N and negative drag. For the air work (handoff).
  it.fails('lifts about as lifting-line theory says for its planform (known failing)', { timeout: 180000 }, () => {
    const S = planform(), b = 1.3, AR = (b * b) / S, slope = (2 * Math.PI * AR) / (2 + Math.sqrt(AR * AR + 4));
    const q = 0.5 * 1.225 * 40 * 40;
    const k = buildKernel(humboldtExample({ aoa: 4 }));
    const L = k.get('model', 'lift') as number, W = (k.get('model', 'M') as number) * 9.80665;
    const CL = L / (q * S), theory = slope * (4 * Math.PI / 180);
    // theory: speed where lift = weight at a modest CL 0.4 (flat foam wing, well below stall)
    const vNeed = Math.sqrt((2 * W) / (1.225 * S * 0.4));
    if (REPORT) console.log(`Humboldt lift at 40 m/s, 4°: app ${L.toFixed(1)} N (CL ${CL.toFixed(3)}), lifting line CL ${theory.toFixed(3)} → ${(theory * q * S).toFixed(0)} N; weight ${W.toFixed(1)} N; theory: flies at ${vNeed.toFixed(1)} m/s at CL 0.4 (S ${S.toFixed(3)} m², AR ${AR.toFixed(2)})`);
    expect(CL / theory).toBeGreaterThan(0.5);
  });
});
