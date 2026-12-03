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
const REPORT = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPORT;
beforeAll(async () => { await initPhysics(); });

/** Body held in its stand, gravity on; a steady push `up` (N, + = the way lift pushes) on each outer segment for 1 s.
 *  Returns how far each joint stands open (deg; + = the outer piece turned down, 0 = faces shut), the most seen, and the
 *  computing time. */
function hold(lock: WingLock, up: number) {
  const scene = buildSimScene(rolloutExample({ lock }));
  const sim = new Simulation(scene, { gravity: 9.80665, ground: true });
  const B = (id: string) => scene.bodyOfPart.get(id)!;
  const ang = (a: string, b: string) => (new THREE.Euler().setFromQuaternion(sim.bodyRotation(B(a)).clone().invert().multiply(sim.bodyRotation(B(b))), 'XYZ').x * 180) / Math.PI;
  const open = () => [ang('fitR', 'segR1'), ang('segR1', 'segR2'), -ang('fitL', 'segL1'), -ang('segL1', 'segL2')];
  const t0 = performance.now();
  let most = -Infinity;
  for (let i = 0; i < 500; i++) {
    for (const s of ['segR2', 'segL2']) sim.push(B(s), [0, up * 0.002, 0]);
    sim.advance(0.002);
    most = Math.max(most, ...open());
  }
  const out = { open: open(), most, ms: performance.now() - t0, warnings: scene.warnings };
  sim.dispose();
  return out;
}
const say = (label: string, r: ReturnType<typeof hold>) => REPORT && console.log(`${label}: joints ${r.open.map((x) => x.toFixed(2)).join(' / ')}°, most ${r.most.toFixed(2)}°, ${(r.ms / 1000).toFixed(1)} s computing per simulated s`);

describe('roll-out tail-sitter from parts (#122–#131)', () => {
  it('every version is clean: nothing overlaps unless joined, no warnings', () => {
    for (const lock of ['none', 'latch', 'overcentre'] as const) {
      const p = rolloutExample({ lock });
      expect(splitJoined(p, checkInterference(p)).overlaps).toEqual([]);
      expect(buildSimScene(p).warnings).toEqual([]);
    }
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
      console.log(`locks for 4 joints: latch +${((M('latch') - m0) * 1000).toFixed(1)} g, ${parts('latch') - parts('none')} parts, 4 springs, 4 pins; over-centre +${((M('overcentre') - m0) * 1000).toFixed(1)} g, ${parts('overcentre') - parts('none')} parts, 12 pins`);
    }
  });
});
