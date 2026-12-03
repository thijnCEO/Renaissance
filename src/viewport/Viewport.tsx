import { memo, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, GizmoHelper, Grid, Line, Html } from '@react-three/drei';
import { EffectComposer, Outline, Selection, Select } from '@react-three/postprocessing';
import { ArmillaryGizmo } from './ArmillaryGizmo';
import { theme3d } from './theme3d';
import { ResizeHandles } from './ResizeHandles';
import { Dimensions } from './Dimensions';
import { WarpHandle, warpAt, DevCamera, warpDragEnd } from './WarpTool';
import { OrientationArmillary } from './OrientationArmillary';
import { CameraRig } from './CameraRig';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { inFocus, useStore, eulerFromMatrix } from '../app/store';
import { useMass, useMaterials, useKernel } from '../app/derived';
import { worldTransform, jointWorldPoint, type Part, type Project } from '../core/model';
import { rigidClusterOf, rigidRiders } from '../core/structure';
import { explodeOffsets, nodeBounds } from './explode';
import { usePlay, activeSim, tick, grabPart, pullTo, releasePart, handInfo, isHolding } from '../sim/controller';
import { m3, v3, rotationFromEulerDeg, type Vec3, type Mat3 } from '../core/math';
import { getGeometry, partGeometry } from './geometry';
import { isCut } from '../core/cuts';
import { holdInPlace } from '../core/edit';
import { worldMatrix } from './interference';
import { BrokenLines, settleAlone, useBroken } from './BrokenLines';
import { LinesDrawn } from './LinesDrawn';
import { lineClick } from '../ui/Lines';
import { springClick, torsionClick } from '../ui/Springs';
import { SpringsDrawn } from './SpringsDrawn';
import { CloseUp, Fly } from './Fly';
import { SectionLines, hoverLine, planLine, useSplitHover } from './SectionLines';
import { placePlan } from '../ui/Sections';
import { anyChanged, sectionNow } from '../core/sectionsAny';
import { axisOf, isSectioned, sectionAt } from '../core/sections';
import { ContactStop, ResizeStop } from './contactStop';
import { Place } from './Place';

/** Live meshes by part id — Play mode writes their matrices every frame. */
const partMeshes = new Map<string, THREE.Object3D>();

/** Drives the physics clock and moves the meshes to the simulated poses. */
function SimDriver() {
  const status = usePlay((s) => s.status);
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => invalidate(), [status, invalidate]);
  useFrame((_, dt) => {
    const sim = activeSim();
    if (!sim) return;
    if (status === 'playing' || isHolding()) invalidate();   // keep drawing while it runs
    tick(dt);
    for (const [id, obj] of partMeshes) {
      if (sim.partMatrix(id, obj.matrix)) obj.matrixWorldNeedsUpdate = true;
    }
  });
  return null;
}

/** EdgesGeometry per mesh geometry, computed once (ink crease lines). */
const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.EdgesGeometry>();
function edgesOf(g: THREE.BufferGeometry) {
  let e = edgeCache.get(g);
  if (!e) { e = new THREE.EdgesGeometry(g, 25); edgeCache.set(g, e); }
  return e;
}

/** Desaturate 12 % toward luminance so nothing shouts (design system §6.3). */
const calm = new Map<string, string>();
function calmColor(hex: string): string {
  let out = calm.get(hex);
  if (!out) {
    const c = new THREE.Color(hex);
    const l = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
    calm.set(hex, (out = `#${c.lerp(new THREE.Color(l, l, l), 0.12).getHexString()}`));
  }
  return out;
}

/** Grid spacing from the 1-2-5 series so the model spans roughly 60–150 cells. */
function gridStep(size: number) {
  const target = size / 80;
  const p = 10 ** Math.floor(Math.log10(Math.max(target, 1e-3)));
  return [1, 2, 5, 10].map((k) => k * p).find((s) => s >= target) ?? p * 10;
}

function visibleInTree(project: Project, id: string): boolean {
  let n = project.nodes[id];
  while (n) {
    if (!n.visible) return false;
    n = n.parentId ? project.nodes[n.parentId] : (undefined as never);
  }
  return true;
}

function useExplodeMap() {
  const explode = useStore((s) => s.view.explode);
  const project = useStore((s) => s.project);
  const only = useStore((s) => s.view.explodeOnly);
  return useMemo(() => explodeOffsets(project, explode, only), [project, explode, only]);
}

/** How far the exploded view moves a node (mm, world), so handles and dimensions follow it. */
function useExplodeOffset(id: string | null): THREE.Vector3 {
  const map = useExplodeMap();
  return useMemo(() => (id && map.get(id)?.clone()) || new THREE.Vector3(), [id, map]);
}

/** Radial graphite (or parchment) backdrop drawn by the scene, so post-processing stays exact. */
// ─── The hand (Play / pause): pull a grabbed part towards the cursor ───────
let handStart: (point: THREE.Vector3, camera: THREE.Camera) => void = () => {};

function HandController() {
  const { camera, gl, controls } = useThree();
  const line = useRef<THREE.Line>(null);
  const lineObject = useMemo(() => new THREE.Line(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: theme3d.text1, transparent: true, opacity: 0.7, depthTest: false })), []);
  useEffect(() => {
    let plane: THREE.Plane | null = null;
    const ray = new THREE.Raycaster();
    const setOrbit = (on: boolean) => { if (controls) (controls as unknown as { enabled: boolean }).enabled = on; };
    const move = (ev: PointerEvent) => {
      if (!plane || !isHolding()) return;
      const r = gl.domElement.getBoundingClientRect();
      ray.setFromCamera(new THREE.Vector2(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1), camera);
      const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
      if (hit) pullTo([hit.x, hit.y, hit.z]);
    };
    const up = () => { if (isHolding()) { releasePart(); setOrbit(true); } plane = null; };
    handStart = (point, cam) => {
      // the hand moves on a plane facing the camera through the grab point
      plane = new THREE.Plane().setFromNormalAndCoplanarPoint(cam.getWorldDirection(new THREE.Vector3()).negate(), point);
      setOrbit(false);
    };
    // Safety net (owner: "sometimes when i press g and i exit out of it i cant move my mouse"): every drag that turns the camera
    // off turns it back on at its own mouse-up, but a handle that vanishes mid-drag (G/R/V swaps them, Esc) or a release
    // outside it never got there. Any release, Esc, or the window losing focus turns the camera back on.
    const restore = () => setTimeout(() => { if (!isHolding()) setOrbit(true); }, 0);
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') restore(); };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointerup', restore); window.addEventListener('pointercancel', restore); window.addEventListener('blur', restore); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointerup', restore); window.removeEventListener('pointercancel', restore); window.removeEventListener('blur', restore); window.removeEventListener('keydown', esc); };
  }, [camera, gl, controls]);
  useFrame(() => {
    const h = handInfo();
    if (line.current) line.current.visible = !!h?.from;
    if (!h?.from) return;
    const g = line.current!.geometry as THREE.BufferGeometry;
    g.setFromPoints([h.from, h.to]);
  });
  return (
    <>
      <primitive object={lineObject} ref={line} visible={false} renderOrder={1003} />
    </>
  );
}

/** Lets browser checks find on-screen positions (only when main.tsx exposed the page's state). */
function DevExpose() {
  const { camera, size, invalidate, gl } = useThree();
  Object.assign((window as unknown as { __renaissance?: Record<string, unknown> }).__renaissance ?? {}, { camera, size, invalidate, gl });
  return null;
}

function Backdrop() {
  const { scene, invalidate } = useThree();
  const theme = useStore((s) => s.view.theme);
  useEffect(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(256, 215, 0, 256, 215, 384);
    grad.addColorStop(0, theme3d.bgCenter);
    grad.addColorStop(1, theme3d.bgEdge);
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 512);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    scene.background = tex;
    invalidate();
    return () => { tex.dispose(); };
  }, [scene, theme, invalidate]);
  return null;
}

/** Key light rides with the camera: the model is always lit from the viewer's upper left. */
function CameraLights() {
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const { camera, controls } = useThree();
  useFrame(() => {
    const target = (controls as unknown as { target?: THREE.Vector3 })?.target ?? new THREE.Vector3();
    const place = (l: THREE.DirectionalLight | null, dir: [number, number, number]) => {
      if (!l) return;
      const d = new THREE.Vector3(...dir).normalize().applyQuaternion(camera.quaternion).multiplyScalar(5000);
      l.position.copy(target).add(d);
      l.target.position.copy(target);
      l.target.updateMatrixWorld();
    };
    place(key.current, [-0.55, 0.65, 0.5]);
    place(rim.current, [0.6, 0.3, -0.75]);
  });
  return (
    <>
      <ambientLight intensity={0.12} />
      <directionalLight ref={key} color={theme3d.keyLight} intensity={1.6} />
      <directionalLight ref={rim} color={theme3d.rimLight} intensity={0.35} />
    </>
  );
}

interface PartMeshProps {
  id: string; geometry: THREE.BufferGeometry; matrix: THREE.Matrix4;
  color: string; metal: boolean; roughness: number; fluid: boolean;
  selected: boolean; clash: boolean; floating: boolean; playing: boolean; ghost: boolean;
  drafting: boolean; wireframe: boolean; section: boolean; theme: string; clipPlanes: THREE.Plane[];
}

/** One solid part. Redrawn by React only when something about *this* part changes. */
const PartMesh = memo(function PartMesh({ id, geometry, matrix, color, metal, roughness, fluid, selected, clash, floating, playing, ghost, drafting, wireframe, section, theme, clipPlanes }: PartMeshProps) {
  const hovered = useStore((s) => s.hoverBody != null && s.bodyOf(id) === s.hoverBody) && !selected;
  const picking = useStore((s) => s.splitPick === id);
  const ref = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  // The mesh's pose is written here (as built) or by the simulation (while playing), never as a prop: when
  // Play stops, the pose must go back even though `matrix` itself didn't change.
  useLayoutEffect(() => {
    const o = ref.current;
    if (!o) return;
    partMeshes.set(id, o);
    if (!playing) { o.matrix.copy(matrix); o.updateMatrixWorld(true); invalidate(); }
    return () => { if (partMeshes.get(id) === o) partMeshes.delete(id); };
  }, [id, matrix, playing, ghost, invalidate]);
  const st = useStore.getState;
  const paper = theme === 'atelier' ? '#CFC6B6' : '#F1EADB';
  if (ghost) return (
    <mesh ref={ref} key="ghost" geometry={geometry} matrixAutoUpdate={false} raycast={noRaycast} renderOrder={5}>
      <meshBasicMaterial color={theme3d.ink} transparent opacity={0.045} depthWrite={false} clippingPlanes={clipPlanes} />
      <lineSegments geometry={edgesOf(geometry)} renderOrder={5} raycast={noRaycast}><lineBasicMaterial color={theme3d.ink} transparent opacity={0.13} depthWrite={false} clippingPlanes={clipPlanes} /></lineSegments>
    </mesh>
  );
  return (
    <Select key="part" enabled={selected}>
      <mesh
        ref={ref}
        geometry={geometry}
        matrixAutoUpdate={false}
        onPointerOver={(e) => { e.stopPropagation(); st().setHoverBody(st().bodyOf(id)); }}
        onPointerOut={() => st().setHoverBody(null)}
        onDoubleClick={(e) => { e.stopPropagation(); st().select([id]); st().requestCamera({ kind: 'frame' }); }}
        onPointerDown={(e) => {
          if (!playing || e.button !== 0) return;
          e.stopPropagation();
          // grab with a spring hand; parts fixed in place can't be pulled
          if (grabPart(id, [e.point.x, e.point.y, e.point.z])) handStart(e.point.clone(), e.camera);
          else st().setNotice(`${st().project.nodes[id]?.name ?? 'This part'} is fixed in place while playing.`);
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (playing) return;
          const p = st().project.nodes[id];
          // drawing a line: this click ties it or takes it over a round part (ui/Lines.tsx)
          if (lineClick(id, e.point.clone(), e.altKey, e.shiftKey)) return;
          if (springClick(id, e.point.clone())) return;
          if (torsionClick(id, e.point.clone())) return;
          if (st().warpPick === id && e.face && p?.type === 'part') {
            // place a warp point here (core/warp.ts); it snaps to corners and edge middles
            const { warp, snapped } = warpAt(st().project, p, e.point.clone(), e.face.normal.clone());
            st().updateNode(id, { warps: [...(p.warps ?? []), warp] });
            useStore.setState({ warpPick: null, activeWarp: { part: id, id: warp.id } });
            st().setNotice(`Warp point placed${snapped ? ` on a ${snapped}` : ''}. Drag the handle out or in; ⇧ slides it along the surface (snaps to corners, edge middles, the centre); ⇧⌥ moves it freely.`);
            return;
          }
          if (st().splitPick === id && p?.type === 'part') { placePlan(planLine(st().project, p, e.point.clone(), e.camera, st().splitTurn)); useSplitHover.setState({ at: null }); return; }
          if (e.metaKey || e.shiftKey) { st().toggleSelect(id); return; }
          // a second click on a part made of sections picks the section: of the set of lines picked last, else its own
          const again = p?.type === 'part' && st().selection.length === 1 && st().selection[0] === id;
          const set = again && p.slices?.length ? p.slices.find((x) => x.id === st().activeSlice?.set) ?? (st().activeSection?.part === id ? null : p.slices[p.slices.length - 1]) : null;
          if (set) {
            const q = e.point.clone().applyMatrix4(worldMatrix(st().project, id).invert());
            useStore.setState({ activeSlice: { part: id, set: set.id, i: sectionNow(set, q.x * set.dir[0] + q.y * set.dir[1] + q.z * set.dir[2]) }, activeSection: null });
          } else if (again && p?.type === 'part' && isSectioned(p.shape))
            useStore.setState({ activeSlice: null, activeSection: { part: id, i: sectionAt(p.shape, e.point.clone().applyMatrix4(worldMatrix(st().project, id).invert()).getComponent(axisOf(p.shape))) } });
          else st().select([id]);
        }}
        onPointerMove={picking ? (e) => { const p = st().project.nodes[id]; if (p?.type === 'part') { hoverLine(st().project, p, e.point.clone(), e.camera); invalidate(); } } : undefined}
      >
        {drafting ? (
          <meshLambertMaterial
            color={paper}
            emissive={clash ? theme3d.danger : selected ? theme3d.selection : hovered ? theme3d.text1 : '#000'}
            emissiveIntensity={clash ? 0.35 : selected ? 0.18 : hovered ? 0.06 : 0}
            side={section ? THREE.DoubleSide : THREE.FrontSide}
            clippingPlanes={clipPlanes}
            wireframe={wireframe}
            polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1}
          />
        ) : (
          <meshStandardMaterial
            color={color}
            metalness={metal ? 1 : 0}
            roughness={roughness}
            envMapIntensity={0.7}
            emissive={clash || floating ? theme3d.danger : selected ? theme3d.selection : hovered ? theme3d.text1 : '#000'}
            emissiveIntensity={clash ? 0.35 : floating ? 0.3 : selected ? 0.08 : hovered ? 0.06 : 0}
            side={section ? THREE.DoubleSide : THREE.FrontSide}
            clippingPlanes={clipPlanes}
            wireframe={wireframe}
            transparent={fluid}
            opacity={fluid ? 0.6 : 1}
            polygonOffset polygonOffsetFactor={1} polygonOffsetUnits={1}
          />
        )}
        {!wireframe && (
          <lineSegments geometry={edgesOf(geometry)} renderOrder={2} raycast={noRaycast}>
            <lineBasicMaterial
              color={clash ? theme3d.danger : selected ? theme3d.selection : theme3d.edge}
              transparent
              opacity={clash || selected ? 1 : drafting ? 0.9 : theme3d.edgeOpacity}
              clippingPlanes={clipPlanes}
            />
          </lineSegments>
        )}
      </mesh>
    </Select>
  );
});
/** Edge lines are only ink: you point at the solid, not at its outline. */
const noRaycast = () => {};

/** Draw a new picture only when something changed (session 7): the app used to redraw 60 times a second even
 *  when nothing moved. Any change of the app's state asks for a frame; the camera and Play ask for their own. */
function DrawOnChange() {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => useStore.subscribe(() => invalidate(2)), [invalidate]);
  useEffect(() => usePlay.subscribe(() => invalidate()), [invalidate]);
  return null;
}

function Scene() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const view = useStore((s) => s.view);
  const interference = useStore((s) => s.interference);
  const { total } = useMass();
  const materials = useMaterials();
  const kernel = useKernel();
  const playing = usePlay((s) => s.status !== 'stopped');
  const focus = useStore((s) => s.focus);
  const { gl, scene, invalidate } = useThree();

  useEffect(() => {
    gl.localClippingEnabled = true;
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    invalidate();
    return () => { env.dispose(); pmrem.dispose(); };
  }, [gl, scene, invalidate]);
  useEffect(() => {
    (scene as THREE.Scene & { environmentIntensity?: number }).environmentIntensity = theme3d.envIntensity;
  }, [scene, view.theme]);

  const clipPlanes = useMemo(
    () => (view.section ? [new THREE.Plane(new THREE.Vector3(0, 0, -1), view.sectionOffset)] : []),
    [view.section, view.sectionOffset],
  );

  const clashing = useMemo(() => new Set(interference?.flat() ?? []), [interference]);

  // Selected ids expanded to all descendant parts (selecting a group highlights its parts)
  const highlighted = useMemo(() => {
    const out = new Set<string>();
    const visit = (id: string) => { out.add(id); (project.children[id] ?? []).forEach(visit); };
    selection.forEach(visit);
    return out;
  }, [selection, project]);

  const parts = Object.values(project.nodes).filter((n): n is Part => n.type === 'part' && visibleInTree(project, n.id));
  const centerMm = v3.scale(total.com, 1000);
  const explodeMap = useExplodeMap();
  // where each part is drawn; a part that didn't move keeps the same matrix object, so it isn't drawn anew
  const lastMatrices = useRef(new Map<string, THREE.Matrix4>());
  const matrices = useMemo(() => {
    const out = new Map<string, THREE.Matrix4>();
    for (const n of Object.values(project.nodes)) {
      if (n.type !== 'part') continue;
      const m = worldMatrix(project, n.id), off = playing ? undefined : explodeMap.get(n.id);
      if (off) m.premultiply(new THREE.Matrix4().makeTranslation(off));
      const was = lastMatrices.current.get(n.id);
      out.set(n.id, was?.equals(m) ? was : m);
    }
    lastMatrices.current = out;
    return out;
  }, [project, explodeMap, playing]);

  // Scene extent → grid height, grid spacing, fog
  const bounds = useMemo(() => {
    const b = new THREE.Box3();
    for (const p of Object.values(project.nodes)) {
      if (p.type !== 'part' || (focus && !inFocus(project, focus.ids, p.id))) continue;
      const g = partGeometry(project, p);
      b.union(g.boundingBox!.clone().applyMatrix4(worldMatrix(project, p.id)));
    }
    return b.isEmpty() ? new THREE.Box3(new THREE.Vector3(-100, -100, -100), new THREE.Vector3(100, 100, 100)) : b;
  }, [project, focus]);
  const size = bounds.getSize(new THREE.Vector3()).length();
  const R = size / 2;
  const cell = gridStep(size);
  const groundY = bounds.min.y - Math.max(1, size * 0.002);
  return (
    <>
      <fog attach="fog" args={[theme3d.bgEdge, R * 6 + (focus ? 2000 : 0), R * 16 + (focus ? 6000 : 0)]} />
      <CameraLights />

      {parts.map((p) => {
        const matrix = matrices.get(p.id)!;
        const selected = highlighted.has(p.id);
        // working on a few parts: the others are only a grey shadow of themselves (or gone)
        const ghost = !playing && !!focus && !inFocus(project, focus.ids, p.id);
        if (ghost && (focus!.hide || isCut(p))) return null;
        if (isCut(p)) return playing || (!view.cutters && !selected) ? null : <CutGhost key={p.id} part={p} matrix={matrix} selected={selected} clipPlanes={clipPlanes} />;
        const mat = materials.get(p.materialId);
        const floating = view.connections && kernel.tryGet(p.id, 'attached') === false;
        return (
          <PartMesh
            key={p.id} id={p.id} geometry={partGeometry(project, p)} matrix={matrix}
            color={view.structure ? sfColor(kernel.tryGet(p.id, 'sf') as number | undefined) : calmColor(mat?.color ?? '#999')}
            metal={!view.structure && mat?.category === 'Metal'} roughness={Math.max(0.35, mat?.roughness ?? 0.5)} fluid={mat?.category === 'Fluid'}
            selected={selected} clash={clashing.has(p.id)} floating={floating} playing={playing} ghost={ghost}
            drafting={view.drafting} wireframe={view.wireframe} section={view.section} theme={view.theme} clipPlanes={clipPlanes}
          />
        );
      })}

      {view.showCOM && total.mass > 0 && !playing && <CenterOfMassMarker position={centerMm} groundY={groundY} />}

      {!playing && <Gizmo />}
      {!playing && <SelectedDimensions />}
      {!playing && <WarpHandle />}
      {!playing && <SectionLines />}
      {!playing && <Place meshes={partMeshes} />}
      {!playing && <BrokenLines explodeMap={explodeMap} />}
      <LinesDrawn playing={playing} meshes={partMeshes} />
      <SpringsDrawn playing={playing} />
      {import.meta.env.DEV && <DevCamera />}
      {(view.connections || view.structure) && !playing && <JointMarkers explodeMap={explodeMap} />}

      {view.grid && (
        <>
          <Grid
            position={[0, groundY, 0]}
            infiniteGrid
            cellSize={cell}
            sectionSize={cell * 10}
            cellThickness={0.6}
            sectionThickness={1}
            cellColor={theme3d.gridCellHex}
            sectionColor={theme3d.gridSectionHex}
            fadeDistance={Math.max(R * 8, cell * 200)}
            fadeStrength={1.5}
          />
          <Line points={[[-R * 6, groundY + 0.01, 0], [R * 6, groundY + 0.01, 0]]} color={theme3d.axis[0]} lineWidth={1.5} transparent opacity={0.55} />
          <Line points={[[0, groundY + 0.01, -R * 6], [0, groundY + 0.01, R * 6]]} color={theme3d.axis[2]} lineWidth={1.5} transparent opacity={0.55} />
        </>
      )}
    </>
  );
}

/** Safety-factor colour bands (research: <1 fails, 1–1.5 marginal, 1.5–3 OK, >3 heavy). */
function sfColor(sf: number | undefined): string {
  if (sf == null) return theme3d.name === 'atelier' ? '#5a554e' : '#cfc6b6';
  if (sf < 1) return theme3d.danger;
  if (sf < 1.5) return theme3d.name === 'atelier' ? '#E3A94B' : '#84530A';
  if (sf < 3) return theme3d.name === 'atelier' ? '#7DBF7F' : '#336C33';
  return theme3d.instrument;
}

/** A marker at every joint; in the structure view, the load it can take. */
function JointMarkers({ explodeMap }: { explodeMap: Map<string, THREE.Vector3> }) {
  const project = useStore((s) => s.project);
  const structure = useStore((s) => s.view.structure);
  const kernel = useKernel();
  const select = useStore((s) => s.select);
  return (
    <>
      {(project.joints ?? []).map((j) => {
        if (!project.nodes[j.a] || !project.nodes[j.b]) return null;
        // the part that hangs from this joint is the one whose load edge uses it
        const child = kernel.tryGet(j.b, 'jFmag') !== undefined && (kernel.tryGet(j.b, 'hangsFrom') === project.nodes[j.a]?.name) ? j.b : j.a;
        const sf = kernel.tryGet(child, 'sf') as number | undefined;
        const g = kernel.tryGet(child, 'maxG') as number | undefined;
        const tone = sf == null ? '' : sf < 1 ? 'danger' : sf < 1.5 ? 'warn' : 'ok';
        const w = jointWorldPoint(project.nodes, j);
        const off = explodeMap.get(j.a);
        const pos: [number, number, number] = off ? [w[0] + off.x, w[1] + off.y, w[2] + off.z] : w;
        return (
          <Html key={j.id} position={pos} zIndexRange={[15, 0]}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <div className={`joint-marker ${j.kind} ${structure ? tone : ''}`} title={`${j.kind}: ${project.nodes[j.a]?.name} ↔ ${project.nodes[j.b]?.name}`} onClick={() => select([child])} />
              {structure && g != null && isFinite(g) && (
                <span className={`joint-chip ${tone}`}>{sf! < 1 ? `fails at ${fmtG(g)} g` : g > 1000 ? 'barely loaded' : `holds ${fmtG(g)} g`}</span>
              )}
            </div>
          </Html>
        );
      })}
    </>
  );
}
const fmtG = (g: number) => (g >= 10 ? g.toFixed(0) : g >= 1 ? g.toFixed(1) : g.toFixed(2));

function SelectedDimensions() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const on = useStore((s) => s.view.dimensions);
  const node = selection.length === 1 ? project.nodes[selection[0]] : undefined;
  const offset = useExplodeOffset(node?.type === 'part' ? node.id : null);
  // several parts, or a group: the overall size — the box around all of them, along the world axes
  const overall = useMemo(() => {
    if (!on || (node && node.type === 'part') || !selection.length) return null;
    const box = selectionBox(project, selection);
    if (box.isEmpty()) return null;
    const size = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
    const part = { id: '__overall', type: 'part', name: 'Overall', shape: { kind: 'box', width: size.x, height: size.y, depth: size.z, fillet: 0 } } as unknown as Part;
    return { part, matrix: new THREE.Matrix4().makeTranslation(c.x, c.y, c.z) };
  }, [on, node, selection, project]);
  if (overall) return <Dimensions part={overall.part} matrix={overall.matrix} title={`Overall · ${selection.length > 1 ? `${selection.length} selected` : node?.name ?? ''}`} />;
  if (!on || !node || node.type !== 'part') return null;
  return <Dimensions part={node} matrix={worldMatrix(project, node.id).premultiply(new THREE.Matrix4().makeTranslation(offset))} />;
}

/** The exact box (world axes, mm) around the selected parts and everything inside selected groups: every
 *  corner of every part's real geometry (after cuts), so a turned part counts by its true outline, not by
 *  its own box turned. */
function selectionBox(project: Project, ids: string[]): THREE.Box3 {
  const box = new THREE.Box3(), v = new THREE.Vector3();
  const parts = new Set<string>();
  const visit = (id: string) => { const n = project.nodes[id]; if (n?.type === 'part' && !n.cutFrom) parts.add(id); for (const c of project.children[id] ?? []) visit(c); };
  ids.forEach(visit);
  const one = new THREE.Box3();
  for (const id of parts) {
    const g = partGeometry(project, project.nodes[id] as Part), m = worldMatrix(project, id), e = m.elements;
    // the corners of the shape turned (the matrix without its shift), remembered per shape and turn: moving
    // something only shifts this box, so dragging 50 balls no longer walks every corner of every ball each step
    const turn = [e[0], e[1], e[2], e[4], e[5], e[6], e[8], e[9], e[10]].join(',');
    const byTurn = turnedBoxes.get(g) ?? turnedBoxes.set(g, new Map()).get(g)!;
    let local = byTurn.get(turn);
    if (!local) {
      const R = new THREE.Matrix4().copy(m).setPosition(0, 0, 0), pos = g.getAttribute('position');
      local = new THREE.Box3();
      for (let i = 0; i < pos.count; i++) local.expandByPoint(v.fromBufferAttribute(pos, i).applyMatrix4(R));
      if (byTurn.size > 256) byTurn.clear();
      byTurn.set(turn, local);
    }
    box.union(one.copy(local).translate(v.set(e[12], e[13], e[14])));
  }
  return box;
}
const turnedBoxes = new WeakMap<THREE.BufferGeometry, Map<string, THREE.Box3>>();

/** The engineering CG symbol: quartered sphere, screen-constant 14 px, with a plumb line to the ground. */
function CenterOfMassMarker({ position, groundY }: { position: Vec3; groundY: number }) {
  const ref = useRef<THREE.Group>(null);
  const { camera, size } = useThree();
  const octants = useMemo(() => {
    const out: { geo: THREE.SphereGeometry; dark: boolean }[] = [];
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++)
        out.push({ geo: new THREE.SphereGeometry(1, 16, 8, (i * Math.PI) / 2, Math.PI / 2, (j * Math.PI) / 2, Math.PI / 2), dark: (i + j) % 2 === 0 });
    return out;
  }, []);
  useFrame(() => {
    if (!ref.current) return;
    const cam = camera as THREE.PerspectiveCamera;
    const d = cam.position.distanceTo(ref.current.position);
    ref.current.scale.setScalar((7 * 2 * d * Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2)) / size.height);
  });
  const drop = Math.max(0, position[1] - groundY);
  const cross = Math.max(4, drop * 0.04);
  return (
    <>
      <group ref={ref} position={position} renderOrder={10}>
        {octants.map((o, k) => (
          <mesh key={k} geometry={o.geo} renderOrder={10}>
            <meshBasicMaterial color={o.dark ? theme3d.halo : theme3d.text1} depthTest={false} transparent opacity={0.96} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {drop > 0 && (
        <>
          <Line points={[position, [position[0], groundY, position[2]]]} color={theme3d.text2} lineWidth={1} dashed dashSize={drop / 40} gapSize={drop / 40} transparent opacity={0.6} />
          <Line points={[[position[0] - cross, groundY, position[2]], [position[0] + cross, groundY, position[2]]]} color={theme3d.text2} lineWidth={1} transparent opacity={0.7} />
          <Line points={[[position[0], groundY, position[2] - cross], [position[0], groundY, position[2] + cross]]} color={theme3d.text2} lineWidth={1} transparent opacity={0.7} />
        </>
      )}
    </>
  );
}

function matrixToMat3(m: THREE.Matrix4): Mat3 {
  const e = m.elements; // column-major
  return [e[0], e[4], e[8], e[1], e[5], e[9], e[2], e[6], e[10]];
}

/** Move / rotate the selection with the armillary gizmo — one part, a group, or several
 *  unrelated parts at once (pivot = their shared centre). Edits stay relative to each parent. */
function Gizmo() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const mode = useStore((s) => s.view.gizmo);
  const focus = useStore((s) => s.focus);
  const stopper = useRef<ContactStop | null>(null);
  const alone = useRef<Set<string> | null>(null);
  const setMovingAlone = (on: boolean) => useBroken.setState({ dragging: on });
  const start = useRef<{ pivot: THREE.Vector3; items: { id: string; pos: THREE.Vector3; quat: THREE.Quaternion }[] } | null>(null);

  // only the top-most selected nodes move (children ride along with their group)
  const ids = useMemo(() => selection.filter((id) => {
    let n = project.nodes[id];
    if (!n) return false;
    while (n.parentId) { if (selection.includes(n.parentId)) return false; n = project.nodes[n.parentId]; }
    return true;
  }), [selection, project]);
  const single = ids.length === 1 ? project.nodes[ids[0]] : null;
  const offset = useExplodeOffset(ids.length === 1 ? ids[0] : null);

  const worlds = useMemo(() => ids.map((id) => {
    const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
    worldMatrix(project, id).decompose(pos, quat, scl);
    return { id, pos, quat };
  }), [ids, project]);

  // centres of everything that isn't moving — smart-guide targets
  const snapTargets = useMemo(() => {
    const moving = new Set<string>();
    const visit = (id: string) => { moving.add(id); (project.children[id] ?? []).forEach(visit); };
    ids.forEach(visit);
    // parts rigidly joined to the selection move with it, so they aren't guides either
    rigidClusterOf(project, [...moving].filter((id) => project.nodes[id]?.type === 'part')).forEach((id) => moving.add(id));
    const cache = new Map<string, THREE.Box3>();
    return Object.values(project.nodes)
      .filter((n) => n.type === 'part' && !moving.has(n.id) && (!focus || inFocus(project, focus.ids, n.id)))
      .map((n) => ({ p: nodeBounds(project, n.id, cache).getCenter(new THREE.Vector3()), name: n.name }));
  }, [ids, project]);

  if (!ids.length || mode === 'none') return null;

  if (mode === 'size') {
    if (!single || single.type !== 'part') return null;
    return (
      <ResizeHandles
        part={single}
        matrix={worldMatrix(project, single.id).premultiply(new THREE.Matrix4().makeTranslation(offset))}
        onStart={() => useStore.getState().beginLive()}
        blockedBy={() => { if (!useStore.getState().view.contact) return null; const r = new ResizeStop(useStore.getState().project, single.id); return (shape, pos, wall) => r.blockedBy(shape, pos, wall); }}
        onChange={(shape, position, wall) => useStore.getState().live((p) => {
          const n = p.nodes[single.id];
          if (n.type !== 'part') return;
          // pushing a face moves the part's own zero point; its connections and holes stay where they are
          const shift = m3.mulVec(m3.transpose(rotationFromEulerDeg(n.rotation)), v3.sub(position, n.position));
          holdInPlace(p, n, shift);
          n.shape = shape; n.position = position;
          if (wall !== undefined) n.shell = { ...n.shell, wall };
        })}
      />
    );
  }

  // Parts rigidly joined (fused / glued / bolted / press-fit) to what is being moved ride along — they
  // are one solid thing. ⌥ held when the drag starts moves the selection on its own instead.
  const ridersOf = (p: typeof project) => rigidRiders(p, ids);

  // turned and moved about where the parts are: a part with sections taken away or sawn off (its zero point may now be
  // outside what is left) about the middle of what is left
  const middle = (w: (typeof worlds)[number]) => {
    const n = project.nodes[w.id];
    if (n?.type !== 'part' || !anyChanged(n.slices)) return w.pos;
    const g = partGeometry(project, n); if (!g.boundingBox) g.computeBoundingBox();
    return g.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(worldMatrix(project, n.id));
  };
  const pivot = worlds.reduce((a, w) => a.add(middle(w)), new THREE.Vector3()).multiplyScalar(1 / worlds.length);
  const shown = pivot.clone().add(offset);

  const applyAll = (next: { id: string; pos: THREE.Vector3; quat: THREE.Quaternion }[]) => {
    useStore.getState().live((p) => {
      for (const { id, pos, quat } of next) {
        const n = p.nodes[id];
        if (!n) continue;
        const parent = n.parentId ? worldTransform(p.nodes, n.parentId) : { R: m3.identity(), t: [0, 0, 0] as Vec3 };
        const Rt = m3.transpose(parent.R);
        n.position = m3.mulVec(Rt, v3.sub([pos.x, pos.y, pos.z], parent.t)).map((x) => Math.round(x * 100) / 100) as Vec3;
        const wR = matrixToMat3(new THREE.Matrix4().makeRotationFromQuaternion(quat));
        n.rotation = eulerFromMatrix(m3.mul(Rt, wR)).map((x) => Math.round(x * 100) / 100) as Vec3;
      }
    });
  };

  return (
    <ArmillaryGizmo
      position={shown}
      mode={mode}
      snapTargets={snapTargets}
      onStart={({ altKey }) => {
        const st = useStore.getState();
        st.beginLive();
        const { moving, riders } = ridersOf(st.project);
        // ⌥ when the drag starts: only the selection moves, what it is joined to stays. Its connections stretch along
        // as long as the parts still touch; where they don't when you let go, the connection is broken.
        const carried = altKey ? [] : riders;
        alone.current = altKey && riders.length ? moving : null;
        setMovingAlone(!!alone.current);
        const riderWorlds = carried.map((id) => {
          const pos = new THREE.Vector3(), quat = new THREE.Quaternion(), scl = new THREE.Vector3();
          worldMatrix(useStore.getState().project, id).decompose(pos, quat, scl);
          return { id, pos, quat };
        });
        stopper.current = mode === 'translate' && st.view.contact ? new ContactStop(useStore.getState().project, [...ids, ...carried]) : null;
        start.current = { pivot: pivot.clone(), items: [...worlds, ...riderWorlds].map((w) => ({ id: w.id, pos: w.pos.clone(), quat: w.quat.clone() })) };
      }}
      limit={(delta, through) => {
        const s = stopper.current;
        if (!s) return { delta, hit: null };
        if (through) { s.jump(delta); return { delta, hit: null }; }
        const r = s.limit(delta);
        return { delta: r.delta, hit: r.hit ? useStore.getState().project.nodes[r.hit]?.name ?? null : null };
      }}
      onDrag={(d) => {
        const s0 = start.current;
        if (!s0) return;
        if (d.kind === 'translate') {
          applyAll(s0.items.map((it) => ({ id: it.id, pos: it.pos.clone().add(d.delta), quat: it.quat })));
        } else {
          const q = new THREE.Quaternion().setFromAxisAngle(d.axis, d.angle);
          applyAll(s0.items.map((it) => ({
            id: it.id,
            pos: it.pos.clone().sub(s0.pivot).applyQuaternion(q).add(s0.pivot),
            quat: q.clone().multiply(it.quat),
          })));
        }
      }}
      onEnd={() => { const moved = start.current?.items.map((it) => it.id) ?? []; start.current = null; stopper.current = null; useStore.getState().settleCuts(moved); if (alone.current) settleAlone(alone.current); alone.current = null; setMovingAlone(false); }}
    />
  );
}

export function Viewport() {
  const select = useStore((s) => s.select);
  return (
    <Canvas
      className="viewport"
      camera={{ position: [900, 650, 1300], fov: 40, near: 1, far: 200000 }}
      gl={{ antialias: true, toneMapping: THREE.NeutralToneMapping }}
      dpr={[1, 2]}
      frameloop="demand"
      onPointerMissed={(e) => { if (e.type === 'click' && performance.now() - warpDragEnd.at > 400) select([]); }}
    >
      <DrawOnChange />
      <Backdrop />
      <DevExpose />
      <HandController />
      <Selection>
        <Scene />
        <EffectComposer autoClear={false} multisampling={4}>
          <Outline visibleEdgeColor={new THREE.Color(theme3d.selection).getHex()} hiddenEdgeColor={new THREE.Color(theme3d.selection).multiplyScalar(0.45).getHex()} edgeStrength={3} blur={false} xRay />
        </EffectComposer>
      </Selection>
      <OrbitControls makeDefault enableDamping dampingFactor={0.2} zoomToCursor zoomSpeed={1.8} rotateSpeed={1.15} panSpeed={1.3} minDistance={0.5} maxDistance={150000} />
      <Fly />
      <CloseUp />
      <CameraRig />
      <SimDriver />
      <GizmoHelper alignment="bottom-right" margin={[80, 80]} renderPriority={2}>
        <OrientationArmillary />
      </GizmoHelper>
    </Canvas>
  );
}


/**
 * A cut (hole, groove) drawn as what it is: empty space. A faint sanguine volume with ink edges, so it can
 * be seen, selected and moved; the parts it cuts show the real hole. Hidden while playing.
 */
const CutGhost = memo(function CutGhost({ part, matrix, selected, clipPlanes }: { part: Part; matrix: THREE.Matrix4; selected: boolean; clipPlanes: THREE.Plane[] }) {
  const geometry = getGeometry(part.shape, part.shell);
  return (
    <Select enabled={selected}>
      <mesh
        geometry={geometry}
        matrix={matrix}
        matrixAutoUpdate={false}
        renderOrder={3}
        onClick={(e) => {
          e.stopPropagation();
          const st = useStore.getState();
          if (e.metaKey || e.shiftKey) st.toggleSelect(part.id); else st.select([part.id]);
        }}
      >
        <meshBasicMaterial color={theme3d.danger} transparent opacity={selected ? 0.16 : 0.07} depthWrite={false} clippingPlanes={clipPlanes} side={THREE.DoubleSide} />
        <lineSegments geometry={edgesOf(geometry)} renderOrder={4}>
          <lineBasicMaterial color={selected ? theme3d.selection : theme3d.danger} transparent opacity={selected ? 0.9 : 0.55} depthTest={false} clippingPlanes={clipPlanes} />
        </lineSegments>
      </mesh>
    </Select>
  );
});
