// View-orientation widget in the style of an armillary sphere: three great
// circles, engraved axis poles, click a pole to swing the camera there.

import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { useGizmoContext, Line } from '@react-three/drei';
import { useThree, type ThreeEvent } from '@react-three/fiber';
import { theme3d } from './theme3d';

function labelTexture(text: string, color: string, filled: boolean) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath();
  g.arc(64, 64, 52, 0, Math.PI * 2);
  if (filled) { g.fillStyle = color; g.fill(); }
  g.lineWidth = 5;
  g.strokeStyle = color;
  g.stroke();
  if (text) {
    g.fillStyle = filled ? '#14120f' : color;
    g.font = '600 58px "IBM Plex Mono", ui-monospace, Menlo, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 64, 68);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const DIRS: { dir: THREE.Vector3; axis: number; label: string; positive: boolean }[] = [
  { dir: new THREE.Vector3(1, 0, 0), axis: 0, label: 'X', positive: true },
  { dir: new THREE.Vector3(0, 1, 0), axis: 1, label: 'Y', positive: true },
  { dir: new THREE.Vector3(0, 0, 1), axis: 2, label: 'Z', positive: true },
  { dir: new THREE.Vector3(-1, 0, 0), axis: 0, label: '', positive: false },
  { dir: new THREE.Vector3(0, -1, 0), axis: 1, label: '', positive: false },
  { dir: new THREE.Vector3(0, 0, -1), axis: 2, label: '', positive: false },
];

function circle(plane: 0 | 1 | 2, r = 0.82): [number, number, number][] {
  const pts: [number, number, number][] = [];
  for (let k = 0; k <= 96; k++) {
    const t = (k / 96) * Math.PI * 2, c = Math.cos(t) * r, s = Math.sin(t) * r;
    pts.push(plane === 0 ? [0, c, s] : plane === 1 ? [c, 0, s] : [c, s, 0]);
  }
  return pts;
}

export function OrientationArmillary() {
  const { tweenCamera } = useGizmoContext();
  const invalidate = useThree((s) => s.invalidate);
  // draw one frame first: drawing is paused while nothing changes, and the swing must not count that pause
  const swing = (dir: THREE.Vector3) => { invalidate(); requestAnimationFrame(() => requestAnimationFrame(() => tweenCamera(dir))); };
  const [hover, setHover] = useState<number | null>(null);
  const textures = useMemo(
    () => DIRS.map((d) => ({ normal: labelTexture(d.label, theme3d.axis[d.axis], d.positive), hot: labelTexture(d.label, theme3d.highlight, true) })),
    [],
  );
  const rings = useMemo(() => [circle(0), circle(1), circle(2)], []);

  return (
    <group scale={40}>
      {rings.map((pts, i) => (
        <Line key={i} points={pts} color={theme3d.ink} lineWidth={1} transparent opacity={0.28} />
      ))}
      {DIRS.slice(0, 3).map((d, i) => (
        <Line key={i} points={[d.dir.clone().multiplyScalar(-0.82).toArray(), d.dir.clone().multiplyScalar(0.74).toArray()] as [number, number, number][]}
          color={theme3d.axis[d.axis]} lineWidth={1.6} transparent opacity={0.9} />
      ))}
      <mesh>
        <sphereGeometry args={[0.07, 16, 12]} />
        <meshBasicMaterial color={theme3d.brass} toneMapped={false} />
      </mesh>
      {DIRS.map((d, i) => (
        <sprite
          key={i}
          position={d.dir.clone().multiplyScalar(0.9)}
          scale={d.positive ? 0.36 : 0.2}
          onPointerOver={(e: ThreeEvent<PointerEvent>) => { e.stopPropagation(); setHover(i); }}
          onPointerOut={() => setHover(null)}
          onClick={(e: ThreeEvent<MouseEvent>) => { e.stopPropagation(); swing(d.dir); }}
        >
          <spriteMaterial map={hover === i ? textures[i].hot : textures[i].normal} transparent opacity={d.positive ? 1 : 0.75} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}
