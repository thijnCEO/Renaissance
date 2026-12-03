// The roll-out tail-sitter from parts (owner #122–#131, plan step 4): curved wing segments on pins at the bottom skin,
// upright faces meeting on the top skin. Lift presses the joints shut by themselves; a push from above opens them, unless
// a lock across the top holds them — a spring latch or an over-centre lock (#131: "try both").
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { rolloutExample, type WingLock } from './rollout';
import { splitJoined, checkInterference } from '../viewport/interference';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import { buildKernel } from '../kernel/world';
import { pathLength } from '../sim/linePath';
const REPORT = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPORT;
beforeAll(async () => { await initPhysics(); });

/** Body held in its stand, gravity on; a steady push `up` (N, + = the way lift pushes) on each outer segment for 1 s.
 *  Returns how far each joint stands open (deg; + = the outer piece turned down, 0 = faces shut), the most seen, and the
 *  computing time. */
function hold(lock: WingLock, up: number, release = false, wings: 'out' | 'stowed' = 'out', steps = 500) {
  const scene = buildSimScene(rolloutExample({ lock, release, wings }));
  const sim = new Simulation(scene, { gravity: 9.80665, ground: true });
  const B = (id: string) => scene.bodyOfPart.get(id)!;
  const ang = (a: string, b: string) => (new THREE.Euler().setFromQuaternion(sim.bodyRotation(B(a)).clone().invert().multiply(sim.bodyRotation(B(b))), 'XYZ').x * 180) / Math.PI;
  const open = () => [ang('fitR', 'segR1'), ang('segR1', 'segR2'), -ang('fitL', 'segL1'), -ang('segL1', 'segL2')];
  const t0 = performance.now();
  let most = -Infinity;
  const tip = () => sim.bodyState(B('segR2')).pos.map((x) => x * 1000);
  const tip0 = tip();
  for (let i = 0; i < steps; i++) {
    for (const s of ['segR2', 'segL2']) sim.push(B(s), [0, up * 0.002, 0]);
    // released latch: its release line holds the pawls up against their springs (8 N up on each: the spring stiffens as the pawl lifts)
    // (pushed up, and the piece it sits on pushed down as hard: a pull between the two, adding nothing to the wing's load)
    const pull = (on: string, carrier: string, N: number) => { sim.push(B(on), [0, N * 0.002, 0]); sim.push(B(carrier), [0, -N * 0.002, 0]); };
    if (release && lock === 'latch') for (const S of ['R', 'L']) { pull(`pawl${S}0`, `fit${S}`, 8); pull(`pawl${S}1`, `seg${S}1`, 8); }
    // released over-centre lock: its release line holds the cranks over in-line against their keeper springs (2 N up)
    if (release && lock === 'overcentre') for (const S of ['R', 'L']) { pull(`crank${S}0`, `fit${S}`, 2); pull(`crank${S}1`, `seg${S}1`, 2); }
    sim.advance(0.002);
    most = Math.max(most, ...open());
  }
  const out = { open: open(), most, moved: Math.hypot(...tip().map((x, i) => x - tip0[i])), ms: performance.now() - t0, warnings: scene.warnings };
  sim.dispose();
  return out;
}
const log = (s: string) => REPORT && (globalThis as unknown as { process: { stdout: { write(s: string): void } } }).process.stdout.write(s + "\n");
const say = (label: string, r: ReturnType<typeof hold>) => log(`${label}: joints ${r.open.map((x) => x.toFixed(2)).join(' / ')}°, most ${r.most.toFixed(2)}°, ${(r.ms / 1000).toFixed(1)} s computing per simulated s`);

describe('roll-out tail-sitter from parts (#122–#131)', () => {
  it('every version is clean: nothing overlaps unless joined, no warnings', () => {
    for (const [lock, release] of [['none', false], ['latch', false], ['overcentre', false], ['latch', true], ['overcentre', true]] as const) {
      const p = rolloutExample({ lock, release });
      expect(splitJoined(p, checkInterference(p)).overlaps).toEqual([]);
      expect(buildSimScene(p).warnings).toEqual([]);
    }
  });

  it('stowed (each joint 60° open, segments round the ring), every version is clean', () => {
    for (const lock of ['none', 'latch', 'overcentre'] as const) {
      const p = rolloutExample({ lock, wings: 'stowed' });
      expect(splitJoined(p, checkInterference(p)).overlaps).toEqual([]);
      expect(buildSimScene(p).warnings).toEqual([]);
    }
  });

  // (angles are measured from the pose Play starts in, so here 0 = still 60° open)
  it('stowed, the wings stay put under their own weight: each joint turns < 2°, the tip moves < 1 mm', { timeout: 300000 }, () => {
    for (const lock of ['none', 'latch', 'overcentre'] as const) {
      const r = hold(lock, 0, false, 'stowed', 250);
      say(`stowed, ${lock}`, r);
      log(`  tip moved ${r.moved.toFixed(2)} mm`);
      for (const a of r.open) expect(Math.abs(a)).toBeLessThan(2);
      expect(r.moved).toBeLessThan(1);
    }
  });

  it('with the roll-out lines and winches, every version is clean (out and stowed, every lock)', () => {
    for (const wings of ['out', 'stowed'] as const) for (const lock of ['none', 'latch', 'overcentre'] as const) {
      const p = rolloutExample({ lock, wings, line: true });
      expect(splitJoined(p, checkInterference(p)).overlaps).toEqual([]);
      expect(buildSimScene(p).warnings).toEqual([]);
    }
  });

  it('the roll-out line is longer stowed than out: winding in ≈ 50 mm unrolls the wing (pin-centred sheaves: 25 and 23.5 mm levers)', () => {
    const L = (wings: 'out' | 'stowed') => { const p = rolloutExample({ wings, line: true }); return p.lines!.map((l) => pathLength(p, l)); };
    const out = L('out'), st = L('stowed');
    log(`roll-out line path: out ${out.map((x) => x.toFixed(1)).join(' / ')} mm, stowed ${st.map((x) => x.toFixed(1)).join(' / ')} mm`);
    // the levers × the turn (60° = 1.047 rad) at each joint: 25 × 1.047 + 23.5 × 1.047 = 50.8 mm
    for (let i = 0; i < 2; i++) expect(Math.abs(st[i] - out[i] - (25 + 23.5) * (Math.PI / 3))).toBeLessThan(1.5);
  });

  // A flight controller winds in and stops each winch when its wing is out (both joints within 2° of shut). Holding the
  // wing with the winch afterwards chatters (line slack/taut, the drum's rotor bouncing) and in the end breaks down: real
  // designs let the joint locks hold it (5c) and slack the line.
  it('the winches roll both wings fully out: winding at 30 %, each side shut within 1 s, line wound ≈ 50.7 mm (= levers × 60°)', { timeout: 300000 }, () => {
    const scene = buildSimScene(rolloutExample({ wings: 'stowed', line: true }));
    const sim = new Simulation(scene, { gravity: 9.80665, ground: true });
    const B = (id: string) => scene.bodyOfPart.get(id)!;
    const ang = (a: string, b: string) => (new THREE.Euler().setFromQuaternion(sim.bodyRotation(B(a)).clone().invert().multiply(sim.bodyRotation(B(b))), 'XYZ').x * 180) / Math.PI;
    sim.drive('winchR', 0.3, true); sim.drive('winchL', 0.3, true);
    const at: Record<string, number> = {}, wound: Record<string, number> = {};
    let most = 0;
    for (let i = 0; i < 1000 && Object.keys(at).length < 2; i++) {
      sim.advance(0.001);
      const j = { R: [ang('fitR', 'segR1'), ang('segR1', 'segR2')], L: [-ang('fitL', 'segL1'), -ang('segL1', 'segL2')] };
      const lines = sim.lineReadings();
      most = Math.max(most, ...lines.map((l) => l.tension));
      for (const [k, S] of (['R', 'L'] as const).entries()) if (!(S in at) && j[S].every((x) => x < -58)) { at[S] = (i + 1) / 1000; wound[S] = lines[k].wound; sim.drive(`winch${S}`, 0, false); }
    }
    const broken = sim.lineReadings().some((l) => l.broken);
    log(`roll-out: right out at ${at.R?.toFixed(3)} s (wound ${wound.R?.toFixed(1)} mm), left at ${at.L?.toFixed(3)} s (${wound.L?.toFixed(1)} mm), highest line pull ${most.toFixed(1)} N`);
    sim.dispose();
    for (const S of ['R', 'L']) { expect(at[S]).toBeLessThan(1); expect(Math.abs(wound[S] - 50.7)).toBeLessThan(2); }
    expect(broken).toBe(false);
  });

  it('lift presses the joints shut: 5 N up on each wing, no lock, every joint within 1° of shut', { timeout: 120000 }, () => {
    const r = hold('none', 5);
    say('no lock, 5 N lift', r);
    for (const a of r.open) expect(Math.abs(a)).toBeLessThan(1);
  });

  it('with no lock, its own weight folds the wings down round the body (the faces lift away)', { timeout: 120000 }, () => {
    const r = hold('none', 0);
    say('no lock, own weight', r);
    expect(Math.min(r.open[0], r.open[2])).toBeGreaterThan(30);
  });

  it('a spring latch and an over-centre lock each hold a 2 N push from above within 2° (#131: try both)', { timeout: 300000 }, () => {
    const none = hold('none', -2), latch = hold('latch', -2), oc = hold('overcentre', -2);
    say('no lock, 2 N from above', none); say('spring latch, 2 N from above', latch); say('over-centre, 2 N from above', oc);
    expect(none.most).toBeGreaterThan(30);
    expect(latch.most).toBeLessThan(2);
    expect(oc.most).toBeLessThan(2);
    if (REPORT) {
      const M = (lock: WingLock) => buildKernel(rolloutExample({ lock })).get('model', 'M') as number;
      const m0 = M('none'), parts = (lock: WingLock) => Object.values(rolloutExample({ lock }).nodes).filter((n) => n.type === 'part').length;
      console.log(`locks for 4 joints: latch +${((M('latch') - m0) * 1000).toFixed(1)} g, ${parts('latch') - parts('none')} parts, 4 springs, 4 pins; over-centre (with keeper springs) +${((M('overcentre') - m0) * 1000).toFixed(1)} g, ${parts('overcentre') - parts('none')} parts, 4 springs, 12 pins`);
    }
  });
  it('they are locks, not struts: released (hook held up, crank turned over in-line), the same push folds the wing', { timeout: 300000 }, () => {
    const latch = hold('latch', -2, true), oc = hold('overcentre', -2, true);
    say('spring latch released, 2 N from above', latch); say('over-centre released, 2 N from above', oc);
    // each wing folds at one joint or the other (released latch: the outer joint folds ≈ 108° first, and the outer segment then
    // jams against the body, propping the inner joint shut — as a real one would)
    for (const r of [latch, oc]) { expect(Math.max(r.open[0], r.open[1])).toBeGreaterThan(20); expect(Math.max(r.open[2], r.open[3])).toBeGreaterThan(20); }
  });
});
