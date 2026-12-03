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
    // what we print, not what we buy: the MG996R servos (nylon case, brass shaft) are bought parts
    const made = (p: ReturnType<typeof humboldtExample>) => [...new Set(Object.values(p.nodes).filter((n) => n.type === 'part' && !(n.parentId && p.nodes[n.parentId]?.type === 'group')).map((n) => (n as Part).materialId))].sort();
    expect(made(humboldtExample())).toEqual(['glass', 'lw-pla', 'pla', 'water']);
    expect(made(humboldtExample({ cargo: false }))).toEqual(['lw-pla', 'pla']);
  });

  it('is light, and two beers sit under its balance point (they barely move it)', () => {
    const read = (cargo: boolean) => { const k = buildKernel(humboldtExample({ cargo })); return { M: k.get('model', 'M') as number, com: k.get('model', 'cg') as number[] }; };
    const empty = read(false), full = read(true);
    const shift = Math.abs(full.com[0] - empty.com[0]) * (Math.abs(full.com[0]) > 10 ? 1 : 1000);   // mm
    if (REPORT) console.log(`Humboldt mass: empty ${empty.M.toFixed(3)} kg, with 2 bottles ${full.M.toFixed(3)} kg (+${(full.M - empty.M).toFixed(3)}); balance point x ${JSON.stringify(empty.com)} → ${JSON.stringify(full.com)}`);
    expect(empty.M).toBeLessThan(1.6);                           // big fold-out wings (#114) ~0.4 kg; two MG996R servos + linkage (#119) ~0.12 kg
    expect(full.M - empty.M).toBeGreaterThan(0.9);                // two 330 ml bottles: ~2 × (0.32 kg beer + ~0.25 kg glass)
    expect(full.M - empty.M).toBeLessThan(1.4);
    expect(shift).toBeLessThan(40);
  });

  // Wing 2's swing and its over-centre lock (#115, #119). Angles: how far wing 2 has turned relative to the main wing, about
  // the upright axis (deg). Play advances in short calls: one long call is capped at 512 steps (0.27 s) — that cap, not the
  // physics, was the "ends 370 mm off" of #115.
  const play = (o: Parameters<typeof humboldtExample>[0]) => {
    const scene = buildSimScene(humboldtExample({ cargo: false, ...o }));
    const sim = new Simulation(scene, { gravity: 0, ground: false });
    const w = scene.bodyOfPart.get('wing')!, L = scene.bodyOfPart.get('outerL')!, R = scene.bodyOfPart.get('outerR')!;
    const turn = (b: string) => new THREE.Euler().setFromQuaternion(sim.bodyRotation(w).clone().invert().multiply(sim.bodyRotation(b)), 'YXZ').y * 180 / Math.PI;
    const l0 = turn(L), r0 = turn(R);
    return { scene, sim, L, R, left: () => turn(L) - l0, right: () => -(turn(R) - r0) };
  };
  // a steady push on each wing 2, toward the tail (as drag would push it), for t seconds; returns the largest fold seen
  const shove = (x: ReturnType<typeof play>, N: number, t: number) => {
    let worst = 0;
    for (let i = 0; i < t / 0.002; i++) { x.sim.push(x.L, [N * 0.002, 0, 0]); x.sim.push(x.R, [N * 0.002, 0, 0]); x.sim.advance(0.002); worst = Math.min(worst, x.left(), x.right()); }
    return worst;
  };

  it('in Play the servo swings wing 2 out through the linkage and the stop catches it at 60° (#115, #119)', { timeout: 300000 }, () => {
    const x = play({ wings: 'folded' });
    expect(x.scene.warnings).toEqual([]);
    let peak = 0;
    for (let i = 0; i < 20; i++) { x.sim.advance(0.1); peak = Math.max(peak, x.left()); }
    if (REPORT) console.log(`wing 2 swing: left ends at ${x.left().toFixed(2)}°, right ${x.right().toFixed(2)}° (peak ${peak.toFixed(1)}°)`);
    expect(Math.abs(x.left() - 60)).toBeLessThan(1);
    expect(Math.abs(x.right() - 60)).toBeLessThan(1);
    expect(peak).toBeLessThan(64);   // without the stop the servo overshot to 82° (its range is 60°)
    x.sim.dispose();
  });

  it('locked out with the servo OFF, it holds a 20 N push toward the tail (over-centre lock, #119)', { timeout: 300000 }, () => {
    // 20 N: about 5 × the drag on a wing 2 at 40 m/s
    const x = play({ wings: 'out' });
    expect(x.scene.devices.filter((d) => d.device.kind === 'servo').every((d) => !d.device.on)).toBe(true);
    // unloaded, the loop's pins stay shut and Play runs at its normal step; loaded, it splits its steps finer (LOOP_GAP_MM)
    for (let i = 0; i < 25; i++) x.sim.advance(0.002);
    expect(x.sim.substeps).toBe(1);
    const worst = shove(x, 20, 0.4);
    expect(x.sim.substeps).toBeGreaterThan(1);
    if (REPORT) console.log(`locked, servo off, 20 N for 0.4 s: left ${x.left().toFixed(2)}°, right ${x.right().toFixed(2)}°, worst ${worst.toFixed(2)}°`);
    expect(worst).toBeGreaterThan(-3);
    x.sim.dispose();
  });

  it('the same linkage 10° SHORT of straight folds under the same push: the lock is the geometry, not a label (#119)', { timeout: 300000 }, () => {
    const x = play({ wings: 'out', past: -10 });
    const worst = shove(x, 20, 0.25);
    if (REPORT) console.log(`short of straight, servo off, 20 N for 0.25 s: folded to ${worst.toFixed(1)}°`);
    expect(worst).toBeLessThan(-20);
    x.sim.dispose();
  });

  it('to fold, the servo pulls the crank back over straight and wing 2 swings home (#120)', { timeout: 300000 }, () => {
    const x = play({ wings: 'out' });
    // the folded build's command is "out by the sweep, plus 3° into the stop"; back is minus the sweep
    const sv = x.scene.devices.filter((d) => d.device.kind === 'servo');
    const folded = buildSimScene(humboldtExample({ wings: 'folded', cargo: false })).devices.filter((d) => d.device.kind === 'servo');
    sv.forEach((d, i) => x.sim.drive(d.id, -folded[i].device.set + 3 * Math.sign(folded[i].device.set), true));
    for (let i = 0; i < 20; i++) x.sim.advance(0.1);
    if (REPORT) console.log(`unlocked: left at ${x.left().toFixed(1)}°, right ${x.right().toFixed(1)}° from the locked pose`);
    expect(x.left()).toBeLessThan(-55);
    expect(x.right()).toBeLessThan(-55);
    x.sim.dispose();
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
