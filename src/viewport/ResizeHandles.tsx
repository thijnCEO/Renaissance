// Push / pull handles: drag a face, rim or tip of the selected part to resize
// it directly. The opposite face stays put (⌥ = symmetric, ⇧ = 5 mm snap).
// A hollow round part also has a handle on its inside (the bore), and ⌥ on its outside radius keeps the inside where
// it is (owner #158).

import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Html, Line } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import type { Part } from '../core/model';
import type { Shape, Shell } from '../core/shapes';
import { radialWall, withInner, withOuter } from '../core/shapesWall';
import { acrossAxes, place, type StackedShape, type StackEnd, type StackSection } from '../core/stacked';
import { lineY, turnedLength, type TurnedSection, type TurnedShape } from '../core/turned';
import { rotationFromEulerDeg, m3, v3, type Vec3 } from '../core/math';
import { theme3d } from './theme3d';
import { useStore } from '../app/store';
import { guideTargets, guideText, nearestGuide, type Guide } from './guides';

type P3 = [number, number, number];

interface HandleDef {
  label: string;
  /** handle position, part-local mm */
  at: P3;
  /** drag direction, part-local unit vector */
  dir: P3;
  /** current value of the parameter it drives (`wall`: the hollow part's wall thickness, mm) */
  value: (s: Shape, wall: number) => number;
  /** apply a drag of d mm along dir to the shape and wall it had when the drag began; returns the new shape + local
   *  shift of the part origin (mm, part frame), and the new wall when it changes */
  apply: (s: Shape, d: number, symmetric: boolean, wall?: number) => { shape: Shape; shift: number; wall?: number };
  min?: number;
  /** the shape's number this handle drives, for a radius */
  key?: string;
  /** shown next to the value while dragging (what a key held does) */
  hint?: (held: boolean) => string;
}

const MIN = 0.5;

/** The handles of a part; with `sec`, only those of that section of a round or square part with sections: the size at
 *  each of its two ends (pull one end alone and it tapers: a cone, a flared base) and its length (owner #147). */
export function handlesFor(shape: Shape, sec: number | null = null, shell?: Shell): HandleDef[] {
  const out = plainHandles(shape, sec);
  // a hollow round part: its inside radius gets a handle of its own (the outside stays), and ⌥ on the outside radius
  // keeps the inside where it is (the wall gets thicker or thinner instead)
  const w = shell ? radialWall(shape, shell) : null;
  if (!shell || !w || sec != null) return out;
  const as = (wall?: number): Shell => ({ ...shell, wall: wall ?? shell.wall });
  for (const h of out.filter((q) => q.key === w.key)) {
    const plain = h.apply;
    h.apply = (s, d, keep, wall) => {
      if (!keep) return plain(s, d, keep, wall);
      const r = withOuter(s, as(wall), (radialWall(s, as(wall))?.outer ?? 0) + d);
      return r ? { shape: r.shape, shift: 0, wall: r.shell.wall } : plain(s, d, keep, wall);
    };
    h.hint = (held) => (held ? 'the inside stays' : '⌥ keeps the inside');
  }
  const ring = shape.kind === 'torus';
  out.push({
    label: 'Inside radius',
    // on the rim of a tube's bore, clear of what sits in it (the balls of a bearing touch the bore at its middle)
    at: ring ? [shape.radius, -w.inner, 0] : [-w.inner, shape.kind === 'cylinder' ? shape.length / 2 : 0, 0],
    dir: ring ? [0, -1, 0] : [-1, 0, 0],
    value: (s, wall) => radialWall(s, as(wall))?.inner ?? 0,
    apply: (s, d, _k, wall) => {
      const r = withInner(s, as(wall), (radialWall(s, as(wall))?.inner ?? 0) + d);
      return { shape: s, shift: 0, wall: r?.shell.wall ?? as(wall).wall };
    },
    hint: () => 'the outside stays',
  });
  return out;
}

function plainHandles(shape: Shape, sec: number | null): HandleDef[] {
  if (sec != null && (shape.kind === 'turned' || shape.kind === 'stacked') && sec < shape.sections.length) return sectionHandles(shape, sec);
  const out: HandleDef[] = [];
  const face = (label: string, key: string, axis: 0 | 1 | 2, sign: 1 | -1, size: number, centred = true) => {
    const at: P3 = [0, 0, 0]; at[axis] = (sign * size) / 2;
    const dir: P3 = [0, 0, 0]; dir[axis] = sign;
    out.push({
      label, at, dir,
      value: (s) => (s as unknown as Record<string, number>)[key],
      apply: (s, d, sym) => {
        const cur = (s as unknown as Record<string, number>)[key];
        const next = Math.max(MIN, cur + (sym ? 2 * d : d));
        return { shape: { ...s, [key]: next } as Shape, shift: sym || !centred ? 0 : (next - cur) / 2 };
      },
    });
  };
  const radial = (label: string, key: string, at: P3, dir: P3) => out.push({
    label, at, dir, key,
    value: (s) => (s as unknown as Record<string, number>)[key],
    apply: (s, d) => ({ shape: { ...s, [key]: Math.max(key === 'radiusTop' ? 0 : MIN, (s as unknown as Record<string, number>)[key] + d) } as Shape, shift: 0 }),
  });

  switch (shape.kind) {
    case 'box':
      face('Width', 'width', 0, 1, shape.width); face('Width', 'width', 0, -1, shape.width);
      face('Height', 'height', 1, 1, shape.height); face('Height', 'height', 1, -1, shape.height);
      face('Depth', 'depth', 2, 1, shape.depth); face('Depth', 'depth', 2, -1, shape.depth);
      break;
    case 'cylinder':
      face('Length', 'length', 1, 1, shape.length); face('Length', 'length', 1, -1, shape.length);
      radial('Radius', 'radius', [shape.radius, 0, 0], [1, 0, 0]);
      break;
    case 'capsule':
      face('Length', 'length', 1, 1, shape.length); face('Length', 'length', 1, -1, shape.length);
      radial('Radius', 'radius', [shape.radius, 0, 0], [1, 0, 0]);
      break;
    case 'cone':
      face('Length', 'length', 1, 1, shape.length); face('Length', 'length', 1, -1, shape.length);
      radial('Base radius', 'radiusBottom', [shape.radiusBottom, -shape.length / 2, 0], [1, 0, 0]);
      radial('Top radius', 'radiusTop', [shape.radiusTop, shape.length / 2, 0], [1, 0, 0]);
      break;
    case 'turned': {
      const n = shape.sections.length, get = (s: Shape) => (s as TurnedShape).sections;
      const edit = (s: Shape, f: (x: TurnedSection[]) => void): Shape => { const x = get(s).map((k) => ({ ...k })); f(x); return { ...(s as TurnedShape), sections: x }; };
      // the ends: the last section grows, the other end stays
      for (const sign of [1, -1] as const) {
        const i = sign > 0 ? n - 1 : 0;
        out.push({ label: 'Length of the end section', at: [0, (sign * turnedLength(shape)) / 2, 0], dir: [0, sign, 0], value: (s) => get(s)[i].length,
          apply: (s, d) => { const next = Math.max(MIN, get(s)[i].length + d); return { shape: edit(s, (x) => { x[i].length = next; }), shift: (next - get(s)[i].length) / 2 }; } });
      }
      for (let i = 0; i <= n; i++) {
        const y = lineY(shape, i), low = shape.sections[i - 1], up = shape.sections[i], even = low && up && Math.abs(low.top - up.bottom) < 1e-6;
        // the rim at each line: one handle where the two sections meet evenly, one each at a step
        if (low) out.push({ label: even ? 'Radius at the line' : `Radius, section ${i}`, at: [low.top, y, 0], dir: [1, 0, 0], value: (s) => get(s)[i - 1].top,
          apply: (s, d) => { const r = Math.max(0, get(s)[i - 1].top + d); return { shape: edit(s, (x) => { x[i - 1].top = r; if (even) x[i].bottom = r; }), shift: 0 }; } });
        if (up && !even) out.push({ label: `Radius, section ${i + 1}`, at: [-up.bottom, y, 0], dir: [-1, 0, 0], value: (s) => get(s)[i].bottom,
          apply: (s, d) => ({ shape: edit(s, (x) => { x[i].bottom = Math.max(0, x[i].bottom + d); }), shift: 0 }) });
        // the line itself slides along the part
        if (low && up) out.push({ label: 'Line, from the bottom', at: [0, y, Math.max(low.top, up.bottom)], dir: [0, 1, 0], value: (s) => lineY(s as TurnedShape, i) + turnedLength(s as TurnedShape) / 2,
          apply: (s, d) => { const a = get(s)[i - 1].length, b = get(s)[i].length, m = Math.min(b - MIN, Math.max(MIN - a, d)); return { shape: edit(s, (x) => { x[i - 1].length = a + m; x[i].length = b - m; }), shift: 0 }; } });
      }
      break;
    }
    case 'stacked': {
      const n = shape.sections.length, L = (s: Shape) => (s as StackedShape).sections, [aw, ad] = acrossAxes(shape.axis);
      const edit = (s: Shape, f: (x: StackSection[]) => void): Shape => { const x = structuredClone(L(s)); f(x); return { ...(s as StackedShape), sections: x }; };
      const unit = (ax: number, k = 1): P3 => { const v: P3 = [0, 0, 0]; v[ax] = k; return v; };
      for (const sign of [1, -1] as const) {
        const i = sign > 0 ? n - 1 : 0, e = sign > 0 ? shape.sections[i].top : shape.sections[0].bottom;
        out.push({ label: 'Length of the end section', at: place(shape.axis, e.u, (sign * turnedLength(shape)) / 2, e.v), dir: unit(shape.axis, sign), value: (s) => L(s)[i].length,
          apply: (s, d) => { const next = Math.max(MIN, L(s)[i].length + d); return { shape: edit(s, (x) => { x[i].length = next; }), shift: (next - L(s)[i].length) / 2 }; } });
      }
      for (let i = 0; i <= n; i++) {
        const y = lineY(shape, i), low = shape.sections[i - 1]?.top, up = shape.sections[i]?.bottom, even = low && up && Math.abs(low.w - up.w) + Math.abs(low.d - up.d) + Math.abs(low.u - up.u) + Math.abs(low.v - up.v) < 1e-6;
        // each side of the outline at a line: the side you pull moves, the opposite one stays
        for (const [end, which] of [[low, 'low'], [up, 'up']] as const) {
          if (!end || (which === 'up' && even)) continue;
          for (const [size, mid, ax] of [['w', 'u', aw], ['d', 'v', ad]] as const) {
            const sign = which === 'low' ? 1 : -1, hit = (x: StackSection[]) => [...(which === 'low' || even ? [x[i - 1]?.top] : []), ...(which === 'up' || even ? [x[i]?.bottom] : [])].filter((q): q is StackEnd => !!q);
            const at = place(shape.axis, end.u + (size === 'w' ? (sign * end.w) / 2 : 0), y, end.v + (size === 'd' ? (sign * end.d) / 2 : 0));
            out.push({ label: size === 'w' ? `${'XYZ'[ax]} size` : `${'XYZ'[ax]} size`, at, dir: unit(ax, sign), value: (s) => hit(L(s))[0][size],
              apply: (s, d, sym) => ({ shape: edit(s, (x) => { for (const q of hit(x)) { const next = Math.max(0, q[size] + (sym ? 2 * d : d)); if (!sym) q[mid] += (sign * (next - q[size])) / 2; q[size] = next; } }), shift: 0 }) });
          }
        }
        if (low && up) { const b = low.w * low.d > up.w * up.d ? low : up; out.push({ label: 'Line, from the start', at: place(shape.axis, b.u + b.w / 2, y, b.v + b.d / 2), dir: unit(shape.axis), value: (s) => lineY(s as StackedShape, i) + turnedLength(s as StackedShape) / 2,
          apply: (s, d) => { const a = L(s)[i - 1].length, c = L(s)[i].length, m = Math.min(c - MIN, Math.max(MIN - a, d)); return { shape: edit(s, (x) => { x[i - 1].length = a + m; x[i].length = c - m; }), shift: 0 }; } }); }
      }
      break;
    }
    case 'sphere':
      radial('Radius', 'radius', [shape.radius, 0, 0], [1, 0, 0]);
      radial('Radius', 'radius', [0, shape.radius, 0], [0, 1, 0]);
      break;
    case 'torus':
      radial('Ring radius', 'radius', [shape.radius + shape.tube, 0, 0], [1, 0, 0]);
      radial('Tube radius', 'tube', [shape.radius, shape.tube, 0], [0, 1, 0]);
      break;
    case 'profile': {
      // a generated airfoil outline grows at its back edge, keeping the front edge fixed
      const o = shape.outline;
      if (o.from === 'naca') out.push({
        label: 'Chord', at: [(3 * o.chord) / 4, 0, 0], dir: [1, 0, 0], value: (s) => ((s as typeof shape).outline as typeof o).chord,
        apply: (s, d) => {
          const so = (s as typeof shape).outline as typeof o, next = Math.max(MIN, so.chord + d);
          return { shape: { ...s, outline: { ...so, chord: next } } as Shape, shift: (next - so.chord) / 4 };
        },
      });
      face('Length', 'length', 2, 1, shape.length); face('Length', 'length', 2, -1, shape.length);
      break;
    }
  }
  return out;
}

function sectionHandles(shape: TurnedShape | StackedShape, i: number): HandleDef[] {
  const out: HandleDef[] = [], k = i + 1, y0 = lineY(shape, i), y1 = lineY(shape, i + 1);
  const unit = (ax: number, v = 1): P3 => { const u: P3 = [0, 0, 0]; u[ax] = v; return u; };
  const ax = shape.kind === 'stacked' ? shape.axis : 1;
  // its length: pull either end; the rest of the part moves along, the far end of the part stays where it is
  for (const sign of [1, -1] as const) {
    const at: P3 = shape.kind === 'stacked' ? place(ax as 0 | 1 | 2, (sign > 0 ? shape.sections[i].top : shape.sections[i].bottom).u, sign > 0 ? y1 : y0, (sign > 0 ? shape.sections[i].top : shape.sections[i].bottom).v) : unit(1, sign > 0 ? y1 : y0);
    out.push({ label: `Length of section ${k}`, at, dir: unit(ax, sign), value: (s) => (s as TurnedShape).sections[i].length,
      apply: (s, d) => {
        const x = (s as TurnedShape | StackedShape).sections, cur = x[i].length, next = Math.max(MIN, cur + d);
        return { shape: { ...s, sections: x.map((q, j) => (j === i ? { ...q, length: next } : q)) } as Shape, shift: (next - cur) / 2 };
      } });
  }
  if (shape.kind === 'turned') {
    for (const end of ['bottom', 'top'] as const) out.push({
      label: `Radius, section ${k} ${end === 'bottom' ? 'start' : 'end'}`, at: [shape.sections[i][end], end === 'bottom' ? y0 : y1, 0], dir: [1, 0, 0],
      value: (s) => (s as TurnedShape).sections[i][end],
      apply: (s, d) => ({ shape: { ...s, sections: (s as TurnedShape).sections.map((q, j) => (j === i ? { ...q, [end]: Math.max(0, q[end] + d) } : q)) } as Shape, shift: 0 }),
    });
    return out;
  }
  const [aw, ad] = acrossAxes(shape.axis);
  for (const end of ['bottom', 'top'] as const) {
    const e = shape.sections[i][end], y = end === 'bottom' ? y0 : y1;
    for (const [size, mid, a] of [['w', 'u', aw], ['d', 'v', ad]] as const) for (const sign of [1, -1] as const) out.push({
      label: `${'XYZ'[a]} size, section ${k} ${end === 'bottom' ? 'start' : 'end'}`,
      at: place(shape.axis, e.u + (size === 'w' ? (sign * e.w) / 2 : 0), y, e.v + (size === 'd' ? (sign * e.d) / 2 : 0)), dir: unit(a, sign),
      value: (s) => (s as StackedShape).sections[i][end][size],
      apply: (s, d, sym) => {
        const x = structuredClone((s as StackedShape).sections), q = x[i][end], next = Math.max(0, q[size] + (sym ? 2 * d : d));
        if (!sym) q[mid] += (sign * (next - q[size])) / 2;
        q[size] = next;
        return { shape: { ...(s as StackedShape), sections: x }, shift: 0 };
      },
    });
  }
  return out;
}

export function ResizeHandles({ part, matrix, onStart, onChange, blockedBy }: {
  part: Part;
  matrix: THREE.Matrix4;
  onStart: () => void;
  /** `wall`: the hollow part's new wall thickness, when the handle changes it */
  onChange: (shape: Shape, position: Vec3, wall?: number) => void;
  /** the part the new size would sink into (null = it fits); absent = no check */
  blockedBy?: () => ((shape: Shape, position: Vec3, wall?: number) => string | null) | null;
}) {
  const { camera, size, controls } = useThree();
  const sec = useStore((s) => (s.activeSection?.part === part.id ? s.activeSection.i : null));
  const defs = useMemo(() => handlesFor(part.shape, sec, part.shell), [part.shape, sec, part.shell]);
  const [hover, setHover] = useState<number | null>(null);
  const [readout, setReadout] = useState<{ text: string; at: THREE.Vector3 } | null>(null);
  const drag = useRef<{ i: number; plane: THREE.Plane; start: THREE.Vector3; dirW: THREE.Vector3; shape: Shape; pos: Vec3; wall: number; ok: number; check: ((shape: Shape, position: Vec3, wall?: number) => string | null) | null; atW: THREE.Vector3; guides: Guide[] } | null>(null);
  const [guide, setGuide] = useState<{ from: THREE.Vector3; to: THREE.Vector3; snapped: boolean } | null>(null);
  const handleRefs = useRef<(THREE.Object3D | null)[]>([]);

  // screen-constant handle size
  useFrame(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const wp = new THREE.Vector3();
    handleRefs.current.forEach((h) => {
      if (!h) return;
      h.getWorldPosition(wp);
      const d = cam.position.distanceTo(wp);
      const s = (7 * 2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / size.height;
      const parentScale = new THREE.Vector3().setFromMatrixScale(h.parent!.matrixWorld).x || 1;
      h.scale.setScalar(s / parentScale);
    });
  });

  const setOrbit = (enabled: boolean) => { if (controls) (controls as unknown as { enabled: boolean }).enabled = enabled; };
  // gone mid-drag (another tool picked, Esc): give the camera back
  useEffect(() => () => { if (controls) (controls as unknown as { enabled: boolean }).enabled = true; }, [controls]);
  const rotW = new THREE.Matrix3().setFromMatrix4(matrix);

  const begin = (i: number) => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.target as unknown as Element).setPointerCapture(e.pointerId);
    const def = defs[i];
    const atW = new THREE.Vector3(...def.at).applyMatrix4(matrix);
    const dirW = new THREE.Vector3(...def.dir).applyMatrix3(rotW).normalize();
    const camDir = camera.getWorldDirection(new THREE.Vector3());
    let n = dirW.clone().cross(camDir.clone().cross(dirW)).normalize();
    if (n.lengthSq() < 1e-6) n = camDir;
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, atW);
    const start = e.ray.intersectPlane(plane, new THREE.Vector3());
    if (!start) return;
    setOrbit(false);
    onStart();
    drag.current = { i, plane, start, dirW, shape: part.shape, pos: part.position, wall: part.shell.wall, ok: 0, check: blockedBy?.() ?? null, atW, guides: guideTargets(useStore.getState().project, part.id, atW, dirW) };
  };

  const move = (e: ThreeEvent<PointerEvent>) => {
    const dr = drag.current;
    if (!dr) return;
    e.stopPropagation();
    const hit = e.ray.intersectPlane(dr.plane, new THREE.Vector3());
    if (!hit) return;
    const snap = useStore.getState().view.snap;
    const step = snap > 0 ? (e.shiftKey ? snap * 5 : snap) : e.shiftKey ? 5 : 0.5;
    let d = Math.round(hit.clone().sub(dr.start).dot(dr.dirW) / step) * step;
    const def = defs[dr.i];
    // guides (owner #149): near another part's surface or end, it snaps there softly (⌘ / Ctrl held: free)
    const cam = camera as THREE.PerspectiveCamera, mmPerPx = (2 * cam.position.distanceTo(dr.atW) * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / size.height;
    const near = nearestGuide(dr.guides, d, 8 * mmPerPx, 60 * mmPerPx), free = e.metaKey || e.ctrlKey;
    if (near?.snapped && !free) d = Math.round(near.guide.t * 100) / 100;
    // shift the origin along the handle direction (part frame) → parent frame
    const R = rotationFromEulerDeg(part.rotation);
    const at = (dd: number) => { const { shape, shift, wall } = def.apply(dr.shape, dd, e.altKey, dr.wall); return { shape, wall, pos: v3.add(dr.pos, m3.mulVec(R, v3.scale(def.dir as Vec3, shift))).map((x) => Math.round(x * 100) / 100) as Vec3 }; };
    // like dragging: it stops flush where it meets another part (⌘ / Ctrl held: no check)
    let touching: string | null = null;
    if (dr.check && !(e.metaKey || e.ctrlKey)) {
      const c = at(d);
      touching = dr.check(c.shape, c.pos, c.wall);
      if (touching) {
        let lo = dr.ok, hi = d;
        for (let k = 0; k < 24 && Math.abs(hi - lo) > 0.01; k++) { const mid = (lo + hi) / 2, q = at(mid); if (dr.check(q.shape, q.pos, q.wall)) hi = mid; else lo = mid; }
        d = Math.round(lo * 100) / 100;
      }
    }
    dr.ok = d;
    const { shape, pos, wall } = at(d);
    onChange(shape, pos, wall);
    const lined = near && (!free || !near.snapped) ? near : null, snapped = !!lined && !free && Math.abs(lined.guide.t - d) < 0.01;
    setGuide(lined ? { from: dr.atW.clone().addScaledVector(dr.dirW, d), to: lined.guide.p, snapped } : null);
    setReadout({ text: `${def.label} ${def.value(shape, wall ?? dr.wall).toFixed(1)} mm${def.hint ? ` · ${def.hint(e.altKey)}` : ''}${touching ? ` · touches ${useStore.getState().project.nodes[touching]?.name ?? ''}` : lined ? ` · ${guideText(lined.guide, d, snapped)}` : ''}`, at: hit });
  };

  const end = (e: ThreeEvent<PointerEvent>) => {
    if (!drag.current) return;
    e.stopPropagation();
    drag.current = null;
    setReadout(null);
    setGuide(null);
    setOrbit(true);
  };

  return (
    <>
      <group matrix={matrix} matrixAutoUpdate={false}>
        {defs.map((h, i) => {
          const lit = hover === i || drag.current?.i === i;
          return (
            <group key={i} position={h.at}>
              <group ref={(el) => { handleRefs.current[i] = el; }}>
                <mesh
                  rotation={[0, Math.PI / 4, 0]}
                  renderOrder={1100}
                  onPointerDown={begin(i)}
                  onPointerMove={move}
                  onPointerUp={end}
                  onPointerOver={(e) => { e.stopPropagation(); setHover(i); document.body.style.cursor = 'grab'; }}
                  onPointerOut={() => { setHover(null); document.body.style.cursor = ''; }}
                >
                  <octahedronGeometry args={[lit ? 1.35 : 1, 0]} />
                  <meshBasicMaterial color={lit ? theme3d.highlight : theme3d.brass} depthTest={false} transparent toneMapped={false} />
                </mesh>
              </group>
              {lit && (
                <Line points={[[0, 0, 0], h.dir.map((c) => c * Math.max(20, 0.3 * Math.abs(h.value(part.shape, part.shell.wall)))) as P3]}
                  color={theme3d.highlight} lineWidth={1} dashed dashSize={2} gapSize={1.5} depthTest={false} transparent />
              )}
            </group>
          );
        })}
      </group>
      {guide && guide.from.distanceTo(guide.to) > 0.01 && <Line points={[guide.from, guide.to]} color={guide.snapped ? theme3d.highlight : theme3d.ink} lineWidth={guide.snapped ? 1.6 : 1} dashed dashSize={2} gapSize={1.5} depthTest={false} transparent opacity={0.9} renderOrder={1090} />}
      {guide && <mesh position={guide.to} renderOrder={1095} raycast={() => null}><sphereGeometry args={[Math.max(0.4, 0.004 * camera.position.distanceTo(guide.to)), 12, 8]} /><meshBasicMaterial color={guide.snapped ? theme3d.highlight : theme3d.ink} depthTest={false} transparent toneMapped={false} /></mesh>}
      {readout && <Html position={readout.at} className="gizmo-readout" style={{ transform: 'translate(16px, -30px)' }}>{readout.text}</Html>}
    </>
  );
}
