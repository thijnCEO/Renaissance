// Warping in the viewport: click a part to place a warp point (it snaps to corners, edge middles and face
// centres), then drag the handle. The handle moves along the surface's normal (a hill or a dent); hold ⇧
// to slide it along the surface (snapping to corners, edge middles and the face centre), ⇧⌥ to move it
// freely; the grid snap (View → snap) rounds the move. The shape change itself is core/warp.ts.

import { useState } from 'react';
import * as THREE from 'three';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Line } from '@react-three/drei';
import { useStore } from '../app/store';
import type { Part, Project } from '../core/model';
import type { Vec3 } from '../core/math';
import type { Warp } from '../core/warp';
import { getGeometry, partGeometry } from './geometry';
import { worldMatrix } from './interference';
import { theme3d } from './theme3d';

/** Snap targets on a part's own (unwarped) shape, part frame mm: corners, middles of sharp edges. */
function snapPoints(part: Part): { p: THREE.Vector3; kind: string }[] {
  const g = getGeometry(part.shape, part.shell);
  const out: { p: THREE.Vector3; kind: string }[] = [];
  const edges = new THREE.EdgesGeometry(g, 30).getAttribute('position');
  const seen = new Set<string>();
  const add = (p: THREE.Vector3, kind: string) => { const k = `${p.x.toFixed(3)},${p.y.toFixed(3)},${p.z.toFixed(3)}`; if (!seen.has(k)) { seen.add(k); out.push({ p, kind }); } };
  for (let i = 0; i < edges.count; i += 2) {
    const a = new THREE.Vector3().fromBufferAttribute(edges, i), b = new THREE.Vector3().fromBufferAttribute(edges, i + 1);
    add(a, 'corner'); add(b, 'corner'); add(a.clone().add(b).multiplyScalar(0.5), 'edge middle');
  }
  return out;
}

/** A new warp where the part was clicked (world point, face normal in the part's frame). */
export function warpAt(project: Project, part: Part, worldPoint: THREE.Vector3, localNormal: THREE.Vector3): { warp: Warp; snapped: string | null } {
  const inv = worldMatrix(project, part.id).invert();
  const local = worldPoint.clone().applyMatrix4(inv);
  const box = partGeometry(project, part).boundingBox!;
  const ext = box.getSize(new THREE.Vector3());
  const size = ext.length();
  // snap to the nearest corner / edge middle within 6 % of the part's size; else the face's centre line
  let best: { p: THREE.Vector3; kind: string } | null = null, bestD = 0.06 * size;
  for (const s of snapPoints(part)) { const d = s.p.distanceTo(local); if (d < bestD) { bestD = d; best = s; } }
  const at = best ? best.p : local;
  const n = localNormal.clone().normalize();
  // a pane (thinnest side well under its spread) bends as a whole by default; a block gets a surface hump
  const thin = Math.min(ext.x, ext.y, ext.z), radius = best?.kind === 'corner' ? 0 : Math.round(0.25 * Math.max(ext.x, ext.y, ext.z));
  return {
    warp: { id: Math.random().toString(36).slice(2, 10), at: [at.x, at.y, at.z], normal: [n.x, n.y, n.z], move: [0, 0, 0], radius, curve: 'smooth', through: thin < 0.2 * Math.max(ext.x, ext.y, ext.z) },
    snapped: best?.kind ?? null,
  };
}

/** When the last handle drag ended (ms): the click that ends a drag over empty space must not deselect. */
export const warpDragEnd = { at: 0 };

/** The handle of the warp being edited: drag along the normal; ⇧ free; grid snap rounds the move. */
export function WarpHandle() {
  const project = useStore((s) => s.project);
  const active = useStore((s) => s.activeWarp);
  const controls = useThree((s) => s.controls) as unknown as { enabled: boolean } | null;
  const camera = useThree((s) => s.camera);
  const [drag, setDrag] = useState<{ start: Vec3 } | null>(null);
  const part = active ? project.nodes[active.part] : undefined;
  const warp = part?.type === 'part' ? part.warps?.find((w) => w.id === active!.id) : undefined;
  if (!part || part.type !== 'part' || !warp) return null;
  const M = worldMatrix(project, part.id);
  const R = new THREE.Matrix3().setFromMatrix4(M);
  const atW = new THREE.Vector3(...warp.at).applyMatrix4(M);
  const tipW = new THREE.Vector3(warp.at[0] + warp.move[0], warp.at[1] + warp.move[1], warp.at[2] + warp.move[2]).applyMatrix4(M);
  const nW = new THREE.Vector3(...warp.normal).applyMatrix3(R).normalize();
  const size = partGeometry(project, part).boundingBox!.getSize(new THREE.Vector3()).length();
  const r = Math.max(1.5, size * 0.025);

  type Mode = 'normal' | 'slide' | 'free';
  const modeOf = (e: { shiftKey: boolean; altKey: boolean }): Mode => (e.shiftKey ? (e.altKey ? 'free' : 'slide') : 'normal');
  const setMove = (worldTip: THREE.Vector3, mode: Mode) => {
    const st = useStore.getState();
    const snap = st.view.snap;
    const inv = new THREE.Matrix4().copy(M).invert();
    // work in the part's frame
    let tip = worldTip.clone().applyMatrix4(inv);
    const at = new THREE.Vector3(...warp.at), n = new THREE.Vector3(...warp.normal).normalize();
    if (mode === 'normal') {
      let s2 = tip.clone().sub(at).dot(n);
      s2 = snap > 0 ? Math.round(s2 / snap) * snap : Math.round(s2 * 10) / 10;
      tip = at.clone().addScaledVector(n, s2);
    } else {
      // snap onto corners, edge middles, the face's centre (within 6 % of the part's size); else the grid
      const sz = size, targets = snapPoints(part).map((q) => q.p);
      targets.push(n.clone().multiplyScalar(at.dot(n)));   // the face's centre: the part's centre projected onto the surface's plane
      let best: THREE.Vector3 | null = null, bd = 0.06 * sz;
      for (const q of targets) { if (mode === 'slide' && Math.abs(q.clone().sub(at).dot(n)) > 1e-6) continue; const d = q.distanceTo(tip); if (d < bd) { bd = d; best = q; } }
      if (best) tip = best.clone();
      else if (snap > 0) tip.set(Math.round(tip.x / snap) * snap, Math.round(tip.y / snap) * snap, Math.round(tip.z / snap) * snap);
      if (mode === 'slide') tip.addScaledVector(n, -tip.clone().sub(at).dot(n));   // stay in the surface's plane
    }
    const m = tip.sub(at);
    st.live((p) => {
      const node = p.nodes[part.id];
      if (node?.type !== 'part') return;
      node.warps = (node.warps ?? []).map((w) => (w.id === warp.id ? { ...w, move: [m.x, m.y, m.z].map((x) => Math.round(x * 1000) / 1000) as Vec3 } : w));
    });
  };
  const toWorldTip = (e: ThreeEvent<PointerEvent>, mode: Mode): THREE.Vector3 | null => {
    const ray = e.ray;
    if (mode === 'free') return ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()), tipW), new THREE.Vector3());
    if (mode === 'slide') return ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(nW, atW), new THREE.Vector3());
    // along the normal line through the point: the closest point on it to the mouse ray
    const p = new THREE.Vector3();
    ray.distanceSqToSegment(atW.clone().addScaledVector(nW, -1e5), atW.clone().addScaledVector(nW, 1e5), undefined, p);
    return p;
  };

  return (
    <group renderOrder={1000}>
      <Line points={[atW.toArray(), tipW.toArray()]} color={theme3d.selection} lineWidth={1.5} dashed={false} depthTest={false} transparent opacity={0.9} />
      <mesh position={atW} renderOrder={1000}>
        <sphereGeometry args={[r * 0.45, 16, 12]} />
        <meshBasicMaterial color={theme3d.ink} depthTest={false} transparent opacity={0.7} />
      </mesh>
      <mesh
        position={tipW}
        renderOrder={1001}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          (e.target as unknown as Element).setPointerCapture(e.pointerId);
          useStore.getState().beginLive();
          if (controls) controls.enabled = false;
          setDrag({ start: warp.move });
        }}
        onPointerMove={(e) => { if (!drag) return; e.stopPropagation(); const md = modeOf(e); const t = toWorldTip(e, md); if (t) setMove(t, md); }}
        onPointerUp={(e) => {
          if (!drag) return;
          e.stopPropagation();
          (e.target as unknown as Element).releasePointerCapture?.(e.pointerId);
          if (controls) controls.enabled = true;
          warpDragEnd.at = performance.now();
          setDrag(null);
        }}
        onPointerOver={() => { document.body.style.cursor = 'grab'; }}
        onPointerOut={() => { document.body.style.cursor = ''; }}
      >
        <sphereGeometry args={[r, 20, 14]} />
        <meshBasicMaterial color={theme3d.selection} depthTest={false} transparent opacity={0.95} />
      </mesh>
      <Html position={tipW.toArray()} className="dim-label" style={{ transform: 'translate(14px, -24px)' }} zIndexRange={[20, 0]}>
        {drag ? `${Math.hypot(...warp.move).toFixed(1)} mm` : 'drag: out/in · ⇧ slide along the surface · ⇧⌥ free'}
      </Html>
    </group>
  );
}

/** Dev only: the camera, for browser checks that click real points (window.__renaissance.camera). */
export function DevCamera() {
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  if (import.meta.env.DEV) Object.assign((window as unknown as { __renaissance: Record<string, unknown> }).__renaissance ?? {}, { camera, size });
  return null;
}
