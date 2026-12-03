// Ready-made scenes to learn from. They use only ordinary parts and
// connections — nothing here is special-cased by the simulation.

import * as THREE from 'three';
import { m3 } from '../core/math';
import { componentById, insertComponent } from '../components/catalog';
import { SPRINGS, TORSION_SPRINGS } from '../components/specs';
import { findContact } from '../viewport/contacts';
import { pathLength as pathLengthOf } from '../sim/linePath';
import { rolloutExample } from './rollout';
import { MECHANISM_EXAMPLES } from './mechanisms';
import { emptyProject, ROOT, worldToLocal, worldTransform, type Part, type Project } from '../core/model';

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
  /** how the shaft's surface is prepared (default oiled: a dry one rattles itself to a crawl above ≈ 600 rpm) */
  shaftSurface?: Part['surface'];
}

/**
 * Owner's test #45: a small wind turbine made only of parts. Three flat aluminium blades fused to a hub
 * on a steel shaft that turns in a fixed tube (0.1 mm clearance, oiled: with 0.5 mm it circles in its bearing above 750 rpm) with two stoppers so it can't slide
 * out. Nothing tells it to spin: air pushes on the blades' faces, the shaft's contact with the tube
 * carries the rest. Axis along X, the wind blows along +X.
 */
export function turbineExample(o: TurbineOptions = {}): Project {
  const { pitchDeg = 30, blades = 3, wind = 8, shaftSurface = 'lubricated' } = o;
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
  part(p, { id: 'tube', name: 'Bearing tube', shape: { kind: 'cylinder', radius: 7, length: 30 }, shell: { hollow: true, wall: 2.4, openEnds: true }, ...pose(new THREE.Vector3(0, Y, 0), alongX), anchored: true, materialId: 'brass-c360' });
  part(p, { id: 'shaft', name: 'Shaft Ø9, oiled (0.1 mm clearance)', surface: shaftSurface, shape: { kind: 'cylinder', radius: 4.5, length: 80 }, ...pose(new THREE.Vector3(-10, Y, 0), alongX), materialId: 'ss-304' });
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
 * A jet engine's layout, built only from parts (owner #91): spinner, two titanium compressor stages, a
 * combustion liner, one Inconel turbine stage, all on one steel shaft that turns in two bearings; a fixed
 * casing and a narrowing nozzle on stands. Air blows in at the front (+X).
 *
 * What it does today, from physics alone: the rotor turns in its bearings when air pushes on its pitched
 * blades — a windmill, like the turbine example. What it can't do yet (and nothing fakes it): squeeze the
 * air (compressible flow), burn fuel to heat it, or let the rotor and the casing share one airflow — so it
 * makes no thrust of its own. Those are plan items 1c and 5; this model is their test.
 */
export function jetEngineExample(o: { wind?: number; stages?: ('c1' | 'c2' | 't1')[] } = {}): Project {
  const { wind = 15, stages = ['c1', 'c2', 't1'] } = o;
  const p = emptyProject();
  p.name = 'Jet engine layout from parts';
  const D = Math.PI / 180, Y = 260;
  const X = new THREE.Vector3(1, 0, 0);
  const pose = (pos: THREE.Vector3, q: THREE.Quaternion): Pick<Part, 'position' | 'rotation'> => {
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return { position: [pos.x, pos.y, pos.z], rotation: [e.x / D, e.y / D, e.z / D] };
  };
  // a round part's own axis is its Y; turned onto X: its −Y end faces +X (downstream)
  const alongX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 90 * D);
  const at = (x: number) => new THREE.Vector3(x, Y, 0);
  let n = 0;
  const fuse = (a: string, b: string, w: THREE.Vector3) => (p.joints ??= []).push({ id: `j${n++}`, a, b, kind: 'fused', point: worldToLocal(p.nodes, a, [w.x, w.y, w.z]) });
  const round = (id: string, name: string, x: number, shape: Part['shape'], extra: Partial<Part> = {}) => part(p, { id, name, shape, ...pose(at(x), alongX), ...extra });

  // ── the rotor: shaft, spinner, compressor and turbine discs with their blades
  round('shaft', 'Shaft Ø12', 0, { kind: 'cylinder', radius: 6, length: 300 }, { materialId: 'ss-304' });
  round('spinner', 'Spinner', -165, { kind: 'cone', radiusBottom: 24, radiusTop: 2, length: 40 }, { materialId: 'al-6061-t6' });
  fuse('shaft', 'spinner', at(-150));
  const stage = (key: 'c1' | 'c2' | 't1', name: string, x: number, hubR: number, blades: number, tipR: number, chord: number, pitchDeg: number, materialId: string) => {
    if (!stages.includes(key)) return;
    round(`${key}Hub`, `${name} disc`, x, { kind: 'cylinder', radius: hubR, length: 12 }, { materialId });
    fuse('shaft', `${key}Hub`, at(x));
    const span = tipR - hubR + 2, rMid = hubR - 2 + span / 2;
    for (let k = 0; k < blades; k++) {
      const phi = (k * 360) / blades;
      // a blade: radial (its Y), chord (its X), 1.5 mm thick; turned about its length so the chord sits
      // pitchDeg out of the spinning plane, then placed at angle phi around the shaft
      const q = new THREE.Quaternion().setFromAxisAngle(X, phi * D).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), (90 - pitchDeg) * D));
      const c = new THREE.Vector3(0, rMid, 0).applyAxisAngle(X, phi * D).add(at(x));
      const id = `${key}B${k}`;
      part(p, { id, name: `${name} blade ${k + 1}`, shape: { kind: 'box', width: chord, height: span, depth: 1.5, fillet: 0 }, ...pose(c, q), materialId });
      fuse(`${key}Hub`, id, new THREE.Vector3(0, hubR - 1, 0).applyAxisAngle(X, phi * D).add(at(x)));
    }
  };
  stage('c1', 'Compressor 1', -95, 22, 12, 60, 18, 35, 'ti-6al-4v');
  stage('c2', 'Compressor 2', -60, 26, 12, 60, 16, 40, 'ti-6al-4v');
  stage('t1', 'Turbine', 95, 26, 16, 60, 16, -30, 'inconel-718');
  // bearing stoppers: two collars on the shaft either side of the rear bearing, so it can't slide out
  for (const [id, x] of [['stopA', 128.5], ['stopB', 151.5]] as const) {
    round(id, `Collar ${id === 'stopA' ? 'front' : 'back'}`, x, { kind: 'cylinder', radius: 10, length: 2 }, { materialId: 'ss-304' });
    fuse('shaft', id, at(x));
  }

  // ── fixed parts: bearings (0.5 mm clearance round the shaft), casing, combustion liner, nozzle, stands
  const fixed = { anchored: true } as Partial<Part>;
  round('bearingF', 'Front bearing', -128, { kind: 'cylinder', radius: 8.5, length: 16 }, { ...fixed, shell: { hollow: true, wall: 2, openEnds: true }, materialId: 'brass-c360' });
  round('bearingR', 'Rear bearing', 140, { kind: 'cylinder', radius: 8.5, length: 20 }, { ...fixed, shell: { hollow: true, wall: 2, openEnds: true }, materialId: 'brass-c360' });
  round('casing', 'Casing', -5, { kind: 'cylinder', radius: 66, length: 250 }, { ...fixed, shell: { hollow: true, wall: 2, openEnds: true }, materialId: 'al-6061-t6' });
  round('liner', 'Combustion liner', 25, { kind: 'cylinder', radius: 46, length: 70 }, { ...fixed, shell: { hollow: true, wall: 1.5, openEnds: true }, materialId: 'inconel-718' });
  // nozzle: wide end (top, −X side) meets the casing, narrows downstream
  round('nozzle', 'Nozzle', 160, { kind: 'cone', radiusBottom: 44, radiusTop: 66, length: 80 }, { ...fixed, shell: { hollow: true, wall: 2, openEnds: true }, materialId: 'inconel-718' });
  // struts holding the bearings to the casing (front: 4 vanes; rear: 4 vanes behind the turbine)
  // rear struts stop short of the nozzle wall, which has narrowed to ≈ 58 mm inside there
  for (const [key, x, r0, r1] of [['vF', -128, 10.5, 64], ['vR', 140, 10.5, 56]] as const) {
    for (let k = 0; k < 4; k++) {
      const phi = 45 + k * 90, len = r1 - r0;
      const q = new THREE.Quaternion().setFromAxisAngle(X, phi * D);
      const c = new THREE.Vector3(0, r0 + len / 2, 0).applyAxisAngle(X, phi * D).add(at(x));
      part(p, { id: `${key}${k}`, name: `${key === 'vF' ? 'Front' : 'Rear'} strut ${k + 1}`, shape: { kind: 'box', width: 10, height: len, depth: 3, fillet: 0 }, ...pose(c, q), ...fixed, materialId: 'al-6061-t6' });
    }
  }
  for (const [id, x] of [['standF', -80], ['standR', 70]] as const) {
    const h = Y - 66;
    part(p, { id, name: `Stand ${id === 'standF' ? 'front' : 'rear'}`, shape: { kind: 'box', width: 20, height: h, depth: 60, fillet: 0 }, position: [x, h / 2, 0], ...fixed, materialId: 'ss-304' });
  }
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 700, height: 20, depth: 400, fillet: 0 }, position: [0, -10, 0], ...fixed, materialId: 'birch-ply' });
  p.environment.airspeed = 0;
  p.environment.wind = { speed: wind, toward: 0 };
  return p;
}

/**
 * The size of model the owner really builds (session 7, #87): 30 blades round a cone on a shaft, a nozzle-like
 * duct round them, a second shaft with discs beside it. 43 parts and a drilled cone; used to measure speed.
 * Only ordinary parts; the rotor turns in its tube like the small turbine does.
 */
export function bladedRotorExample(o: { blades?: number; wind?: number; joined?: boolean } = {}): Project {
  const { blades = 30, wind = 8, joined = true } = o;
  const p = emptyProject();
  p.name = `Turbine, ${blades} blades round a cone`;
  const D = Math.PI / 180, Y = 320;
  const pose = (pos: THREE.Vector3, q: THREE.Quaternion): Pick<Part, 'position' | 'rotation'> => {
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    return { position: [pos.x, pos.y, pos.z], rotation: [e.x / D, e.y / D, e.z / D] };
  };
  const alongX = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), 90 * D);
  let n = 0;
  const fuse = (a: string, b: string, at: THREE.Vector3) => { if (joined) (p.joints ??= []).push({ id: `j${n++}`, a, b, kind: 'fused', point: worldToLocal(p.nodes, a, [at.x, at.y, at.z]) }); };
  part(p, { id: 'tube', name: 'Bearing tube', shape: { kind: 'cylinder', radius: 7, length: 30 }, shell: { hollow: true, wall: 2, openEnds: true }, ...pose(new THREE.Vector3(0, Y, 0), alongX), anchored: true, materialId: 'brass-c360' });
  part(p, { id: 'shaft', name: 'Shaft Ø9 (oiled)', surface: 'lubricated', shape: { kind: 'cylinder', radius: 4.5, length: 120 }, ...pose(new THREE.Vector3(-30, Y, 0), alongX), materialId: 'ss-304' });
  for (const [id, x] of [['stopFront', -16.5], ['stopBack', 16.5]] as const) {
    part(p, { id, name: `Stopper ${id === 'stopFront' ? 'front' : 'back'}`, shape: { kind: 'cylinder', radius: 9, length: 2 }, ...pose(new THREE.Vector3(x, Y, 0), alongX), materialId: 'ss-304' });
    fuse('shaft', id, new THREE.Vector3(x, Y, 0));
  }
  // the cone's narrow end points into the wind (−X)
  part(p, { id: 'cone', name: 'Cone', shape: { kind: 'cone', radiusBottom: 50, radiusTop: 20, length: 60 }, ...pose(new THREE.Vector3(-55, Y, 0), alongX) });
  part(p, { id: 'bore', name: 'Hole for the shaft', shape: { kind: 'cylinder', radius: 4.5, length: 80 }, ...pose(new THREE.Vector3(-55, Y, 0), alongX), cutFrom: ['cone'] });
  fuse('shaft', 'cone', new THREE.Vector3(-55, Y, 0));
  for (let k = 0; k < blades; k++) {
    const phi = (k * 360) / blades, ax = new THREE.Vector3(1, 0, 0);
    const q = new THREE.Quaternion().setFromAxisAngle(ax, phi * D).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 60 * D));
    const c = new THREE.Vector3(0, 80, 0).applyAxisAngle(ax, phi * D).add(new THREE.Vector3(-50, Y, 0));
    part(p, { id: `blade${k}`, name: `Blade ${k + 1}`, shape: { kind: 'box', width: 18, height: 100, depth: 2, fillet: 0 }, ...pose(c, q) });
    fuse('cone', `blade${k}`, new THREE.Vector3(0, 33, 0).applyAxisAngle(ax, phi * D).add(new THREE.Vector3(-50, Y, 0)));
  }
  part(p, { id: 'duct', name: 'Duct', shape: { kind: 'cone', radiusBottom: 138, radiusTop: 165, length: 90 }, shell: { hollow: true, wall: 2, openEnds: true }, ...pose(new THREE.Vector3(-50, Y, 0), alongX), anchored: true });
  part(p, { id: 'shaft2', name: 'Second shaft', shape: { kind: 'cylinder', radius: 4, length: 140 }, ...pose(new THREE.Vector3(90, Y + 60, 0), alongX), anchored: true, materialId: 'ss-304' });
  for (const [i, x] of [50, 80, 110].entries()) part(p, { id: `disc${i}`, name: `Disc ${i + 1}`, shape: { kind: 'cylinder', radius: 16 + 8 * i, length: 8 }, ...pose(new THREE.Vector3(x, Y + 60, 0), alongX), anchored: true, materialId: 'ss-304' });
  part(p, { id: 'post', name: 'Stand post', shape: { kind: 'box', width: 20, height: Y - 7, depth: 20, fillet: 0 }, position: [0, (Y - 7) / 2, 0], anchored: true, materialId: 'birch-ply' });
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 600, height: 20, depth: 600, fillet: 0 }, position: [0, -10, 0], anchored: true, materialId: 'birch-ply' });
  p.environment.airspeed = 0;
  p.environment.wind = { speed: wind, toward: 0 };
  return p;
}

/**
 * "The Humboldt — concept #2" (owner #105): a diamond-wing drone, built only from parts. Carbon turned
 * fuselage (pointed nose with a pitot probe, 1.8 m), a 12 mm foam diamond wing with curved, sinuous edges
 * (1.3 m span), a ducted fan on a pylon above the tail, small tail fins and thin carbon trailing flaps — all
 * fused into one airframe. Air arrives along +X (the nose points to −X), 40 m/s at 4°: World → Lift & drag
 * reads lift, drag and whether the nose returns into the wind — from the shape alone.
 * Not in it yet: a motor for the fan (and the shared airflow that would turn its push into thrust).
 */
export function humboldtExample(o: { airspeed?: number; aoa?: number; wings?: 'folded' | 'out'; cargo?: boolean; build?: 'plastic' | 'foam'; past?: number } = {}): Project {
  const { airspeed = 40, aoa = 4, wings = 'out', cargo = true, build = 'plastic', past = 4 } = o;
  // wing thickness, mm: a hollow printed wing needs room inside for its ribs (owner #108); foam is solid
  const WT = build === 'plastic' ? 14 : 8, HW = WT / 2;
  const p = emptyProject();
  p.name = 'The Humboldt — diamond-wing drone (concept #2)';
  const Y = 400;
  let n = 0;
  const fuse = (a: string, b: string, w: [number, number, number]) => (p.joints ??= []).push({ id: `j${n++}`, a, b, kind: 'fused', point: worldToLocal(p.nodes, a, w) });
  // fuselage: sections along its own Y, turned so +Y points down the tail (+X); first section = the nose
  part(p, {
    id: 'body', name: 'Fuselage (LW-PLA shell)', materialId: 'lw-pla', position: [0, Y, 0], rotation: [0, 0, -90],
    shape: { kind: 'turned', sections: [{ length: 320, bottom: 2, top: 55 }, { length: 600, bottom: 55, top: 55 }, { length: 880, bottom: 55, top: 8 }] },
    shell: { hollow: true, wall: 0.8, openEnds: false },   // 0.8 mm printed LW-PLA shell (owner #106, #109)
  });
  part(p, { id: 'pitot', name: 'Pitot probe', materialId: 'pla', shape: { kind: 'cylinder', radius: 2, length: 70 }, position: [-925, Y, 0], rotation: [0, 0, 90] });
  fuse('body', 'pitot', [-895, Y, 0]);
  // the wing's outline in plan (x along the body, s across the span), concept #2: front edges bulging out like a
  // manta's, sharp swept-back tips, back edges curving in to the tail — then mirrored to the other side
  const bez = (a: [number, number], c: [number, number], b: [number, number], k: number): [number, number][] =>
    Array.from({ length: k }, (_, i) => { const t = (i + 1) / k, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });
  const nose: [number, number] = [-700, 0], tip: [number, number] = [200, 650], tail: [number, number] = [800, 0];
  const leading = bez(nose, [-520, 470], tip, 14);   // bulging out like a manta's front
  const trailing = bez(tip, [420, 150], tail, 14);    // curving in to the tail: pointed, swept-back tips
  const half = [nose, ...leading, ...trailing];                 // nose → tip → tail along +s
  const outline: [number, number][] = [...half, ...half.slice(1, -1).reverse().map(([x, s2]) => [x, -s2] as [number, number])];
  // outline in the part's XY (X along the body, Y across the span); stretched 8 mm along its Z; turned so that
  // Y → world Z (span) and Z → world −Y (thickness): flat, at the fuselage's middle
  let plasticRibs: { id: string; z: number; xt: number }[] = [];
  // where the wing is at span s: its leading and trailing x (the outline crossed by the line s = const)
  const chordAt = (sq: number): [number, number] => {
    const xs: number[] = [];
    for (let i = 0; i < half.length - 1; i++) {
      const [x0, s0] = half[i], [x1, s1] = half[i + 1];
      if ((s0 - sq) * (s1 - sq) <= 0 && s0 !== s1) xs.push(x0 + ((sq - s0) / (s1 - s0)) * (x1 - x0));
    }
    return [Math.min(...xs), Math.max(...xs)];
  };

  const plan = { from: 'points' as const, points: outline.map(([x, s2]) => [x, -s2] as [number, number]) };
  if (build === 'foam') {
    part(p, { id: 'wing', name: 'Diamond wing (foam core)', materialId: 'xps', shape: { kind: 'profile', length: WT, outline: plan }, position: [0, Y, 0], rotation: [90, 0, 0] });
  } else {
    // hollow printed wing (owner #108): the outline as a 1 mm PLA wall, a 0.45 mm skin top and bottom (one
    // printed line), and inside a spanwise spar and chordwise ribs that keep the skins apart and carry the bending
    const SKIN = 0.5, IN = WT - 2 * SKIN;   // 0.5 mm: what outdoor printed planes use (0.4 indoor)
    part(p, { id: 'wing', name: 'Wing edge wall (LW-PLA, hollow)', materialId: 'lw-pla', shape: { kind: 'profile', length: WT, outline: plan }, shell: { hollow: true, wall: 1, openEnds: true }, position: [0, Y, 0], rotation: [90, 0, 0] });
    for (const [id, y, nm] of [['wingTop', Y + HW - SKIN / 2, 'top'], ['wingBot', Y - HW + SKIN / 2, 'bottom']] as const) {
      part(p, { id, name: `Wing skin ${nm} (LW-PLA 0.5 mm)`, materialId: 'lw-pla', shape: { kind: 'profile', length: SKIN, outline: plan }, position: [0, y, 0], rotation: [90, 0, 0] });
      fuse('wing', id, [-700 + 3, y, 0]);
    }
    const CLEAR = 1;   // a rib's ends meet the 1 mm edge wall (printed as one piece with it)
    const ribs: { id: string; z: number; xt: number }[] = [];
    for (const sq of [110, 230, 350, 470, 580]) for (const side of [1, -1]) {
      const [xl, xt] = chordAt(sq), len = xt - xl - 2 * CLEAR;
      const id = `rib${side > 0 ? 'L' : 'R'}${sq}`;
      part(p, { id, name: `Rib ${side > 0 ? 'left' : 'right'} at ${sq} mm`, materialId: 'lw-pla', shape: { kind: 'box', width: len, height: IN, depth: 0.8, fillet: 0 }, position: [(xl + xt) / 2, Y, -sq * side] });
      fuse('wingBot', id, [(xl + xt) / 2, Y - HW + SKIN, -sq * side]);
      fuse('wingTop', id, [(xl + xt) / 2, Y + HW - SKIN, -sq * side]);
      fuse('wing', id, [xl + CLEAR, Y, -sq * side]);
      ribs.push({ id, z: -sq * side, xt });
    }
    // the spar: spanwise, where the wing is deep enough all the way out to the last ribs
    const [l5, t5] = chordAt(600), xsp = (l5 + t5) / 2;
    part(p, { id: 'spar', name: 'Main spar (solid PLA 2 mm — no carbon rod: PLA only)', materialId: 'pla', shape: { kind: 'box', width: 2, height: IN, depth: 1200, fillet: 0 }, position: [xsp, Y, 0] });
    fuse('wingBot', 'spar', [xsp, Y - HW + SKIN, 300]);
    fuse('wingTop', 'spar', [xsp, Y + HW - SKIN, -300]);
    fuse('wing', 'spar', [xsp, Y, 300]);
    for (const r of ribs) fuse('spar', r.id, [xsp, Y, r.z]);            // ribs cross the spar: one printed lattice
    // the fuselage passes through both skins and the spar: bonded where they meet it
    fuse('body', 'wingTop', [0, Y + HW - SKIN / 2, 0]);
    fuse('body', 'wingBot', [0, Y - HW + SKIN / 2, 0]);
    fuse('body', 'spar', [xsp, Y, 0]);
    plasticRibs = ribs;
  }
  fuse('body', 'wing', [0, Y, 0]);
  // trailing flaps: thin carbon plates along the wing's trailing edges (70 mm deep, 10 mm of it under the
  // edge where they are bonded), one per side, placed from the edge's own position and direction at s = 300
  const ti = trailing.reduce((b2, q, i) => (Math.abs(q[1] - 300) < Math.abs(trailing[b2][1] - 300) ? i : b2), 0);
  const [qa, qb] = [trailing[Math.max(0, ti - 1)], trailing[Math.min(trailing.length - 1, ti + 1)]];
  for (const side of [1, -1]) {
    // plan → world: x stays, z = −s (the outline's Y is −s and the part's Y turns to world Z)
    const tx = qb[0] - qa[0], tz = -(qb[1] - qa[1]) * side, tl = Math.hypot(tx, tz);
    let nx = tz / tl, nz = -tx / tl;
    if (nx < 0) { nx = -nx; nz = -nz; }                     // the side facing the tail
    const ex = trailing[ti][0], ez = -trailing[ti][1] * side;
    const id = side > 0 ? 'flapL' : 'flapR';
    part(p, { id, name: `Trailing flap ${side > 0 ? 'left' : 'right'}`, materialId: 'lw-pla', shape: { kind: 'box', width: 70, height: 1, depth: 160, fillet: 0 }, position: [ex + nx * 25, Y, ez + nz * 25], rotation: [0, (Math.atan2(tx, tz) * 180) / Math.PI, 0] });   // its 160 mm side (Z) along the edge, 70 mm (X) behind it
    fuse('wing', id, [ex - nx * 5, Y, ez - nz * 5]);
    // a rib whose trailing end reaches under this flap is bonded to it there
    // which rib runs under this flap: walk back along each rib's last 100 mm and test the flap's footprint in
    // plan (160 mm along the edge, from 10 mm under the edge to 60 mm behind it)
    const cxF = ex + nx * 25, czF = ez + nz * 25, ux = tx / tl, uz = tz / tl;
    for (const r of plasticRibs) for (let k = 1; k <= 100; k++) {
      const px = r.xt - k, u = (px - cxF) * ux + (r.z - czF) * uz, w = (px - cxF) * nx + (r.z - czF) * nz;
      if (Math.abs(u) < 80 && Math.abs(w) < 35) { fuse(r.id, id, [px, Y, r.z]); break; }
    }
  }
  // ducted fan above the tail: pylon, duct (open both ends), hub and blades
  const fx = 470, fy = Y + 92;
  part(p, { id: 'pylon', name: 'Fan pylon', materialId: 'lw-pla', shape: { kind: 'box', width: 80, height: 40 - HW, depth: 6, fillet: 0 }, position: [fx, Y + HW + (40 - HW) / 2, 0] });   // from the wing's top to the duct (fy − 52)
  fuse('body', 'pylon', [fx, Y + 22, 0]);
  fuse(build === 'plastic' ? 'wingTop' : 'wing', 'pylon', [fx, Y + HW, 0]);        // it stands on the wing's top too
  if (build === 'plastic') fuse('wing', 'pylon', [fx, Y + HW, 0]);
  part(p, { id: 'duct', name: 'Fan duct', materialId: 'lw-pla', shape: { kind: 'cylinder', radius: 52, length: 100 }, shell: { hollow: true, wall: 1, openEnds: true }, position: [fx, fy, 0], rotation: [0, 0, 90] });
  fuse('pylon', 'duct', [fx, fy - 50, 0]);
  part(p, { id: 'fanHub', name: 'Fan hub', materialId: 'pla', shape: { kind: 'cone', radiusBottom: 4, radiusTop: 16, length: 40 }, position: [fx - 10, fy, 0], rotation: [0, 0, -90] });
  for (let k = 0; k < 7; k++) {
    const phi = (k * 360) / 7, D = Math.PI / 180;
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), phi * D).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 55 * D));
    const c = new THREE.Vector3(0, 25, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), phi * D).add(new THREE.Vector3(fx - 10, fy, 0));   // r 8–42: from inside the hub to 8 mm short of the duct
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    part(p, { id: `fan${k}`, name: `Fan blade ${k + 1}`, materialId: 'lw-pla', shape: { kind: 'box', width: 14, height: 34, depth: 1, fillet: 0 }, position: [c.x, c.y, c.z], rotation: [e.x / D, e.y / D, e.z / D] });
    fuse('fanHub', `fan${k}`, [fx - 10, fy + 9 * Math.cos(phi * D), 9 * Math.sin(phi * D)]);
  }
  // the hub on a strut down to the duct's wall, so the fan is held
  // behind the blades, from the duct's floor up into the wide rear of the hub
  part(p, { id: 'fanStrut', name: 'Fan strut', materialId: 'lw-pla', shape: { kind: 'box', width: 8, height: 38, depth: 3, fillet: 0 }, position: [fx + 6, fy - 32, 0] });
  fuse('duct', 'fanStrut', [fx + 6, fy - 50.5, 0]);
  fuse('fanStrut', 'fanHub', [fx + 6, fy - 13.5, 0]);
  // tail: a small fin up, two small planes out, at the very end of the taper
  part(p, { id: 'finV', name: 'Tail fin', materialId: 'lw-pla', shape: { kind: 'box', width: 110, height: 70, depth: 1.5, fillet: 0 }, position: [835, Y + 38, 0], rotation: [0, 0, -12] });
  fuse('body', 'finV', [840, Y + 8, 0]);
  for (const side of [1, -1]) {
    const id = side > 0 ? 'finL' : 'finR';
    part(p, { id, name: `Tail plane ${side > 0 ? 'left' : 'right'}`, materialId: 'lw-pla', shape: { kind: 'box', width: 90, height: 1.5, depth: 70, fillet: 0 }, position: [845, Y, side * 40] });
    fuse('body', id, [845, Y, side * 8]);
  }
  // ── fold-out wings (owner #106, sketch #114/#115): "wing 2", nearly as big as the outer half of the main wing,
  // tucked under it and hinged at its BASE (its inner front corner, near the fuselage, where the sketch has the
  // servo). It swings forward round that hinge, out from under the main wing (the sketch's "direction" arc).
  const S0 = 170, S1 = 590, IN2 = 15, PT = 6, SK = 0.5;
  const ring: [number, number][] = [];
  for (let k = 0; k <= 10; k++) { const sq = S0 + ((S1 - S0) * k) / 10; ring.push([chordAt(sq)[0] + IN2, sq]); }
  for (let k = 10; k >= 0; k--) { const sq = S0 + ((S1 - S0) * k) / 10; ring.push([chordAt(sq)[1] - IN2, sq]); }
  const hinge = { x: ring[0][0] + 10, s: S0 + 10 };            // the inner front corner, 10 mm in
  // ── the over-centre lock (owner #119): a four-bar linkage in plan, every pin upright. An MG996R servo under the main
  // wing turns a crank; a rod runs from the crank's end to a short arm under wing 2, 25 mm behind its hinge. When wing 2
  // is out, crank and rod stand in one straight line and then 4° past it, where the crank's tail rests on a stop. Air
  // pushing wing 2 back now squeezes the rod, and a squeezed rod that is past straight turns the crank further INTO its
  // stop: it holds with the servo switched off. To fold, the servo pulls the crank back over straight (Why it works:
  // near straight the rod meets the crank end-on, so the wing's push has almost no lever on the servo.)
  // Plan coordinates: x along the body, s out along the span; angles from +x toward +s.
  const LEVER = 25, CRANK = 50, PAST = 4, D = Math.PI / 180;
  const C: [number, number] = [-500, 150];                      // the servo's shaft
  const rotP = (v: [number, number], t: number): [number, number] => [v[0] * Math.cos(t) - v[1] * Math.sin(t), v[0] * Math.sin(t) + v[1] * Math.cos(t)];
  const wingArm = (t: number): [number, number] => { const r = rotP([LEVER, 0], t); return [hinge.x + r[0], hinge.s + r[1]]; };
  const at = (phi: number, r = CRANK): [number, number] => [C[0] + r * Math.cos(phi), C[1] + r * Math.sin(phi)];
  const ang = (a: [number, number], b: [number, number]) => Math.atan2(b[1] - a[1], b[0] - a[0]);
  const dist = (a: [number, number], b: [number, number]) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  // where wing 2 stands when the crank is at phi: its arm's end is on a circle round the hinge, the rod's length from the crank's end
  const wingAt = (phi: number, rod: number, hint: number) => {
    const P = at(phi), d = dist([hinge.x, hinge.s], P), a = (LEVER * LEVER - rod * rod + d * d) / (2 * d), h = Math.sqrt(Math.max(0, LEVER * LEVER - a * a));
    const base = ang([hinge.x, hinge.s], P), off = Math.atan2(h, a);
    const pick = [base + off, base - off].map((t) => Math.atan2(Math.sin(t - hint), Math.cos(t - hint)) + hint);
    return Math.abs(pick[0] - hint) < Math.abs(pick[1] - hint) ? pick[0] : pick[1];
  };
  // the rod's length: chosen so that 4° past straight wing 2 stands at 60° (straight is a hair further out, at its furthest)
  let thStraight = 61 * D, ROD = 0, phiStraight = 0;
  for (let it = 0; it < 30; it++) {
    ROD = dist(C, wingArm(thStraight)) - CRANK; phiStraight = ang(C, wingArm(thStraight));
    thStraight += 60 * D - wingAt(phiStraight - PAST * D, ROD, 60 * D);
  }
  ROD = dist(C, wingArm(thStraight)) - CRANK; phiStraight = ang(C, wingArm(thStraight));
  const phiLock = phiStraight - PAST * D;
  // folded: the crank on the side of straight it comes from
  const W0 = wingArm(0), dd = dist(C, W0), aa = (CRANK * CRANK - ROD * ROD + dd * dd) / (2 * dd);
  const phiFold = ang(C, W0) + Math.acos(aa / CRANK);
  const out = wings === 'out';
  // past: how far past straight the crank stands when out (a negative number = short of straight: no lock, for the test)
  const phi = out ? phiStraight - past * D : phiFold;
  const th = out ? wingAt(phi, ROD, 60 * D) : 0;
  const py = Y - HW - 0.5 - PT / 2;
  // heights (mm): wing 2 from 386.5 to 392.5; under it the servo (case against the main wing), its horn, the crank, the rod
  const O = Y - HW - 26.6, yHorn = O - 15.3, yCrank = yHorn - 1.5, yRod = yCrank - 1.5 - 0.5 - 1.5;
  const housing = build === 'plastic' ? 'wingBot' : 'wing';
  for (const side of [1, -1]) {
    const k = side > 0 ? 'L' : 'R';
    const w3 = (q: [number, number], y: number): [number, number, number] => [q[0], y, -q[1] * side];
    const rotY = (a: number): [number, number, number] => [0, (a / D) * side, 0];
    // plan points relative to the hinge; "out" = turned forward by th (+s turns toward −x)
    const pts = ring.map(([x, sq]) => rotP([x - hinge.x, sq - hinge.s], th));
    const pos: [number, number, number] = [hinge.x, py, -hinge.s * side];
    const plan2 = { from: 'points' as const, points: pts.map(([dx, ds]) => [dx, -ds * side] as [number, number]) };
    part(p, { id: `outer${k}`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: bottom skin (folds out)`, materialId: 'lw-pla', shape: { kind: 'profile', length: SK, outline: plan2 }, position: [pos[0], py - PT / 2 + SK / 2, pos[2]], rotation: [90, 0, 0] });
    part(p, { id: `outer${k}Top`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: top skin`, materialId: 'lw-pla', shape: { kind: 'profile', length: SK, outline: plan2 }, position: [pos[0], py + PT / 2 - SK / 2, pos[2]], rotation: [90, 0, 0] });
    part(p, { id: `outer${k}Edge`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: edge wall`, materialId: 'lw-pla', shape: { kind: 'profile', length: PT, outline: plan2 }, shell: { hollow: true, wall: 1, openEnds: true }, position: pos, rotation: [90, 0, 0] });
    fuse(`outer${k}Edge`, `outer${k}`, [pos[0], py - PT / 2 + SK / 2, pos[2]]);
    fuse(`outer${k}Edge`, `outer${k}Top`, [pos[0], py + PT / 2 - SK / 2, pos[2]]);
    const dev = (id: string, a: string, b: string, w: [number, number, number]) => (p.devices ??= []).push({ id, kind: 'bearing', spec: '608-2rs', a, b, point: worldToLocal(p.nodes, a, w), axis: worldDirToLocal(a, [0, 1, 0]), set: 0, on: true });
    const worldDirToLocal = (a: string, d: [number, number, number]) => m3.mulVec(m3.transpose(worldTransform(p.nodes, a).R), d);
    // wing 2's hinge: a pin in a ball bearing at its inner front corner
    dev(`hinge${k}`, housing, `outer${k}`, [hinge.x, Y - HW, -hinge.s * side]);
    // the arm under wing 2 that the rod pulls: a solid PLA post from its bottom skin down to the rod
    const Wp = wingArm(th), armTop = py - PT / 2, armBot = yRod + 1.5 + 0.5;
    part(p, { id: `arm${k}`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: lock arm (PLA)`, materialId: 'pla', shape: { kind: 'box', width: 8, height: armTop - armBot, depth: 8, fillet: 0 }, position: w3(Wp, (armTop + armBot) / 2), rotation: rotY(th) });
    fuse(`outer${k}`, `arm${k}`, w3(Wp, armTop));
    fuse(`outer${k}Edge`, `arm${k}`, w3(Wp, armTop));
    // the servo: a real MG996R, shaft down, its case glued flat against the main wing's underside
    const tail = phiStraight - PAST * D + Math.PI, caseDir = tail - 10 * D;
    const g = insertComponent(p, componentById('mg996r')!, null, w3(C, O));
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), caseDir * side).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI));
    const e = new THREE.Euler().setFromQuaternion(q, 'XYZ');
    p.nodes[g].rotation = [e.x / D, e.y / D, e.z / D];
    p.nodes[g].name = `Wing 2 ${side > 0 ? 'left' : 'right'}: servo MG996R`;
    const kid = (re: RegExp) => p.children[g].find((id) => re.test(p.nodes[id].name))!;
    const caseId = kid(/^Case/), hornId = kid(/^Horn/), shaftId = kid(/^Output shaft/);
    // the horn put on the shaft's splines in line with the crank
    const hn = p.nodes[hornId] as Part, lv = new THREE.Vector3(Math.cos(phi), 0, -Math.sin(phi) * side).applyQuaternion(q.clone().invert()), gam = Math.atan2(-lv.z, lv.x), hr = hn.position[0];
    hn.position = [hr * Math.cos(gam), hn.position[1], -hr * Math.sin(gam)]; hn.rotation = [0, gam / D, 0];
    fuse(housing, caseId, w3(at(caseDir, 10.2), Y - HW));
    if (build === 'plastic') fuse('wing', caseId, w3(at(caseDir, 10.2), Y - HW));
    const sv = p.devices!.find((d) => d.a === caseId)!;
    sv.on = !out; sv.set = out ? 0 : ((phiFold - phiLock) / D + 3) * side;   // folded: turn out to the lock and a little into the stop
    // the crank: PLA, 50 mm from the shaft to the rod's pin, with a 30 mm tail behind the shaft that meets the stop
    part(p, { id: `crank${k}`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: crank (PLA)`, materialId: 'pla', shape: { kind: 'box', width: 30 + CRANK + 6, height: 3, depth: 8, fillet: 0 }, position: w3(at(phi, (CRANK + 6 - 30) / 2), yCrank), rotation: rotY(phi) });
    (p.joints ??= []).push({ id: `j${n++}`, a: hornId, b: `crank${k}`, kind: 'bolted', point: worldToLocal(p.nodes, hornId, w3(C, yHorn)), fastener: { size: 'M2', count: 2 } });
    (p.joints ??= []).push({ id: `j${n++}`, a: shaftId, b: `crank${k}`, kind: 'press', point: worldToLocal(p.nodes, shaftId, w3(C, yHorn)) });   // the shaft's end sits in the crank's hole
    // the stop: a PLA block glued under the servo case, its face square to the crank's tail when 4° past straight
    const n2: [number, number] = [Math.cos(tail - Math.PI / 2), Math.sin(tail - Math.PI / 2)], sc = at(tail, 24), stopC: [number, number] = [sc[0] + n2[0] * 7.3, sc[1] + n2[1] * 7.3];
    const caseBot = O - 10.3, stopBot = yCrank - 1.5;
    part(p, { id: `stop${k}`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: lock stop (PLA)`, materialId: 'pla', shape: { kind: 'box', width: 6, height: caseBot - stopBot, depth: 6, fillet: 0 }, position: w3(stopC, (caseBot + stopBot) / 2), rotation: rotY(tail) });
    fuse(caseId, `stop${k}`, w3(stopC, caseBot));
    // the rod: PLA, pins 6 mm in from its ends
    const P = at(phi), rl = dist(P, Wp);
    part(p, { id: `rod${k}`, name: `Wing 2 ${side > 0 ? 'left' : 'right'}: lock rod (PLA)`, materialId: 'pla', shape: { kind: 'box', width: rl + 12, height: 3, depth: 6, fillet: 0 }, position: w3([(P[0] + Wp[0]) / 2, (P[1] + Wp[1]) / 2], yRod), rotation: rotY(ang(P, Wp)) });
    dev(`pinC${k}`, `crank${k}`, `rod${k}`, w3(P, yCrank));
    dev(`pinW${k}`, `arm${k}`, `rod${k}`, w3(Wp, armBot));
  }
  // ── cargo mount (owner #106): a carbon rail under the fuselage, right under the balance point so a load
  // doesn't tip the nose; brackets bolt on (M3 × 2 each) — unbolt one and bolt on another size to swap it.
  // Each bracket here is a PETG sleeve, Ø 60 inside, for a 330 ml bottle (Ø 60): held by a press fit.
  const cx = -130;   // under the balance point in flight (wing 2 swung forward and the two servos move it to x ≈ −130 mm)
  part(p, { id: 'rail', name: 'Cargo rail', materialId: 'pla', shape: { kind: 'box', width: 180, height: 2, depth: 130, fillet: 0 }, position: [cx, Y - 55, 0] });   // a 2 mm solid PLA plate, wide enough to reach over both brackets (~75 g)
  fuse('body', 'rail', [cx, Y - 54.5, 0]);
  if (cargo) {
    for (const side of [1, -1]) {
      const k = side > 0 ? 'L' : 'R', z = side * 36, yc = Y - 56 - 31.4;
      part(p, { id: `bracket${k}`, name: `Bottle bracket ${side > 0 ? 'left' : 'right'} (bolted, swappable)`, materialId: 'pla', shape: { kind: 'cylinder', radius: 31.5, length: 120 }, shell: { hollow: true, wall: 1.5, openEnds: true }, position: [cx, yc, z], rotation: [0, 0, 90] });
      (p.joints ??= []).push({ id: `j${n++}`, a: 'rail', b: `bracket${k}`, kind: 'bolted', point: worldToLocal(p.nodes, 'rail', [cx, Y - 56, z]), fastener: { size: 'M3', count: 2 } });
      // a 330 ml long-neck bottle: glass, body Ø 60 × 150, shoulder, neck Ø 26; neck forward (less drag)
      part(p, { id: `bottle${k}`, name: `Beer bottle ${side > 0 ? 'left' : 'right'} (glass)`, materialId: 'glass', shape: { kind: 'turned', sections: [{ length: 150, bottom: 30, top: 30 }, { length: 50, bottom: 30, top: 13 }, { length: 30, bottom: 13, top: 13 }] }, shell: { hollow: true, wall: 3, openEnds: false }, position: [cx - 40, yc, z], rotation: [0, 0, 90] });
      (p.joints ??= []).push({ id: `j${n++}`, a: `bracket${k}`, b: `bottle${k}`, kind: 'press', point: worldToLocal(p.nodes, `bracket${k}`, [cx, yc - 30, z]) });
      // the beer: (nearly) water filling the bottle's body, 320 ml
      part(p, { id: `beer${k}`, name: `Beer ${side > 0 ? 'left' : 'right'} (330 ml)`, materialId: 'water', shape: { kind: 'cylinder', radius: 27, length: 140 }, position: [cx - 1, yc, z], rotation: [0, 0, 90] });
      fuse(`bottle${k}`, `beer${k}`, [cx, yc - 27, z]);
    }
  }
  p.environment.airspeed = airspeed; p.environment.angleOfAttack = aoa;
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

/** A servo that swings an arm with a weight, beside a gearmotor with a wheel, with a gyro chip on each: real components doing
 *  what their data sheets say. */
export function componentsExample(): Project {
  const p = emptyProject();
  p.name = 'Servo arm, motor and gyro chips';
  const c = (id: string) => componentById(id)!;
  // the servo lies on its side on a block, its shaft level, the arm out to the side
  const servo = insertComponent(p, c('mg996r'), null, [0, 100, 0]);
  p.nodes[servo].rotation = [90, 0, 0];
  part(p, { id: 'block', name: 'Block', shape: { kind: 'box', width: 60, height: 80, depth: 40, fillet: 0 }, position: [10.2, 50.15, -10], anchored: true, materialId: 'birch-ply' });
  const kid = (g: string, re: RegExp) => p.children[g].find((id) => re.test(p.nodes[id].name))!;
  const fix = (a: string, b: string, kind: 'fused' | 'bolted' | 'press' = 'fused') => { const t = findContact(p, a, b); if (t) (p.joints ??= []).push({ id: `c-${a}-${b}`, a, b, kind, point: worldToLocal(p.nodes, a, [t.point.x, t.point.y, t.point.z]) }); };
  fix('block', kid(servo, /^Case/), 'bolted');
  const horn = worldTransform(p.nodes, kid(servo, /^Horn/)).t;
  part(p, { id: 'arm', name: 'Arm', shape: { kind: 'box', width: 110, height: 10, depth: 3, fillet: 0 }, position: [horn[0] + 45, horn[1], horn[2] + 2.65] });
  part(p, { id: 'load', name: 'Load 200 g', shape: { kind: 'cylinder', radius: 14, length: 41.5 }, position: [horn[0] + 90, horn[1], horn[2] + 2.65], rotation: [90, 0, 0], materialId: 'ss-304', massOverride: 0.2 });
  fix(kid(servo, /^Horn/), 'arm', 'bolted'); fix('arm', 'load');
  // a gearmotor clamped in a stand, with a wheel on its shaft
  const motor = insertComponent(p, c('pololu-25d-47'), null, [-70, 60, 120]);
  part(p, { id: 'stand', name: 'Motor stand', shape: { kind: 'box', width: 30, height: 47.6, depth: 40, fillet: 0 }, position: [-96, 23.8, 120], anchored: true, materialId: 'birch-ply' });
  part(p, { id: 'wheel', name: 'Wheel Ø 80', shape: { kind: 'cylinder', radius: 40, length: 10 }, position: [-62, 60, 120], rotation: [0, 0, 90], materialId: 'pla' });
  fix('stand', kid(motor, /^Motor/), 'bolted'); fix(kid(motor, /^Shaft/), 'wheel', 'press');
  // gyro chips: an MPU-6050 board on the wheel's face (its Z along the shaft), an ICM-42688-P on the arm (its Z along the servo's shaft)
  const board = insertComponent(p, c('mpu-6050-adafruit'), null, [-57, 80, 120]);
  p.nodes[board].rotation = [0, 0, -90];
  fix('wheel', kid(board, /^Board/), 'bolted');
  const icm = insertComponent(p, c('icm-42688-p'), null, [horn[0] + 70, horn[1], horn[2] + 2.65 + 1.5]);
  p.nodes[icm].rotation = [90, 0, 0];
  fix('arm', kid(icm, /^Chip/));
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 500, height: 10, depth: 400, fillet: 0 }, position: [0, -5, 60], anchored: true, materialId: 'birch-ply' });
  const d = (g: string) => p.devices!.find((x) => p.children[g].includes(x.a))!;
  d(servo).set = 40; d(motor).set = 0.5;
  p.environment.airspeed = 0;
  return p;
}

/** Lines (sim/lines.ts): a weight swinging on Dyneema, two weights on paracord over a fixed steel post (friction holds the
 *  heavier one: capstan), and a pulley wheel hanging in a loop of Dyneema (a 2:1 block: half its weight in each side). */
export function linesExample(): Project {
  const p = emptyProject();
  p.name = 'Lines: pendulum, post, pulley block';
  part(p, { id: 'beam', name: 'Beam', shape: { kind: 'box', width: 900, height: 40, depth: 60, fillet: 0 }, position: [0, 1220, 0], anchored: true, materialId: 'spruce' });
  // pendulum: 1 kg on 600 mm, let go 20° out
  const L = 600, a = (20 * Math.PI) / 180;
  part(p, { id: 'bob', name: 'Bob 1 kg', shape: { kind: 'sphere', radius: 31 }, position: [-300 + (L + 31) * Math.sin(a), 1200 - (L + 31) * Math.cos(a), 0], materialId: 'ss-304', massOverride: 1 });
  (p.lines ??= []).push({ id: 'pendulum', name: 'Pendulum line', spec: 'dyneema-2', a: { part: 'beam', point: [-300, -20, 0] }, b: { part: 'bob', point: [-31 * Math.sin(a), 31 * Math.cos(a), 0] }, length: L });
  // a steel post sticking out of the beam's side, paracord over it, 1 kg and 1.2 kg (holds: friction lets it slide only once one
  // side pulls e^(0.3 π) = 2.6 × the other). Post Ø 60 so the two weights (Ø 40) hang clear of each other
  part(p, { id: 'post', name: 'Steel post Ø 60', shape: { kind: 'cylinder', radius: 30, length: 80 }, position: [100, 1150, 70], rotation: [90, 0, 0], anchored: true, materialId: 'ss-304' });
  part(p, { id: 'w1', name: 'Weight 1 kg', shape: { kind: 'cylinder', radius: 20, length: 64 }, position: [68, 800, 70], materialId: 'ss-304', massOverride: 1 });
  part(p, { id: 'w2', name: 'Weight 1.2 kg', shape: { kind: 'cylinder', radius: 20, length: 77 }, position: [132, 800, 70], materialId: 'ss-304', massOverride: 1.2 });
  p.lines.push({ id: 'over-post', name: 'Paracord over the post', spec: 'paracord-550', a: { part: 'w1', point: [0, 32, 0] }, b: { part: 'w2', point: [0, 38.5, 0] }, over: [{ part: 'post', point: [0, 0, 0], axis: [0, 1, 0], radius: 32, side: -1 }], length: 0 });
  // a 2 kg pulley wheel hanging in a loop of Dyneema tied to the beam either side
  part(p, { id: 'wheel', name: 'Pulley wheel 2 kg', shape: { kind: 'cylinder', radius: 30, length: 20 }, position: [330, 800, 0], rotation: [90, 0, 0], materialId: 'ss-304', massOverride: 2 });
  p.lines.push({ id: 'block', name: 'Pulley block line', spec: 'dyneema-2', a: { part: 'beam', point: [299, -20, 0] }, b: { part: 'beam', point: [361, -20, 0] }, over: [{ part: 'wheel', point: [0, 0, 0], axis: [0, 1, 0], radius: 31, side: 1 }], length: 0 });
  part(p, { id: 'floor', name: 'Floor', shape: { kind: 'box', width: 1200, height: 20, depth: 500, fillet: 0 }, position: [0, -10, 0], anchored: true, materialId: 'birch-ply' });
  // just tight: each line as long as its path
  for (const l of p.lines) if (!l.length) l.length = pathLengthOf(p, l);
  p.environment.airspeed = 0;
  return p;
}

/** Springs: a 1 kg block let go on a Century 71491CS (it bounces at 2π√(m/k), settles squashed by its weight / k), and a 20 g
 *  puck on a 1503CS squashed 6 mm (thrown up ½ k x² / m g ≈ 0.8 m when Play starts). */
export function springsExample(): Project {
  const p = emptyProject();
  p.name = 'Springs: bouncing block, thrown puck';
  const S = (k: 'century-71491' | 'century-1503') => SPRINGS[k], mm = (m: number) => m * 1000;
  part(p, { id: 'base', name: 'Base', shape: { kind: 'box', width: 300, height: 20, depth: 120, fillet: 0 }, position: [0, 10, 0], anchored: true, materialId: 'birch-ply' });
  const a = S('century-71491'), b = S('century-1503');
  part(p, { id: 'block', name: 'Block 1 kg', shape: { kind: 'box', width: 50, height: 50, depth: 50, fillet: 0 }, position: [-70, 20 + mm(a.free) + 25, 0], materialId: 'ss-304', massOverride: 1 });
  part(p, { id: 'puck', name: 'Puck 20 g', shape: { kind: 'cylinder', radius: 10, length: 8 }, position: [70, 20 + mm(b.free) - 6 + 4, 0], materialId: 'al-6061-t6', massOverride: 0.02 });
  const spring = (id: string, k: 'century-71491' | 'century-1503', top: string, x: number, h: number) => { const c = S(k); (p.springs ??= []).push({ id, name: c.name, catalogue: k, wire: c.wire, d: mm(c.d), OD: mm(c.OD), total: c.total, free: mm(c.free), ends: c.ends, a: { part: 'base', point: [x, 10, 0] }, b: { part: top, point: [0, -h, 0] } }); };
  spring('s1', 'century-71491', 'block', -70, 25); spring('s2', 'century-1503', 'puck', 70, 4);
  p.environment.airspeed = 0;
  return p;
}

/** The pin hinge (built from parts) with a real torsion spring on its pin: one leg on the bottom leaf, the other on the top
 *  leaf, wound 12° the other way, so it stands the leaning top leaf up instead of letting it fall onto the post. */
export function springHingeExample(): Project {
  const p = pinHingeExample();
  p.name = 'Pin hinge with a torsion spring';
  const t = TORSION_SPRINGS['century-to5080r'];
  // the pin's axis: world Z through (0, 101, 0); the bottom leaf's centre is (0, 47.5, 0), unturned
  (p.torsions ??= []).push({ id: 'hinge-spring', name: t.name, catalogue: 'century-to5080r', wire: t.wire, d: t.d * 1000, OD: t.OD * 1000, coils: t.coils, a: 'bottom', b: 'top', point: [0, 53.5, 0], axis: [0, 0, 1], wind: -12, hooked: true });
  return p;
}

export const EXAMPLES: { id: string; label: string; build: () => Project }[] = [
  ...MECHANISM_EXAMPLES,
  { id: 'spring-hinge', label: 'Pin hinge with a torsion spring', build: () => springHingeExample() },
  { id: 'springs', label: 'Springs: bouncing block, thrown puck', build: () => springsExample() },
  { id: 'lines', label: 'Lines: pendulum, post, pulley block', build: () => linesExample() },
  { id: 'components', label: 'Servo arm, motor and gyro chips (real components)', build: () => componentsExample() },
  { id: 'pin-hinge', label: 'Pin hinge, built from parts', build: () => pinHingeExample() },
  { id: 'pin-hinge-no-stoppers', label: 'Pin hinge, no stoppers, axis tilted 60°', build: () => pinHingeExample({ stoppers: false, axisSlopeDeg: 60, stopPost: false }) },
  { id: 'drop', label: 'Sheet and ball let go from 5 m', build: () => dropExample() },
  { id: 'drop-tilted', label: 'Sheet tilted 30° and ball let go from 5 m', build: () => dropExample({ tiltDeg: 30 }) },
  { id: 'turbine', label: 'Turbine from parts, 8 m/s wind', build: () => turbineExample() },
  { id: 'rollout-latch', label: 'Roll-out tail-sitter — curved wing segments out, spring latches (Play: they hold up their own weight)', build: () => rolloutExample({ lock: 'latch' }) },
  { id: 'rollout-overcentre', label: 'Roll-out tail-sitter — curved wing segments out, over-centre locks (crank, rod, keeper spring)', build: () => rolloutExample({ lock: 'overcentre' }) },
  { id: 'rollout-stowed', label: 'Roll-out tail-sitter — wings stowed, roll-out lines on two winches (turn both winches on to roll out; switch them off when the wings are out)', build: () => rolloutExample({ lock: 'latch', wings: 'stowed', line: true }) },
  { id: 'rollout-none', label: 'Roll-out tail-sitter — no locks (Play: the wings fold down round the body under their own weight)', build: () => rolloutExample({ lock: 'none' }) },
  { id: 'humboldt', label: 'The Humboldt — diamond-wing drone, wings out and locked over centre (servos off), 2 beers (World → Lift & drag)', build: () => humboldtExample() },
  { id: 'humboldt-folded', label: 'The Humboldt — wings folded (Play: the servos swing them out until the linkage locks)', build: () => humboldtExample({ wings: 'folded' }) },
  { id: 'jet-engine', label: 'Jet engine layout from parts (spins in 15 m/s wind; no fuel or thrust yet)', build: () => jetEngineExample() },
  { id: 'turbine-30', label: 'Turbine, 30 blades round a cone, 8 m/s wind', build: () => bladedRotorExample() },
  { id: 'turbine-flat', label: 'Turbine with flat blades (0°), 8 m/s wind', build: () => turbineExample({ pitchDeg: 0 }) },
  { id: 'test-wing-2412', label: 'Test: NACA 2412 wing at 4°, 20 m/s (World → Lift & drag)', build: () => wingTestExample('2412', 4) },
  { id: 'test-wing-0012-stall', label: 'Test: NACA 0012 wing at 16° — past stall', build: () => wingTestExample('0012', 16) },
  { id: 'test-flat-holes', label: 'Test: flat sheet at 4° with three Ø80 mm holes', build: () => wingTestExample(null, 4, 3) },
  { id: 'test-ball-rod', label: 'Test: 10 kg ball on a Ø6 mm aluminium rod', build: () => ballOnRodExample() },
  { id: 'pin-knuckles-no-leaf', label: 'Loose pin in knuckles, no stoppers, axis tilted 60°', build: () => pinHingeExample({ stoppers: false, axisSlopeDeg: 60, stopPost: false, topLeaf: false }) },
];
