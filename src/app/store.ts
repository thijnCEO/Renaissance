// Application state. One store; the project is plain data and every edit
// goes through `commit`, which records undo history.

import { create } from 'zustand';
import { share } from './share';
import type { Vec3 } from '../core/math';
import * as THREE from 'three';
import {
  emptyProject, newId, ROOT, isAncestor, worldTransform, worldToLocal, jointWorldPoint, migrateProject,
  type Project, type Part, type Group, type SceneNode, type Environment, type Joint, type JointKind, type Device,
} from '../core/model';
import { DIMS, dimValue, heldEnd, moveOrigin, partsIn, resizePart, type Keep } from '../core/edit';
import { componentById, insertComponent } from '../components/catalog';
import { relativePose, removedByCut, removedByHole } from '../core/cuts';
import { alongAxis, asSectioned, axisOf, lineY, sectionsLength, simplestShape, splitSections, type Sectioned } from '../core/sections';
import { fitOf, moveWithRiders, rodRadius, rotationBetween } from '../core/fit';
import { rigidRoots } from '../core/structure';
import { findContact, touchingPairs, TOUCH_MM } from '../viewport/contacts';
import { overlapsOf } from '../viewport/interference';
import { nodeBounds } from '../viewport/explode';
import { eulerDegOf, type PlaceWhat } from '../viewport/placing';
import { defaultShape, type ShapeKind } from '../core/shapes';
import { PRESET_MATERIALS, type Material } from '../core/materials';
import { m3, v3, rotationFromEulerDeg, type Mat3 } from '../core/math';

export type GizmoMode = 'translate' | 'rotate' | 'size' | 'none';
export type RightTab = 'inspector' | 'mass' | 'environment' | 'learn';

/** Keyboard-driven transform: G/R/S, then X/Y/Z, then a number, then Enter. */
export interface QuickOp { op: 'move' | 'rotate' | 'size'; axis: 0 | 1 | 2 | null; text: string }

/** Requests for the camera rig inside the canvas. */
export type CameraRequest =
  | { kind: 'view'; dir: [number, number, number]; nonce: number }
  | { kind: 'frame'; nonce: number }
  /** back to the whole model (or what you are working on), seen from the usual corner */
  | { kind: 'home'; nonce: number };

export interface ViewState {
  explode: number;
  /** groups the exploded view spreads (taken from the selection when it is switched on); empty = the whole model */
  explodeOnly?: string[];
  showCOM: boolean;
  section: boolean;
  sectionOffset: number;
  gizmo: GizmoMode;
  wireframe: boolean;
  dimensions: boolean;
  attitude: boolean;
  grid: boolean;
  /** grid snap step in mm (0 = free) */
  snap: number;
  theme: 'atelier' | 'codex';
  drafting: boolean;
  /** show joints and floating parts */
  connections: boolean;
  /** colour parts by safety factor */
  structure: boolean;
  /** dragging stops where parts touch (⌘ while dragging goes through) */
  contact: boolean;
  /** draw cutting shapes (empty space) as ghosts; off: only the holes they make */
  cutters: boolean;
}

interface State {
  project: Project;
  selection: string[];
  past: Project[];
  future: Project[];
  view: ViewState;
  rightTab: RightTab;
  assistantOpen: boolean;
  /** pairs of overlapping part ids from the last interference check */
  interference: [string, string][] | null;
  /** a short message shown as a toast (e.g. "Detached from …") */
  notice: string | null;
  setNotice: (msg: string | null) => void;
  /** While set, consecutive commits with the same token merge into one undo step (scrubbing, nudging). */
  mergeToken: string | null;
  lastMergeToken: string | null;
  filePath: string | null;
  dirty: boolean;
  quick: QuickOp | null;
  camera: CameraRequest | null;
  overlay: 'cheatsheet' | 'add' | null;
  /** quantity id whose explanation is open ("Why?") */
  why: string | null;
  /** concept card open in the Learn tab */
  concept: string | null;

  commit: (fn: (p: Project) => void) => void;
  /** Start a continuous edit (e.g. gizmo drag): records one undo step. */
  beginLive: () => void;
  /** Apply an edit without recording history (used during drags). */
  live: (fn: (p: Project) => void) => void;
  undo: () => void;
  redo: () => void;
  select: (ids: string[]) => void;
  toggleSelect: (id: string) => void;
  setView: (v: Partial<ViewState>) => void;
  setRightTab: (t: RightTab) => void;
  setAssistantOpen: (o: boolean) => void;
  setInterference: (r: [string, string][] | null) => void;
  setMergeToken: (t: string | null) => void;
  setQuick: (q: QuickOp | null) => void;
  requestCamera: (r: { kind: 'view'; dir: [number, number, number] } | { kind: 'frame' } | { kind: 'home' }) => void;
  setOverlay: (o: 'cheatsheet' | 'add' | null) => void;
  setWhy: (id: string | null) => void;
  openConcept: (id: string | null) => void;

  addPart: (kind: ShapeKind, opts?: Partial<Part>) => string;
  addGroup: (name?: string) => string;
  /** put a real component from the list in the model, beside what is there */
  addComponent: (id: string, at?: { position: Vec3; R: Mat3; parentId?: string | null }) => string | null;
  /** placing a new part or component where you click (owner #143): what, and the group it goes in */
  placing: { what: PlaceWhat; parentId: string | null } | null;
  startPlacing: (what: PlaceWhat | null) => void;
  /** put the thing being placed at this world pose (one undo step) and select it; `more`: keep placing */
  placeHere: (position: Vec3, R: Mat3, more?: boolean) => string | null;
  updateDevice: (id: string, patch: Partial<Device>) => void;
  updateNode: (id: string, patch: Partial<Part> | Partial<Group>) => void;
  /** empty-space parts that cut nothing yet start cutting the parts they now overlap */
  settleCuts: (ids: string[]) => void;
  deleteNodes: (ids: string[]) => void;
  /** Make a shape's hole part of the parts it cuts (or of `into`). The shape goes, unless `keep`: then it stays as
   *  the solid that fits in the hole. Returns the parts that got a hole. */
  applyCut: (tool: string, opts?: { into?: string[]; keep?: boolean }) => string[];
  /** Cut a round part in two at height y (its own frame): the piece above the line becomes a part of its own.
   *  Connections and holes go with the piece they are on. Returns the new part. */
  sawOff: (part: string, y: number) => string | null;
  /** the model is out of the camera's sight */
  lost: boolean;
  /** Working on these only (parts or groups): the rest is greyed out and can't be clicked. Null: everything. */
  focus: { ids: string[]; hide: boolean } | null;
  /** start working on the given nodes only (empty: leave) */
  setFocus: (ids: string[] | null) => void;
  /** Turn the selection as one by `deg` about a world axis, round its own middle; joined parts come along. */
  turnSelection: (axis: 0 | 1 | 2, deg: number) => void;
  /** turn each selected thing to the nearest right angles */
  straighten: () => void;
  /** the section being edited of a turned part (core/turned.ts), and the part waiting for a click to place a line */
  activeSection: { part: string; i: number } | null;
  splitPick: string | null;
  /** which way the lines across a box go while placing the first one (null: its longest way) */
  splitAxis: 0 | 1 | 2 | null;
  /** the picked section of a set of lines in any direction (core/sectionsAny.ts) */
  activeSlice: { part: string; set: string; i: number } | null;
  /** degrees the line being placed is turned from the way it first goes (keys [ ]; owner #142) */
  splitTurn: number;
  /** an applied hole becomes a cutting shape of its own again */
  takeOutHole: (part: string, hole: string) => void;
  /** fill an applied hole */
  fillHole: (part: string, hole: string) => void;
  duplicate: (ids: string[]) => void;
  copy: () => void;
  paste: () => void;
  /** repeat the selection: linear (step per copy) or circular (around the parent's axis) */
  pattern: (ids: string[], count: number, mode: { kind: 'linear'; step: Vec3 } | { kind: 'circular'; axis: 0 | 1 | 2; totalDeg: number; about?: string }) => void;
  clipboard: Snapshot | null;
  lastDuplicate: { source: string[]; created: string[] } | null;
  /** warping (core/warp.ts): the part waiting for a click to place a warp point, and the warp being edited */
  warpPick: string | null;
  activeWarp: { part: string; id: string } | null;
  reparent: (id: string, parentId: string | null) => void;
  groupSelection: () => void;
  ungroup: (ids: string[]) => void;
  connect: (a: string, b: string, kind?: JointKind) => string | null;
  /** Join every part under `ids` to `target` (a part or a group) wherever they touch: one connection per
   *  touching pair, one undo step. Parts that don't touch it can't be joined; they are named. */
  connectAll: (ids: string[], target: string, kind: JointKind) => { joined: number; apart: string[] };
  /** remove all connections between the parts under `ids` */
  disconnectAll: (ids: string[]) => void;
  /** the same change for many parts (one undo step) */
  updateMany: (ids: string[], patch: Partial<Part>) => void;
  /** set (or change by) one size of many parts of the same shape */
  resizeMany: (ids: string[], key: string, change: { to: number } | { by: number }, keep: Keep | 'held') => void;
  disconnect: (jointId: string) => void;
  updateJoint: (jointId: string, patch: Partial<Joint>) => void;
  setSupport: (partId: string) => void;
  bridgeWithStrut: (a: string, b: string) => string | null;
  /** Put a round part on the axis of a round hole (turning it into line), with a gap all round: made by changing
   *  the hole, by changing the rod, or left as it is. Returns a message when it can't. */
  fitInside: (rod: string, host: string, gap: number, change: 'hole' | 'rod' | 'none', centre: boolean) => string | null;
  /** move every selected node (except the target) so its centre lines up with the target's on the chosen axes */
  alignTo: (targetId: string, axes: [boolean, boolean, boolean]) => void;
  /** top-level body a node belongs to */
  bodyOf: (id: string) => string;
  /** fold or open a group in the part list (not an undo step); deep = everything inside it too */
  toggleCollapsed: (id: string, deep?: boolean) => void;
  setAllCollapsed: (to: boolean) => void;
  /** open the groups a part is in, so its row shows */
  reveal: (id: string) => void;
  /** ⇧-click in the list: select every visible row from the last clicked one to this one */
  selectRange: (id: string) => void;
  /** the row whose name is being typed in the part list */
  renaming: string | null;
  setRenaming: (id: string | null) => void;
  hoverBody: string | null;
  setHoverBody: (id: string | null) => void;
  setEnvironment: (e: Partial<Environment>) => void;
  addCustomMaterial: (m: Material) => void;
  loadProject: (p: Project, path?: string | null) => void;
  newProject: () => void;
  markSaved: (path: string) => void;
}

const HISTORY_LIMIT = 200;

export const useStore = create<State>((set, get) => ({
  project: demoProject(),
  selection: [],
  past: [],
  future: [],
  view: { explode: 0, showCOM: true, section: false, sectionOffset: 0, gizmo: 'translate', wireframe: false, dimensions: true, attitude: true, grid: true, snap: 0, theme: initialTheme(), drafting: false, connections: false, structure: false, contact: true, cutters: true },
  rightTab: 'inspector',
  assistantOpen: false,
  interference: null,
  notice: null,
  setNotice: (msg) => set({ notice: msg }),
  mergeToken: null,
  lastMergeToken: null,
  filePath: null,
  dirty: false,
  quick: null,
  camera: null,
  overlay: null,
  clipboard: null,
  lastDuplicate: null,
  warpPick: null,
  activeWarp: null,
  why: null,
  concept: null,

  commit: (fn) => {
    const { project: prev, mergeToken, lastMergeToken } = get();
    let next = structuredClone(prev);
    fn(next);
    next = share(prev, next);
    if (next === prev) return; // nothing changed: no undo step
    const merge = mergeToken != null && mergeToken === lastMergeToken;
    set((s) => ({
      project: next,
      past: merge ? s.past : [...s.past.slice(-HISTORY_LIMIT + 1), prev],
      future: [],
      interference: null,
      dirty: true,
      lastMergeToken: mergeToken,
    }));
  },
  beginLive: () => set((s) => ({ past: [...s.past.slice(-HISTORY_LIMIT + 1), s.project], future: [] })),
  live: (fn) => {
    const prev = get().project;
    let next = structuredClone(prev);
    fn(next);
    next = share(prev, next);
    if (next !== prev) set({ project: next, dirty: true, interference: null });
  },
  undo: () => {
    const { past, project, future } = get();
    if (!past.length) return;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future], interference: null, dirty: true });
    pruneSelection();
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length) return;
    set({ project: future[0], future: future.slice(1), past: [...past, project], interference: null, dirty: true });
    pruneSelection();
  },
  select: (ids) => set((s) => ({ selection: ids, ...(s.activeSection && !ids.includes(s.activeSection.part) ? { activeSection: null } : {}), ...(s.activeSlice && !ids.includes(s.activeSlice.part) ? { activeSlice: null } : {}), ...(s.splitPick && !ids.includes(s.splitPick) ? { splitPick: null } : {}) })),
  toggleSelect: (id) =>
    set((s) => ({ selection: s.selection.includes(id) ? s.selection.filter((x) => x !== id) : [...s.selection, id] })),
  setView: (v) => set((s) => {
    const view = { ...s.view, ...v };
    // switching the exploded view on: spread only the selected groups (none selected = the whole model)
    if (v.explode !== undefined && v.explode > 0 && !(s.view.explode > 0)) view.explodeOnly = s.selection.filter((id) => s.project.nodes[id]?.type === 'group');
    return { view };
  }),
  setRightTab: (t) => set({ rightTab: t }),
  setAssistantOpen: (o) => set({ assistantOpen: o }),
  setInterference: (r) => set({ interference: r }),
  setMergeToken: (t) => set({ mergeToken: t }),
  setQuick: (q) => set({ quick: q }),
  requestCamera: (r) => set({ camera: { ...r, nonce: Math.random() } as CameraRequest }),
  setOverlay: (o) => set({ overlay: o }),
  setWhy: (id) => set({ why: id }),
  openConcept: (id) => set({ concept: id, rightTab: id ? 'learn' : get().rightTab }),

  addPart: (kind, opts = {}) => {
    const id = opts.id ?? newId();
    const sel = get().selection[0];
    const selNode = sel ? get().project.nodes[sel] : undefined;
    const focus = get().focus, home = focus?.ids.map((x) => get().project.nodes[x]).find((n) => n?.type === 'group')?.id ?? null;
    const parentId = opts.parentId !== undefined ? opts.parentId : selNode?.type === 'group' ? selNode.id : home;
    get().commit((p) => {
      const count = Object.values(p.nodes).filter((n) => n.type === 'part' && n.shape.kind === kind).length;
      const part: Part = {
        id,
        name: `${kind[0].toUpperCase()}${kind.slice(1)} ${count + 1}`,
        type: 'part',
        parentId,
        position: [0, 0, 0],
        rotation: [0, 0, 0],
        visible: true,
        shape: defaultShape(kind),
        shell: { hollow: false, wall: 2, openEnds: false },
        materialId: 'al-6061-t6',
        massOverride: null,
        ...opts,
      };
      p.nodes[id] = part;
      (p.children[parentId ?? ROOT] ??= []).push(id);
    });
    // something new while working on a few parts belongs to what you are working on
    if (focus && !inFocus(get().project, focus.ids, id)) set({ focus: { ...focus, ids: [...focus.ids, id] } });
    set({ selection: [id] });
    return id;
  },

  addGroup: (name) => {
    const id = newId();
    get().commit((p) => {
      p.nodes[id] = { id, name: name ?? 'Group', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false };
      p.children[ROOT].push(id);
      p.children[id] = [];
    });
    set({ selection: [id] });
    return id;
  },

  placing: null,
  startPlacing: (what) => {
    if (!what) { set({ placing: null }); return; }
    // it goes where addPart would put it: into the selected group, else the group being worked on
    const sel = get().selection[0], selNode = sel ? get().project.nodes[sel] : undefined;
    const focus = get().focus, home = focus?.ids.map((x) => get().project.nodes[x]).find((n) => n?.type === 'group')?.id ?? null;
    set({ placing: { what, parentId: selNode?.type === 'group' ? selNode.id : home }, selection: [], overlay: null });
    get().setNotice('Click where it goes: on a part\'s face or on the floor. ⇧-click places one and lets you place another. Esc stops.');
  },
  placeHere: (position, R, more) => {
    const pl = get().placing;
    if (!pl) return null;
    const par = pl.parentId && get().project.nodes[pl.parentId] ? worldTransform(get().project.nodes, pl.parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
    const local = { position: m3.mulVec(m3.transpose(par.R), v3.sub(position, par.t)).map((x) => Math.round(x * 1e4) / 1e4) as Vec3, R: m3.mul(m3.transpose(par.R), R) };
    const id = 'shape' in pl.what
      ? get().addPart(pl.what.shape, { parentId: pl.parentId, position: local.position, rotation: eulerDegOf(local.R) })
      : get().addComponent(pl.what.component, { ...local, parentId: pl.parentId });
    set({ placing: more ? pl : null });
    if (!more) get().setNotice(null);
    return id;
  },
  addComponent: (cid, at) => {
    const c = componentById(cid);
    if (!c) return null;
    const p0 = get().project, box = new THREE.Box3(), focus = get().focus;
    for (const id of focus?.ids ?? p0.children[ROOT] ?? []) box.union(nodeBounds(p0, id));
    const home = at ? at.parentId ?? null : focus?.ids.map((x) => p0.nodes[x]).find((n) => n?.type === 'group')?.id ?? null;
    let gid = '';
    get().commit((p) => {
      gid = insertComponent(p, c, home, at ? at.position : [0, 0, 0]);
      if (at) { p.nodes[gid].rotation = eulerDegOf(at.R); return; }
      // beside the model, standing on the same ground, not inside something
      const own = nodeBounds(p, gid);
      if (!box.isEmpty()) {
        const at: Vec3 = [box.max.x + 10 - own.min.x, box.min.y - own.min.y, (box.min.z + box.max.z) / 2], par = home ? worldTransform(p.nodes, home) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
        p.nodes[gid].position = m3.mulVec(m3.transpose(par.R), v3.sub(at, par.t)).map((x) => Math.round(x * 100) / 100) as Vec3;
      }
    });
    if (focus && !home) set({ focus: { ...focus, ids: [...focus.ids, gid] } });
    set({ selection: [gid] });
    return gid;
  },
  updateDevice: (id, patch) => get().commit((p) => { p.devices = (p.devices ?? []).map((d) => (d.id === id ? { ...d, ...patch } : d)); }),

  settleCuts: (ids) => {
    // a cut that isn't cutting anything yet starts cutting what it is moved into (owner #75: the tick
    // list stayed empty until the cut overlapped a part, so the flow wasn't obvious). Once it cuts
    // something, the ticks are the owner's: moving it never changes them.
    for (const id of ids) {
      const n = get().project.nodes[id];
      if (n?.type !== 'part' || !n.cutFrom || n.cutFrom.length) continue;
      const into = overlapsOf(get().project, id);
      if (!into.length) continue;
      get().commit((p) => { (p.nodes[id] as Part).cutFrom = into; });
      get().setNotice(`Now cutting ${into.map((x) => get().project.nodes[x]?.name ?? x).join(', ')} — untick it under "Empty space" to stop.`);
    }
  },
  updateNode: (id, patch) => {
    get().commit((p) => {
      const n = p.nodes[id];
      if (n) p.nodes[id] = { ...n, ...patch } as SceneNode;
    });
    if ('position' in patch || 'rotation' in patch || 'shape' in patch || 'parentId' in patch) get().settleCuts([id]);
  },

  deleteNodes: (ids) => {
    // deleting a cutting shape keeps the hole it made (owner #87), unless the part it cuts goes too
    const p0 = get().project, gone = new Set(partsIn(p0, ids).map((n) => n.id)), kept = new Set<string>();
    get().commit((p) => {
      for (const id of gone) { const n = p.nodes[id] as Part; if (n.cutFrom?.length) for (const t of makeHoles(p, n, n.cutFrom.filter((x) => !gone.has(x)))) kept.add(t); }
      ids.forEach((id) => removeNode(p, id));
    });
    set({ selection: [] });
    if (kept.size) get().setNotice(`The hole${kept.size > 1 ? 's stay' : ' stays'} in ${[...kept].map((id) => p0.nodes[id]?.name).join(', ')}. To fill ${kept.size > 1 ? 'them' : 'it'}: select the part → Holes.`);
  },
  applyCut: (tool, { into, keep = false } = {}) => {
    const n0 = get().project.nodes[tool];
    if (n0?.type !== 'part') return [];
    let done: string[] = [];
    get().commit((p) => {
      const n = p.nodes[tool] as Part;
      done = makeHoles(p, n, into ?? n.cutFrom ?? []);
      if (!done.length) return;
      if (keep) delete n.cutFrom; else removeNode(p, tool);
    });
    if (done.length && !keep) set({ selection: done });
    return done;
  },
  lost: false,
  focus: null,
  setFocus: (ids) => {
    const p = get().project, keep = (ids ?? []).filter((id) => p.nodes[id]);
    set({ focus: keep.length ? { ids: keep, hide: get().focus?.hide ?? false } : null });
    if (keep.length) get().requestCamera({ kind: 'frame' });
  },
  turnSelection: (axis, deg) => {
    const p0 = get().project, tops = topLevelOf(p0, get().selection);
    if (!tops.length) return;
    const box = new THREE.Box3(), only = tops.length === 1 ? p0.nodes[tops[0]] : null;
    tops.forEach((id) => box.union(nodeBounds(p0, id)));
    const c = only?.type === 'part' ? worldTransform(p0.nodes, only.id).t : box.isEmpty() ? worldTransform(p0.nodes, tops[0]).t : (box.getCenter(new THREE.Vector3()).toArray() as Vec3);
    const e: Vec3 = [0, 0, 0]; e[axis] = deg;
    const R = rotationFromEulerDeg(e).map((v) => (Math.abs(v - Math.round(v)) < 1e-12 ? Math.round(v) : v)) as Mat3;
    let moved: string[] = [];
    get().commit((p) => { moved = moveWithRiders(p, tops, R, c, [0, 0, 0], eulerFromMatrix); });
    get().settleCuts(moved);
  },
  straighten: () => {
    const p0 = get().project, tops = topLevelOf(p0, get().selection);
    get().commit((p) => {
      for (const id of tops) {
        const w = worldTransform(p.nodes, id), R = nearestRightAngles(w.R);
        moveWithRiders(p, [id], m3.mul(R, m3.transpose(w.R)), w.t, [0, 0, 0], eulerFromMatrix);
      }
    });
  },
  activeSection: null,
  splitPick: null,
  splitAxis: null,
  activeSlice: null,
  splitTurn: 0,
  sawOff: (part, y) => {
    const n0 = get().project.nodes[part], whole = n0?.type === 'part' ? asSectioned(n0.shape) : null;
    if (!whole || n0?.type !== 'part') return null;
    // an existing line, or a new one there
    let shape = whole, k = shape.sections.findIndex((_, i) => i > 0 && Math.abs(lineY(whole, i) - y) < 0.01);
    if (k < 0) { const r = splitSections(whole, y); if (!r) return null; shape = r.shape; k = r.upper; }
    const at = lineY(shape, k), half = sectionsLength(shape) / 2, id = newId(), ax = axisOf(shape);
    const low = { ...shape, sections: shape.sections.slice(0, k) } as Sectioned, up = { ...shape, sections: shape.sections.slice(k) } as Sectioned;
    const downBy = alongAxis(shape, (at - half) / 2), upBy = alongAxis(shape, (at + half) / 2);     // the pieces' middles
    get().commit((p) => {
      const n = p.nodes[part] as Part;
      const b: Part = { ...structuredClone(n), id, name: `${n.name} (cut off)`, support: false, shape: simplestShape(up) };
      p.nodes[id] = b;
      const list = (p.children[n.parentId ?? ROOT] ??= []);
      list.splice(list.indexOf(part) + 1, 0, id);
      // connections: on the piece where they sit
      for (const j of p.joints ?? []) {
        if (j.a === part && j.point[ax] > at) j.a = id;
        else if (j.b === part && worldToLocal(p.nodes, part, jointWorldPoint(p.nodes, j))[ax] > at) j.b = id;
      }
      for (const c of Object.values(p.nodes)) if (c.type === 'part' && c.cutFrom?.includes(part)) c.cutFrom.push(id);
      n.shape = simplestShape(low);
      moveOrigin(p, n, downBy); moveOrigin(p, b, upBy);
      // a hole that doesn't reach a piece isn't in it
      for (const x of [n, b]) { for (const h of [...(x.holes ?? [])]) if (removedByHole(p, x.id, h.id) <= 1e-15) dropHole(x, h.id); }
    });
    set({ selection: [id], activeSection: null });
    return id;
  },
  takeOutHole: (part, hole) => {
    const id = newId();
    get().commit((p) => {
      const n = p.nodes[part] as Part, h = n.holes?.find((x) => x.id === hole);
      if (!h) return;
      const w = worldTransform(p.nodes, part), par = n.parentId ? worldTransform(p.nodes, n.parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 }, Pt = m3.transpose(par.R);
      p.nodes[id] = {
        id, name: h.name, type: 'part', parentId: n.parentId, visible: true, shape: h.shape, shell: h.shell, ...(h.warps ? { warps: h.warps } : {}), materialId: n.materialId, massOverride: null, cutFrom: [part],
        position: m3.mulVec(Pt, v3.sub(v3.add(w.t, m3.mulVec(w.R, h.position)), par.t)).map((x) => Math.round(x * 1e4) / 1e4) as Vec3,
        rotation: eulerFromMatrix(m3.mul(Pt, m3.mul(w.R, rotationFromEulerDeg(h.rotation)))),
      };
      (p.children[n.parentId ?? ROOT] ??= []).push(id);
      dropHole(n, hole);
    });
    if (get().project.nodes[id]) set({ selection: [id] });
  },
  fillHole: (part, hole) => get().commit((p) => dropHole(p.nodes[part] as Part, hole)),

  duplicate: (ids) => {
    // Smart duplicate: if you duplicated, moved/turned the copy, and duplicate again,
    // the same offset is repeated (serrated edges, rows of ribs, bolt circles).
    const { project: p0, lastDuplicate } = get();
    const repeat = lastDuplicate && lastDuplicate.created.length === ids.length && lastDuplicate.created.every((id, i) => id === ids[i] && p0.nodes[id]);
    const deltas = ids.map((id, i) => {
      // the first copy lands exactly on the original (selected, ready to move): a nudge here used to
      // leak into the step that ⌘D repeats (owner #76: moved 30 mm in Z, the row also drifted in X)
      if (!repeat) return { dp: [0, 0, 0] as Vec3, dr: [0, 0, 0] as Vec3 };
      const src = p0.nodes[lastDuplicate!.source[i]], cur = p0.nodes[id];
      if (!src || !cur) return { dp: [0, 0, 0] as Vec3, dr: [0, 0, 0] as Vec3 };
      return { dp: v3.sub(cur.position, src.position), dr: v3.sub(cur.rotation, src.rotation) };
    });
    const created: string[] = [];
    get().commit((p) => {
      const there = ids.map((id, i) => ({ id, i })).filter((x) => p.nodes[x.id]);
      const made = cloneSubtrees(p, snapshotOf(p, there.map((x) => x.id)), there.map((x) => ({ root: x.id, parentId: p.nodes[x.id].parentId })));
      made.forEach((nid, k) => {
        const n = p.nodes[nid], d = deltas[there[k].i];
        n.position = v3.add(n.position, d.dp);
        n.rotation = v3.add(n.rotation, d.dr);
        if (!repeat) n.name = `${n.name} copy`;
        created.push(nid);
      });
    });
    set({ selection: created, lastDuplicate: { source: ids, created } });
  },
  copy: () => {
    const { project, selection } = get();
    const tops = topLevelOf(project, selection);
    if (tops.length) set({ clipboard: snapshotOf(project, tops) });
  },
  paste: () => {
    const clip = get().clipboard;
    if (!clip) return;
    const created: string[] = [];
    get().commit((p) => {
      created.push(...cloneSubtrees(p, clip, clip.roots.map((root) => {
        const home = clip.nodes[root].parentId;
        return { root, parentId: home && p.nodes[home] ? home : null };
      })));
    });
    set({ selection: created });
  },
  pattern: (ids, count, mode) => {
    const tops = topLevelOf(get().project, ids);
    if (!tops.length || count < 2) return;
    const created: string[] = [];
    // which copy came from which original, to repeat the connections to parts that aren't copied
    const pairs: { from: string; to: string }[] = [];
    get().commit((p) => {
      const snap = snapshotOf(p, tops);
      for (let k = 1; k < count; k++) {
        const made = cloneSubtrees(p, snap, tops.map((root) => ({ root, parentId: p.nodes[root].parentId })));
        for (const [ti, id] of tops.entries()) {
          const base = p.nodes[id], nid = made[ti];
          const n = p.nodes[nid];
          pairs.push({ from: id, to: nid });
          n.name = `${base.name} ${k + 1}`;
          if (mode.kind === 'linear') {
            n.position = v3.add(base.position, v3.scale(mode.step, k));
          } else if (mode.about && p.nodes[mode.about] && mode.about !== id) {
            // around another part: about the line through its centre along its own axis (a cone's round
            // axis, wherever the cone sits and however it is tilted). Done in world space, then put back
            // into the copy's parent frame.
            const ang = ((mode.totalDeg / (mode.totalDeg >= 360 ? count : count - 1)) * k * Math.PI) / 180;
            const hub = worldTransform(p.nodes, mode.about);
            const e: Vec3 = [0, 0, 0]; e[mode.axis] = 1;
            const R = axisAngle(m3.mulVec(hub.R, e), ang);
            const me = worldTransform(p.nodes, id);
            const t = v3.add(hub.t, m3.mulVec(R, v3.sub(me.t, hub.t))), Rw = m3.mul(R, me.R);
            const par = base.parentId ? worldTransform(p.nodes, base.parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
            const Rt = m3.transpose(par.R);
            n.position = m3.mulVec(Rt, v3.sub(t, par.t)).map((x) => Math.round(x * 1000) / 1000) as Vec3;
            n.rotation = eulerFromMatrix(m3.mul(Rt, Rw)).map((x) => Math.round(x * 1000) / 1000) as Vec3;
          } else {
            // circular: rotate the position about the parent's axis through its origin, and turn the copy with it
            const ang = (mode.totalDeg / (mode.totalDeg >= 360 ? count : count - 1)) * k;
            const e: Vec3 = [0, 0, 0]; e[mode.axis] = ang;
            const R = rotationFromEulerDeg(e);
            n.position = m3.mulVec(R, base.position).map((x) => Math.round(x * 1000) / 1000) as Vec3;
            n.rotation = eulerFromMatrix(m3.mul(R, rotationFromEulerDeg(base.rotation))).map((x) => Math.round(x * 1000) / 1000) as Vec3;
          }
          created.push(nid);
        }
      }
    });
    // A blade welded to a hub, repeated round it: each copy that touches the hub is welded to it the same way.
    const inCopy = new Set(tops), made = get().project;
    const extra: Joint[] = [];
    for (const { from, to } of pairs) for (const j of made.joints ?? []) {
      const other = j.a === from ? j.b : j.b === from ? j.a : null;
      if (!other || inCopy.has(other) || created.includes(other) || made.nodes[to]?.type !== 'part') continue;
      const c = findContact(made, to, other);
      if (!c || c.distance > TOUCH_MM) continue;
      extra.push({ ...structuredClone(j), id: newId(), a: to, b: other, point: worldToLocal(made.nodes, to, [c.point.x, c.point.y, c.point.z]).map((x) => Math.round(x * 100) / 100) as Vec3 });
    }
    if (extra.length) get().live((p) => { (p.joints ??= []).push(...extra); });
    set({ selection: [...tops, ...created] });
  },

  reparent: (id, parentId) =>
    get().commit((p) => {
      const n = p.nodes[id];
      if (!n || id === parentId || (parentId && isAncestor(p, id, parentId))) return;
      // keep the world placement while changing parent
      const world = worldTransform(p.nodes, id);
      const parentWorld = parentId ? worldTransform(p.nodes, parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
      const Rt = m3.transpose(parentWorld.R);
      n.position = m3.mulVec(Rt, v3.sub(world.t, parentWorld.t));
      n.rotation = eulerFromMatrix(m3.mul(Rt, world.R));
      p.children[n.parentId ?? ROOT] = (p.children[n.parentId ?? ROOT] ?? []).filter((c) => c !== id);
      n.parentId = parentId;
      (p.children[parentId ?? ROOT] ??= []).push(id);
    }),

  groupSelection: () => {
    const sel = get().selection.filter((id) => get().project.nodes[id]);
    if (!sel.length) return;
    const gid = newId();
    const firstParent = get().project.nodes[sel[0]].parentId;
    const before = get().past.length;
    get().commit((p) => {
      p.nodes[gid] = { id: gid, name: 'Group', type: 'group', parentId: firstParent, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false };
      (p.children[firstParent ?? ROOT] ??= []).push(gid);
      p.children[gid] = [];
    });
    for (const id of sel) get().reparent(id, gid);
    // collapse the N+1 history entries into one
    const { past } = get();
    set({ past: past.slice(0, before + 1), selection: [gid] });
  },

  ungroup: (ids) => {
    const groups = ids.filter((id) => get().project.nodes[id]?.type === 'group');
    if (!groups.length) return;
    const freed: string[] = [];
    const before = get().past.length;
    for (const gid of groups) {
      const g = get().project.nodes[gid];
      if (!g) continue;
      for (const c of [...(get().project.children[gid] ?? [])]) { get().reparent(c, g.parentId); freed.push(c); }
      get().commit((p) => {
        p.children[g.parentId ?? ROOT] = (p.children[g.parentId ?? ROOT] ?? []).filter((c) => c !== gid);
        delete p.children[gid];
        delete p.nodes[gid];
      });
    }
    // one undo step for the whole ungroup
    const { past } = get();
    set({ past: past.slice(0, before + 1), selection: freed });
  },
  connect: (a, b, kind = 'bonded') => {
    const p0 = get().project;
    if (a === b || p0.nodes[a]?.type !== 'part' || p0.nodes[b]?.type !== 'part') return null;
    if ((p0.joints ?? []).some((j) => (j.a === a && j.b === b) || (j.a === b && j.b === a))) return null;
    const c = findContact(p0, a, b);
    const at = c ? c.point : new THREE.Vector3();
    const id = newId();
    const local = worldToLocal(p0.nodes, a, [at.x, at.y, at.z]).map((x) => Math.round(x * 100) / 100) as Vec3;
    get().commit((p) => { (p.joints ??= []).push({ id, a, b, kind, point: local, ...(kind === 'bolted' ? { fastener: { size: 'M3', count: 2 } } : {}) }); });
    return id;
  },
  connectAll: (ids, target, kind) => {
    const p0 = get().project;
    const targets = partsIn(p0, [target]).filter((n) => !n.cutFrom), inTarget = new Set(targets.map((n) => n.id));
    const touching = new Set(targets.flatMap((t) => touchingPairs(p0, t.id).map(([a, b]) => `${a}|${b}`)));
    const made: Joint[] = [], again = new Set<string>(), apart: string[] = [];
    let joined = 0;
    for (const id of topLevelOf(p0, ids.filter((x) => x !== target))) {
      const mine = partsIn(p0, [id]).filter((n) => !n.cutFrom && !inTarget.has(n.id));
      let hits = 0;
      for (const n of mine) for (const t of targets) {
        if (!touching.has(`${t.id}|${n.id}`)) continue;
        hits++;
        const old = (p0.joints ?? []).find((j) => (j.a === n.id && j.b === t.id) || (j.b === n.id && j.a === t.id));
        if (old) { again.add(old.id); continue; }
        const c = findContact(p0, t.id, n.id);
        if (!c) continue;
        made.push({ id: newId(), a: t.id, b: n.id, kind, point: worldToLocal(p0.nodes, t.id, [c.point.x, c.point.y, c.point.z]).map((x) => Math.round(x * 100) / 100) as Vec3, ...(kind === 'bolted' ? { fastener: { size: 'M3' as const, count: 2 } } : {}) });
      }
      if (hits) joined++; else if (mine.length) apart.push(id);
    }
    if (made.length || again.size) get().commit((p) => {
      p.joints = (p.joints ?? []).map((j) => (again.has(j.id) && j.kind !== kind ? { ...j, kind, ...(kind === 'bolted' && !j.fastener ? { fastener: { size: 'M3' as const, count: 2 } } : {}) } : j));
      p.joints.push(...made);
    });
    return { joined, apart };
  },
  disconnectAll: (ids) => get().commit((p) => {
    const inside = new Set(partsIn(p, ids).map((n) => n.id));
    p.joints = (p.joints ?? []).filter((j) => !(inside.has(j.a) && inside.has(j.b)));
  }),
  updateMany: (ids, patch) => get().commit((p) => { for (const id of ids) if (p.nodes[id]?.type === 'part') p.nodes[id] = { ...p.nodes[id], ...structuredClone(patch) } as Part; }),
  resizeMany: (ids, key, change, keep) => {
    get().commit((p) => {
      for (const id of ids) {
        const n = p.nodes[id], dim = n?.type === 'part' ? DIMS[n.shape.kind].find((d) => d.key === key) : undefined;
        if (n?.type !== 'part' || !dim) continue;
        const to = 'to' in change ? change.to : dimValue(n.shape, key) + change.by;
        const end = keep !== 'held' ? keep : dim.axis == null ? 'middle' : heldEnd(p, n, dim.axis, (j) => worldToLocal(p.nodes, id, jointWorldPoint(p.nodes, j)));
        resizePart(p, id, key, Math.round(to * 1e4) / 1e4, end);
      }
    });
    get().settleCuts(ids);
  },
  disconnect: (jointId) => get().commit((p) => { p.joints = (p.joints ?? []).filter((j) => j.id !== jointId); }),
  updateJoint: (jointId, patch) => get().commit((p) => {
    p.joints = (p.joints ?? []).map((j) => (j.id === jointId ? { ...j, ...patch, ...(patch.kind === 'bolted' && !j.fastener ? { fastener: { size: 'M3' as const, count: 2 } } : {}) } : j));
  }),
  setSupport: (partId) => {
    const body = get().bodyOf(partId);
    get().commit((p) => {
      for (const n of Object.values(p.nodes)) if (n.type === 'part' && get().bodyOf(n.id) === body) n.support = n.id === partId;
    });
  },
  bridgeWithStrut: (a, b) => {
    const p0 = get().project;
    const c = findContact(p0, a, b);
    const A = p0.nodes[a];
    if (!c || !A) return null;
    const dir = c.pb.clone().sub(c.pa);
    const len = dir.length();
    if (len < 1) { get().connect(a, b); return null; }
    dir.normalize();
    const r = Math.max(2, Math.min(6, len / 40));
    // world placement: centred between the closest points, running a few mm into each part
    const centre = c.pa.clone().add(c.pb).multiplyScalar(0.5);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    const wR = new THREE.Matrix4().makeRotationFromQuaternion(q).elements;
    const worldR = [wR[0], wR[4], wR[8], wR[1], wR[5], wR[9], wR[2], wR[6], wR[10]];
    const parentId = A.parentId;
    const parent = parentId ? worldTransform(p0.nodes, parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
    const Rt = m3.transpose(parent.R);
    const id = newId();
    const before = get().past.length;
    get().commit((p) => {
      p.nodes[id] = {
        id, name: 'Strut', type: 'part', parentId, visible: true,
        position: m3.mulVec(Rt, v3.sub([centre.x, centre.y, centre.z], parent.t)).map((x) => Math.round(x * 100) / 100) as Vec3,
        rotation: eulerFromMatrix(m3.mul(Rt, worldR as never)).map((x) => Math.round(x * 100) / 100) as Vec3,
        shape: { kind: 'cylinder', radius: r, length: Math.round(len + 2 * r) }, shell: { hollow: false, wall: 1, openEnds: false },
        materialId: 'al-6061-t6', massOverride: null,
      };
      (p.children[parentId ?? ROOT] ??= []).push(id);
      const pt = (owner: string, v: THREE.Vector3): Vec3 => worldToLocal(p.nodes, owner, [v.x, v.y, v.z]).map((x) => Math.round(x * 100) / 100) as Vec3;
      (p.joints ??= []).push({ id: newId(), a, b: id, kind: 'bonded', point: pt(a, c.pa) }, { id: newId(), a: id, b, kind: 'bonded', point: pt(id, c.pb) });
    });
    set({ past: get().past.slice(0, before + 1), selection: [id] });
    return id;
  },
  fitInside: (rod, host, gap, change, centre) => {
    const p0 = get().project, f = fitOf(p0, rod, host);
    if (!f) return 'No round hole to fit it in.';
    const name = (id: string) => p0.nodes[id]?.name ?? '?', rodR = rodRadius(p0.nodes[rod] as Part)!;
    const find = rigidRoots(p0);
    if (find(rod) === find(host)) return `${name(rod)} and ${name(host)} are joined together, so they move as one. Take them apart first.`;
    if (change === 'rod' && f.bore.radius - gap < 0.1) return `A ${gap} mm gap leaves nothing of ${name(rod)}: the hole is only Ø${+(2 * f.bore.radius).toFixed(2)}.`;
    if (change === 'none' && f.gap < 0) return `${name(rod)} (Ø${+(2 * rodR).toFixed(2)}) doesn't go into a Ø${+(2 * f.bore.radius).toFixed(2)} hole. Change the hole or the rod.`;
    get().commit((p) => {
      const r = p.nodes[rod] as Part, h = p.nodes[host] as Part;
      if (change === 'rod') r.shape = { ...r.shape, radius: Math.round((f.bore.radius - gap) * 1e4) / 1e4 } as Part['shape'];
      if (change === 'hole') {
        const hole = Math.round((rodR + gap) * 1e4) / 1e4;
        const c = f.bore.cut ? (p.nodes[f.bore.cut] as Part) : null;
        const applied = h.holes?.find((x) => x.id === f.bore.hole);
        if (applied) applied.shape = { ...applied.shape, radius: hole } as Part['shape'];
        else if (c) c.shape = { ...c.shape, radius: hole } as Part['shape'];
        // a tube keeps its wall: its outside grows or shrinks with the hole
        else h.shape = { ...h.shape, radius: Math.round((hole + h.shell.wall) * 1e4) / 1e4 } as Part['shape'];
      }
      const w = worldTransform(p.nodes, rod), y: Vec3 = [w.R[1], w.R[4], w.R[7]], ax = v3.dot(y, f.bore.axis) < 0 ? v3.scale(f.bore.axis, -1) : f.bore.axis;
      const d = v3.sub(w.t, f.bore.point), along = centre ? 0 : v3.dot(d, f.bore.axis);
      moveWithRiders(p, [rod], rotationBetween(y, ax), w.t, v3.sub(v3.add(f.bore.point, v3.scale(f.bore.axis, along)), w.t), eulerFromMatrix);
    });
    return null;
  },
  alignTo: (targetId, axes) => {
    const p0 = get().project;
    const target = nodeBounds(p0, targetId).getCenter(new THREE.Vector3());
    const movers = get().selection.filter((id) => id !== targetId && p0.nodes[id]);
    get().commit((p) => {
      for (const id of movers) {
        const c = nodeBounds(p0, id).getCenter(new THREE.Vector3());
        const d: Vec3 = [axes[0] ? target.x - c.x : 0, axes[1] ? target.y - c.y : 0, axes[2] ? target.z - c.z : 0];
        const n = p.nodes[id];
        const parentR = n.parentId ? worldTransform(p0.nodes, n.parentId).R : m3.identity();
        n.position = v3.add(n.position, m3.mulVec(m3.transpose(parentR), d)).map((x) => Math.round(x * 1000) / 1000) as Vec3;
      }
    });
  },
  bodyOf: (id) => {
    const nodes = get().project.nodes;
    let cur = nodes[id];
    while (cur?.parentId && nodes[cur.parentId]) cur = nodes[cur.parentId];
    return cur?.id ?? id;
  },
  toggleCollapsed: (id, deep = false) => {
    // only how the list looks: the engineering of the model is the same, so nothing is marked unsaved
    const p = get().project, g = p.nodes[id];
    if (g?.type !== 'group') return;
    const nodes = { ...p.nodes }, to = !g.collapsed;
    const visit = (x: string) => { const n = nodes[x]; if (n?.type !== 'group') return; nodes[x] = { ...n, collapsed: to }; if (deep) (p.children[x] ?? []).forEach(visit); };
    visit(id);
    set({ project: { ...p, nodes } });
  },
  reveal: (id) => {
    const p = get().project, nodes = { ...p.nodes };
    let changed = false;
    for (let g = p.nodes[id]?.parentId; g; g = p.nodes[g]?.parentId) { const n = nodes[g]; if (n?.type === 'group' && n.collapsed) { nodes[g] = { ...n, collapsed: false }; changed = true; } }
    if (changed) set({ project: { ...p, nodes } });
  },
  setAllCollapsed: (to) => {
    const p = get().project, nodes = { ...p.nodes };
    for (const n of Object.values(nodes)) if (n.type === 'group' && n.collapsed !== to) nodes[n.id] = { ...n, collapsed: to };
    set({ project: { ...p, nodes } });
  },
  selectRange: (id) => {
    const { project: p, selection } = get();
    const rows: string[] = [];
    const visit = (key: string) => { for (const c of p.children[key] ?? []) { rows.push(c); const n = p.nodes[c]; if (n?.type === 'group' && !n.collapsed) visit(c); } };
    visit(ROOT);
    const from = rows.indexOf(selection[0] ?? id), to = rows.indexOf(id);
    if (from < 0 || to < 0) { set({ selection: [id] }); return; }
    // the first one stays first, so the next ⇧-click grows or shrinks the same range
    const range = from <= to ? rows.slice(from, to + 1) : rows.slice(to, from + 1).reverse();
    set({ selection: range });
  },
  renaming: null,
  setRenaming: (id) => set({ renaming: id }),
  hoverBody: null,
  setHoverBody: (id) => { if (get().hoverBody !== id) set({ hoverBody: id }); },

  setEnvironment: (e) => get().commit((p) => { p.environment = { ...p.environment, ...e }; }),
  addCustomMaterial: (m) => get().commit((p) => { p.customMaterials.push({ ...m, custom: true }); }),
  loadProject: (p, path = null) => set({ focus: null, project: migrateProject(p), past: [], future: [], selection: [], interference: null, filePath: path, dirty: false }),
  newProject: () => set({ focus: null, project: emptyProject(), past: [], future: [], selection: [], interference: null, filePath: null, dirty: false }),
  markSaved: (path) => set({ filePath: path, dirty: false }),
}));

function initialTheme(): 'atelier' | 'codex' {
  try { const t = localStorage.getItem('renaissance.theme'); if (t === 'atelier' || t === 'codex') return t; } catch { /* storage unavailable */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: light)').matches ? 'codex' : 'atelier';
}

// ─── Cloning (duplicate, paste, patterns) ─────────────────────────────────

export interface Snapshot { roots: string[]; nodes: Record<string, SceneNode>; children: Record<string, string[]>; joints: Joint[]; devices: Device[] }

/** Is a node one of these, or inside one of them? */
export function inFocus(p: Project, ids: string[], id: string): boolean {
  for (let x: string | null | undefined = id; x; x = p.nodes[x]?.parentId) if (ids.includes(x)) return true;
  return false;
}

/** Only the top-most of the selected nodes (children ride along with their group). */
export function topLevelOf(p: Project, ids: string[]): string[] {
  return ids.filter((id) => {
    let n = p.nodes[id];
    if (!n) return false;
    while (n.parentId) { if (ids.includes(n.parentId)) return false; n = p.nodes[n.parentId]; }
    return true;
  });
}

/** Deep copy of some subtrees plus the joints entirely inside them. */
export function snapshotOf(p: Project, roots: string[]): Snapshot {
  const nodes: Record<string, SceneNode> = {}, children: Record<string, string[]> = {};
  const visit = (id: string) => {
    nodes[id] = structuredClone(p.nodes[id]);
    if (p.children[id]) { children[id] = [...p.children[id]]; p.children[id].forEach(visit); }
  };
  roots.forEach(visit);
  const joints = (p.joints ?? []).filter((j) => nodes[j.a] && nodes[j.b]).map((j) => structuredClone(j));
  const devices = (p.devices ?? []).filter((d) => nodes[d.a] && nodes[d.b]).map((d) => structuredClone(d));
  return { roots, nodes, children, joints, devices };
}

/** Insert copies of snapshot subtrees, each under its own parent; returns the new root ids in order.
 *  Connections between the copied parts are copied too, also from one subtree to another. */
export function cloneSubtrees(p: Project, snap: Snapshot, roots: { root: string; parentId: string | null }[]): string[] {
  const map = new Map<string, string>();
  const make = (id: string, parent: string | null): string => {
    const nid = newId();
    map.set(id, nid);
    const src = snap.nodes[id];
    p.nodes[nid] = { ...structuredClone(src), id: nid, parentId: parent, ...(src.type === 'part' ? { support: false } : {}) } as SceneNode;
    (p.children[parent ?? ROOT] ??= []).push(nid);
    if (src.type === 'group') {
      p.children[nid] = [];
      for (const c of snap.children[id] ?? []) make(c, nid);
    }
    return nid;
  };
  const out = roots.map((r) => make(r.root, r.parentId));
  for (const j of snap.joints) {
    if (map.has(j.a) && map.has(j.b)) (p.joints ??= []).push({ ...structuredClone(j), id: newId(), a: map.get(j.a)!, b: map.get(j.b)! });
  }
  for (const d of snap.devices) if (map.has(d.a) && map.has(d.b)) (p.devices ??= []).push({ ...structuredClone(d), id: newId(), a: map.get(d.a)!, b: map.get(d.b)! });
  // a copied hole cuts the copied parts, not the originals (one copied on its own still cuts what it did)
  for (const nid of map.values()) {
    const n = p.nodes[nid];
    if (n.type === 'part' && n.cutFrom?.some((t) => map.has(t))) n.cutFrom = n.cutFrom.map((t) => map.get(t) ?? t);
  }
  return out;
}

/** Write a tool's shape into each target as a hole of its own; returns the targets it really touches. */
function makeHoles(p: Project, tool: Part, targets: string[]): string[] {
  const out: string[] = [];
  for (const t of targets) {
    const n = p.nodes[t];
    if (n?.type !== 'part' || n.cutFrom || t === tool.id || removedByCut(p, tool.id, t, [t]) <= 1e-15) continue;
    const { R, t: at } = relativePose(p, t, tool.id);
    (n.holes ??= []).push({ id: newId(), name: tool.name, shape: structuredClone(tool.shape), shell: structuredClone(tool.shell), ...(tool.warps?.length ? { warps: structuredClone(tool.warps) } : {}), position: at.map((x) => Math.round(x * 1e5) / 1e5) as Vec3, rotation: eulerFromMatrix(R) });
    out.push(t);
  }
  return out;
}
function dropHole(n: Part, hole: string) {
  n.holes = n.holes?.filter((x) => x.id !== hole);
  if (!n.holes?.length) delete n.holes;
}

function pruneSelection() {
  const s = useStore.getState();
  useStore.setState({ selection: s.selection.filter((id) => s.project.nodes[id]) });
}

function removeNode(p: Project, id: string) {
  const n = p.nodes[id];
  if (!n) return;
  for (const c of [...(p.children[id] ?? [])]) removeNode(p, c);
  delete p.children[id];
  const parentKey = n.parentId ?? ROOT;
  p.children[parentKey] = (p.children[parentKey] ?? []).filter((c) => c !== id);
  delete p.nodes[id];
  if (p.devices?.some((d) => d.a === id || d.b === id)) p.devices = p.devices.filter((d) => d.a !== id && d.b !== id);
  if (p.joints?.some((j) => j.a === id || j.b === id)) p.joints = p.joints.filter((j) => j.a !== id && j.b !== id);
}

/** Rotation by `ang` radians about the unit axis `a` (Rodrigues). */
function axisAngle(a: Vec3, ang: number): Mat3 {
  const l = Math.hypot(...a) || 1, x = a[0] / l, y = a[1] / l, z = a[2] / l, c = Math.cos(ang), s = Math.sin(ang), C = 1 - c;
  return [c + x * x * C, x * y * C - z * s, x * z * C + y * s, y * x * C + z * s, c + y * y * C, y * z * C - x * s, z * x * C - y * s, z * y * C + x * s, c + z * z * C];
}

/** The rotation made only of right angles that is nearest to R. */
export function nearestRightAngles(R: Mat3): Mat3 {
  let best: Mat3 = m3.identity(), most = -Infinity;
  for (const p of [[0, 1, 2], [1, 2, 0], [2, 0, 1], [0, 2, 1], [2, 1, 0], [1, 0, 2]]) for (let s = 0; s < 8; s++) {
    const M = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Mat3, g = [s & 1 ? -1 : 1, s & 2 ? -1 : 1, s & 4 ? -1 : 1];
    for (let k = 0; k < 3; k++) M[3 * k + p[k]] = g[k];
    const det = M[0] * (M[4] * M[8] - M[5] * M[7]) - M[1] * (M[3] * M[8] - M[5] * M[6]) + M[2] * (M[3] * M[7] - M[4] * M[6]);
    if (det < 0) continue;                                  // a mirror image is no turn
    const fit = M.reduce((a, v, i) => a + v * R[i], 0);
    if (fit > most + 1e-9) { most = fit; best = M; }
  }
  return best;
}

/** XYZ Euler (degrees) from a rotation matrix — inverse of rotationFromEulerDeg. */
export function eulerFromMatrix(R: number[]): Vec3 {
  const d = 180 / Math.PI;
  const m13 = R[2];
  const y = Math.asin(Math.max(-1, Math.min(1, m13)));
  let x: number, z: number;
  if (Math.abs(m13) < 0.9999999) {
    x = Math.atan2(-R[5], R[8]);
    z = Math.atan2(-R[1], R[0]);
  } else {
    x = Math.atan2(R[7], R[4]);
    z = 0;
  }
  return [x * d, y * d, z * d].map((v) => Math.round(v * 1e6) / 1e6) as Vec3;
}

// ─── Materials lookup ──────────────────────────────────────────────────────

export function allMaterials(p: Project): Material[] {
  return [...PRESET_MATERIALS, ...p.customMaterials];
}
export function materialLookup(p: Project) {
  const map = new Map(allMaterials(p).map((m) => [m.id, m]));
  return (id: string) => map.get(id);
}

// ─── Demo: the example from the brief — a CF tube with motor & battery inside ─

function demoProject(): Project {
  const p = emptyProject();
  p.name = 'Demo — glider';
  const add = (n: SceneNode) => {
    p.nodes[n.id] = n;
    (p.children[n.parentId ?? ROOT] ??= []).push(n.id);
    if (n.type === 'group') p.children[n.id] ??= [];
  };
  const base = { visible: true, rotation: [0, 0, 0] as Vec3, massOverride: null };
  add({ id: 'glider', name: 'Glider', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false });
  add({ id: 'fus', name: 'Fuselage', type: 'group', parentId: 'glider', position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false });
  add({ ...base, id: 'tube', name: 'Body tube', type: 'part', parentId: 'fus', position: [0, 0, 0], rotation: [0, 0, 90],
    shape: { kind: 'cylinder', radius: 45, length: 900 }, shell: { hollow: true, wall: 1.5, openEnds: true }, materialId: 'cfrp-qi' });
  add({ ...base, id: 'nose', name: 'Nose cone', type: 'part', parentId: 'fus', position: [510, 0, 0], rotation: [0, 0, -90],
    shape: { kind: 'cone', radiusBottom: 45, radiusTop: 8, length: 120 }, shell: { hollow: true, wall: 1.2, openEnds: false }, materialId: 'gfrp' });
  add({ ...base, id: 'bat', name: 'Battery 4S 5000 mAh', type: 'part', parentId: 'fus', position: [220, -14.5, 0],   // its lower edges rest on the tube
    shape: { kind: 'box', width: 150, height: 45, depth: 50, fillet: 3 }, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'lipo-pack', massOverride: 0.56 });
  add({ ...base, id: 'mount', name: 'Motor mount', type: 'part', parentId: 'fus', position: [-452, 0, 0], rotation: [0, 0, 90],
    shape: { kind: 'cylinder', radius: 45, length: 4 }, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6' });
  add({ ...base, id: 'motor', name: 'Motor', type: 'part', parentId: 'fus', position: [-476.5, 0, 0], rotation: [0, 0, 90],
    shape: { kind: 'cylinder', radius: 28, length: 45 }, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: 0.21 });
  // Airfoils have their leading edge toward local −X; turn the wing so it faces the nose (+X).
  add({ id: 'wing', name: 'Main wing', type: 'group', parentId: 'glider', position: [60, 46, 0], rotation: [0, 180, 0], visible: true, collapsed: false });
  add({ ...base, id: 'wingL', name: 'Wing panel L', type: 'part', parentId: 'wing', position: [0, 0, -400],
    shape: { kind: 'profile', length: 700, outline: { from: 'naca', code: '2412', chord: 220 } }, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'xps' });
  add({ ...base, id: 'wingR', name: 'Wing panel R', type: 'part', parentId: 'wing', position: [0, 0, 400],
    shape: { kind: 'profile', length: 700, outline: { from: 'naca', code: '2412', chord: 220 } }, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'xps' });
  add({ ...base, id: 'spar', name: 'Wing spar', type: 'part', parentId: 'wing', position: [0, 4, 0], rotation: [90, 0, 0],
    shape: { kind: 'cylinder', radius: 5, length: 1400 }, shell: { hollow: true, wall: 1, openEnds: true }, materialId: 'cfrp-ud', support: true });
  // real connections: the wing spar carries everything (it is where lift acts)
  const j = (id: string, a: string, b: string, kind: Joint['kind'], point: Vec3): Joint => ({ id, a, b, kind, point, ...(kind === 'bolted' ? { fastener: { size: 'M3' as const, count: 2 } } : {}) });
  p.joints = ([
    j('j-wl', 'spar', 'wingL', 'bonded', [60, 50, 55]),   // wing roots, where real wings join
    j('j-wr', 'spar', 'wingR', 'bonded', [60, 50, -55]),
    j('j-ft', 'spar', 'tube', 'bolted', [60, 45, 0]),
    j('j-nc', 'tube', 'nose', 'press', [450, 0, 0]),
    j('j-bt', 'tube', 'bat', 'bonded', [220, -33, 0]),
    j('j-mm', 'tube', 'mount', 'bonded', [-450, 0, 0]),
    j('j-mt', 'mount', 'motor', 'bolted', [-454, 0, 0]),
  ] as Joint[]).map((jt) => ({ ...jt, point: worldToLocal(p.nodes, jt.a, jt.point) }));
  return p;
}
