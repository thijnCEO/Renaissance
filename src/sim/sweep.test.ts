// Continuous collision only where it is needed (engine track, Play speed): a fast thin part still can't pass through a
// thin plate, but a whole model flying through empty space isn't swept every step (that cost 3.6 ms per step).
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics, STEP } from './runtime';

beforeAll(async () => { await initPhysics(); });

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
};
const y = (sim: Simulation, id: string) => new THREE.Vector3().setFromMatrixPosition(sim.partMatrix(id)!).y;

/** A 1 mm aluminium square shot down at 30 m/s onto a fixed 1 mm plate 100 mm below. At 30 m/s it moves 15.6 mm per
 *  step (1/1920 s): between two steps it is above the plate, then below it, never touching it. */
const shot = () => {
  const p = emptyProject();
  add(p, { id: 'plate', shape: { kind: 'box', width: 200, height: 1, depth: 200, fillet: 0 }, position: [0, 0, 0], anchored: true });
  add(p, { id: 'chip', shape: { kind: 'box', width: 50, height: 1, depth: 50, fillet: 0 }, position: [0, 100, 0] });
  const scene = buildSimScene(p);
  const sim = new Simulation(scene, { gravity: 0, ground: false });
  const b = scene.bodyOfPart.get('chip')!, m = scene.bodies.find((x) => x.id === b)!.mass;
  sim.push(b, [0, -30 * m, 0]);
  return sim;
};

describe('continuous collision where a part could pass through something (SWEEP_FROM)', () => {
  it('a 1 mm chip at 30 m/s stops on a 1 mm plate; without the sweep it would pass straight through', () => {
    const sim = shot();
    let swept = 0;
    for (let i = 0; i < 30; i++) { sim.advance(1 / 600); swept = Math.max(swept, sim.sweeping); }
    expect(swept).toBe(1);
    expect(y(sim, 'chip')).toBeGreaterThan(0.5);   // on or above the plate's top (0.5 mm)
    sim.dispose();
    // the control: the same shot with the sweep switched off goes through (so the test above really tests the sweep)
    const off = shot();
    (off as unknown as { sweepFast: () => void }).sweepFast = () => {};
    for (let i = 0; i < 30; i++) off.advance(1 / 600);
    expect(y(off, 'chip')).toBeLessThan(-10);
    off.dispose();
  });

  it('a pinned pair flying at 10 m/s through empty space is not swept; it is once something lies in its path', () => {
    const p = emptyProject();
    add(p, { id: 'arm', shape: { kind: 'box', width: 100, height: 4, depth: 20, fillet: 0 }, position: [0, 500, 0] });
    add(p, { id: 'arm2', shape: { kind: 'box', width: 100, height: 4, depth: 20, fillet: 0 }, position: [100, 500, 0] });
    p.devices = [{ id: 'pin', kind: 'bearing', spec: '608-2rs', a: 'arm', b: 'arm2', point: [50, 0, 0], axis: [0, 0, 1], set: 0, on: true }];
    add(p, { id: 'wall', shape: { kind: 'box', width: 2, height: 200, depth: 200, fillet: 0 }, position: [800, 500, 0], anchored: true });
    const scene = buildSimScene(p);
    const sim = new Simulation(scene, { gravity: 0, ground: false });
    for (const id of ['arm', 'arm2']) { const b = scene.bodyOfPart.get(id)!; sim.push(b, [10 * scene.bodies.find((x) => x.id === b)!.mass, 0, 0]); }
    // 10 m/s = 5.2 mm per step; the wall is 650 mm ahead of the leading end: 0.065 s away
    let early = 0, late = 0;
    for (let t = 0; t < 0.05; t += STEP * 8) { sim.advance(STEP * 8); early = Math.max(early, sim.sweeping); }
    for (let t = 0; t < 0.03; t += STEP * 8) { sim.advance(STEP * 8); late = Math.max(late, sim.sweeping); }
    expect(early).toBe(0);
    expect(late).toBeGreaterThan(0);
    // and it hits the wall rather than passing it (wall's near face at x = 799 mm; the arm's far end 50 mm past its middle)
    for (let i = 0; i < 60; i++) sim.advance(1 / 600);
    expect(new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('arm2')!).x).toBeLessThan(800);
    sim.dispose();
  });
});
