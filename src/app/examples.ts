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

export interface TurbineOptions {
  /** blade angle from the plane it spins in, degrees: 0 = flat to the wind, 90 = edge-on; negative = the
   *  other way round */
  pitchDeg?: number;
  blades?: number;
  /** wind in Play, m/s (blows along +X, straight at the rotor) */
  wind?: number;
}

/**
 * Owner's test #45: a small wind turbine made only of parts. Three flat aluminium blades fused to a hub
 * on a steel shaft that turns in a fixed tube (0.5 mm clearance) with two stoppers so it can't slide
 * out. Nothing tells it to spin: air pushes on the blades' faces, the shaft's contact with the tube
 * carries the rest. Axis along X, the wind blows along +X.
 */
export function turbineExample(o: TurbineOptions = {}): Project {
  const { pitchDeg = 30, blades = 3, wind = 8 } = o;
  const p = emptyProject();
  p.name = `Turbine from parts (blades at ${pitchDeg}°)`;
  const D = Math.PI / 180, Y = 300;
  const pose = (pos: THREE.Vector3, q: THREE.Quaternion): Pick<Part, 'position' | 'rotation'> => {
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return { position: [pos.x, pos.y, pos.z], rotation: [e.x / D, e.y / D, e.z / D] };
  };
  const alongX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 90 * D); // a cylinder's Y axis → X
  let n = 0;
  const fuse = (a: string, b: string, at: THREE.Vector3) => (p.joints ??= []).push({ id: `j${n++}`, a, b, kind: 'fused', point: worldToLocal(p.nodes, a, [at.x, at.y, at.z]) });
  part(p, { id: 'tube', name: 'Bearing tube', shape: { kind: 'cylinder', radius: 7, length: 30 }, shell: { hollow: true, wall: 2, openEnds: true }, ...pose(new THREE.Vector3(0, Y, 0), alongX), anchored: true, materialId: 'brass-c360' });
  part(p, { id: 'shaft', name: 'Shaft Ø9 (0.5 mm clearance)', shape: { kind: 'cylinder', radius: 4.5, length: 80 }, ...pose(new THREE.Vector3(-10, Y, 0), alongX), materialId: 'ss-304' });
  for (const [id, x] of [['stopFront', -16.5], ['stopBack', 16.5]] as const) {
    part(p, { id, name: `Stopper ${id === 'stopFront' ? 'front' : 'back'}`, shape: { kind: 'cylinder', radius: 9, length: 2 }, ...pose(new THREE.Vector3(x, Y, 0), alongX), materialId: 'ss-304' });
    fuse('shaft', id, new THREE.Vector3(x, Y, 0));
  }
  part(p, { id: 'hub', name: 'Hub', shape: { kind: 'cylinder', radius: 15, length: 10 }, ...pose(new THREE.Vector3(-45, Y, 0), alongX) });
  fuse('shaft', 'hub', new THREE.Vector3(-45, Y, 0));
  for (let k = 0; k < blades; k++) {
    const phi = (k * 360) / blades;
    // a blade: 200 mm long (radial, its Y), 40 mm chord (its X), 2 mm thick; turned about its own length
    // so its chord sits pitchDeg out of the spinning plane, then placed at angle phi around the axis
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), phi * D)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (90 - pitchDeg) * D));
    const c = new THREE.Vector3(0, 112, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), phi * D).add(new THREE.Vector3(-45, Y, 0));
    const id = `blade${k}`;
    part(p, { id, name: `Blade ${k + 1}`, shape: { kind: 'box', width: 40, height: 200, depth: 2, fillet: 0 }, ...pose(c, q) });
    fuse('hub', id, new THREE.Vector3(0, 13, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), phi * D).add(new THREE.Vector3(-45, Y, 0)));
  }
  // a stand: a post from a floor up to the tube, so the blades turn clear of the ground
  part(p, { id: 'post', name: 'Stand post', shape: { kind: 'box', width: 20, height: Y - 7, depth: 20, fillet: 0 }, position: [0, (Y - 7) / 2, 0], anchored: true, materialId: 'birch-ply' });
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 600, height: 20, depth: 600, fillet: 0 }, position: [0, -10, 0], anchored: true, materialId: 'birch-ply' });
  p.environment.airspeed = 0;
  p.environment.wind = { speed: wind, toward: 0 };
  return p;
}

/**
 * The wing the air tests measure (src/kernel/aero.test.ts): 300 mm chord × 900 mm span, in a 20 m/s wind at
 * `aoa`. Read World → Lift & drag. Outline NACA code, or null for a flat 6 mm sheet; `holes` drills Ø80 mm holes.
 */
export function wingTestExample(code: string | null, aoa: number, holes = 0): Project {
  const p = emptyProject();
  p.name = `Test wing ${code ? `NACA ${code}` : 'flat 6 mm sheet'} at ${aoa}°${holes ? `, ${holes} holes` : ''}`;
  const shape = code
    ? { kind: 'profile' as const, length: 900, outline: { from: 'naca' as const, code, chord: 300 } }
    : { kind: 'box' as const, width: 300, height: 6, depth: 900, fillet: 0 };
  part(p, { id: 'w', name: code ? `Wing NACA ${code}` : 'Flat sheet', shape, materialId: 'xps' });
  for (let i = 0; i < holes; i++) part(p, { id: `h${i}`, name: `Hole Ø80 ${i + 1}`, shape: { kind: 'cylinder', radius: 40, length: 80 }, position: [code ? 120 : 0, 0, -300 + (600 * i) / Math.max(1, holes - 1)], cutFrom: ['w'] });
  p.environment.airspeed = 20; p.environment.angleOfAttack = aoa;
  return p;
}

/**
 * Owner's thought experiment: a 10 kg steel ball on a 1 m aluminium rod of 3 mm radius, held out sideways
 * from a fixed post. In real life the rod bends down and snaps (bending stress ≈ 4.6 GPa vs 276 MPa yield).
 * The structure readout (Mass / World) already says so; Play does not bend or break parts yet (plan step 1b).
 */
export function ballOnRodExample(): Project {
  const p = emptyProject();
  p.name = 'Test: 10 kg ball on a Ø6 mm × 1 m aluminium rod';
  const Y = 1200, r = 67;   // a 67 mm steel ball weighs ≈ 10 kg
  part(p, { id: 'post', name: 'Post', shape: { kind: 'box', width: 60, height: Y + 60, depth: 60, fillet: 0 }, position: [0, (Y + 60) / 2, 0], anchored: true, materialId: 'ss-304' });
  part(p, { id: 'rod', name: 'Rod Ø6 mm × 1 m', shape: { kind: 'cylinder', radius: 3, length: 1000 }, position: [530, Y, 0], rotation: [0, 0, 90] });
  part(p, { id: 'ball', name: 'Steel ball ≈ 10 kg', shape: { kind: 'sphere', radius: r }, position: [1030 + r - 10, Y, 0], materialId: 'ss-304' });
  (p.joints ??= []).push(
    { id: 'j0', a: 'post', b: 'rod', kind: 'fused', point: [30, Y - (Y + 60) / 2, 0] },
    { id: 'j1', a: 'rod', b: 'ball', kind: 'fused', point: [0, -500, 0] },
  );
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 2600, height: 20, depth: 800, fillet: 0 }, position: [700, -10, 0], anchored: true, materialId: 'birch-ply' });
  p.environment.airspeed = 0;
  return p;
}

export const EXAMPLES: { id: string; label: string; build: () => Project }[] = [
  { id: 'pin-hinge', label: 'Pin hinge, built from parts', build: () => pinHingeExample() },
  { id: 'pin-hinge-no-stoppers', label: 'Pin hinge, no stoppers, axis tilted 60°', build: () => pinHingeExample({ stoppers: false, axisSlopeDeg: 60, stopPost: false }) },
  { id: 'drop', label: 'Sheet and ball let go from 5 m', build: () => dropExample() },
  { id: 'drop-tilted', label: 'Sheet tilted 30° and ball let go from 5 m', build: () => dropExample({ tiltDeg: 30 }) },
  { id: 'turbine', label: 'Turbine from parts, 8 m/s wind', build: () => turbineExample() },
  { id: 'turbine-flat', label: 'Turbine with flat blades (0°), 8 m/s wind', build: () => turbineExample({ pitchDeg: 0 }) },
  { id: 'test-wing-2412', label: 'Test: NACA 2412 wing at 4°, 20 m/s (World → Lift & drag)', build: () => wingTestExample('2412', 4) },
  { id: 'test-wing-0012-stall', label: 'Test: NACA 0012 wing at 16° — past stall', build: () => wingTestExample('0012', 16) },
  { id: 'test-flat-holes', label: 'Test: flat sheet at 4° with three Ø80 mm holes', build: () => wingTestExample(null, 4, 3) },
  { id: 'test-ball-rod', label: 'Test: 10 kg ball on a Ø6 mm aluminium rod', build: () => ballOnRodExample() },
  { id: 'pin-knuckles-no-leaf', label: 'Loose pin in knuckles, no stoppers, axis tilted 60°', build: () => pinHingeExample({ stoppers: false, axisSlopeDeg: 60, stopPost: false, topLeaf: false }) },
];
