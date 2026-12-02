// The component list: real things under their real names. Each is an ordinary group of ordinary parts with the real
// outside sizes and weight (so it fits, balances and collides as the real one), plus, for things that turn, a Device that
// carries the datasheet (components/specs.ts). The part you screw your own things to is called the horn or the shaft.

import { newId, ROOT, type Device, type Group, type Joint, type Part, type Project } from '../core/model';
import type { Vec3 } from '../core/math';
import type { Shape, Shell } from '../core/shapes';
import { BEARINGS, GYROS, ROTARY } from './specs';

export type Category = 'Bearings' | 'Servos' | 'Motors' | 'Gyros';
export interface Component {
  id: string; name: string; category: Category;
  /** one plain line: what it is and what you use it for */
  blurb: string;
  /** the main numbers, in words people use */
  facts: string[];
  build: (b: Builder) => void;
  /** where its outside size and weight come from, when that isn't the data sheet of its insides, and what is estimated */
  source?: { label: string; url: string }[];
  note?: string;
}

const SOLID: Shell = { hollow: false, wall: 1, openEnds: false };
const ALONG_X: Vec3 = [0, 0, -90], ALONG_Z: Vec3 = [90, 0, 0];

/** Collects the pieces of one component (its own frame, mm). */
class Builder {
  nodes: Part[] = []; joints: { a: string; b: string; kind: Joint['kind']; at: Vec3 }[] = []; devices: Omit<Device, 'id'>[] = [];
  part(key: string, name: string, shape: Shape, o: Partial<Part> & { mass?: number } = {}): string {
    const { mass, ...rest } = o;
    this.nodes.push({ id: key, name, type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shape, shell: SOLID, materialId: 'al-6061-t6', massOverride: mass ?? null, ...rest });
    return key;
  }
  fuse(a: string, b: string, at: Vec3) { this.joints.push({ a, b, kind: 'fused', at }); }
  turn(kind: Device['kind'], spec: string, a: string, b: string, at: Vec3, axis: Vec3, set = 0, o: Partial<Device> = {}) { this.devices.push({ kind, spec, a, b, point: at, axis, set, on: kind !== 'bearing', ...o }); }
}
export type { Builder };

const box = (width: number, height: number, depth: number, fillet = 0): Shape => ({ kind: 'box', width, height, depth, fillet });
const rod = (radius: number, length: number): Shape => ({ kind: 'cylinder', radius, length });

/** A servo of the usual build: a case with two ears, the gear dome, and a horn on the output shaft, which points up (+Y).
 *  The shaft's axis goes through the group's middle; y = 0 is the underside of the ears, where it sits on what you screw it to. */
function servo(b: Builder, spec: string, d: { l: number; w: number; below: number; above: number; ears: number; ear: number; holes: number; dome: number; domeH: number; shaft: number; offset: number; mass: number; horn: [number, number, number]; plastic: string }) {
  const H = d.below + d.above, cx = d.offset;
  b.part('case', 'Case', box(d.l, H, d.w, 0.5), { position: [cx, (d.above - d.below) / 2, 0], materialId: d.plastic, mass: d.mass * 0.94 });
  const ear = (d.ears - d.l) / 2;
  for (const [k, s] of [['ear1', -1], ['ear2', 1]] as const) {
    const x = cx + s * (d.l / 2 + ear / 2);
    b.part(k, `Ear ${s < 0 ? 1 : 2}`, box(ear, d.ear, d.w), { position: [x, d.ear / 2, 0], materialId: d.plastic, mass: d.mass * 0.01, holes: [{ id: 'h', name: `Screw hole Ø${d.holes}`, shape: rod(d.holes / 2, d.ear + 2), shell: SOLID, position: [s * (ear / 2 - d.holes), 0, 0], rotation: [0, 0, 0] }] });
    b.fuse('case', k, [cx + (s * d.l) / 2, d.ear / 2, 0]);
  }
  b.part('dome', 'Gear housing', rod(d.dome, d.domeH), { position: [0, d.above + d.domeH / 2, 0], materialId: d.plastic, mass: d.mass * 0.02 });
  b.fuse('case', 'dome', [0, d.above, 0]);
  const top = d.above + d.domeH, [hl, hw, ht] = d.horn;
  b.part('shaft', 'Output shaft', rod(d.shaft, ht + 0.6), { position: [0, top + (ht + 0.6) / 2 + 0.2, 0], materialId: 'brass-c360', mass: d.mass * 0.01 });
  b.part('horn', 'Horn', box(hl, ht, hw, 0), { position: [hl / 2 - hw / 2, top + ht / 2 + 0.6, 0], materialId: 'pa66', mass: d.mass * 0.01 });
  b.fuse('shaft', 'horn', [0, top + ht / 2 + 0.6, 0]);
  b.turn('servo', spec, 'case', 'shaft', [0, top, 0], [0, 1, 0]);
}

/** A small round gearmotor lying along X, its shaft (with a flat side in real life) pointing to +X. */
function gearmotor(b: Builder, spec: string, d: { r: number; len: number; shaftR: number; shaftL: number; mass: number; off?: number; square?: [number, number] }) {
  const shape = d.square ? box(d.len, d.square[0], d.square[1]) : rod(d.r, d.len);
  b.part('body', 'Motor and gearbox', shape, { position: [-d.len / 2, 0, 0], rotation: d.square ? [0, 0, 0] : ALONG_X, materialId: 'ss-304', mass: d.mass * 0.98 });
  b.part('shaft', `Shaft Ø${2 * d.shaftR}`, rod(d.shaftR, d.shaftL), { position: [d.shaftL / 2 + 0.2, d.off ?? 0, 0], rotation: ALONG_X, materialId: 'ss-304', mass: d.mass * 0.02 });
  b.turn('motor', spec, 'body', 'shaft', [0, d.off ?? 0, 0], [1, 0, 0], 1);
}

export const CATALOG: Component[] = [
  {
    id: '608-2rs', name: 'Ball bearing 608-2RS', category: 'Bearings', blurb: 'The skate-wheel bearing: an 8 mm shaft turns in it almost without friction.',
    facts: ['for an Ø 8 mm shaft', 'Ø 22 × 7 mm, 12 g', 'carries 140 kg standing still', 'up to 34 000 rpm'],
    build: (b) => {
      // two steel rings with the gap the balls run in; the balls' weight is in the rings
      b.part('outer', 'Outer ring', rod(11, 7), { rotation: ALONG_Z, shell: { hollow: true, wall: 1.9, openEnds: true }, materialId: 'ss-304', mass: 0.0075 });
      b.part('inner', 'Inner ring (Ø 8 shaft)', rod(6.1, 7), { rotation: ALONG_Z, shell: { hollow: true, wall: 2.1, openEnds: true }, materialId: 'ss-304', mass: 0.0045 });
      b.turn('bearing', '608-2rs', 'outer', 'inner', [0, 0, 0], [0, 0, 1]);
    },
  },
  {
    id: 'sg90', name: 'TowerPro SG90 micro servo', category: 'Servos', blurb: 'The small blue servo: turns its horn to the angle you ask for, 90° each way. For flaps, grippers, light arms.',
    facts: ['1.8 kg·cm at 4.8 V', '60° in 0.1 s', '9 g', '22.2 × 11.8 × 31 mm'],
    build: (b) => servo(b, 'sg90', { l: 22.2, w: 11.8, below: 15.9, above: 6.8, ears: 32.2, ear: 2.5, holes: 2, dome: 5.9, domeH: 4, shaft: 2.3, offset: 5.2, mass: 0.009, horn: [18, 5, 1.6], plastic: 'abs' }),
  },
  {
    id: 'mg996r', name: 'TowerPro MG996R servo', category: 'Servos', blurb: 'Strong metal-gear servo: robot arms, steering, big control surfaces.',
    facts: ['9.4 kg·cm at 4.8 V, 11 at 6 V', '60° in 0.17 s', '55 g', '40.7 × 19.7 × 42.9 mm'],
    build: (b) => servo(b, 'mg996r', { l: 40.7, w: 19.7, below: 26.6, above: 10.3, ears: 54, ear: 2.6, holes: 4.4, dome: 9.5, domeH: 2, shaft: 2.95, offset: 10.2, mass: 0.055, horn: [26, 8, 2.4], plastic: 'pa66' }),
  },
  {
    id: 'pololu-1101', name: 'Pololu 100:1 Micro Metal Gearmotor HP 6 V', category: 'Motors', blurb: 'Tiny strong motor with a gearbox: small robots, winches, turntables.',
    facts: ['310 rpm', '1.7 kg·cm at a standstill', '9.5 g', '10 × 12 × 26 mm, shaft Ø 3'],
    build: (b) => gearmotor(b, 'pololu-1101', { r: 6, len: 26, shaftR: 1.5, shaftL: 10, mass: 0.0095, square: [12, 10] }),
  },
  {
    id: 'pololu-25d-4', name: 'Pololu 4.4:1 Metal Gearmotor 25D HP 12 V', category: 'Motors', blurb: 'Fast motor: fans, flywheels, conveyor rollers.',
    facts: ['2200 rpm', '1.7 kg·cm at a standstill', '82 g', 'Ø 25 × 48 mm, shaft Ø 4'],
    build: (b) => gearmotor(b, 'pololu-25d-4', { r: 12.5, len: 48, shaftR: 2, shaftL: 12.5, mass: 0.082 }),
  },
  {
    id: 'pololu-25d-47', name: 'Pololu 47:1 Metal Gearmotor 25D HP 12 V', category: 'Motors', blurb: 'Slow and strong: wheels of a rover, a hoist, a turntable with a load.',
    facts: ['220 rpm', '15 kg·cm at a standstill', '88 g', 'Ø 25 × 52 mm, shaft Ø 4'],
    build: (b) => gearmotor(b, 'pololu-25d-47', { r: 12.5, len: 52, shaftR: 2, shaftL: 12.5, mass: 0.088 }),
  },
  {
    id: 'mpu-6050-adafruit', name: 'MPU-6050 gyro board (Adafruit 3886)', category: 'Gyros',
    blurb: 'The classic hobby motion chip on a small board: tells how fast it is turning about each of its three axes. For balancing robots, drones, stabilised planes.',
    facts: ['±250 to ±2000 °/s', 'noise 0.05 °/s at 100 Hz', '26 × 17.8 × 4.6 mm', '1.8 g'],
    source: [{ label: 'Adafruit MPU-6050 6-DoF breakout, product 3886: 26.0 × 17.8 × 4.6 mm, 1.8 g', url: 'https://www.adafruit.com/product/3886' }],
    note: 'Size and total weight are Adafruit’s; how the 1.8 g splits between board, chip and plugs is our estimate. Its four mounting holes are left out.',
    build: (b) => {
      // the board (glass-epoxy), the chip in its middle, a STEMMA QT plug at each end; the chip's X runs along the board
      b.part('board', 'Board', box(26, 1.6, 17.8, 0.5), { position: [0, 0.8, 0], materialId: 'gfrp', mass: 0.0013 });
      b.part('chip', 'Chip MPU-6050 (X →, Z up)', box(4, 0.9, 4), { position: [0, 2.05, 0], materialId: 'gfrp', mass: 0.00005 });
      b.fuse('board', 'chip', [0, 1.6, 0]);
      for (const x of [-1, 1]) { const k = `plug${x}`; b.part(k, `STEMMA QT plug ${x < 0 ? 1 : 2}`, box(4.25, 3, 6), { position: [x * 10.4, 3.1, 0], materialId: 'pa66', mass: 0.000225 }); b.fuse('board', k, [x * 10.4, 1.6, 0]); }
      b.turn('gyro', 'mpu-6050', 'chip', 'chip', [0, 2.05, 0], [0, 1, 0], 0, { range: 2000, filter: 98 });
    },
  },
  {
    id: 'icm-42688-p', name: 'TDK ICM-42688-P gyro chip', category: 'Gyros',
    blurb: 'A newer, quieter motion chip of the kind flight controllers carry. Bare chip: put it on your own board.',
    facts: ['±15.6 to ±2000 °/s', 'noise 0.028 °/s at 100 Hz', '3 × 2.5 × 0.91 mm', '0.016 g (estimate)'],
    note: 'The data sheet gives no weight: 0.016 g is our estimate from its size (6.8 mm³ of moulding and silicon).',
    build: (b) => {
      b.part('chip', 'Chip ICM-42688-P (X →, Z up)', box(3, 0.91, 2.5), { position: [0, 0.455, 0], materialId: 'gfrp', mass: 0.000016 });
      b.turn('gyro', 'icm-42688-p', 'chip', 'chip', [0, 0.455, 0], [0, 1, 0], 0, { range: 2000, filter: 100 });
    },
  },
];

/** Put a component in a project being edited; returns the new group's id. */
export function insertComponent(p: Project, c: Component, parentId: string | null, position: Vec3): string {
  const b = new BuilderImpl();
  c.build(b);
  const gid = newId(), ids = new Map(b.nodes.map((n) => [n.id, newId()]));
  const same = Object.values(p.nodes).filter((n) => n.type === 'group' && n.component === c.id).length;
  p.nodes[gid] = { id: gid, name: `${c.name}${same ? ` (${same + 1})` : ''}`, type: 'group', parentId, position, rotation: [0, 0, 0], visible: true, collapsed: true, component: c.id } as Group;
  (p.children[parentId ?? ROOT] ??= []).push(gid);
  p.children[gid] = [];
  for (const n of b.nodes) { const id = ids.get(n.id)!; p.nodes[id] = { ...structuredClone(n), id, parentId: gid }; p.children[gid].push(id); }
  const local = (key: string, q: Vec3) => toLocal(b.nodes.find((n) => n.id === key)!, q);
  for (const j of b.joints) (p.joints ??= []).push({ id: newId(), a: ids.get(j.a)!, b: ids.get(j.b)!, kind: j.kind, point: local(j.a, j.at) });
  for (const d of b.devices) (p.devices ??= []).push({ ...d, id: newId(), a: ids.get(d.a)!, b: ids.get(d.b)!, point: local(d.a, d.point), axis: dirLocal(b.nodes.find((n) => n.id === d.a)!, d.axis) });
  return gid;
}
const BuilderImpl = Builder;

import { m3, rotationFromEulerDeg, v3 } from '../core/math';
const toLocal = (n: Part, q: Vec3): Vec3 => m3.mulVec(m3.transpose(rotationFromEulerDeg(n.rotation)), v3.sub(q, n.position)).map((x) => Math.round(x * 1e6) / 1e6) as Vec3;
const dirLocal = (n: Part, q: Vec3): Vec3 => m3.mulVec(m3.transpose(rotationFromEulerDeg(n.rotation)), q);

export const componentById = (id: string | undefined) => CATALOG.find((c) => c.id === id);
export const specOf = (d: Device) => (d.kind === 'bearing' ? BEARINGS[d.spec] : d.kind === 'gyro' ? GYROS[d.spec] : ROTARY[d.spec]);
