import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, worldToLocal, type Part, type Project } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';

beforeAll(async () => { await initPhysics(); });

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
};

/** The owner's hinge: an upright hinge whose top leaf starts tilted 10° to the left. */
function hinge(withStop: boolean): Project {
  const p = emptyProject();
  // bottom leaf: fixed, upright, spans y 0..100 (10 mm thick in X, 50 mm deep in Z)
  add(p, { id: 'bottom', shape: { kind: 'box', width: 10, height: 100, depth: 50, fillet: 0 }, position: [0, 50, 0], anchored: true });
  // top leaf: hinged at the pin (0, 101, 0), axis Z, tilted 10° to the left (towards −X)
  const tilt = (10 * Math.PI) / 180;
  const centre = new THREE.Vector3(0, 50, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), tilt).add(new THREE.Vector3(0, 101, 0));
  add(p, { id: 'top', shape: { kind: 'box', width: 10, height: 100, depth: 50, fillet: 0 }, position: [centre.x, centre.y, 0], rotation: [0, 0, 10] });
  if (withStop) add(p, { id: 'stop', shape: { kind: 'box', width: 10, height: 160, depth: 60, fillet: 0 }, position: [-55, 80, 0], anchored: true });
  p.joints = [{ id: 'pin', a: 'bottom', b: 'top', kind: 'hinge', point: worldToLocal(p.nodes, 'bottom', [0, 101, 0]), axis: [0, 0, 1] }];
  return p;
}

/** Angle of the top leaf from vertical, degrees (positive = to the left). */
function leafAngle(sim: Simulation): number {
  const m = sim.partMatrix('top')!;
  const up = new THREE.Vector3(0, 1, 0).transformDirection(m);
  return (Math.atan2(-up.x, up.y) * 180) / Math.PI;
}

describe('Play mode: the hinge example', () => {
  it('gravity on: the tilted leaf swings down, hits the stop and does not pass through', () => {
    const sim = new Simulation(buildSimScene(hinge(true)), { gravity: 9.80665, ground: true });
    expect(leafAngle(sim)).toBeCloseTo(10, 3);
    let maxAngle = 0;
    for (let i = 0; i < 3 * 60; i++) { sim.advance(1 / 60); maxAngle = Math.max(maxAngle, leafAngle(sim)); }
    const final = leafAngle(sim);
    // geometric contact: the leaf's corner passes above the 160 mm post, so the leaf comes to rest on
    // the post's top edge (−50, 160): 40.3° to that point minus asin(5/77.3) = 3.7° for the leaf's half
    // thickness → 36.6°.
    const contact = (Math.atan2(50, 59) - Math.asin(5 / Math.hypot(50, 59))) * 180 / Math.PI;
    expect(final).toBeGreaterThan(contact - 1.5);
    expect(final).toBeLessThan(contact + 1.5);
    expect(maxAngle).toBeLessThan(40);             // never swung through the post
    expect(sim.bodySpeed(sim.scene.bodyOfPart.get('top')!).ang).toBeLessThan(0.5); // settled
    sim.dispose();
  });

  it('without the stop it keeps falling past horizontal (nothing to catch it)', () => {
    const sim = new Simulation(buildSimScene(hinge(false)), { gravity: 9.80665, ground: true });
    for (let i = 0; i < 2 * 60; i++) sim.advance(1 / 60);
    expect(leafAngle(sim)).toBeGreaterThan(90);
    sim.dispose();
  });

  it('a part that is not connected falls to the ground', () => {
    const p = emptyProject();
    add(p, { id: 'ball', shape: { kind: 'sphere', radius: 20 }, position: [0, 300, 0] });
    add(p, { id: 'floor', shape: { kind: 'box', width: 400, height: 10, depth: 400, fillet: 0 }, position: [0, 0, 0], anchored: true });
    const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: false });
    for (let i = 0; i < 2 * 60; i++) sim.advance(1 / 60);
    const y = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('ball')!).y;
    expect(y).toBeGreaterThan(20);   // resting on the floor (top at y = 5) …
    expect(y).toBeLessThan(30);      // … not floating, not fallen through
    sim.dispose();
  });

  it('a battery inside a hollow tube stays inside it (wall colliders)', () => {
    const p = emptyProject();
    add(p, { id: 'tube', shape: { kind: 'cylinder', radius: 45, length: 400 }, rotation: [0, 0, 90], position: [0, 60, 0], shell: { hollow: true, wall: 2, openEnds: true }, anchored: true });
    add(p, { id: 'bat', shape: { kind: 'box', width: 100, height: 30, depth: 30, fillet: 0 }, position: [0, 60, 0], massOverride: 0.5 });
    const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
    for (let i = 0; i < 2 * 60; i++) sim.advance(1 / 60);
    const y = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('bat')!).y;
    // tube inner bottom at y = 60 − 43 = 17 → battery centre ≈ 17 + 15 = 32 (it settles on the tube wall, not the floor)
    expect(y).toBeGreaterThan(28);
    expect(y).toBeLessThan(40);
    sim.dispose();
  });
});
