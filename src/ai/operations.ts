// The edit language the AI speaks. Every AI change is a list of these
// operations, validated against a schema and applied as ONE undo step.

import * as z from 'zod';
import { newId, ROOT, type Part, type Project, type SceneNode } from '../core/model';
import { defaultShape, type Shape, type ShapeKind } from '../core/shapes';
import type { Vec3 } from '../core/math';

const XYZ = z.object({ x: z.number(), y: z.number(), z: z.number() });

const Dims = z.object({
  width: z.number().nullable(),
  height: z.number().nullable(),
  depth: z.number().nullable(),
  fillet: z.number().nullable(),
  radius: z.number().nullable(),
  length: z.number().nullable(),
  radiusBottom: z.number().nullable(),
  radiusTop: z.number().nullable(),
  tube: z.number().nullable().describe('torus tube radius'),
  sides: z.number().nullable().describe('cylinder/cone: number of flat sides (3–64) for columns and pyramids; 0 = round'),
  chord: z.number().nullable().describe('profile with a NACA outline: its chord (length along local X)'),
  naca: z.string().nullable().describe('profile: generate the outline as a NACA 4-digit airfoil, e.g. "2412"'),
  outline: z.array(z.object({ x: z.number(), y: z.number() })).nullable().describe('profile: the cross-section as a closed list of points in the local XY plane, mm (instead of naca)'),
});

export const OperationSchema = z.object({
  op: z.enum(['add_part', 'add_group', 'update', 'delete']),
  ref: z.string().describe('add_*: a new short reference name you choose. update/delete: the id of an existing node.'),
  name: z.string().nullable(),
  parent: z.string().nullable().describe('Group id or a ref added earlier in this list. "root" = top level. null = top level for adds, unchanged for updates.'),
  shape: z.enum(['box', 'cylinder', 'cone', 'sphere', 'torus', 'capsule', 'profile']).nullable(),
  dims: Dims.nullable().describe('Millimetres. Only fields relevant to the shape; null = unchanged/default.'),
  hollow: z.boolean().nullable(),
  wall: z.number().nullable().describe('Wall thickness in mm when hollow'),
  openEnds: z.boolean().nullable(),
  materialId: z.string().nullable(),
  massGrams: z.number().nullable().describe('Known mass of a bought component in grams. 0 removes an override. null = unchanged.'),
  position: XYZ.nullable().describe('mm, relative to the parent group'),
  rotation: XYZ.nullable().describe('XYZ Euler degrees, relative to the parent group'),
});

export const PlanSchema = z.object({
  reply: z.string().describe('Short, friendly explanation for the user of what you did or found, including any assumptions about sizes.'),
  operations: z.array(OperationSchema),
});

export type Operation = z.infer<typeof OperationSchema>;
export type Plan = z.infer<typeof PlanSchema>;

const SHAPE_KEYS: Record<ShapeKind, string[]> = {
  box: ['width', 'height', 'depth', 'fillet'],
  cylinder: ['radius', 'length', 'sides'],
  cone: ['radiusBottom', 'radiusTop', 'length', 'sides'],
  sphere: ['radius'],
  torus: ['radius', 'tube'],
  capsule: ['radius', 'length'],
  profile: ['length'],
  turned: [],
  stacked: [],
};

function mergeShape(base: Shape, dims: Operation['dims']): Shape {
  if (!dims) return base;
  if (base.kind === 'profile') {
    // a cross-section stretched along Z: from points, or generated as a NACA airfoil
    let outline = base.outline;
    if (dims.outline && dims.outline.length >= 3) outline = { from: 'points', points: dims.outline.map((q) => [q.x, q.y] as [number, number]) };
    else if (dims.naca && /^\d{4}$/.test(dims.naca)) outline = { from: 'naca', code: dims.naca, chord: dims.chord && dims.chord > 0 ? dims.chord : outline.from === 'naca' ? outline.chord : 200 };
    else if (dims.chord && dims.chord > 0 && outline.from === 'naca') outline = { ...outline, chord: dims.chord };
    return { ...base, length: dims.length && dims.length > 0 ? dims.length : base.length, outline };
  }
  const out: Record<string, unknown> = { ...base };
  for (const k of SHAPE_KEYS[base.kind]) {
    const v = (dims as Record<string, unknown>)[k];
    if (v == null) continue;
    if (k === 'sides') { if (typeof v === 'number' && isFinite(v)) out[k] = v >= 3 ? Math.min(64, Math.round(v)) : 0; continue; }
    if (typeof v === 'number' && isFinite(v) && (v > 0 || (k === 'fillet' && v >= 0) || (k === 'radiusTop' && v >= 0))) out[k] = v;
  }
  return out as unknown as Shape;
}

const vec = (v: { x: number; y: number; z: number }): Vec3 => [v.x, v.y, v.z];

export interface ApplyResult { applied: number; skipped: string[]; created: string[] }

/** Apply AI operations to a project in place. Unknown ids/materials are skipped, never thrown. */
export function applyOperations(p: Project, ops: Operation[], validMaterial: (id: string) => boolean): ApplyResult {
  const refs = new Map<string, string>();
  const res: ApplyResult = { applied: 0, skipped: [], created: [] };
  const resolve = (r: string | null) => (r == null ? null : refs.get(r) ?? (p.nodes[r] ? r : undefined));

  const attach = (n: SceneNode, parentKey: string | null) => {
    const old = n.parentId ?? ROOT;
    p.children[old] = (p.children[old] ?? []).filter((c) => c !== n.id);
    n.parentId = parentKey;
    (p.children[parentKey ?? ROOT] ??= []).push(n.id);
  };

  for (const op of ops) {
    const parentId = op.parent == null || op.parent === 'root' ? null : resolve(op.parent);
    if (parentId === undefined || (parentId && p.nodes[parentId]?.type !== 'group')) {
      res.skipped.push(`${op.op} ${op.ref}: unknown parent group "${op.parent}"`);
      continue;
    }

    if (op.op === 'add_group') {
      const id = newId();
      refs.set(op.ref, id);
      p.nodes[id] = {
        id, name: op.name ?? op.ref, type: 'group', parentId: null, visible: true, collapsed: false,
        position: op.position ? vec(op.position) : [0, 0, 0], rotation: op.rotation ? vec(op.rotation) : [0, 0, 0],
      };
      p.children[id] = [];
      attach(p.nodes[id], parentId);
      res.created.push(id); res.applied++;
      continue;
    }

    if (op.op === 'add_part') {
      if (!op.shape) { res.skipped.push(`add_part ${op.ref}: no shape`); continue; }
      const id = newId();
      refs.set(op.ref, id);
      const part: Part = {
        id, name: op.name ?? op.ref, type: 'part', parentId: null, visible: true,
        position: op.position ? vec(op.position) : [0, 0, 0],
        rotation: op.rotation ? vec(op.rotation) : [0, 0, 0],
        shape: mergeShape(defaultShape(op.shape), op.dims),
        shell: { hollow: op.hollow ?? false, wall: op.wall ?? 2, openEnds: op.openEnds ?? false },
        materialId: op.materialId && validMaterial(op.materialId) ? op.materialId : 'al-6061-t6',
        massOverride: op.massGrams && op.massGrams > 0 ? op.massGrams / 1000 : null,
      };
      if (op.materialId && !validMaterial(op.materialId)) res.skipped.push(`${op.ref}: unknown material "${op.materialId}", used aluminium`);
      p.nodes[id] = part;
      attach(part, parentId);
      res.created.push(id); res.applied++;
      continue;
    }

    const targetId = resolve(op.ref);
    const n = targetId ? p.nodes[targetId] : undefined;
    if (!n || !targetId) { res.skipped.push(`${op.op}: no node "${op.ref}"`); continue; }

    if (op.op === 'delete') {
      const remove = (id: string) => {
        for (const c of [...(p.children[id] ?? [])]) remove(c);
        const node = p.nodes[id];
        if (!node) return;
        p.children[node.parentId ?? ROOT] = (p.children[node.parentId ?? ROOT] ?? []).filter((c) => c !== id);
        delete p.children[id];
        delete p.nodes[id];
      };
      remove(targetId);
      res.applied++;
      continue;
    }

    // update
    if (op.name) n.name = op.name;
    if (op.position) n.position = vec(op.position);
    if (op.rotation) n.rotation = vec(op.rotation);
    if (op.parent != null && parentId !== targetId) attach(n, parentId);
    if (n.type === 'part') {
      if (op.shape && op.shape !== n.shape.kind) n.shape = defaultShape(op.shape);
      n.shape = mergeShape(n.shape, op.dims);
      if (op.hollow != null) n.shell.hollow = op.hollow;
      if (op.wall != null && op.wall > 0) n.shell.wall = op.wall;
      if (op.openEnds != null) n.shell.openEnds = op.openEnds;
      if (op.materialId) {
        if (validMaterial(op.materialId)) n.materialId = op.materialId;
        else res.skipped.push(`${op.ref}: unknown material "${op.materialId}"`);
      }
      if (op.massGrams != null) n.massOverride = op.massGrams > 0 ? op.massGrams / 1000 : null;
    }
    res.applied++;
  }
  return res;
}
