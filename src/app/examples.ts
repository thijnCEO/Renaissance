// Ready-made scenes to learn from. They use only ordinary parts and
// connections — nothing here is special-cased by the simulation.

import * as THREE from 'three';
import { emptyProject, ROOT, worldToLocal, type Part, type Project } from '../core/model';

const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'name' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  p.children[x.parentId ?? ROOT] ??= [];
  p.children[x.parentId ?? ROOT].push(x.id);
};

export interface PinHingeOptions {
  /** caps fused to both ends of the pin, so it can't slide out */
  stoppers?: boolean;
  /** tilt the whole hinge about X so the pin axis slopes this many degrees (0 = level pin) */
  axisSlopeDeg?: number;
  /** a post that catches the top leaf */
  stopPost?: boolean;
  /** radial gap between pin and knuckle bore, mm */
  clearance?: number;
  /** negative control: no knuckles — the pin goes straight through solid leaves (can't exist in real life) */
  solidLeaves?: boolean;
  /** leave out the top leaf + its knuckle (so nothing leans on the pin) */
  topLeaf?: boolean;
}

/**
 * A hinge built the way a real one is — from ordinary parts, nothing labelled "hinge":
 * two leaves, solid round knuckles fused to each leaf and **drilled** through (each knuckle has a
 * cylinder of empty space — a cut — through its axis), a loose steel pin through the holes with a
 * little clearance, and caps ("stoppers") fused to the pin ends. The top leaf starts tilted 10° to
 * the left. Whether it swings, stays on, or falls off is decided by contact physics.
 * Pin axis = world Z through (0, 101, 0) before tilting.
 */
export function pinHingeExample(o: PinHingeOptions = {}): Project {
  const { stoppers = true, axisSlopeDeg = 0, stopPost = true, clearance = 0.5, solidLeaves = false, topLeaf = true } = o;
  const p = emptyProject();
  p.name = 'Pin hinge (built from parts)';
  const P = new THREE.Vector3(0, 101, 0);
  const tiltQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (axisSlopeDeg * Math.PI) / 180);
  const D = Math.PI / 180;
  // place a part given its pose in the untilted hinge frame
  const at = (pos: THREE.Vector3, rotDeg: [number, number, number] = [0, 0, 0]): Pick<Part, 'position' | 'rotation'> => {
    const w = pos.clone().sub(P).applyQuaternion(tiltQ).add(P);
    const q = tiltQ.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(rotDeg[0] * D, rotDeg[1] * D, rotDeg[2] * D, 'XYZ')));
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return { position: [w.x, w.y, w.z], rotation: [e.x / D, e.y / D, e.z / D] };
  };
  const tw = (v: THREE.Vector3): [number, number, number] => { const w = v.clone().sub(P).applyQuaternion(tiltQ).add(P); return [w.x, w.y, w.z]; };
  let n = 0;
  const fuse = (a: string, b: string, world: THREE.Vector3) =>
    (p.joints ??= []).push({ id: `j${n++}`, a, b, kind: 'fused', point: worldToLocal(p.nodes, a, tw(world)) });

  const knuckleR = 4.5, holeR = 3, pinR = holeR - clearance;
  const knuckle = (length: number) => ({ shape: { kind: 'cylinder' as const, radius: knuckleR, length } });
  // a drilled hole: a cylinder of empty space through the knuckle's axis, a little longer than the knuckle
  const drill = (id: string, into: string, length: number, z: number) =>
    part(p, { id, name: `Hole Ø${2 * holeR} in ${p.nodes[into].name.toLowerCase()}`, shape: { kind: 'cylinder', radius: holeR, length: length + 2 }, ...at(new THREE.Vector3(0, 101, z), [90, 0, 0]), cutFrom: [into] });
  const lean = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), 10 * D); // top leaf direction

  part(p, { id: 'base', name: 'Base plate', shape: { kind: 'box', width: 200, height: 10, depth: 120, fillet: 2 }, ...at(new THREE.Vector3(-30, -5, 0)), anchored: true, materialId: 'birch-ply' });
  if (solidLeaves) {
    // the wrong way: leaves meet at the pin and the pin passes through their solid material
    part(p, { id: 'bottom', name: 'Bottom leaf', shape: { kind: 'box', width: 10, height: 101, depth: 50, fillet: 0 }, ...at(new THREE.Vector3(0, 50.5, 0)), anchored: true });
    part(p, { id: 'top', name: 'Top leaf (10° left)', shape: { kind: 'box', width: 10, height: 100, depth: 50, fillet: 0 }, ...at(lean.clone().multiplyScalar(50).add(P), [0, 0, 10]) });
    part(p, { id: 'pin', name: 'Pin', shape: { kind: 'cylinder', radius: 2.5, length: 55 }, ...at(P.clone(), [90, 0, 0]), materialId: 'ss-304' });
    fuse('base', 'bottom', new THREE.Vector3(0, 0, 0));
  } else {
    // bottom leaf (fixed): 50 deep, stops 1.5 mm short of the top knuckle (well above contact accuracy, so
    // the swinging knuckle never rubs on it); two knuckles at its ends, joined by small ears
    part(p, { id: 'bottom', name: 'Bottom leaf', shape: { kind: 'box', width: 10, height: 95, depth: 50, fillet: 0 }, ...at(new THREE.Vector3(0, 47.5, 0)), anchored: true });
    fuse('base', 'bottom', new THREE.Vector3(0, 0, 0));
    for (const z of [-20, 20]) {
      const k = `knuckle${z < 0 ? 'L' : 'R'}`, ear = `ear${z < 0 ? 'L' : 'R'}`;
      part(p, { id: k, name: `Bottom knuckle ${z < 0 ? 'left' : 'right'}`, ...knuckle(10), ...at(new THREE.Vector3(0, 101, z), [90, 0, 0]) });
      drill(`hole${z < 0 ? 'L' : 'R'}`, k, 10, z);
      part(p, { id: ear, name: `Ear ${z < 0 ? 'left' : 'right'}`, shape: { kind: 'box', width: 6, height: 3, depth: 10, fillet: 0 }, ...at(new THREE.Vector3(0, 96, z)) });
      fuse('bottom', ear, new THREE.Vector3(0, 95, z));
      fuse(ear, k, new THREE.Vector3(0, 97, z));
    }
    // top leaf: only as deep as its knuckle (24 mm), so it clears the bottom knuckles; starts 4 mm from the axis
    if (topLeaf) {
      part(p, { id: 'top', name: 'Top leaf (10° left)', shape: { kind: 'box', width: 10, height: 100, depth: 24, fillet: 0 }, ...at(lean.clone().multiplyScalar(54).add(P), [0, 0, 10]) });
      part(p, { id: 'knuckleTop', name: 'Top knuckle', ...knuckle(24), ...at(P.clone(), [90, 0, 0]) });
      drill('holeTop', 'knuckleTop', 24, 0);
      fuse('top', 'knuckleTop', lean.clone().multiplyScalar(4.25).add(P));
    }
    // the loose pin: no connection to anything — it is held only by the holes around it
    part(p, { id: 'pin', name: `Pin (${clearance} mm clearance)`, shape: { kind: 'cylinder', radius: pinR, length: 55 }, ...at(P.clone(), [90, 0, 0]), materialId: 'ss-304' });
    if (stoppers) for (const z of [-28.5, 28.5]) {
      const id = `stopper${z < 0 ? 'L' : 'R'}`;
      part(p, { id, name: `Stopper ${z < 0 ? 'left' : 'right'}`, shape: { kind: 'cylinder', radius: knuckleR, length: 2 }, ...at(new THREE.Vector3(0, 101, z), [90, 0, 0]), materialId: 'ss-304' });
      fuse('pin', id, new THREE.Vector3(0, 101, z));
    }
  }
  if (stopPost) {
    part(p, { id: 'post', name: 'Stop post', shape: { kind: 'box', width: 10, height: 160, depth: 60, fillet: 0 }, ...at(new THREE.Vector3(-55, 80, 0)), anchored: true, materialId: 'pla' });
    fuse('base', 'post', new THREE.Vector3(-55, 0, 0));
  }
  return p;
}

/** Owner's test #59: a flat aluminium sheet and an aluminium ball let go from the same height. Only parts;
 *  air pushes on their faces. Optional: the sheet tilted (it drifts), or edge-down. */
export function dropExample(o: { tiltDeg?: number } = {}): Project {
  const p = emptyProject();
  part(p, { id: 'sheet', name: 'Sheet 300 × 300 × 1 mm', shape: { kind: 'box', width: 300, height: 1, depth: 300, fillet: 0 }, position: [-250, 5000, 0], rotation: [0, 0, o.tiltDeg ?? 0] });
  part(p, { id: 'ball', name: 'Ball Ø40 mm', shape: { kind: 'sphere', radius: 20 }, position: [250, 5000, 0] });
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 1200, height: 20, depth: 800, fillet: 0 }, position: [0, -10, 0], anchored: true, materialId: 'birch-ply' });
  p.environment.airspeed = 0;
  return p;
}

export const EXAMPLES: { id: string; label: string; build: () => Project }[] = [
  { id: 'pin-hinge', label: 'Pin hinge, built from parts', build: () => pinHingeExample() },
  { id: 'pin-hinge-no-stoppers', label: 'Pin hinge, no stoppers, axis tilted 60°', build: () => pinHingeExample({ stoppers: false, axisSlopeDeg: 60, stopPost: false }) },
  { id: 'drop', label: 'Sheet and ball let go from 5 m', build: () => dropExample() },
  { id: 'drop-tilted', label: 'Sheet tilted 30° and ball let go from 5 m', build: () => dropExample({ tiltDeg: 30 }) },
  { id: 'pin-knuckles-no-leaf', label: 'Loose pin in knuckles, no stoppers, axis tilted 60°', build: () => pinHingeExample({ stoppers: false, axisSlopeDeg: 60, stopPost: false, topLeaf: false }) },
];
