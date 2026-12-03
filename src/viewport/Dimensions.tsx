// Drafting-style dimension lines for the selected part: extension lines,
// a dimension line with oblique tick terminators, and a value label —
// the way an engineering drawing (or a codex sketch) would annotate it.

import { useMemo } from 'react';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import type { Part } from '../core/model';
import { shapeExtents } from '../core/shapes';
import { theme3d } from './theme3d';
import { useStore } from '../app/store';
import { cutResult } from '../core/cuts';
import { anyChanged } from '../core/sectionsAny';

type P3 = [number, number, number];

interface Dim { from: P3; to: P3; ext: [P3, P3][]; label: string; tickNormal: P3 }

function fmt(mm: number) {
  return mm >= 100 ? mm.toFixed(0) : mm >= 10 ? mm.toFixed(1).replace(/\.0$/, '') : mm.toFixed(2).replace(/0$/, '');
}

/** The dimensions; `box`: the part's real outside (part frame) when it is no longer its plain shape (sections taken
 *  away, sawn off, made longer: core/sectionsAny.ts), so the sizes shown are those of what is there. */
function dimsFor(part: Part, box?: { min: P3; max: P3 }): Dim[] {
  const [w0, h0, d0] = shapeExtents(part.shape);
  const lo: P3 = box ? box.min : [-w0 / 2, -h0 / 2, -d0 / 2], hi: P3 = box ? box.max : [w0 / 2, h0 / 2, d0 / 2];
  const w = hi[0] - lo[0], h = hi[1] - lo[1], d = hi[2] - lo[2];
  const k = box || part.shape.kind === 'stacked' ? 'box' : part.shape.kind;
  const off = Math.max(6, 0.14 * Math.max(w, h, d));
  const gap = off * 0.18;
  const out: Dim[] = [];
  // X dimension, below the part, in front (+Z)
  const sides = (part.shape.kind === 'cylinder' || part.shape.kind === 'cone' || part.shape.kind === 'turned') ? part.shape.sides ?? 0 : 0;
  const xLabel = k === 'box' ? fmt(w) : k === 'profile' ? fmt(w) : sides >= 3 ? `${fmt(w)} across corners` : `Ø ${fmt(w)}`;
  {
    const y = lo[1] - off, z = hi[2];
    out.push({
      from: [lo[0], y, z], to: [hi[0], y, z], label: xLabel, tickNormal: [0, 1, 0],
      ext: [[[lo[0], lo[1] - gap, z], [lo[0], y - gap, z]], [[hi[0], lo[1] - gap, z], [hi[0], y - gap, z]]],
    });
  }
  // Y dimension, to the right (+X)
  if (k !== 'sphere' && k !== 'profile' && k !== 'torus') {
    const x = hi[0] + off, z = hi[2];
    out.push({
      from: [x, lo[1], z], to: [x, hi[1], z], label: k === 'box' ? fmt(h) : `${fmt(h)} long`, tickNormal: [1, 0, 0],
      ext: [[[hi[0] + gap, lo[1], z], [x + gap, lo[1], z]], [[hi[0] + gap, hi[1], z], [x + gap, hi[1], z]]],
    });
  }
  // Z dimension, along the back-bottom edge
  if (k === 'box' || k === 'profile') {
    const x = lo[0] - off, y = lo[1];
    out.push({
      from: [x, y, lo[2]], to: [x, y, hi[2]], label: k === 'profile' ? `${fmt(d)} long` : fmt(d), tickNormal: [1, 0, 0],
      ext: [[[lo[0] - gap, y, lo[2]], [x - gap, y, lo[2]]], [[lo[0] - gap, y, hi[2]], [x - gap, y, hi[2]]]],
    });
  }
  return out;
}

export function Dimensions({ part, matrix, title }: { part: Part; matrix: THREE.Matrix4; title?: string }) {
  const project = useStore((s) => s.project);
  const box = useMemo(() => {
    if (!anyChanged(part.slices) || !project.nodes[part.id]) return undefined;
    const b = cutResult(project, part)?.solid.boundingBox() as { min: number[]; max: number[] } | undefined;
    return b ? { min: b.min.slice(0, 3) as P3, max: b.max.slice(0, 3) as P3 } : undefined;
  }, [project, part]);
  const dims = useMemo(() => dimsFor(part, box), [part, box]);
  const [w, h, d] = box ? [0, 1, 2].map((a) => box.max[a] - box.min[a]) : shapeExtents(part.shape);
  const top = box ? box.max[1] : h / 2, front = box ? box.max[2] : d / 2;
  const tick = Math.max(2.5, 0.035 * Math.max(w, h, d));
  const props = { color: theme3d.ink, transparent: true, depthTest: false, renderOrder: 900 } as const;

  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      {title && <Html position={[0, top + Math.max(6, 0.14 * Math.max(w, h, d)), front]} center className="dim-label" zIndexRange={[20, 0]}>{title}</Html>}
      {dims.map((dm, i) => {
        const a = new THREE.Vector3(...dm.from), b = new THREE.Vector3(...dm.to);
        const dir = b.clone().sub(a).normalize();
        const n = new THREE.Vector3(...dm.tickNormal);
        // 45° oblique ticks (architectural terminators)
        const slash = dir.clone().add(n).normalize().multiplyScalar(tick);
        const t1: [P3, P3] = [a.clone().sub(slash).toArray() as P3, a.clone().add(slash).toArray() as P3];
        const t2: [P3, P3] = [b.clone().sub(slash).toArray() as P3, b.clone().add(slash).toArray() as P3];
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const overshoot = dir.clone().multiplyScalar(tick * 1.2);
        return (
          <group key={i}>
            {dm.ext.map((e, k) => <Line key={k} points={e} lineWidth={0.8} opacity={0.45} dashed dashSize={tick * 0.6} gapSize={tick * 0.4} {...props} />)}
            <Line points={[a.clone().sub(overshoot).toArray() as P3, b.clone().add(overshoot).toArray() as P3]} lineWidth={1} opacity={0.85} {...props} />
            <Line points={t1} lineWidth={1.6} opacity={1} {...props} />
            <Line points={t2} lineWidth={1.6} opacity={1} {...props} />
            <Html position={mid.toArray()} center className="dim-label" zIndexRange={[20, 0]}>{dm.label}</Html>
          </group>
        );
      })}
    </group>
  );
}
