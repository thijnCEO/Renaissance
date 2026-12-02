// Mechanisms that emerge from parts + contact, never from a "hinge" label (owner prompts #32–#36).
// The pin hinge is built from ordinary parts (src/app/examples.ts pinHingeExample): leaves, hollow
// knuckles fused to them, a loose pin with clearance, stopper caps fused to the pin.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { pinHingeExample } from '../app/examples';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics, CONTACT_ACCURACY_MM } from './runtime';
import { checkInterference } from '../viewport/interference';
import type { Project } from '../core/model';

beforeAll(async () => { await initPhysics(); });

const play = (p: Project, seconds: number, each?: (sim: Simulation) => void) => {
  const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
  for (let i = 0; i < seconds * 60; i++) { sim.advance(1 / 60); each?.(sim); }
  return sim;
};
const pos = (sim: Simulation, id: string) => new THREE.Vector3().setFromMatrixPosition(sim.partMatrix(id)!);
/** top leaf angle from vertical in the hinge's plane, degrees (positive = to the left) */
const leafAngle = (sim: Simulation) => {
  const up = new THREE.Vector3(0, 1, 0).transformDirection(sim.partMatrix('top')!);
  return (Math.atan2(-up.x, up.y) * 180) / Math.PI;
};
/** distance of a point from the (fixed) pin axis line through (0,101,0) along Z */
const fromAxis = (v: THREE.Vector3) => Math.hypot(v.x, v.y - 101);

describe('pin hinge built from parts', () => {
  it('nothing in it is a preset mechanism: only fused joints', () => {
    const p = pinHingeExample();
    expect(p.joints!.every((j) => j.kind === 'fused')).toBe(true);
    expect(p.joints!.some((j) => j.a === 'pin' && j.b.startsWith('knuckle'))).toBe(false); // the pin is loose
  });

  it('is clean geometry: no part overlaps another unless they are fused (clearance is real)', () => {
    const p = pinHingeExample();
    const fusedPair = (a: string, b: string) => p.joints!.some((j) => (j.a === a && j.b === b) || (j.a === b && j.b === a));
    const bad = checkInterference(p).filter(([a, b]) => !fusedPair(a, b));
    expect(bad).toEqual([]);
  });

  it('gravity on: the tilted top leaf swings down, rests on the stop post and stays on the pin', () => {
    let maxAngle = 0, maxPinOff = 0, maxKnuckleOff = 0;
    const sim = play(pinHingeExample(), 3, (s) => {
      maxAngle = Math.max(maxAngle, leafAngle(s));
      maxPinOff = Math.max(maxPinOff, fromAxis(pos(s, 'pin')));
      maxKnuckleOff = Math.max(maxKnuckleOff, fromAxis(pos(s, 'knuckleTop')));
    });
    // geometry: the leaf (10 mm thick) comes to rest on the post's top corner at (−50, 160), i.e. (−50, 59)
    // from the pin → atan(50/59) − asin(5/77.3) ≈ 36.6°
    const contact = (Math.atan2(50, 59) - Math.asin(5 / Math.hypot(50, 59))) * 180 / Math.PI;
    expect(Math.abs(leafAngle(sim) - contact)).toBeLessThan(2.5);
    expect(maxAngle).toBeLessThan(contact + 3);                                  // never through the post
    expect(sim.bodySpeed(sim.scene.bodyOfPart.get('top')!).ang).toBeLessThan(0.5); // settled
    const slop = 0.5 + 2 * CONTACT_ACCURACY_MM;                                    // clearance + contact accuracy
    expect(maxPinOff).toBeLessThan(slop);                                          // pin stays in its knuckles
    expect(maxKnuckleOff).toBeLessThan(2 * slop);                                  // leaf stays on the pin
    sim.dispose();
  });

  const pinTravel = (o: Parameters<typeof pinHingeExample>[0]) => {
    const p = pinHingeExample(o);
    const s0 = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
    const pin0 = pos(s0, 'pin');
    s0.dispose();
    const sim = play(p, 3);
    const d = pos(sim, 'pin').distanceTo(pin0);
    sim.dispose();
    return d;
  };

  // KNOWN ENGINE LIMITATION (session 2, measured — see HANDOFF §0 and docs/plan.md "Sliding in a bore"):
  // physics says a loose steel pin in a 60°-sloped aluminium bore (μ ≈ 0.575 < tan 60° = 1.73) slides
  // out — hundreds of mm in half a second. Rapier holds it within ~5–30 mm, also in a bare Rapier world
  // with no Renaissance code, for faceted and round pins, 1/240–1/960 s steps, length units 1–0.05.
  // `it.fails` documents the gap and turns red the moment it is fixed (then make it a plain `it`).
  it.fails('no stoppers + axis sloped 60°, nothing leaning on the pin: the pin slides out', () => {
    expect(pinTravel({ stoppers: false, axisSlopeDeg: 60, stopPost: false, topLeaf: false })).toBeGreaterThan(30);
  });

  it('stoppers on + axis sloped 60°: the pin cannot slide out', () => {
    // axial play is 2.5 mm (stopper to knuckle end) + clearance + contact accuracy.
    // (Only meaningful once sliding works — see the limitation above.)
    expect(pinTravel({ stoppers: true, axisSlopeDeg: 60, stopPost: false, topLeaf: false })).toBeLessThan(2.5 + 0.5 + 3 * CONTACT_ACCURACY_MM);
  });

  it('the wrong way (pin through solid leaves) cannot exist: the collision check reports the pin', () => {
    const pairs = checkInterference(pinHingeExample({ solidLeaves: true }));
    const withPin = pairs.filter(([a, b]) => a === 'pin' || b === 'pin').map(([a, b]) => (a === 'pin' ? b : a)).sort();
    expect(withPin).toEqual(['bottom', 'top']);
  });
});
