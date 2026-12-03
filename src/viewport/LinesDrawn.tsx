// Lines drawn in 3D: while editing, the path as it lies now (slack drawn hanging as a real chain of its length would);
// while playing, the path the simulation reports every frame (gone once snapped; the inspector says at what pull). The line being drawn shows its clicks.

import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { Line } from '@react-three/drei';
import { useStore } from '../app/store';
import { activeSim } from '../sim/controller';
import { hang } from '../sim/lines';
import { useLineDraft, stopLine } from '../ui/Lines';
import { pathPoints } from '../sim/linePath';
import { theme3d } from './theme3d';
import type { Line as LineModel, Project } from '../core/model';

/** Edit-mode path: straight and round pieces; spare length hangs in the longest free span (catenary). */
function editPath(p: Project, l: LineModel): THREE.Vector3[] {
  const q = pathPoints(p, l);
  let len = 0; for (let i = 1; i < q.length; i++) len += q[i].distanceTo(q[i - 1]);
  const slack = l.length - len;
  if (slack <= 0.05) return q;
  // the longest straight piece takes the slack (in mm; hang works in any unit)
  let k = 1; for (let i = 2; i < q.length; i++) if (q[i].distanceTo(q[i - 1]) > q[k].distanceTo(q[k - 1])) k = i;
  const chain = hang(q[k - 1], q[k], q[k].distanceTo(q[k - 1]) + slack, 24);
  return [...q.slice(0, k - 1), ...chain, ...q.slice(k + 1)];
}

export function LinesDrawn({ playing }: { playing: boolean }) {
  const project = useStore((s) => s.project);
  const draft = useLineDraft((s) => s.line);
  const drawing = useLineDraft((s) => !!s.spec);
  useEffect(() => {
    if (!drawing) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { stopLine(); useStore.getState().setNotice('Line not made.'); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [drawing]);
  const still = useMemo(() => (project.lines ?? []).map((l) => ({ id: l.id, pts: editPath(project, l) })), [project]);
  const draftPts = useMemo(() => (draft ? pathPoints(project, draft).slice(0, -1) : null), [project, draft]);
  if (playing) return <PlayingLines />;
  return (
    <>
      {still.map((l) => l.pts.length > 1 && <Line key={l.id} points={l.pts} color={theme3d.text1} lineWidth={2} />)}
      {draftPts && draftPts.length > 1 && <Line points={draftPts} color={theme3d.selection} lineWidth={2} dashed dashSize={4} gapSize={3} />}
      {draftPts && draftPts.length === 1 && <mesh position={draftPts[0]}><sphereGeometry args={[2, 12, 8]} /><meshBasicMaterial color={theme3d.selection} /></mesh>}
    </>
  );
}

/** Lines while playing: paths from the simulation, redrawn each frame. */
function PlayingLines() {
  const ids = useMemo(() => (useStore.getState().project.lines ?? []).map((l) => l.id), []);
  return <>{ids.map((id) => <PlayingLine key={id} id={id} />)}</>;
}
function PlayingLine({ id }: { id: string }) {
  const ref = useRef<THREE.Line>(null);
  const geo = useMemo(() => new THREE.BufferGeometry(), []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: theme3d.text1 }), []);
  const obj = useMemo(() => new THREE.Line(geo, mat), [geo, mat]);
  useFrame(() => {
    const r = activeSim()?.lines.find((x) => x.id === id);
    if (!r) { obj.visible = false; return; }
    obj.visible = !r.broken;
    geo.setAttribute('position', new THREE.Float32BufferAttribute(r.path.flat(), 3));
    geo.computeBoundingSphere();
  });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <primitive ref={ref} object={obj} />;
}
