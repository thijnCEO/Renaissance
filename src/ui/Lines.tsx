// Lines in the app: draw one (a point on a part, round parts it goes over, a point on another part), set its length, read
// its pull while playing. The physics is in sim/lines.ts; the real lines' data in components/specs.ts LINES.

import * as THREE from 'three';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { LINES } from '../components/specs';
import { newId, worldToLocal, type Line, type LineWrap, type Project } from '../core/model';
import type { Vec3 } from '../core/math';
import { worldMatrix } from '../viewport/interference';
import { usePlay } from '../sim/controller';
import { pathPoints, pathLength } from '../sim/linePath';
export { pathPoints, pathLength };
import { NumberField, Section } from './fields';

/** The line being drawn: its kind and the clicks so far. */
export const useLineDraft = create<{ spec: string | null; line: Line | null }>(() => ({ spec: null, line: null }));

const g3 = (v: number) => +v.toPrecision(3);

/** Start drawing a line of this kind: the next click on a part ties its first end. */
export function startLine(spec: string) {
  useLineDraft.setState({ spec, line: null });
  useStore.getState().setNotice(`${LINES[spec].name}: click where it is tied on the first part. Esc stops.`);
}
export const stopLine = () => useLineDraft.setState({ spec: null, line: null });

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
    st.setNotice(`Tied to ${name}. ⌥-click round parts it goes over (a pulley, a pin), on the side it runs; then click where it is tied at the other end.`);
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
  const playing = usePlay((s) => s.status !== 'stopped');
  const readings = usePlay((s) => s.lines);
  const mine = (project.lines ?? []).filter((l) => l.a.part === partId || l.b.part === partId || l.over?.some((w) => w.part === partId));
  if (!mine.length) return null;
  const st = useStore.getState();
  const set = (id: string, patch: Partial<Line>) => st.commit((q) => { q.lines = (q.lines ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)); });
  return (
    <Section id="lines" title={`Lines (${mine.length})`}>
      {mine.map((l) => {
        const s = LINES[l.spec], path = pathLength(project, l), r = readings.find((x) => x.id === l.id), name = (id: string) => project.nodes[id]?.name ?? '?';
        return (
          <div key={l.id} className="line-entry">
            <p className="hint small"><strong>{s?.name ?? l.spec}</strong>: {name(l.a.part)}{(l.over ?? []).map((w) => ` → over ${name(w.part)}`).join('')} → {l.drum ? `wound on ${name(l.b.part)}` : name(l.b.part)}</p>
            <label className="field" title="Which real line">
              <span className="field-label">Line</span>
              <select value={l.spec} onChange={(e) => set(l.id, { spec: e.target.value })}>{Object.entries(LINES).map(([k, v]) => <option key={k} value={k}>{v.name}</option>)}</select>
            </label>
            <NumberField label="Length" unit="mm" min={1} step={1} value={g3(l.length)} onChange={(v) => set(l.id, { length: Math.max(1, v) })}
              title={`Its length when nothing pulls it. The path is ${g3(path)} mm: longer hangs slack, shorter starts it stretched (and pulling).`} />
            <div className="stat"><span>Path now</span><strong>{g3(path)} mm · {l.length > path + 0.05 ? `${g3(l.length - path)} mm slack` : l.length < path - 0.05 ? `stretched ${g3(path - l.length)} mm` : 'just tight'}</strong></div>
            {s && <div className="stat" title="It snaps above this. A knot roughly halves it (not modelled yet)."><span>Breaks at</span><strong>{g3(s.breaking)} N (≈ {g3(s.breaking / 9.81)} kg hanging still)</strong></div>}
            {s && <div className="stat" title="How much a pull of 10 N stretches this length: 10 N × length ÷ EA"><span>Stretch per 10 N</span><strong>{g3((10 * l.length) / s.EA)} mm</strong></div>}
            {playing && r && (
              <div className="stat" title={r.sections.length > 1 ? `Pull in each stretch between round parts: ${r.sections.map((t) => g3(t)).join(' · ')} N` : undefined}>
                <span>Pull now</span><strong>{r.broken ? `snapped at ${g3(r.brokeAt)} N` : r.slack ? 'slack' : `${g3(r.tension)} N · stretched ${g3(r.stretch)} mm`}{l.drum ? ` · ${r.wound >= 0 ? 'wound in' : 'paid out'} ${g3(Math.abs(r.wound))} mm` : ''}</strong>
              </div>
            )}
            {s && <p className="hint small">{s.note} Numbers from: {s.source.map((x, i) => <span key={x.url}>{i ? ', ' : ''}<a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></span>)}</p>}
            {!playing && <button className="text-button" onClick={() => st.commit((q) => { q.lines = (q.lines ?? []).filter((x) => x.id !== l.id); })}>Remove line</button>}
          </div>
        );
      })}
    </Section>
  );
}
