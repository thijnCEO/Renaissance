// The lines across a round part made of sections: drawn on the selected part, the picked section brighter; and the
// line that follows the pointer while placing a new one (it snaps to where other parts begin or end).

import { create } from 'zustand';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import { useStore } from '../app/store';
import type { Part, Project } from '../core/model';
import { matterParts } from '../core/cuts';
import { asSectioned, axisOf, lineY, outlineAt, sectionsLength } from '../core/sections';
import { partGeometry } from './geometry';
import { worldMatrix } from './interference';
import { theme3d } from './theme3d';

export const useSplitHover = create<{ at: { part: string; y: number; snap: string | null } | null }>(() => ({ at: null }));

/** The height (part frame) a click at a world point means: where a neighbouring part begins or ends if that is near,
 *  else rounded to the grid (or half a millimetre). */
export function lineHeight(project: Project, part: Part, world: THREE.Vector3): { y: number; snap: string | null } {
  const s = asSectioned(part.shape, useStore.getState().splitAxis ?? undefined), ax = s ? axisOf(s) : 1;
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
    for (const e of [lo, hi]) if (Math.abs(e - y) < bestD) { bestD = Math.abs(e - y); best = { y: Math.round(e * 1e3) / 1e3, snap: o.name }; }
  }
  if (best) return best;
  const step = useStore.getState().view.snap || 0.5;
  // measured from the bottom end, as the panel shows lengths
  return { y: Math.round((y + L / 2) / step) * step - L / 2, snap: null };
}

export function SectionLines() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const active = useStore((s) => s.activeSection);
  const picking = useStore((s) => s.splitPick);
  const splitAxis = useStore((s) => s.splitAxis);
  const hover = useSplitHover((s) => s.at);
  const id = picking ?? (selection.length === 1 ? selection[0] : null), part = id ? project.nodes[id] : undefined;
  if (part?.type !== 'part') return null;
  const s = asSectioned(part.shape, splitAxis ?? undefined);
  if (!s) return null;
  const n = s.sections.length, M = worldMatrix(project, part.id), i = active?.part === part.id && active.i < n ? active.i : null;
  const here = picking && hover?.part === part.id ? hover : null;
  const grow = 0.05 + 0.002 * sectionsLength(s);
  const line = { depthTest: false, transparent: true, renderOrder: 950 } as const;
  return (
    <group matrix={M} matrixAutoUpdate={false}>
      {n > 1 && Array.from({ length: n + 1 }, (_, k) => {
        const on = i != null && (k === i || k === i + 1);
        return (on || (k > 0 && k < n)) && <Line key={k} points={outlineAt(s, k, lineY(s, k), grow)} color={on ? theme3d.highlight : theme3d.ink} lineWidth={on ? 2.4 : 1.2} opacity={on ? 1 : 0.6} {...line} />;
      })}
      {here && (
        <>
          <Line points={outlineAt(s, -1, here.y, grow)} color={theme3d.highlight} lineWidth={2.4} {...line} />
          <Html position={outlineAt(s, -1, here.y, grow)[1]} className="gizmo-readout" style={{ transform: 'translate(16px, -30px)' }}>{(here.y - lineY(s, 0)).toFixed(1)} mm from {'−' + 'XYZ'[axisOf(s)]}{here.snap ? ` · level with ${here.snap}` : ''}</Html>
        </>
      )}
    </group>
  );
}
