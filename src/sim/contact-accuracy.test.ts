// How closely Play resolves contact between parts: a loose pin resting in a hollow tube (a bore).
// Geometry says the pin's centre rests (bore radius − pin radius) below the tube's centre. The
// simulation must land within CONTACT_ACCURACY_MM of that, for small and large parts alike —
// otherwise a 0.5 mm hinge clearance would be meaningless.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import { emptyProject, ROOT, type Part, type Project } from '../core/model';
import { buildSimScene } from './simScene';
import { Simulation, initPhysics, CONTACT_ACCURACY_MM } from './runtime';

beforeAll(async () => { await initPhysics(); });

const add = (p: Project, part: Partial<Part> & Pick<Part, 'id' | 'shape'>) => {
  p.nodes[part.id] = { name: part.id, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...part } as Part;
  p.children[ROOT].push(part.id);
};

function restDepth(tubeR: number, wall: number, clearance: number) {
  const p = emptyProject();
  const pinR = tubeR - wall - clearance;
  add(p, { id: 'tube', shape: { kind: 'cylinder', radius: tubeR, length: 4 * tubeR }, shell: { hollow: true, wall, openEnds: true }, position: [0, 100, 0], rotation: [90, 0, 0], anchored: true });
  add(p, { id: 'pin', shape: { kind: 'cylinder', radius: pinR, length: 6 * tubeR }, position: [0, 100, 0], rotation: [90, 0, 0], materialId: 'ss-304' });
  const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
  for (let i = 0; i < 60; i++) sim.advance(1 / 60);
  const c = new THREE.Vector3().setFromMatrixPosition(sim.partMatrix('pin')!);
  sim.dispose();
  return { sank: 100 - c.y, expected: clearance, sideways: Math.abs(c.x) };
}

describe('contact accuracy (pin resting in a bore)', () => {
  for (const [tubeR, wall, clearance] of [[4.5, 1.5, 0.5], [10, 3, 0.25], [10, 3, 0.5], [10, 3, 2], [25, 3, 1]] as const) {
    it(`tube r ${tubeR} mm, wall ${wall} mm, clearance ${clearance} mm`, () => {
      const r = restDepth(tubeR, wall, clearance);
      const proc = (globalThis as { process?: { env: Record<string, string | undefined>; stderr: { write(s: string): void } } }).process;
      if (proc?.env.REPORT) proc.stderr.write(`ACC r${tubeR} c${clearance}: sank ${r.sank.toFixed(3)} expected ${r.expected} err ${(r.sank - r.expected).toFixed(3)} side ${r.sideways.toFixed(3)}\n`);
      expect(Math.abs(r.sank - r.expected)).toBeLessThan(CONTACT_ACCURACY_MM);
      expect(r.sideways).toBeLessThan(clearance + CONTACT_ACCURACY_MM);
    });
  }
});
