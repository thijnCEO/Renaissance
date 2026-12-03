// The lines across a part: drawn on the selected part, the picked section's lines brighter; and the line that follows
// the pointer while placing a new one (it snaps to where other parts begin or end, and to the part's middle).
//
// Which way a new line goes follows the side you look from (owner #113): seen from the side, a round part or a block
// gets a line across its length (its own sections, core/sections.ts); seen face-on, where there is no "across its
// length", the line runs across the face you see (a set in any direction, core/sectionsAny.ts): a wheel seen face-on is
// halved into two half-wheels. [ and ] turn the line while placing (owner #142); a placed set's angle can be typed.

import { useMemo, useState } from 'react';
import { create } from 'zustand';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import { useStore } from '../app/store';
import type { Part, Project } from '../core/model';
import type { Vec3 } from '../core/math';
import { extentAlong, matterParts, outlineAcross } from '../core/cuts';
import { asSectioned, axisOf, lineY, outlineAt, sectionBand, sectionsLength, type Sectioned } from '../core/sections';
import { angleOf, isThere, lineNow, sameWay, sideOf, turnSet, withAngle, type SliceSet } from '../core/sectionsAny';
import { partGeometry } from './geometry';
import { worldMatrix } from './interference';
import { theme3d } from './theme3d';

/** A line about to be placed: across the part's length (`native`, at height y), or square to `dir` at x along it. */
export interface LinePlan { part: string; native: boolean; y: number; dir: Vec3; across: Vec3; x: number; snap: string | null }
export const useSplitHover = create<{ at: LinePlan | null }>(() => ({ at: null }));
let last: { world: THREE.Vector3; camera: THREE.Camera } | null = null;
/** The pointer moved over the part being split: plan the line there. */
export function hoverLine(project: Project, part: Part, world: THREE.Vector3, camera: THREE.Camera) {
  last = { world: world.clone(), camera };
  if (import.meta.env.DEV) Object.assign((globalThis as unknown as { __renaissance?: Record<string, unknown> }).__renaissance ?? {}, { useSplitHover });
  useSplitHover.setState({ at: planLine(project, part, world, camera, useStore.getState().splitTurn) });
}
/** The line was turned (keys [ ]): plan it again where the pointer last was. */
export function replanLine() {
  const st = useStore.getState(), at = useSplitHover.getState().at, part = at && st.project.nodes[at.part];
  if (last && part?.type === 'part') useSplitHover.setState({ at: planLine(st.project, part, last.world, last.camera, st.splitTurn) });
}

const AXES: Vec3[] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const flat = (a: Vec3, n: Vec3): Vec3 => unit([0, 1, 2].map((k) => a[k] - dot(a, n) * n[k]) as Vec3);
/** a direction within `deg` of a part axis becomes that axis exactly (clean geometry) */
const snapAxis = (a: Vec3, deg: number): Vec3 => { const k = [0, 1, 2].reduce((b, i) => (Math.abs(a[i]) > Math.abs(a[b]) ? i : b), 0), s = Math.sign(a[k]) || 1; if (Math.abs(a[k]) < Math.cos((deg * Math.PI) / 180)) return a; const e: Vec3 = [0, 0, 0]; e[k] = s; return e; };

/** The part's own lengthwise axis candidates, in order of preference (null: it has none, e.g. a ball). */
function ownAxes(part: Part, splitAxis: 0 | 1 | 2 | null): (0 | 1 | 2)[] {
  const s = part.shape;
  if (s.kind === 'cylinder' || s.kind === 'cone' || s.kind === 'turned') return [1];
  if (s.kind === 'stacked') return [s.axis];
  if (s.kind === 'box') { if (splitAxis != null) return [splitAxis]; const size = [s.width, s.height, s.depth]; return ([0, 1, 2] as const).slice().sort((a, b) => size[b] - size[a]); }
  return [];
}

/** Which way a line through `world` goes, seen from the camera; `turn`: degrees turned from there (keys [ ]). */
export function planLine(project: Project, part: Part, world: THREE.Vector3, camera: THREE.Camera, turn = 0): LinePlan {
  const M = worldMatrix(project, part.id), inv = M.clone().invert(), local = world.clone().applyMatrix4(inv), R = new THREE.Matrix3().setFromMatrix4(M).transpose();
  const look = (camera as THREE.PerspectiveCamera).isPerspectiveCamera ? world.clone().sub(camera.position) : camera.getWorldDirection(new THREE.Vector3());
  const toEye = look.normalize().negate().applyMatrix3(R).normalize(), right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).applyMatrix3(R);
  const side = snapAxis([toEye.x, toEye.y, toEye.z], 12), r: Vec3 = [right.x, right.y, right.z];
  // its own lengthwise sections where that axis isn't pointing at you (more than 25° from the line of sight)
  const own = ownAxes(part, useStore.getState().splitAxis).find((a) => Math.abs(side[a]) < Math.cos((25 * Math.PI) / 180));
  const sec = asSectioned(part.shape, own ?? undefined);
  if (own != null && sec && Math.abs(turn) < 1e-9) {
    const y = lineHeight(project, part, world, own);
    return { part: part.id, native: true, y: y.y, dir: AXES[own], across: flat(cross(side, AXES[own]), AXES[own]), x: y.y, snap: y.snap };
  }
  // otherwise across what you see: from its own axis (or the part axis lying most across the view, nearest the screen's
  // left-right), turned by `turn` about the line of sight
  const base = own != null ? AXES[own] : ([0, 1, 2] as const).map((k) => AXES[k]).sort((a, b) => Math.abs(dot(a, side)) - Math.abs(dot(b, side)) || Math.abs(dot(b, r)) - Math.abs(dot(a, r)))[0];
  const d0 = flat(base, side), s0 = { id: '', dir: d0, across: cross(side, d0), at: [], sections: [] } as SliceSet;
  const t = Math.abs(turn) > 1e-9 ? turnSet(s0, turn) : s0, dir = snapAxis(t.dir, 0.5), across = snapAxis(flat(t.across, dir), 0.5);
  // the same way as a set the part has: its lines (and their numbers) are measured the same way
  const same = (part.slices ?? []).find((s) => sameWay(s.dir, dir));
  const D = same ? same.dir : dir, A = same ? same.across : across;
  const at = nearLine(project, part, [local.x, local.y, local.z], D);
  return { part: part.id, native: false, y: 0, dir: D, across: A, x: at.x, snap: at.snap };
}

/** Along `dir` (part frame) near `local`: where a neighbouring part begins or ends, the part's own middle, else the grid. */
function nearLine(project: Project, part: Part, local: Vec3, dir: Vec3): { x: number; snap: string | null } {
  const x = dot(local, dir), [lo, hi] = extentAlong(project, part, dir), L = Math.max(1, hi - lo);
  let best: { x: number; snap: string | null } | null = null, bestD = Math.max(1, 0.04 * L);
  const mid = (lo + hi) / 2;
  if (Math.abs(mid - x) < bestD) { bestD = Math.abs(mid - x); best = { x: Math.round(mid * 1e3) / 1e3, snap: 'its middle' }; }
  const inv = worldMatrix(project, part.id).invert(), box = partGeometry(project, part).boundingBox!.clone().expandByScalar(0.05 * L);
  const v = new THREE.Vector3(), b = new THREE.Box3(), d = new THREE.Vector3(...dir);
  for (const o of matterParts(project)) {
    if (o.id === part.id) continue;
    const g = partGeometry(project, o), m = inv.clone().multiply(worldMatrix(project, o.id));
    if (!b.copy(g.boundingBox!).applyMatrix4(m).intersectsBox(box)) continue;
    const pos = g.getAttribute('position');
    let a = Infinity, z = -Infinity;
    for (let i = 0; i < pos.count; i++) { const q = v.fromBufferAttribute(pos, i).applyMatrix4(m).dot(d); a = Math.min(a, q); z = Math.max(z, q); }
    for (const e of [a, z]) if (Math.abs(e - x) < bestD && e > lo + 0.2 && e < hi - 0.2) { bestD = Math.abs(e - x); best = { x: Math.round(e * 1e3) / 1e3, snap: `level with ${o.name}` }; }
  }
  if (best) return best;
  const step = useStore.getState().view.snap || 0.5;
  return { x: Math.round((x - lo) / step) * step + lo, snap: null };
}

/** The height (part frame) a click at a world point means: where a neighbouring part begins or ends if that is near,
 *  else rounded to the grid (or half a millimetre). */
export function lineHeight(project: Project, part: Part, world: THREE.Vector3, axis?: 0 | 1 | 2): { y: number; snap: string | null } {
  const s = asSectioned(part.shape, axis ?? useStore.getState().splitAxis ?? undefined), ax = s ? axisOf(s) : 1;
  const inv = worldMatrix(project, part.id).invert(), y = world.clone().applyMatrix4(inv).getComponent(ax);
  const L = s ? sectionsLength(s) : 100, box = partGeometry(project, part).boundingBox!.clone().expandByScalar(0.05 * L);
  let best: { y: number; snap: string | null } | null = null, bestD = Math.max(1, 0.04 * L);
  const v = new THREE.Vector3(), b = new THREE.Box3();
  for (const o of matterParts(project)) {
    if (o.id === part.id) continue;
    const g = partGeometry(project, o), m = inv.clone().multiply(worldMatrix(project, o.id));
    if (!b.copy(g.boundingBox!).applyMatrix4(m).intersectsBox(box)) continue;
    const pos = g.getAttribute('position');
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); const q = v.getComponent(ax); lo = Math.min(lo, q); hi = Math.max(hi, q); }
    for (const e of [lo, hi]) if (Math.abs(e - y) < bestD) { bestD = Math.abs(e - y); best = { y: Math.round(e * 1e3) / 1e3, snap: `level with ${o.name}` }; }
  }
  if (best) return best;
  const step = useStore.getState().view.snap || 0.5;
  // measured from the bottom end, as the panel shows lengths
  return { y: Math.round((y + L / 2) / step) * step - L / 2, snap: null };
}

/** The angle of a line as the owner reads it: degrees from the part axis that lies most in the view. */
export function angleText(dir: Vec3, across: Vec3): string {
  const side = sideOf({ dir, across }), axis = [0, 1, 2].reduce((b, k) => (Math.abs(side[k]) < Math.abs(side[b]) ? k : b), 0), ref = AXES[axis];
  const r = flat(ref, side), q = cross(side, r);
  let deg = (Math.atan2(dot(across, q), dot(across, r)) * 180) / Math.PI;
  while (deg <= -90) deg += 180;
  while (deg > 90) deg -= 180;
  return `${Math.round(deg * 10) / 10}° from ${'XYZ'[axis]}`;
}

const LINE = { depthTest: false, transparent: true, renderOrder: 950 } as const;

/** Lines of the sets in any direction, on the part as it is now; the picked section's two lines brighter. */
function SetLines({ project, part }: { project: Project; part: Part }) {
  const active = useStore((s) => s.activeSlice);
  return (
    <>
      {(part.slices ?? []).map((set) => set.at.map((_, k) => {
        // a line is drawn where something is on at least one side of it
        if (!isThere(set, k) && !isThere(set, k + 1)) return null;
        const on = active?.part === part.id && active.set === set.id && (k === active.i || k === active.i - 1);
        return outlineAcross(project, part, set.dir, set.across, lineNow(set, k)).map((loop, q) => loop.length > 1 && (
          <Line key={`${set.id}-${k}-${q}`} points={loop} color={on ? theme3d.highlight : theme3d.ink} lineWidth={on ? 2.4 : 1.2} opacity={on ? 1 : 0.6} {...LINE} />
        ));
      }))}
    </>
  );
}

/** A handle at the end of the picked set's line: drag it round to turn the lines (owner #142). Snaps to 15°; ⇧ to 1°. */
function TurnHandle({ project, part, set }: { project: Project; part: Part; set: SliceSet }) {
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const [drag, setDrag] = useState<{ set0: SliceSet; phi0: number; h: number } | null>(null);
  const M = worldMatrix(project, part.id), inv = M.clone().invert();
  const k = set.at.findIndex((_, j) => isThere(set, j) || isThere(set, j + 1)), x = lineNow(set, Math.max(0, k));
  // just past where the line ends on the part, both ends
  const along = outlineAcross(project, part, set.dir, set.across, x).flat().map((p) => dot(p, set.across)), reach = partGeometry(project, part).boundingBox!.getSize(new THREE.Vector3()).length() / 2;
  const top = along.length ? Math.max(...along) : reach, bot = along.length ? Math.min(...along) : -reach, gap = Math.max(3, 0.12 * (top - bot));
  const ends = [top + gap, bot - gap].map((a) => [0, 1, 2].map((q) => set.dir[q] * x + a * set.across[q]) as Vec3), r = Math.max(1.5, reach * 0.04);
  const side = sideOf(set);
  /** the pointer's angle about the part's zero point, in the plane of the lines (from dir toward across), degrees */
  const phiOf = (ray: THREE.Ray, s0: SliceSet) => {
    const o = new THREE.Vector3().applyMatrix4(M), n = new THREE.Vector3(...side).transformDirection(M);
    const hit = ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, o), new THREE.Vector3());
    if (!hit) return null;
    const q = hit.applyMatrix4(inv), v: Vec3 = [q.x, q.y, q.z];
    return (Math.atan2(dot(v, s0.across), dot(v, s0.dir)) * 180) / Math.PI;
  };
  const st = useStore.getState;
  return (
    <group matrix={M} matrixAutoUpdate={false}>
      <Line points={ends} color={theme3d.highlight} lineWidth={1} dashed dashSize={2} gapSize={2} {...LINE} />
      {ends.map((end, h) => <group key={h}><mesh
        position={end}
        renderOrder={1001}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          (e.target as unknown as Element).setPointerCapture(e.pointerId);
          const phi0 = phiOf(e.ray, set);
          if (phi0 == null) return;
          st().beginLive();
          if (controls) controls.enabled = false;
          setDrag({ set0: set, phi0, h });
        }}
        onPointerMove={(e) => {
          if (!drag) return;
          e.stopPropagation();
          const phi = phiOf(e.ray, drag.set0);
          if (phi == null) return;
          const want = angleOf(drag.set0).deg + phi - drag.phi0, deg = e.shiftKey ? Math.round(want) : Math.round(want / 15) * 15;
          const next = withAngle(drag.set0, deg);
          st().live((p) => { const q = p.nodes[part.id]; if (q?.type === 'part') q.slices = (q.slices ?? []).map((x2) => (x2.id === set.id ? next : x2)); });
        }}
        onPointerUp={(e) => {
          if (!drag) return;
          e.stopPropagation();
          (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
          if (controls) controls.enabled = true;
          setDrag(null);
        }}
        onPointerOver={() => { document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}
      >
        <sphereGeometry args={[r, 20, 14]} />
        <meshBasicMaterial color={theme3d.highlight} depthTest={false} transparent opacity={0.95} />
      </mesh>
      {(h === 0 || drag) && h === (drag?.h ?? 0) && <Html position={end} className="dim-label" style={{ transform: 'translate(14px, -24px)' }} zIndexRange={[20, 0]}>
        {drag ? angleText(set.dir, set.across) : 'drag round to turn the lines (⇧: 1°)'}
      </Html>}
      </group>)}
    </group>
  );
}

export function SectionLines() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const active = useStore((s) => s.activeSection);
  const picking = useStore((s) => s.splitPick);
  const splitAxis = useStore((s) => s.splitAxis);
  const hover = useSplitHover((s) => s.at);
  const activeSlice = useStore((s) => s.activeSlice);
  const id = picking ?? (selection.length === 1 ? selection[0] : null), part = id ? project.nodes[id] : undefined;
  if (part?.type !== 'part') return null;
  const s = asSectioned(part.shape, (hover?.part === part.id && hover.native ? axisOf2(hover.dir) : splitAxis) ?? undefined);
  const M = worldMatrix(project, part.id);
  const here = picking && hover?.part === part.id ? hover : null;
  const n = s?.sections.length ?? 0, i = s && active?.part === part.id && active.i < n ? active.i : null;
  const grow = s ? 0.05 + 0.002 * sectionsLength(s) : 0;
  const preview = here ? (here.native && s ? [outlineAt(s, -1, here.y, grow)] : outlineAcross(project, part, here.dir, here.across, here.x)) : [];
  const label = here && (here.native && s ? `${(here.y - lineY(s, 0)).toFixed(1)} mm from −${'XYZ'[axisOf(s)]}` : `${(here.x - extentAlong(project, part, here.dir)[0]).toFixed(1)} mm in · ${angleText(here.dir, here.across)}`);
  const turning = !picking && activeSlice?.part === part.id ? part.slices?.find((x) => x.id === activeSlice.set) : undefined;
  return (
    <>
    {turning && <TurnHandle project={project} part={part} set={turning} />}
    <group matrix={M} matrixAutoUpdate={false}>
      {s && n > 1 && Array.from({ length: n + 1 }, (_, k) => {
        const on = i != null && (k === i || k === i + 1);
        return (on || (k > 0 && k < n)) && <Line key={k} points={outlineAt(s, k, lineY(s, k), grow)} color={on ? theme3d.highlight : theme3d.ink} lineWidth={on ? 2.4 : 1.2} opacity={on ? 1 : 0.6} {...LINE} />;
      })}
      {s && i != null && n > 1 && <Band s={s} i={i} grow={grow} />}
      <SetLines project={project} part={part} />
      {preview.map((loop, q) => loop.length > 1 && <Line key={`p${q}`} points={loop} color={theme3d.highlight} lineWidth={2.4} {...LINE} />)}
      {here && preview[0]?.length > 1 && (
        <Html position={preview[0][0]} className="gizmo-readout" style={{ transform: 'translate(16px, -30px)' }}>{label}{here.snap ? ` · ${here.snap}` : ''}</Html>
      )}
    </group>
    </>
  );
}
/** The picked section, tinted: you see which part of the part it is (owner #147). */
function Band({ s, i, grow }: { s: Sectioned; i: number; grow: number }) {
  const geo = useMemo(() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sectionBand(s, i, grow), 3)); return g; }, [s, i, grow]);
  return (
    <mesh geometry={geo} renderOrder={940} raycast={() => null}>
      <meshBasicMaterial color={theme3d.highlight} transparent opacity={0.34} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
    </mesh>
  );
}
const axisOf2 = (d: Vec3): 0 | 1 | 2 => (Math.abs(d[0]) > 0.5 ? 0 : Math.abs(d[1]) > 0.5 ? 1 : 2);
