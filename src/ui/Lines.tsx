// Lines in the app: draw one (a point on a part, round parts it goes over, a point on another part), set its length, read
// its pull while playing. The physics is in sim/lines.ts; the real lines' data in components/specs.ts LINES.
//
// A line is a thing of its own (owner #136): click the floor instead of a part and it lands there loose; tie the first end
// to a part and click the floor, and the other end lies loose there. A loose end is dragged like a real line's end (it
// keeps its length, viewport/LinesDrawn.tsx), dropped on a part it is tied there; a tied end can be untied. A line with a
// loose end has its own weight in Play (sim/chain.ts).

import * as THREE from 'three';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { LINES } from '../components/specs';
import { newId, worldToLocal, type Line, type LineWrap, type Project } from '../core/model';
import type { Vec3 } from '../core/math';
import { worldMatrix } from '../viewport/interference';
import { usePlay } from '../sim/controller';
import { pathPoints, pathLength } from '../sim/linePath';
import { hang } from '../sim/lines';
import { dragEnd, pathLen, piecesFor, resample, straight, withLength } from '../core/looseLine';
export { pathPoints, pathLength };
import { NumberField, Section } from './fields';

/** The line being drawn: its kind and the clicks so far. */
export const useLineDraft = create<{ spec: string | null; line: Line | null }>(() => ({ spec: null, line: null }));

const g3 = (v: number) => +v.toPrecision(3);

/** Start drawing a line of this kind: the next click on a part ties its first end. */
export function startLine(spec: string) {
  useLineDraft.setState({ spec, line: null });
  useStore.getState().setNotice(`${LINES[spec].name}: click the floor to lay it down loose, or click where it is tied on the first part. Esc stops.`);
}
export const stopLine = () => useLineDraft.setState({ spec: null, line: null });

/** The line picked by clicking it (it has no part of its own to select); cleared when a part is selected. */
export const useLinePick = create<{ id: string | null }>(() => ({ id: null }));
useStore.subscribe((s, prev) => { if (s.selection !== prev.selection && useLinePick.getState().id) useLinePick.setState({ id: null }); });
export function pickLine(id: string | null) { if (id) useStore.getState().select([]); useLinePick.setState({ id }); }

/** A loose line is first laid this long, mm. */
export const LOOSE_LENGTH = 500;
export const isLoose = (l: Line) => !!(l.a.free || l.b.free);
export const lift = (spec: string) => Math.max(1, (LINES[spec]?.diameter ?? 0.002) * 500);   // its own radius above the floor, mm

/** Where the line lies now, from end a to end b (world mm): a line with a loose end as laid out; a tied one as drawn
 *  (straight and round pieces, spare length hanging in its longest span). */
export function drawnPath(p: Project, l: Line): Vec3[] {
  if (isLoose(l)) {
    const at = (e: Line['a']) => new THREE.Vector3(...e.point).applyMatrix4(worldMatrix(p, e.part)).toArray() as Vec3;
    const mid = l.lay?.length ? l.lay : [...(l.a.free ? [l.a.point] : []), ...(l.b.free ? [l.b.point] : [])];
    return [...(l.a.free ? [] : [at(l.a)]), ...mid, ...(l.b.free ? [] : [at(l.b)])];
  }
  const q = pathPoints(p, l);
  let len = 0; for (let i = 1; i < q.length; i++) len += q[i].distanceTo(q[i - 1]);
  const slack = l.length - len;
  if (slack <= 0.05) return q.map((v) => v.toArray() as Vec3);
  let k = 1; for (let i = 2; i < q.length; i++) if (q[i].distanceTo(q[i - 1]) > q[k].distanceTo(q[k - 1])) k = i;
  const chain = hang(q[k - 1], q[k], q[k].distanceTo(q[k - 1]) + slack, 24);
  return [...q.slice(0, k - 1), ...chain, ...q.slice(k + 1)].map((v) => v.toArray() as Vec3);
}
/** The line laid along `path` (world mm, a to b): its loose ends where the path begins / ends, as long as the path. */
export function laidAlong(l: Line, path: Vec3[]): Line {
  const a = l.a.free ? { ...l.a, point: path[0] } : l.a, b = l.b.free ? { ...l.b, point: path[path.length - 1] } : l.b;
  const lay = path.slice(l.a.free ? 0 : 1, l.b.free ? path.length : path.length - 1);
  return { ...l, a, b, lay, length: Math.round(pathLen(path) * 10) / 10 };
}
const loose = (point: Vec3) => ({ part: '', point, free: true as const });

/** Put a new line down loose, lying straight on the floor from `at` along `dir` (world, unit, flat). */
export function placeLoose(spec: string, at: Vec3, dir: Vec3) {
  const path = straight([at[0], lift(spec), at[2]], dir, LOOSE_LENGTH), id = newId();
  const l = laidAlong({ id, spec, a: loose(path[0]), b: loose(path[path.length - 1]), length: 0 }, path);
  useStore.getState().commit((q) => { (q.lines ??= []).push(l); });
  stopLine();
  pickLine(id);
  useStore.getState().setNotice(`${LINES[spec].name} laid down loose, ${LOOSE_LENGTH} mm. Drag an end onto a part to tie it there; set its length in the panel. In Play it falls, drapes and hangs by its own weight.`);
}
/** While drawing: a click on the floor (nothing else there). Before the first end: the line lands loose there. After it:
 *  the other end lies loose there. */
export function lineFloor(world: Vec3, right: Vec3): boolean {
  const { spec, line } = useLineDraft.getState();
  if (!spec) return false;
  const st = useStore.getState();
  if (!line) { placeLoose(spec, world, right); return true; }
  const from = pathPoints(st.project, line).slice(0, -1).map((v) => v.toArray() as Vec3), end: Vec3 = [world[0], lift(spec), world[2]];
  const path = resample([...from, end], piecesFor(pathLen([...from, end])));
  // round parts it was to go over: a line with a loose end lies round them as laid, and rests on them in Play by touch
  const l = laidAlong({ ...line, over: undefined, b: loose(end) }, path);
  st.commit((q) => { (q.lines ??= []).push(l); });
  stopLine();
  pickLine(l.id);
  st.setNotice(`${LINES[spec].name} tied at one end, ${g3(l.length)} mm, its other end loose on the floor. In Play it hangs and drapes by its own weight; drag the loose end onto a part to tie it.`);
  return true;
}
/** The line with end `end` let go where it lies (it keeps lying as it was drawn). */
export function loosened(p: Project, l: Line, end: 0 | 1): Line {
  const path = drawnPath(p, l), here = path[end === 0 ? 0 : path.length - 1];
  return laidAlong({ ...l, [end === 0 ? 'a' : 'b']: loose(here), over: undefined, drum: end === 1 ? undefined : l.drum }, resample(path, piecesFor(pathLen(path))));
}
/** Untie end `end` of a line: it stays where it lies, now loose. */
export function untie(id: string, end: 0 | 1) {
  const st = useStore.getState(), l = (st.project.lines ?? []).find((x) => x.id === id);
  if (!l) return;
  const out = loosened(st.project, l, end);
  st.commit((q) => { q.lines = (q.lines ?? []).map((x) => (x.id === id ? out : x)); });
  st.setNotice(`Untied: that end is loose where it was. ${l.over?.length ? 'It still lies round what it went over, and rests on it by touch in Play. ' : ''}Drag it onto a part to tie it again.`);
}
/** A line's end moved to `to` (world mm) while dragging, from how it lay when the drag began: it keeps its length; the
 *  other end stays if it is tied. Dropped on a part (`on`), the end is tied there. */
export function endMoved(p: Project, start: Line, end: 0 | 1, to: Vec3, on: string | null): Line {
  const other = end === 0 ? start.b : start.a, path = dragEnd(drawnPath(p, start), end, to, !other.free);
  let l = laidAlong(start, path);
  if (on) {
    const here = path[end === 0 ? 0 : path.length - 1], tie = { part: on, point: worldToLocal(p.nodes, on, here) as Vec3 };
    l = end === 0 ? { ...l, a: tie, lay: l.lay?.slice(1) } : { ...l, b: tie, lay: l.lay?.slice(0, -1) };
    if (!isLoose(l)) l = { ...l, lay: undefined };
  }
  return l;
}

const isRound = (p: Project, id: string) => { const n = p.nodes[id]; return n?.type === 'part' && (n.shape.kind === 'cylinder' || n.shape.kind === 'turned' || n.shape.kind === 'cone'); };

/** A click on a part while drawing (world point, mm). First click: end a. ⌥-click on a round part: the line goes over it,
 *  on the side clicked. Any other click: end b, and the line is made, just tight. */
export function lineClick(partId: string, world: THREE.Vector3, over: boolean, shiftKey = false): boolean {
  const { spec, line } = useLineDraft.getState();
  if (!spec) return false;
  const st = useStore.getState(), p = st.project, name = p.nodes[partId]?.name ?? 'part';
  const end = { part: partId, point: worldToLocal(p.nodes, partId, [world.x, world.y, world.z]) as Vec3 };
  if (!line) {
    useLineDraft.setState({ line: { id: newId(), spec, a: end, b: end, over: [], length: 0 } });
    st.setNotice(`Tied to ${name}. ⌥-click round parts it goes over (a pulley, a pin), on the side it runs; then click where it is tied at the other end, or the floor to leave that end loose there.`);
    return true;
  }
  if (over && !isRound(p, partId)) { st.setNotice(`${name} isn’t round: a line goes over round parts (a pulley, a pin, a post). Click without ⌥ to tie it there.`); return true; }
  if (over) {
    // over a round part: its axis is the part's own Y; the line lies at the clicked distance from it plus half its thickness
    const m = worldMatrix(p, partId), local = world.clone().applyMatrix4(m.clone().invert());
    const r = Math.hypot(local.x, local.z) + (LINES[spec].diameter * 1000) / 2;
    const C = new THREE.Vector3(0, local.y, 0).applyMatrix4(m), n = new THREE.Vector3(0, 1, 0).transformDirection(m);
    const prev = pathPoints(p, line).at(-1)!;
    // it goes round the way that passes the clicked side: anticlockwise if, seen down the axis, the click is to the left
    const side: 1 | -1 = n.clone().cross(world.clone().sub(C)).dot(C.clone().sub(prev)) >= 0 ? 1 : -1;
    const wrap: LineWrap = { part: partId, point: [0, local.y, 0], axis: [0, 1, 0], radius: r, side };
    useLineDraft.setState({ line: { ...line, over: [...(line.over ?? []), wrap] } });
    st.setNotice(`Goes over ${name}. ⌥-click more round parts, click where it is tied at the other end, or ⇧-click a round part to wind its end on it (a winch drum).`);
    return true;
  }
  // ⇧-click on a round part: the end is wound on it (a winch drum, a servo's pulley); turning it winds the line in or out
  if (shiftKey && isRound(p, partId)) {
    const m = worldMatrix(p, partId), local = world.clone().applyMatrix4(m.clone().invert());
    const r = Math.hypot(local.x, local.z) + (LINES[spec].diameter * 1000) / 2;
    const C = new THREE.Vector3(0, local.y, 0).applyMatrix4(m), n = new THREE.Vector3(0, 1, 0).transformDirection(m);
    const prev = pathPoints(p, line).at(-1)!;
    const side: 1 | -1 = n.clone().cross(world.clone().sub(C)).dot(C.clone().sub(prev)) >= 0 ? 1 : -1;
    const wound: Line = { ...line, b: { part: partId, point: [0, local.y, 0] }, drum: { part: partId, point: [0, local.y, 0], axis: [0, 1, 0], radius: r, side } };
    wound.length = Math.round(pathLength(p, wound) * 10) / 10;
    st.commit((q) => { (q.lines ??= []).push(wound); });
    stopLine();
    st.setNotice(`${LINES[spec].name} wound on ${name}, ${g3(wound.length)} mm off the drum. Turn ${name} (a motor, a servo) the way the line goes round it to wind it in.`);
    return true;
  }
  const done: Line = { ...line, b: end };
  done.length = Math.round(pathLength(p, done) * 10) / 10;
  st.commit((q) => { (q.lines ??= []).push(done); });
  stopLine();
  st.setNotice(`${LINES[spec].name} made, ${g3(done.length)} mm, just tight. Set its length in the inspector of either part it is tied to: longer hangs slack, shorter starts it pulled.`);
  return true;
}

/** Inspector: the lines tied to (or going over) this part. */
export function LinesSection({ partId }: { partId: string }) {
  const project = useStore((s) => s.project);
  const mine = (project.lines ?? []).filter((l) => l.a.part === partId || l.b.part === partId || l.over?.some((w) => w.part === partId));
  if (!mine.length) return null;
  return <Section id="lines" title={`Lines (${mine.length})`}>{mine.map((l) => <LineEntry key={l.id} l={l} />)}</Section>;
}

/** Inspector for a line picked by clicking it. */
export function LineInspector({ id }: { id: string }) {
  const l = useStore((s) => (s.project.lines ?? []).find((x) => x.id === id));
  if (!l) return null;
  return (
    <div className="inspector">
      <Section title={LINES[l.spec]?.name ?? 'Line'}><LineEntry l={l} /></Section>
    </div>
  );
}

function LineEntry({ l }: { l: Line }) {
  const project = useStore((s) => s.project);
  const playing = usePlay((s) => s.status !== 'stopped');
  const readings = usePlay((s) => s.lines);
  const st = useStore.getState();
  const set = (id: string, patch: Partial<Line>) => st.commit((q) => { q.lines = (q.lines ?? []).map((x) => (x.id === id ? { ...x, ...patch } : x)); });
  const s = LINES[l.spec], free = isLoose(l), path = free ? l.length : pathLength(project, l), r = readings.find((x) => x.id === l.id), name = (id: string) => project.nodes[id]?.name ?? '?';
  const endText = (e: Line['a']) => (e.free ? 'loose' : name(e.part));
  const setLength = (v: number) => {
    const len = Math.max(1, v);
    if (!free) { set(l.id, { length: len }); return; }
    // a line with a loose end: the loose end moves on (or back) along it
    const path = withLength(drawnPath(project, l), len, l.b.free ? 1 : 0);
    st.commit((q) => { q.lines = (q.lines ?? []).map((x) => (x.id === l.id ? laidAlong(x, path) : x)); });
  };
  return (
    <div className="line-entry">
      <p className="hint small"><strong>{s?.name ?? l.spec}</strong>: {endText(l.a)}{(l.over ?? []).map((w) => ` → over ${name(w.part)}`).join('')} → {l.drum ? `wound on ${name(l.b.part)}` : endText(l.b)}</p>
      <label className="field" title="Which real line">
        <span className="field-label">Line</span>
        <select value={l.spec} onChange={(e) => set(l.id, { spec: e.target.value })}>{Object.entries(LINES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select>
      </label>
      <NumberField label="Length" unit="mm" min={1} step={1} value={g3(l.length)} onChange={setLength}
        title={free ? 'How long it is. Its loose end moves on (or back) along it.' : `Its length when nothing pulls it. The path is ${g3(path)} mm: longer hangs slack, shorter starts it stretched (and pulling).`} />
      {!free && <div className="stat"><span>Path now</span><strong>{g3(path)} mm · {l.length > path + 0.05 ? `${g3(l.length - path)} mm slack` : l.length < path - 0.05 ? `stretched ${g3(path - l.length)} mm` : 'just tight'}</strong></div>}
      {s && <div className="stat" title="It snaps above this. A knot roughly halves it (not modelled yet)."><span>Breaks at</span><strong>{g3(s.breaking)} N (≈ {g3(s.breaking / 9.81)} kg hanging still)</strong></div>}
      {s && <div className="stat" title="How much a pull of 10 N stretches this length: 10 N × length ÷ EA"><span>Stretch per 10 N</span><strong>{g3((10 * l.length) / s.EA)} mm</strong></div>}
      {s && free && <div className="stat" title="Its own weight: its length × its weight per metre. With a loose end it falls, drapes and hangs by it in Play."><span>Weighs</span><strong>{g3(s.kgPerM * l.length)} g</strong></div>}
      {playing && r && (
        <div className="stat" title={r.sections.length > 1 ? `Pull in each stretch between round parts: ${r.sections.map((t) => g3(t)).join(' · ')} N` : undefined}>
          <span>Pull now</span><strong>{r.broken ? `snapped at ${g3(r.brokeAt)} N` : r.slack ? 'slack' : `${g3(r.tension)} N · stretched ${g3(r.stretch)} mm`}{l.drum ? ` · ${r.wound >= 0 ? 'wound in' : 'paid out'} ${g3(Math.abs(r.wound))} mm` : ''}</strong>
        </div>
      )}
      {!playing && (
        <div className="chip-row">
          {([0, 1] as const).map((e) => { const end = e === 0 ? l.a : l.b; return end.free
            ? <span key={e} className="hint small">End {e === 0 ? 'A' : 'B'} loose: drag it onto a part to tie it.</span>
            : <button key={e} className="text-button" title="It stays where it lies, now loose: in Play it falls and hangs by its own weight" onClick={() => untie(l.id, e)}>Untie from {name(end.part)}{l.a.part === l.b.part ? ` (end ${e === 0 ? 'A' : 'B'})` : ''}</button>; })}
        </div>
      )}
      {s && <p className="hint small">{s.note} Numbers from: {s.source.map((x, i) => <span key={x.url}>{i ? ', ' : ''}<a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></span>)}</p>}
      {!playing && <button className="text-button" onClick={() => { st.commit((q) => { q.lines = (q.lines ?? []).filter((x) => x.id !== l.id); }); if (useLinePick.getState().id === l.id) pickLine(null); }}>Remove line</button>}
    </div>
  );
}
