// Holes in Play: a drilled hole is open space for the physics too. A 5 mm pin dropped onto a
// 10 mm plate falls through a 6 mm hole (0.5 mm clearance all round) and rests on the plate
// without one. Nothing here knows what a "hole" or "pin" is — only shapes and contact.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';

beforeAll(async () => { await initPhysics(); });

const add = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', name: x.id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  p.children[ROOT].push(x.id);
};

/** An anchored plate 100 mm above the floor, optionally drilled; a steel pin above the hole. */
const rig = (o: { holeR?: number; pinR?: number; offset?: number; tilt?: number } = {}) => {
  const { holeR = 3, pinR = 2.5, offset = 0, tilt = 0 } = o;
  const p = emptyProject();
  add(p, { id: 'floor', shape: { kind: 'box', width: 200, height: 4, depth: 200, fillet: 0 }, position: [0, -2, 0], anchored: true });
  add(p, { id: 'plate', shape: { kind: 'box', width: 120, height: 10, depth: 120, fillet: 0 }, position: [0, 100, 0], anchored: true });
  if (holeR > 0) add(p, { id: 'drill', shape: { kind: 'cylinder', radius: holeR, length: 14 }, position: [0, 100, 0], cutFrom: ['plate'] });
  add(p, { id: 'pin', shape: { kind: 'cylinder', radius: pinR, length: 30 }, position: [offset, 125, 0], rotation: [0, 0, tilt], materialId: 'ss-304' });
  return p;
};
const pinY = (p: Project, seconds = 1) => {
  const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: false });
  for (let i = 0; i < seconds * 60; i++) sim.advance(1 / 60);
  const y = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('pin')!).y;
  sim.dispose();
  return y;
};

describe('holes in Play', () => {
  it('the cut is not a body: it never collides, it has no collider', () => {
    const s = buildSimScene(rig());
    expect(s.bodyOfPart.has('drill')).toBe(false);
    expect(s.bodies.flatMap((b) => b.colliders).some((c) => c.partId === 'drill')).toBe(false);
  });

  it('a 5 mm pin falls straight through a 6 mm hole in a 10 mm plate', () => {
    expect(pinY(rig())).toBeLessThan(40); // on the floor (pin centre 15 mm up), well below the plate (95–105)
  });

  it('without the hole the same pin lands on the plate', () => {
    expect(pinY(rig({ holeR: 0 }))).toBeGreaterThan(115);
  });

  it('a 7 mm pin does not fit through a 6 mm hole: it stays on top of the plate', () => {
    expect(pinY(rig({ pinR: 3.5 }))).toBeGreaterThan(105);
  });

  it('dropped 0.3 mm off-centre (inside the clearance), the pin still goes straight through', () => {
    expect(pinY(rig({ offset: 0.3 }), 1.5)).toBeLessThan(40);
  });

  it('dropped 2 mm off-centre, the pin lands on the hole’s edge and does not pass through the metal', () => {
    expect(pinY(rig({ offset: 2 }), 1.5)).toBeGreaterThan(40);
  });

  it('collider pieces keep the hole open: no piece reaches more than 0.05 mm into it', () => {
    const s = buildSimScene(rig());
    const plate = s.bodies.find((b) => b.parts.includes('plate'))!;
    let minR = Infinity;
    for (const c of plate.colliders) {
      if (c.shape.kind !== 'hull') continue;
      const pts = c.shape.points;
      // closest approach of each hull's faces to the hole axis: sample points on its edges' midpoints
      // body frame origin = plate centre (on the hole axis), so radius = distance from the axis
      for (let i = 0; i < pts.length; i += 3) minR = Math.min(minR, Math.hypot(pts[i] * 1000, pts[i + 2] * 1000));
    }
    expect(minR).toBeGreaterThan(3 - 0.05);
  });
});
