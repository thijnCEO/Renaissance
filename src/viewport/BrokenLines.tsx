// A red dashed line where a connection's parts no longer touch (owner #90): glue, a weld or a bolt holds nothing
// across a gap. Shown live while a part is moved on its own (⌥-drag), and for as long as such a gap is there.

import { useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import type * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import { useStore } from '../app/store';
import { isRigidJoint, worldToLocal, type Project } from '../core/model';
import type { Vec3 } from '../core/math';
import { brokenJoints, findContact, jointTouches } from './contacts';
import { theme3d } from './theme3d';

/** a part is being moved on its own right now */
export const useBroken = create<{ dragging: boolean }>(() => ({ dragging: false }));

/** The project, at most once every `ms` while it keeps changing (and always its last state). */
function useNowAndThen(ms: number): Project {
  const project = useStore((s) => s.project);
  const [seen, setSeen] = useState(project);
  const last = useRef(0);
  useEffect(() => {
    if (seen === project) return;
    const t = setTimeout(() => { last.current = performance.now(); setSeen(project); }, Math.max(0, ms - (performance.now() - last.current)));
    return () => clearTimeout(t);
  }, [project, seen, ms]);
  return seen;
}

export function BrokenLines({ explodeMap }: { explodeMap: Map<string, THREE.Vector3> }) {
  const project = useNowAndThen(60);
  const dragging = useBroken((s) => s.dragging);
  const gaps = useMemo(() => {
    const all = brokenJoints(project);
    // the exact gap of the first few (a whole ring pulled off: the lines say enough)
    return all.slice(0, 12).map((j) => ({ j, c: findContact(project, j.a, j.b), more: all.length }));
  }, [project]);
  if (explodeMap.size) return null;     // exploded on purpose
  return (
    <>
      {gaps.map(({ j, c }) => c && project.nodes[j.a] && project.nodes[j.b] && (
        <group key={j.id}>
          <Line points={[c.pa.toArray(), c.pb.toArray()] as [number, number, number][]} color={theme3d.danger} lineWidth={2.2} dashed dashSize={Math.max(0.6, c.distance / 12)} gapSize={Math.max(0.4, c.distance / 18)} depthTest={false} transparent renderOrder={1004} />
          <Html position={c.point} zIndexRange={[18, 0]} className="gizmo-tag broken" style={{ transform: 'translate(10px, -10px)' }}>
            {dragging ? 'lets go' : 'holds nothing'} · {project.nodes[j.a].name} ↔ {project.nodes[j.b].name}, {c.distance.toFixed(c.distance < 10 ? 1 : 0)} mm apart
          </Html>
        </group>
      ))}
    </>
  );
}

/** After parts were moved on their own: connections to the rest that still touch move to the new spot, the others are broken. */
export function settleAlone(moved: Set<string>) {
  const st = useStore.getState(), p = st.project, gone: string[] = [], at = new Map<string, Vec3>(), names: string[] = [];
  for (const j of p.joints ?? []) {
    if (!isRigidJoint(j.kind) || moved.has(j.a) === moved.has(j.b)) continue;
    if (!jointTouches(p, j)) { gone.push(j.id); names.push(`${p.nodes[j.a]?.name} ↔ ${p.nodes[j.b]?.name}`); continue; }
    const c = findContact(p, j.a, j.b);
    if (c) at.set(j.id, worldToLocal(p.nodes, j.a, [c.point.x, c.point.y, c.point.z]).map((x) => Math.round(x * 100) / 100) as Vec3);
  }
  if (!gone.length && !at.size) return;
  st.live((q) => { q.joints = (q.joints ?? []).filter((j) => !gone.includes(j.id)).map((j) => (at.has(j.id) ? { ...j, point: at.get(j.id)! } : j)); });
  st.setNotice(gone.length ? `Connection broken: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}. ⌘Z puts it back.` : 'Moved on its own; still connected where it touches.');
}
