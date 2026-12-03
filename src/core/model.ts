// The Renaissance document model: a tree of groups and parts.
// Pure data — serializable to JSON, editable by the UI and by the AI.

import type { Vec3, Mat3 } from './math';
import { m3, v3, rotationFromEulerDeg } from './math';
import type { Shape, Shell } from './shapes';
import { migrateShape } from './shapes';
import type { Material } from './materials';

export interface NodeBase {
  id: string;
  name: string;
  parentId: string | null;
  /** mm, relative to parent */
  position: Vec3;
  /** XYZ Euler degrees, relative to parent */
  rotation: Vec3;
  visible: boolean;
}

export interface Part extends NodeBase {
  type: 'part';
  /** this part carries the body (held / supported here in the structure check) */
  support?: boolean;
  /** fixed in place in Play mode (bolted to the world: a table, a wall, a test stand) */
  anchored?: boolean;
  shape: Shape;
  shell: Shell;
  materialId: string;
  /** kg. When set (e.g. a bought-in battery or motor), overrides material density. */
  massOverride: number | null;
  /**
   * Set → this part is empty space, not material: it removes material from the listed parts
   * (a drilled hole, a groove, a cut-out). It has no mass and doesn't collide. See core/cuts.ts.
   */
  cutFrom?: string[];
  /** holes made in it for good: the shapes of empty space that were applied (or whose tool was deleted). They
   *  move with the part. See core/cuts.ts. */
  holes?: Hole[];
  /** pushes and pulls on its surface (core/warp.ts): the warped shape is the real shape */
  warps?: import('./warp').Warp[];
  /** lines across it in any direction and how the sections between them are changed (core/sectionsAny.ts) */
  slices?: import('./sectionsAny').SliceSet[];
  /** how its surface is prepared: dry (default), oiled/greased, PTFE-coated — sets friction with what it touches */
  surface?: import('./friction').SurfaceCondition;
}

/** A shape of empty space in a part, placed in the part's own frame (mm, XYZ Euler degrees). */
export interface Hole {
  id: string;
  name: string;
  shape: Shape;
  shell: Shell;
  warps?: import('./warp').Warp[];
  position: Vec3;
  rotation: Vec3;
}

export interface Group extends NodeBase {
  type: 'group';
  collapsed: boolean;
  /** set when this group is a real component from the list (src/components): its id there */
  component?: string;
}

/**
 * What the inside of a bought component does between two of its parts, where drawing every ball and winding would add
 * nothing: a ball bearing (b turns in a about the axis, with the bearing's own friction), a motor (a source of torque
 * with its real torque–speed line), a servo (that motor plus its position control) or a gyro chip (reads how fast part a turns). Data: src/components/specs.ts.
 * Nothing else is built in: what they manage to move, and how fast, follows from mass, contact and air.
 */
export interface Device {
  id: string;
  kind: 'bearing' | 'motor' | 'servo' | 'gyro';
  /** which real thing: key in src/components/specs.ts */
  spec: string;
  /** the part that holds (housing, outer ring) and the part that turns (shaft, inner ring) */
  a: string;
  b: string;
  /** a point on the axis and its direction, in part a's frame (mm, unit vector) */
  point: Vec3;
  axis: Vec3;
  /** motor: share of the supply voltage, −1 … 1; servo: the angle asked for, degrees */
  set: number;
  /** supply voltage, V (default: the one the data are for) */
  volts?: number;
  /** switched on when Play starts */
  on: boolean;
  /** gyro: its range, °/s (one of its data sheet's), and its filter, Hz. Its axes are part a's: X along it, Z out of its
   *  top (part a's Y), Y = Z × X. For a gyro, b is the same part as a. */
  range?: number;
  filter?: number;
}

/** Where a line is tied: a point on a part, in that part's own frame (mm). */
export interface LineEnd { part: string; point: Vec3; /** a line's loose end (not tied): `part` is '' and `point` is where it lies, world mm */ free?: true }
/** A round part the line goes round (a pulley, a drum, a post): the circle's centre and axis in that part's own frame (mm,
 *  unit vector), the radius the line's middle lies at (mm), and which way it goes round (+1: anticlockwise looking down the
 *  axis, from end a toward end b). Whether the line grips it or slides over it follows from friction (capstan law). */
export interface LineWrap { part: string; point: Vec3; axis: Vec3; radius: number; side: 1 | -1 }
/** A thread, cord, rope or wire from one part to another, maybe over round parts (components/specs.ts LINES). It pulls,
 *  never pushes; it stretches by its real stiffness; it snaps at its breaking load. */
export interface Line {
  id: string;
  name?: string;
  /** which real line: key in LINES */
  spec: string;
  a: LineEnd;
  b: LineEnd;
  over?: LineWrap[];
  /** end b is wound on this round part (a winch drum or a servo's pulley): turning it winds the line in or pays it out. Then
   *  b.part is that part and `length` counts only the line off the drum. */
  drum?: LineWrap;
  /** its length when not pulled (mm). Shorter than the path = it starts pulled tight; longer = it hangs slack. */
  length: number;
  /** a line with a loose end: where it lies at the start between its ends (world mm, in order from a to b; coiled, hanging).
   *  Such a line is a chain with its own weight in Play (sim/chain.ts); a line tied at both ends ignores this. */
  lay?: Vec3[];
}

/** A compression coil spring seated between two parts: it pushes them apart along the line between its seats while it is
 *  shorter than its free length, never pulls, and stops dead at its solid length (every coil touching). Its rate comes from
 *  its wire and coils (components/specs.ts coil()); a catalogue spring copies a real one (SPRINGS). Sizes in mm. */
export interface Spring {
  id: string;
  name?: string;
  /** a real catalogue spring (key in SPRINGS), or none: built from the numbers below */
  catalogue?: string;
  wire: string; d: number; OD: number; total: number; free: number; ends: 'closed-ground' | 'closed';
  /** where its two ends sit */
  a: LineEnd; b: LineEnd;
}

/** A torsion spring: its coil sits round an axis (a pin), one leg presses on part a, the other on part b; turning b against a
 *  about the axis winds it up and it twists back. Rate from wire and coils (components/specs.ts torsionCoil()). Sizes in mm. */
export interface TorsionSpring {
  id: string;
  name?: string;
  /** a real catalogue spring (key in TORSION_SPRINGS), or none */
  catalogue?: string;
  wire: string; d: number; OD: number; coils: number;
  /** the parts its two legs press on */
  a: string; b: string;
  /** a point on its axis and the axis, in part a's frame (mm, unit vector) */
  point: Vec3; axis: Vec3;
  /** how far it is wound up when Play starts, degrees (its pull then: rate × this). It turns b the positive way about the axis
   *  (right-hand rule) as it unwinds. */
  wind: number;
  /** legs hooked to their parts (it also pulls back if turned past free), or just resting on them (it lets go at free) */
  hooked: boolean;
}

export type SceneNode = Part | Group;

export interface Environment {
  /** geometric altitude, m */
  altitude: number;
  /** true airspeed, m/s */
  airspeed: number;
  /** offset from ISA temperature, K */
  temperatureOffset: number;
  /** how far the air comes up from below the model's nose (−X end) in the instant readouts, degrees */
  angleOfAttack?: number;
  /** wind in Play: speed (m/s) and the compass direction it blows toward (0° = +X, 90° = −Z), horizontal */
  wind?: { speed: number; toward: number };
  /** structure check: multiples of gravity the model must survive (1 = resting) */
  loadFactor?: number;
  /** controlled-environment settings (planet, air model, switched-off laws) */
  world?: import('../kernel/world').WorldSettings;
}

export type JointKind = 'fused' | 'bonded' | 'bolted' | 'hinge' | 'slider' | 'press';
/** joints that lock parts together into one rigid body */
export const isRigidJoint = (k: JointKind) => k === 'fused' || k === 'bonded' || k === 'bolted' || k === 'press';
export type BoltSize = 'M2' | 'M2.5' | 'M3' | 'M4' | 'M5' | 'M6';

/** A physical connection between two parts. Grouping organises; joints attach. */
export interface Joint {
  id: string;
  a: string;
  b: string;
  kind: JointKind;
  /** where the parts meet, in part `a`'s own frame (mm) — so the joint moves with the part */
  point: Vec3;
  fastener?: { size: BoltSize; count: number };
  /** hinge / slider: axis in part `a`'s frame (unit vector). Default +Y. */
  axis?: Vec3;
  /** hinge: allowed rotation in degrees from the start position; slider: travel in mm */
  limits?: [number, number] | null;
  /** hinge: friction-like damping (0 = free-swinging) */
  damping?: number;
  /** hinge servo / slider actuator: drive towards this angle (°) or position (mm) */
  drive?: { target: number; stiffness: number } | null;
  /** let the two connected parts collide with each other (default off for hinges and sliders) */
  collide?: boolean;
}

export interface Project {
  version: 1;
  name: string;
  nodes: Record<string, SceneNode>;
  /** connections between parts (optional in older files) */
  joints?: Joint[];
  /** what bought components do inside (bearings, motors, servos) */
  devices?: Device[];
  /** threads, cords, ropes and wires between parts */
  lines?: Line[];
  /** coil springs between parts */
  springs?: Spring[];
  /** torsion springs about an axis between two parts */
  torsions?: TorsionSpring[];
  /** Ordered child ids per parent ('root' for top level). */
  children: Record<string, string[]>;
  customMaterials: Material[];
  environment: Environment;
}

export const ROOT = 'root';

/** Bring a project from an older version up to date (in place). Old 'wing' shapes become profiles. */
export function migrateProject(p: Project): Project {
  for (const n of Object.values(p.nodes)) if (n.type === 'part') n.shape = migrateShape(n.shape);
  return p;
}

export const newId = () => Math.random().toString(36).slice(2, 10);

export const emptyProject = (): Project => ({
  version: 1,
  name: 'Untitled',
  nodes: {},
  children: { [ROOT]: [] },
  customMaterials: [],
  joints: [],
  environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 },
});

export interface WorldTransform {
  R: Mat3;
  /** mm */
  t: Vec3;
}

export function worldTransform(nodes: Record<string, SceneNode>, id: string): WorldTransform {
  const chain: SceneNode[] = [];
  let cur: SceneNode | undefined = nodes[id];
  while (cur) {
    chain.unshift(cur);
    cur = cur.parentId ? nodes[cur.parentId] : undefined;
  }
  let R = m3.identity();
  let t: Vec3 = [0, 0, 0];
  for (const n of chain) {
    t = v3.add(m3.mulVec(R, n.position), t);
    R = m3.mul(R, rotationFromEulerDeg(n.rotation));
  }
  return { R, t };
}

/** All part ids under a node (inclusive), depth-first. */
export function descendantParts(project: Project, id: string): string[] {
  const out: string[] = [];
  const visit = (nid: string) => {
    const n = project.nodes[nid];
    if (n?.type === 'part') out.push(nid);
    for (const c of project.children[nid] ?? []) visit(c);
  };
  visit(id);
  return out;
}

export function isAncestor(project: Project, ancestorId: string, id: string): boolean {
  let cur = project.nodes[id];
  while (cur?.parentId) {
    if (cur.parentId === ancestorId) return true;
    cur = project.nodes[cur.parentId];
  }
  return false;
}

/** World point (mm) → a part's local frame (mm). */
export function worldToLocal(nodes: Record<string, SceneNode>, id: string, world: Vec3): Vec3 {
  const { R, t } = worldTransform(nodes, id);
  return m3.mulVec(m3.transpose(R), v3.sub(world, t));
}

/** Local point (mm) in a part's frame → world (mm). */
export function localToWorld(nodes: Record<string, SceneNode>, id: string, local: Vec3): Vec3 {
  const { R, t } = worldTransform(nodes, id);
  return v3.add(m3.mulVec(R, local), t);
}

/** Where a joint sits in the world right now (mm). */
export const jointWorldPoint = (nodes: Record<string, SceneNode>, j: Joint): Vec3 => localToWorld(nodes, j.a, j.point);
