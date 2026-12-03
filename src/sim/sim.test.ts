import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics } from './runtime';

beforeAll(async () => { await initPhysics(); });

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
};

describe('Play mode: general behaviour', () => {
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

describe('legacy preset mechanisms', () => {
  it('an old "hinge" connection is ignored by Play, with a warning', () => {
    const p = emptyProject();
    add(p, { id: 'a', shape: { kind: 'box', width: 10, height: 10, depth: 10, fillet: 0 }, anchored: true });
    add(p, { id: 'b', shape: { kind: 'box', width: 10, height: 10, depth: 10, fillet: 0 }, position: [0, 30, 0] });
    p.joints = [{ id: 'h', a: 'a', b: 'b', kind: 'hinge', point: [0, 10, 0], axis: [0, 0, 1] }];
    const scene = buildSimScene(p);
    expect(scene.joints).toEqual([]);
    expect(scene.warnings.join(' ')).toMatch(/hinge.*ignores/);
    expect(scene.bodyOfPart.get('a')).not.toBe(scene.bodyOfPart.get('b'));
  });
});

describe('impossible sizes', () => {
  it('a part with a negative or zero size is left out of Play with a warning, instead of crashing the engine', async () => {
    const { emptyProject, ROOT } = await import('../core/model');
    const { buildSimScene: build, sizeOk } = await import('./simScene');
    expect(sizeOk({ kind: 'box', width: 10, height: -5, depth: 10, fillet: 0 })).toBe(false);
    expect(sizeOk({ kind: 'cone', radiusBottom: 10, radiusTop: 0, length: 20 })).toBe(true);
    const p = emptyProject();
    for (const [id, h] of [['ok', 10], ['bad', -5]] as const) { p.nodes[id] = { id, type: 'part', name: id, parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shape: { kind: 'box', width: 10, height: h, depth: 10, fillet: 0 }, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null } as never; p.children[ROOT].push(id); }
    const sc = build(p);
    expect(sc.bodyOfPart.has('bad')).toBe(false);
    expect(sc.warnings.some((w) => w.includes('size of zero or less'))).toBe(true);
    const sim = new Simulation(sc, { gravity: 9.81, ground: true }); sim.advance(0.05); sim.dispose();
  });
});
