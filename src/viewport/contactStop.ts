// Dragging stops where parts touch, as in real life (owner #86: "i can easily clip through things").
//
// While a part (and everything joined to it) is dragged, each bit of the way is checked against every part it
// could run into; at the first contact it stops, flush, and can still slide along the other direction.
// Parts that already overlap when the drag starts (a blade sunk into its hub) don't block each other.

import * as THREE from 'three';
import type { MeshBVH } from 'three-mesh-bvh';
import type { Part, Project } from '../core/model';
import { isMatter } from '../core/cuts';
import { getGeometry, partGeometry } from './geometry';
import type { Vec3 } from '../core/math';
import { worldMatrix } from './interference';
import { surfacesCross } from './crossing';
import { MIN_WALL, radialWall } from '../core/shapesWall';

type BVHGeom = THREE.BufferGeometry & { boundsTree: MeshBVH };

/** Sinking in less than this counts as touching, not overlapping, mm (parts set flush must not count as
 *  overlapping because of rounding). */
const SKIN = 0.05;

interface Item { id: string; geom: BVHGeom; m: THREE.Matrix4; inv: THREE.Matrix4; box: THREE.Box3; thin: number }

/** The thinnest material in a part, mm: checking points closer together than that can't jump through it. */
function thinnest(n: Part, box: THREE.Box3): number {
  const s = box.getSize(new THREE.Vector3()), t = Math.min(s.x, s.y, s.z);
  return Math.max(0.3, n.shell.hollow ? Math.min(t, n.shell.wall) : t);
}

export class ContactStop {
  private moving: Item[] = [];
  private still: Item[] = [];
  private ignore = new Set<string>();
  private at = new THREE.Vector3();

  /** @param ids every node that moves along (parts, groups and their riders) */
  constructor(project: Project, ids: Iterable<string>) {
    const set = new Set<string>();
    const visit = (id: string) => { set.add(id); (project.children[id] ?? []).forEach(visit); };
    for (const id of ids) visit(id);
    for (const n of Object.values(project.nodes)) {
      if (!isMatter(n) || !shown(project, n)) continue;
      const geom = partGeometry(project, n) as BVHGeom, m = worldMatrix(project, n.id), box = geom.boundingBox!.clone();
      const item: Item = { id: n.id, geom, m, inv: m.clone().invert(), box: box.clone().applyMatrix4(m), thin: thinnest(n, box) };
      if (!set.has(n.id)) { this.still.push(item); continue; }
      // the moving part is tested a hair (SKIN) smaller all round
      const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), k = (v: number) => Math.max(0.2, 1 - (2 * SKIN) / Math.max(v, 1e-6));
      item.m = m.clone().multiply(new THREE.Matrix4().makeTranslation(c)).multiply(new THREE.Matrix4().makeScale(k(s.x), k(s.y), k(s.z))).multiply(new THREE.Matrix4().makeTranslation(c.clone().negate()));
      this.moving.push(item);
    }
    for (const a of this.moving) for (const b of this.still) if (a.box.intersectsBox(b.box) && this.hits(a, b, this.at)) this.ignore.add(`${a.id}|${b.id}`);
  }

  private tmp = new THREE.Matrix4();
  private hits(a: Item, b: Item, d: THREE.Vector3): boolean {
    // a's surface in b's frame, moved by d
    const m = this.tmp.makeTranslation(d).multiply(a.m).premultiply(b.inv);
    return surfacesCross(b.geom, a.geom, m);
  }

  /** How far it gets on the way to `want` (mm from where the drag started), and the part that stops it. */
  limit(want: THREE.Vector3): { delta: THREE.Vector3; hit: string | null } {
    let hit: string | null = null;
    // one direction at a time, the longest first: blocked one way, it still slides the other
    const axes = [0, 1, 2].sort((x, y) => Math.abs(want.getComponent(y) - this.at.getComponent(y)) - Math.abs(want.getComponent(x) - this.at.getComponent(x)));
    for (const ax of axes) {
      const from = this.at.getComponent(ax), L = want.getComponent(ax) - from;
      if (Math.abs(L) < 1e-9) continue;
      let free = Math.abs(L), stop: string | null = null;
      const dir = Math.sign(L), p = new THREE.Vector3();
      const test = (a: Item, b: Item, d: number) => this.hits(a, b, p.copy(this.at).setComponent(ax, from + dir * d));
      for (const a of this.moving) {
        const swept = a.box.clone().translate(this.at);
        if (dir > 0) swept.max.setComponent(ax, swept.max.getComponent(ax) + free); else swept.min.setComponent(ax, swept.min.getComponent(ax) - free);
        for (const b of this.still) {
          if (!swept.intersectsBox(b.box) || this.ignore.has(`${a.id}|${b.id}`)) continue;
          // steps shorter than the material is thick, then close in on the first one that overlaps
          const n = Math.min(200, Math.max(1, Math.ceil(free / (0.8 * Math.min(a.thin, b.thin)))));
          const len = free;
          for (let i = 1; i <= n; i++) {
            const d = (len * i) / n;
            if (!test(a, b, d)) continue;
            let lo = (len * (i - 1)) / n, hi = d;
            while (hi - lo > 0.002) { const mid = (lo + hi) / 2; if (test(a, b, mid)) hi = mid; else lo = mid; }
            const reach = Math.max(0, lo - SKIN);     // the test body is SKIN smaller: flush is that much earlier
            if (reach < free) { free = reach; stop = b.id; }
            break;
          }
        }
      }
      if (stop) hit = stop;
      this.at.setComponent(ax, from + dir * free);
      if (stop) this.at.setComponent(ax, Math.round(this.at.getComponent(ax) * 100) / 100);
    }
    return { delta: this.at.clone(), hit };
  }
  /** Moved there without checking (⌘ held): go on from there; what it now overlaps no longer blocks it. */
  jump(to: THREE.Vector3) {
    this.at.copy(to);
    for (const a of this.moving) for (const b of this.still) {
      const k = `${a.id}|${b.id}`;
      if (a.box.clone().translate(to).intersectsBox(b.box) && this.hits(a, b, to)) this.ignore.add(k); else this.ignore.delete(k);
    }
  }
}

function shown(p: Project, n: Part): boolean {
  for (let x: (typeof p.nodes)[string] | undefined = n; x; x = x.parentId ? p.nodes[x.parentId] : undefined) if (!x.visible) return false;
  return true;
}

/** Resizing stops where parts touch too (owner #141: "resize should also have colission (like drag)"). Asks whether the part,
 *  with a new shape and position, would sink into another part. Parts it already overlaps when the resize starts don't count. */
/** A hollow round part with SKIN of slack on every surface, plus the depth of its flat facets (a round surface is drawn
 *  as flat strips whose middles lie inside the true circle: 0.14 mm on a 145 mm bore), so parts that touch the true
 *  surface don't count as sunk in. Null for other parts. */
function slackHollow(shape: Part['shape'], shell: Part['shell']): { shape: Part['shape']; shell: Part['shell'] } | null {
  const w = radialWall(shape, shell);
  if (!w) return null;
  const s = SKIN + (w.sides ? 0 : w.outer * (1 - Math.cos(Math.PI / (shape.kind === 'torus' ? 32 : 64))));
  const next = { ...shape, [w.key]: Math.max(MIN_WALL, w.outer - s) } as Part['shape'];
  if ((next.kind === 'cylinder' || next.kind === 'capsule') && 'length' in shape) next.length = Math.max(MIN_WALL, shape.length - 2 * s);
  return { shape: next, shell: { ...shell, wall: Math.max(MIN_WALL, shell.wall - 2 * s) } };
}

export class ResizeStop {
  private still: Item[] = [];
  private ignore = new Set<string>();
  constructor(private project: Project, private id: string) {
    const self = project.nodes[id] as Part;
    for (const n of Object.values(project.nodes)) {
      if (n.id === id || !isMatter(n) || !shown(project, n)) continue;
      const geom = partGeometry(project, n) as BVHGeom, m = worldMatrix(project, n.id), box = geom.boundingBox!.clone();
      this.still.push({ id: n.id, geom, m, inv: m.clone().invert(), box: box.clone().applyMatrix4(m), thin: thinnest(n, box) });
    }
    for (const b of this.overlapping(self.shape, self.position)) this.ignore.add(b);
  }
  /** the parts the resized part would sink into (more than SKIN) */
  private overlapping(shape: Part['shape'], position: Vec3, wall?: number): string[] {
    const n0 = this.project.nodes[this.id] as Part, n = { ...n0, shape, position, shell: wall === undefined ? n0.shell : { ...n0.shell, wall } };
    const m = worldMatrix({ ...this.project, nodes: { ...this.project.nodes, [this.id]: n } }, this.id);
    // a hollow round part (a ring with balls in its bore, owner #158): its outside a little smaller and its bore a
    // little larger. Shrinking the whole shape toward its middle would make the bore smaller, so what sits in the bore
    // would count as sunk in from the start and never stop it.
    const slack = slackHollow(shape, n.shell);
    const geom = getGeometry(slack?.shape ?? shape, slack?.shell ?? n.shell) as BVHGeom, box = geom.boundingBox!.clone();
    const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), k = (v: number) => (slack ? 1 : Math.max(0.2, 1 - (2 * SKIN) / Math.max(v, 1e-6)));
    const shrunk = m.clone().multiply(new THREE.Matrix4().makeTranslation(c)).multiply(new THREE.Matrix4().makeScale(k(s.x), k(s.y), k(s.z))).multiply(new THREE.Matrix4().makeTranslation(c.clone().negate()));
    const wbox = box.clone().applyMatrix4(m), out: string[] = [], t = new THREE.Matrix4();
    for (const b of this.still) if (wbox.intersectsBox(b.box) && surfacesCross(b.geom, geom, t.copy(shrunk).premultiply(b.inv))) out.push(b.id);
    return out;
  }
  /** null if it fits, else the part it would sink into */
  blockedBy(shape: Part['shape'], position: Vec3, wall?: number): string | null {
    return this.overlapping(shape, position, wall).find((b) => !this.ignore.has(b)) ?? null;
  }
}
