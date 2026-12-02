// Mechanisms that emerge from parts + contact, never from a "hinge" label (owner prompts #32–#36).
// The pin hinge is built from ordinary parts (src/app/examples.ts pinHingeExample): leaves, hollow
// knuckles fused to them, a loose pin with clearance, stopper caps fused to the pin.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { pinHingeExample } from '../app/examples';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics, CONTACT_ACCURACY_MM } from './runtime';
import { checkInterference, splitJoined } from '../viewport/interference';
import type { Part, Project } from '../core/model';
import { cutsInto } from '../core/cuts';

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

  it('the knuckles are solid metal drilled through: the pin sits in real holes', () => {
    const p = pinHingeExample();
    for (const k of ['knuckleL', 'knuckleR', 'knuckleTop']) {
      expect((p.nodes[k] as Part).shell.hollow).toBe(false);
      expect(cutsInto(p, k)).toHaveLength(1);
    }
    // without the holes, the pin would sit inside solid knuckles — impossible, and reported
    const undrilled = pinHingeExample();
    for (const h of ['holeL', 'holeR', 'holeTop']) { delete undrilled.nodes[h]; undrilled.children.root = undrilled.children.root.filter((x) => x !== h); }
    const withPin = splitJoined(undrilled, checkInterference(undrilled)).overlaps.filter(([a, b]) => a === 'pin' || b === 'pin').map(([a, b]) => (a === 'pin' ? b : a)).sort();
    expect(withPin).toEqual(['knuckleL', 'knuckleR', 'knuckleTop']);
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

  // Friction decides, like in real life: a steel pin in an aluminium bore (μ ≈ 0.575) slides once the
  // slope's tangent beats μ — tan 60° = 1.73 slides, tan 20° = 0.36 holds.
  // (Session 2 fix: round pins collide as exact capsules; faceted pins caught on their edges and stuck.)
  it('no stoppers + axis sloped 60°, nothing leaning on the pin: the pin slides out', () => {
    expect(pinTravel({ stoppers: false, axisSlopeDeg: 60, stopPost: false, topLeaf: false })).toBeGreaterThan(30);
  });

  it('no stoppers + axis sloped only 20°: friction holds the pin (tan 20° < μ)', () => {
    expect(pinTravel({ stoppers: false, axisSlopeDeg: 20, stopPost: false, topLeaf: false })).toBeLessThan(3);
  });

  it('stoppers on + axis sloped 60°: the pin cannot slide out', () => {
    // axial play is 2.5 mm (stopper to knuckle end) + clearance + contact accuracy.
    expect(pinTravel({ stoppers: true, axisSlopeDeg: 60, stopPost: false, topLeaf: false })).toBeLessThan(2.5 + 0.5 + 3 * CONTACT_ACCURACY_MM);
  });

  it('the wrong way (pin through solid leaves) cannot exist: the collision check reports the pin', () => {
    const pairs = checkInterference(pinHingeExample({ solidLeaves: true }));
    const withPin = pairs.filter(([a, b]) => a === 'pin' || b === 'pin').map(([a, b]) => (a === 'pin' ? b : a)).sort();
    expect(withPin).toEqual(['bottom', 'top']);
  });

  it('collision report: fused knuckles/ears/leaves are "joined (intended)", the wrong-way pin is a real overlap', () => {
    const good = pinHingeExample();
    const g = splitJoined(good, checkInterference(good));
    expect(g.overlaps).toEqual([]);
    expect(g.joined.length).toBeGreaterThan(0);
    const bad = pinHingeExample({ solidLeaves: true });
    const b = splitJoined(bad, checkInterference(bad));
    expect(b.overlaps.some(([x, y]) => x === 'pin' || y === 'pin')).toBe(true);
  });

  // The hand (Play / pause): pull with a spring; how the part moves is up to contact physics.
  const pullFor = (p: Project, part: string, at: (sim: Simulation) => THREE.Vector3, to: (from: THREE.Vector3) => THREE.Vector3, seconds = 2) => {
    const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
    const from = at(sim);
    expect(sim.grab(part, [from.x, from.y, from.z])).toBe(true);
    const target = to(from);
    sim.pull([target.x, target.y, target.z]);
    for (let i = 0; i < seconds * 60; i++) sim.advance(1 / 60);
    return sim;
  };

  it('hand: pulling the top leaf sideways swings it about the pin — it stays on', () => {
    const sim = pullFor(pinHingeExample({ stopPost: false }), 'top', (s) => pos(s, 'top'), (f) => f.clone().add(new THREE.Vector3(80, -20, 0)));
    expect(leafAngle(sim)).toBeLessThan(-10);                                   // swung to the right
    expect(fromAxis(pos(sim, 'knuckleTop'))).toBeLessThan(2 * (0.5 + 2 * CONTACT_ACCURACY_MM)); // still on the pin
    sim.dispose();
  });

  it('hand: pulling the pin out along its axis — stoppers stop it; without them it comes out', () => {
    // The hand is a 1 Hz spring for a ≤100 g part: ≈ 4 N per metre of drag. The top leaf's weight presses
    // the pin, so friction holds it with ≈ 0.3–0.4 N (μ 0.575 × the share of ≈ 0.7 N the pin carries).
    // Dragging 80 mm (0.3 N) doesn't beat that — like a real stuck pin. Dragging 250 mm (≈ 1 N) does.
    const along = (f: THREE.Vector3) => f.clone().add(new THREE.Vector3(0, 0, 250));
    const withStops = pullFor(pinHingeExample(), 'pin', (s) => pos(s, 'pin'), along);
    expect(pos(withStops, 'pin').z).toBeLessThan(2.5 + 0.5 + 3 * CONTACT_ACCURACY_MM);
    withStops.dispose();
    const without = pullFor(pinHingeExample({ stoppers: false }), 'pin', (s) => pos(s, 'pin'), along);
    expect(pos(without, 'pin').z).toBeGreaterThan(30);
    without.dispose();
  });

  // Thin walls under hard levering (session 2's known limitation). A steel leaf is grabbed near its top and
  // dragged 600 mm away in 8 directions across the pin. Levered against the bottom leaf, the 1.5 mm wall of
  // its drilled knuckle presses on the pin many times harder than the hand pulls. Real steel holds; the sim
  // must too: the knuckle may not sink into the pin by more than contact accuracy plus a little give.
  it('hand: hard levering in any direction does not push the knuckle wall through the pin', () => {
    const worst: number[] = [];
    for (let k = 0; k < 8; k++) {
      const p = pinHingeExample({ stopPost: false });
      (p.nodes.top as Part).materialId = 'ss-304'; (p.nodes.knuckleTop as Part).materialId = 'ss-304';
      const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
      const m = sim.partMatrix('top')!;
      const grabAt = new THREE.Vector3().setFromMatrixPosition(m).add(new THREE.Vector3(0, 40, 0).applyMatrix4(new THREE.Matrix4().extractRotation(m)));
      sim.grab('top', [grabAt.x, grabAt.y, grabAt.z]);
      const a = (2 * Math.PI * k) / 8;
      const tgt = grabAt.clone().add(new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(600));
      sim.pull([tgt.x, tgt.y, tgt.z]);
      let pen = 0;
      for (let i = 0; i < 120; i++) {
        sim.advance(1 / 60);
        const kn = pos(sim, 'knuckleTop'), pin = pos(sim, 'pin');
        pen = Math.max(pen, Math.hypot(kn.x - pin.x, kn.y - pin.y) - 0.5); // beyond the 0.5 mm clearance
      }
      sim.dispose();
      worst.push(pen);
    }
    expect(Math.max(...worst)).toBeLessThan(0.5);
  });

  it('hand: parts fixed in place cannot be grabbed', () => {
    const sim = new Simulation(buildSimScene(pinHingeExample()), { gravity: 9.80665, ground: true });
    expect(sim.grab('bottom', [0, 50, 0])).toBe(false);
    sim.dispose();
  });
});
