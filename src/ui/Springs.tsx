// Coil springs in the app: place one (click its seat on one part, then on the other), size it or pick a real catalogue
// spring, read its push while playing. Physics in sim/runtime.ts (springs); rate and limits in components/specs.ts coil().

import * as THREE from 'three';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { SPRINGS, SPRING_WIRE, coil } from '../components/specs';
import { newId, worldToLocal, type LineEnd, type Spring } from '../core/model';
import type { Vec3 } from '../core/math';
import { worldMatrix } from '../viewport/interference';
import { usePlay } from '../sim/controller';
import { NumberField, Section } from './fields';

export const useSpringDraft = create<{ catalogue: string | null; first: LineEnd | null }>(() => ({ catalogue: null, first: null }));
const g3 = (v: number) => +v.toPrecision(3);
const mm = (m: number) => m * 1000;

export function startSpring(catalogue: string) {
  useSpringDraft.setState({ catalogue, first: null });
  useStore.getState().setNotice(`${SPRINGS[catalogue].name}: click where its one end sits. Esc stops.`);
}
export const stopSpring = () => useSpringDraft.setState({ catalogue: null, first: null });

/** A click while placing a spring (world point, mm): first its one seat, then the other. */
export function springClick(partId: string, world: THREE.Vector3): boolean {
  const { catalogue, first } = useSpringDraft.getState();
  if (!catalogue) return false;
  const st = useStore.getState(), p = st.project;
  const end: LineEnd = { part: partId, point: worldToLocal(p.nodes, partId, [world.x, world.y, world.z]) as Vec3 };
  if (!first) { useSpringDraft.setState({ first: end }); st.setNotice(`One end sits on ${p.nodes[partId]?.name}. Click where its other end sits, on another part.`); return true; }
  if (first.part === partId) { st.setNotice('Its other end must sit on another part.'); return true; }
  const c = SPRINGS[catalogue];
  const sp: Spring = { id: newId(), name: c.name, catalogue, wire: c.wire, d: mm(c.d), OD: mm(c.OD), total: c.total, free: mm(c.free), ends: c.ends, a: first, b: end };
  st.commit((q) => { (q.springs ??= []).push(sp); });
  stopSpring();
  const L = seatGap(p, sp);
  st.setNotice(`${c.name} placed: ${g3(L)} mm between its seats, free length ${g3(sp.free)} mm — ${L < sp.free - 0.01 ? `squashed ${g3(sp.free - L)} mm, so it pushes from the start` : 'it doesn’t push until something squashes it'}.`);
  return true;
}

export const seatPoints = (p: import('../core/model').Project, sp: Spring) => [sp.a, sp.b].map((e) => new THREE.Vector3(...e.point).applyMatrix4(worldMatrix(p, e.part)));
export const seatGap = (p: import('../core/model').Project, sp: Spring) => { const [a, b] = seatPoints(p, sp); return a.distanceTo(b); };

/** Inspector: the springs seated on this part. */
export function SpringsSection({ partId }: { partId: string }) {
  const project = useStore((s) => s.project);
  const playing = usePlay((s) => s.status !== 'stopped');
  const readings = usePlay((s) => s.springs);
  const mine = (project.springs ?? []).filter((x) => x.a.part === partId || x.b.part === partId);
  if (!mine.length) return null;
  const st = useStore.getState();
  // changing a size makes it a spring of your own (no longer the catalogue one)
  const set = (id: string, patch: Partial<Spring>) => st.commit((q) => { q.springs = (q.springs ?? []).map((x) => (x.id === id ? { ...x, ...patch, ...(patch.catalogue === undefined ? { catalogue: undefined } : {}) } : x)); });
  return (
    <Section id="springs" title={`Springs (${mine.length})`}>
      {mine.map((sp) => {
        const c = coil({ wire: sp.wire, d: sp.d / 1000, OD: sp.OD / 1000, total: sp.total, free: sp.free / 1000, ends: sp.ends }), gap = seatGap(project, sp), r = readings.find((x) => x.id === sp.id);
        const cat = sp.catalogue ? SPRINGS[sp.catalogue] : null;
        return (
          <div key={sp.id} className="line-entry">
            <label className="field" title="A real spring from a maker's catalogue, or your own">
              <span className="field-label">Spring</span>
              <select value={sp.catalogue ?? ''} onChange={(e) => { const k = e.target.value, s = SPRINGS[k]; if (s) set(sp.id, { catalogue: k, name: s.name, wire: s.wire, d: mm(s.d), OD: mm(s.OD), total: s.total, free: mm(s.free), ends: s.ends }); }}>
                {!sp.catalogue && <option value="">Your own</option>}
                {Object.entries(SPRINGS).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
              </select>
            </label>
            <label className="field"><span className="field-label">Wire</span>
              <select value={sp.wire} onChange={(e) => set(sp.id, { wire: e.target.value })}>{Object.entries(SPRING_WIRE).map(([k, w]) => <option key={k} value={k}>{w.name}</option>)}</select>
            </label>
            <NumberField label="Wire Ø" unit="mm" min={0.1} step={0.05} value={g3(sp.d)} onChange={(v) => set(sp.id, { d: Math.max(0.1, v) })} title="Thicker wire: much stiffer (rate grows with the wire Ø to the 4th power)" />
            <NumberField label="Outside Ø" unit="mm" min={1} step={0.5} value={g3(sp.OD)} onChange={(v) => set(sp.id, { OD: Math.max(sp.d * 2.5, v) })} title="Wider coils: much softer (rate falls with the coil Ø cubed)" />
            <NumberField label="Coils" unit="" min={2.5} step={0.5} value={sp.total} onChange={(v) => set(sp.id, { total: Math.max(2.5, v) })} title="All of them, counting the two closed end coils that don't spring. More coils: softer." />
            <NumberField label="Free length" unit="mm" min={1} step={0.5} value={g3(sp.free)} onChange={(v) => set(sp.id, { free: Math.max(c.solid * 1000 + 0.1, v) })} title="Its length with nothing pressing on it" />
            <div className="stat" title={`k = G d⁴ / (8 D³ n): G ${SPRING_WIRE[sp.wire].G / 1e9} GPa, D ${g3(mm(c.D))} mm mean coil Ø, n ${c.n} springing coils`}><span>Rate</span><strong>{g3(c.k / 1000)} N/mm{cat ? ` (catalogue ${g3(cat.rate / 1000)})` : ''}</strong></div>
            <div className="stat" title="All coils touching: it can't squash further"><span>Solid at</span><strong>{g3(mm(c.solid))} mm · {g3(c.k * (sp.free / 1000 - c.solid))} N</strong></div>
            <div className="stat" title="Pushed harder than this, the wire is strained past what it springs back from (45 % of its strength): it comes back shorter for good"><span>Takes a set above</span><strong>{g3(c.setForce)} N</strong></div>
            <div className="stat"><span>Seats now</span><strong>{g3(gap)} mm apart · {gap < sp.free - 0.01 ? `squashed ${g3(sp.free - gap)} mm, pushing ${g3(c.k * (sp.free - gap) / 1000)} N` : gap <= sp.free + 0.01 ? 'at its free length: not pushing yet' : 'longer than the spring: it touches one seat only'}</strong></div>
            {playing && r && <div className="stat"><span>Push now</span><strong>{g3(r.force)} N · {g3(r.length)} mm{r.solid ? ' · solid' : ''}{r.overloaded ? ' · past its set limit' : ''}</strong></div>}
            <p className="hint small">Its own weight ({g3(c.mass * 1000)} g) isn’t added to the parts yet. Sits between its seats: it can lean if they move sideways, but nothing holds it in a pocket yet.{cat && <> Numbers from: {cat.source.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noreferrer">{x.label}</a>)}</>}</p>
            {!playing && <button className="text-button" onClick={() => st.commit((q) => { q.springs = (q.springs ?? []).filter((x) => x.id !== sp.id); })}>Remove spring</button>}
          </div>
        );
      })}
    </Section>
  );
}
