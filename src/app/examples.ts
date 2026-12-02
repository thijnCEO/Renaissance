// Ready-made scenes to learn from. They use only ordinary parts and
// connections — nothing here is special-cased by the simulation.

import * as THREE from 'three';
import { emptyProject, ROOT, worldToLocal, type Part, type Project } from '../core/model';

const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'name' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  p.children[x.parentId ?? ROOT] ??= [];
  p.children[x.parentId ?? ROOT].push(x.id);
};

/** An upright hinge whose top leaf starts 10° to the left, with a stop post to catch it. */
export function hingeExample(): Project {
  const p = emptyProject();
  p.name = 'Hinge test';
  part(p, { id: 'base', name: 'Base plate', shape: { kind: 'box', width: 200, height: 10, depth: 120, fillet: 2 }, position: [-30, -5, 0], anchored: true, materialId: 'birch-ply' });
  part(p, { id: 'bottom', name: 'Bottom leaf', shape: { kind: 'box', width: 10, height: 100, depth: 50, fillet: 1 }, position: [0, 50, 0], anchored: true });
  const c = new THREE.Vector3(0, 50, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), (10 * Math.PI) / 180).add(new THREE.Vector3(0, 101, 0));
  part(p, { id: 'top', name: 'Top leaf (10° left)', shape: { kind: 'box', width: 10, height: 100, depth: 50, fillet: 1 }, position: [c.x, c.y, 0], rotation: [0, 0, 10] });
  part(p, { id: 'pin', name: 'Pin', shape: { kind: 'cylinder', radius: 2.5, length: 56 }, position: [0, 101, 0], rotation: [90, 0, 0], materialId: 'ss-304' });
  part(p, { id: 'stop', name: 'Stop post', shape: { kind: 'box', width: 10, height: 160, depth: 60, fillet: 1 }, position: [-55, 80, 0], anchored: true, materialId: 'pla' });
  p.joints = [
    { id: 'j-pin', a: 'bottom', b: 'pin', kind: 'press', point: worldToLocal(p.nodes, 'bottom', [0, 101, 0]) },
    { id: 'j-hinge', a: 'pin', b: 'top', kind: 'hinge', point: worldToLocal(p.nodes, 'pin', [0, 101, 0]), axis: [0, 1, 0] },
    { id: 'j-base', a: 'base', b: 'bottom', kind: 'fused', point: worldToLocal(p.nodes, 'base', [0, 0, 0]) },
  ];
  return p;
}

export const EXAMPLES: { id: string; label: string; build: () => Project }[] = [
  { id: 'hinge', label: 'Hinge test (gravity + collision)', build: hingeExample },
];
