import { it, expect } from 'vitest';
import { emptyProject, ROOT, worldToLocal, type Part } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';

// Regression: rounded boxes (many near-duplicate hull points) once crashed Play in the browser
// with "expected instance of p". Rounded boxes now use exact round-cuboid colliders.
it('rounded boxes, a rotated rod and fused parts build and run without errors', async () => {
  await initPhysics();
  const p = emptyProject();
  const add = (x: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
    p.nodes[x.id] = { name: x.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
    p.children[ROOT].push(x.id);
  };
  add({ id: 'base', shape: { kind: 'box', width: 200, height: 10, depth: 120, fillet: 2 }, position: [0, -5, 0], anchored: true });
  add({ id: 'post', shape: { kind: 'box', width: 10, height: 100, depth: 50, fillet: 1 }, position: [0, 50, 0] });
  add({ id: 'rod', shape: { kind: 'cylinder', radius: 2.5, length: 56 }, position: [0, 101, 0], rotation: [90, 0, 0] });
  add({ id: 'hex', shape: { kind: 'cylinder', radius: 10, length: 30, sides: 6 }, position: [60, 15, 0] });
  add({ id: 'wing', shape: { kind: 'profile', length: 200, outline: { from: 'naca', code: '2412', chord: 120 } }, position: [-60, 40, 0] });
  p.joints = [
    { id: 'a', a: 'base', b: 'post', kind: 'fused', point: worldToLocal(p.nodes, 'base', [0, 0, 0]) },
    { id: 'b', a: 'post', b: 'rod', kind: 'press', point: worldToLocal(p.nodes, 'post', [0, 101, 0]) },
  ];
  const sim = new Simulation(buildSimScene(p), { gravity: 9.81, ground: true });
  for (let i = 0; i < 30; i++) sim.advance(1 / 60);
  expect(sim.time).toBeGreaterThan(0.49);
  expect(sim.warnings).toEqual([]);
  sim.dispose();
});
