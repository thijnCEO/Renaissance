// Drafting-style dimension lines for the selected part: extension lines,
// a dimension line with oblique tick terminators, and a value label —
// the way an engineering drawing (or a codex sketch) would annotate it.

import { useMemo } from 'react';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import type { Part } from '../core/model';
import { shapeExtents } from '../core/shapes';
import { theme3d } from './theme3d';

type P3 = [number, number, number];

interface Dim { from: P3; to: P3; ext: [P3, P3][]; label: string; tickNormal: P3 }

function fmt(mm: number) {
  return mm >= 100 ? mm.toFixed(0) : mm >= 10 ? mm.toFixed(1).replace(/\.0$/, '') : mm.toFixed(2).replace(/0$/, '');
}

function dimsFor(part: Part): Dim[] {
  const [w, h, d] = shapeExtents(part.shape);
  const k = part.shape.kind === 'stacked' ? 'box' : part.shape.kind;
  const off = Math.max(6, 0.14 * Math.max(w, h, d));
  const gap = off * 0.18;
  const out: Dim[] = [];
  // X dimension, below the part, in front (+Z)
  const sides = (part.shape.kind === 'cylinder' || part.shape.kind === 'cone' || part.shape.kind === 'turned') ? part.shape.sides ?? 0 : 0;
  const xLabel = k === 'box' ? fmt(w) : k === 'profile' ? fmt(w) : sides >= 3 ? `${fmt(w)} across corners` : `Ø ${fmt(w)}`;
  {
    const y = -h / 2 - off, z = d / 2;
    out.push({
      from: [-w / 2, y, z], to: [w / 2, y, z], label: xLabel, tickNormal: [0, 1, 0],
      ext: [[[-w / 2, -h / 2 - gap, z], [-w / 2, y - gap, z]], [[w / 2, -h / 2 - gap, z], [w / 2, y - gap, z]]],
    });
  }
  // Y dimension, to the right (+X)
  if (k !== 'sphere' && k !== 'profile' && k !== 'torus') {
    const x = w / 2 + off, z = d / 2;
    out.push({
      from: [x, -h / 2, z], to: [x, h / 2, z], label: k === 'box' ? fmt(h) : `${fmt(h)} long`, tickNormal: [1, 0, 0],
      ext: [[[w / 2 + gap, -h / 2, z], [x + gap, -h / 2, z]], [[w / 2 + gap, h / 2, z], [x + gap, h / 2, z]]],
    });
  }
  // Z dimension, along the back-bottom edge
  if (k === 'box' || k === 'profile') {
    const x = -w / 2 - off, y = -h / 2;
    out.push({
      from: [x, y, -d / 2], to: [x, y, d / 2], label: k === 'profile' ? `${fmt(d)} long` : fmt(d), tickNormal: [1, 0, 0],
      ext: [[[-w / 2 - gap, y, -d / 2], [x - gap, y, -d / 2]], [[-w / 2 - gap, y, d / 2], [x - gap, y, d / 2]]],
    });
  }
  return out;
}

export function Dimensions({ part, matrix, title }: { part: Part; matrix: THREE.Matrix4; title?: string }) {
  const dims = useMemo(() => dimsFor(part), [part]);
  const [w, h, d] = shapeExtents(part.shape);
  const tick = Math.max(2.5, 0.035 * Math.max(w, h, d));
  const props = { color: theme3d.ink, transparent: true, depthTest: false, renderOrder: 900 } as const;

  return (
    <group matrix={matrix} matrixAutoUpdate={false}>
      {title && <Html position={[0, h / 2 + Math.max(6, 0.14 * Math.max(w, h, d)), d / 2]} center className="dim-label" zIndexRange={[20, 0]}>{title}</Html>}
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
