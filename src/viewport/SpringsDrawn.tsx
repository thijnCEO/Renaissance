// Coil springs drawn in 3D as a helix between their seats, with their real coil diameter and number of coils; while playing
// the seats follow the parts every frame, so it squashes and stretches on screen as it does in the simulation.

import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useFrame } from '@react-three/fiber';
import { useStore } from '../app/store';
import { activeSim } from '../sim/controller';
import { seatPoints, useSpringDraft, stopSpring, useTorsionDraft, stopTorsion } from '../ui/Springs';
import { worldMatrix } from './interference';
import { theme3d } from './theme3d';
import type { Spring, TorsionSpring } from '../core/model';

/** Points of a helix of `turns` coils, radius r, from a to b (mm). */
function helix(a: THREE.Vector3, b: THREE.Vector3, r: number, turns: number, out: number[]) {
  const ax = b.clone().sub(a), L = ax.length(); if (L < 1e-6) return;
  ax.divideScalar(L);
  const u = new THREE.Vector3(Math.abs(ax.x) < 0.9 ? 1 : 0, Math.abs(ax.x) < 0.9 ? 0 : 1, 0).cross(ax).normalize(), v = ax.clone().cross(u);
  const n = Math.ceil(turns * 16);
  out.length = 0;
  for (let i = 0; i <= n; i++) { const t = i / n, ph = 2 * Math.PI * turns * t; const p = a.clone().addScaledVector(ax, L * t).addScaledVector(u, r * Math.cos(ph)).addScaledVector(v, r * Math.sin(ph)); out.push(p.x, p.y, p.z); }
}

function Coil({ sp, playing }: { sp: Spring; playing: boolean }) {
  const project = useStore((s) => s.project);
  const geo = useMemo(() => new THREE.BufferGeometry(), []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: theme3d.text1 }), []);
  const obj = useMemo(() => new THREE.Line(geo, mat), [geo, mat]);
  const buf = useMemo<number[]>(() => [], []);
  const r = (sp.OD - sp.d) / 2;
  const draw = (a: THREE.Vector3, b: THREE.Vector3) => { helix(a, b, r, sp.total, buf); geo.setAttribute('position', new THREE.Float32BufferAttribute(buf, 3)); geo.computeBoundingSphere(); };
  useEffect(() => { if (!playing) { const [a, b] = seatPoints(project, sp); draw(a, b); } });
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame(() => {
    if (!playing) return;
    const s = activeSim(); if (!s) return;
    const pa = s.partMatrix(sp.a.part, m) && new THREE.Vector3(...sp.a.point).applyMatrix4(m);
    const pb = s.partMatrix(sp.b.part, m) && new THREE.Vector3(...sp.b.point).applyMatrix4(m);
    if (pa && pb) draw(pa, pb);
  });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <primitive object={obj} />;
}

/** A torsion spring's coil round its axis, on its holding part (it moves with that part while playing). */
function TorsionCoil({ t, playing }: { t: TorsionSpring; playing: boolean }) {
  const project = useStore((s) => s.project);
  const geo = useMemo(() => new THREE.BufferGeometry(), []);
  const mat = useMemo(() => new THREE.LineBasicMaterial({ color: theme3d.text1 }), []);
  const obj = useMemo(() => new THREE.Line(geo, mat), [geo, mat]);
  const buf = useMemo<number[]>(() => [], []);
  const m = useMemo(() => new THREE.Matrix4(), []);
  const draw = (M: THREE.Matrix4) => {
    const c = new THREE.Vector3(...t.point), ax = new THREE.Vector3(...t.axis).normalize(), half = (t.coils * t.d) / 2;
    helix(c.clone().addScaledVector(ax, -half).applyMatrix4(M), c.clone().addScaledVector(ax, half).applyMatrix4(M), (t.OD - t.d) / 2, t.coils, buf);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(buf, 3)); geo.computeBoundingSphere();
  };
  useEffect(() => { if (!playing) draw(worldMatrix(project, t.a)); });
  useFrame(() => { if (!playing) return; const s = activeSim(); if (s?.partMatrix(t.a, m)) draw(m); });
  useEffect(() => () => { geo.dispose(); mat.dispose(); }, [geo, mat]);
  return <primitive object={obj} />;
}

export function SpringsDrawn({ playing }: { playing: boolean }) {
  const springs = useStore((s) => s.project.springs);
  const torsions = useStore((s) => s.project.torsions);
  const placingC = useSpringDraft((s) => !!s.catalogue), placingT = useTorsionDraft((s) => !!s.catalogue), placing = placingC || placingT;
  useEffect(() => {
    if (!placing) return;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { stopSpring(); stopTorsion(); useStore.getState().setNotice('Spring not placed.'); } };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [placing]);
  return <>{(springs ?? []).map((sp) => <Coil key={sp.id} sp={sp} playing={playing} />)}{(torsions ?? []).map((t) => <TorsionCoil key={t.id} t={t} playing={playing} />)}</>;
}
