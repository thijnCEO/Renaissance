// Coil springs in the app: place one (click its seat on one part, then on the other), size it or pick a real catalogue
// spring, read its push while playing. Physics in sim/runtime.ts (springs); rate and limits in components/specs.ts coil().

import * as THREE from 'three';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { SPRINGS, SPRING_WIRE, TORSION_SPRINGS, coil, torsionCoil } from '../components/specs';
import { newId, worldToLocal, type LineEnd, type Spring, type TorsionSpring } from '../core/model';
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

// ─── Torsion springs: click the pin its coil sits on, then the part each leg presses on ───────────────────────────────
export const useTorsionDraft = create<{ catalogue: string | null; pin: { part: string; at: THREE.Vector3; axis: THREE.Vector3 } | null; legA: string | null }>(() => ({ catalogue: null, pin: null, legA: null }));
export function startTorsion(catalogue: string) {
  useTorsionDraft.setState({ catalogue, pin: null, legA: null });
  useStore.getState().setNotice(`${TORSION_SPRINGS[catalogue].name}: click the round part (pin) its coil sits on. Esc stops.`);
}
export const stopTorsion = () => useTorsionDraft.setState({ catalogue: null, pin: null, legA: null });
export function torsionClick(partId: string, world: THREE.Vector3): boolean {
  const { catalogue, pin, legA } = useTorsionDraft.getState();
  if (!catalogue) return false;
  const st = useStore.getState(), p = st.project, n = p.nodes[partId], name = n?.name ?? 'part';
  if (!pin) {
    if (n?.type !== 'part' || !['cylinder', 'cone', 'turned'].includes(n.shape.kind)) { st.setNotice(`${name} isn’t round: click the pin the coil sits on.`); return true; }
    const m = worldMatrix(p, partId), local = world.clone().applyMatrix4(m.clone().invert());
    useTorsionDraft.setState({ pin: { part: partId, at: new THREE.Vector3(0, local.y, 0).applyMatrix4(m), axis: new THREE.Vector3(0, 1, 0).transformDirection(m) } });
    st.setNotice(`Coil on ${name}. Click the part its first leg presses on (it holds).`);
    return true;
  }
  if (!legA) { useTorsionDraft.setState({ legA: partId }); st.setNotice(`First leg on ${name}. Click the part its other leg presses on (the one it turns).`); return true; }
  if (partId === legA) { st.setNotice('Its other leg must press on another part.'); return true; }
  const c = TORSION_SPRINGS[catalogue], inv = worldMatrix(p, legA).invert();
  const at = pin.at.clone().applyMatrix4(inv), ax = pin.axis.clone().transformDirection(inv);
  const t: TorsionSpring = { id: newId(), name: c.name, catalogue, wire: c.wire, d: mm(c.d), OD: mm(c.OD), coils: c.coils, a: legA, b: partId, point: [at.x, at.y, at.z], axis: [ax.x, ax.y, ax.z], wind: 0, hooked: true };
  st.commit((q) => { (q.torsions ??= []).push(t); });
  stopTorsion();
  st.setNotice(`${c.name} placed, not wound. Set how far it is wound in the inspector: it then turns ${p.nodes[partId]?.name} the positive way about the pin.`);
  return true;
}

/** Inspector: torsion springs with a leg on this part. */
export function TorsionSection({ partId }: { partId: string }) {
  const project = useStore((s) => s.project);
  const playing = usePlay((s) => s.status !== 'stopped');
  const readings = usePlay((s) => s.torsions);
  const mine = (project.torsions ?? []).filter((x) => x.a === partId || x.b === partId);
  if (!mine.length) return null;
  const st = useStore.getState();
  const set = (id: string, patch: Partial<TorsionSpring>, own = true) => st.commit((q) => { q.torsions = (q.torsions ?? []).map((x) => (x.id === id ? { ...x, ...patch, ...(own ? { catalogue: undefined } : {}) } : x)); });
  return (
    <Section id="torsions" title={`Torsion springs (${mine.length})`}>
      {mine.map((t) => {
        const c = torsionCoil({ wire: t.wire, d: t.d / 1000, OD: t.OD / 1000, coils: t.coils }), r = readings.find((x) => x.id === t.id), cat = t.catalogue ? TORSION_SPRINGS[t.catalogue] : null;
        const perDeg = (c.k * Math.PI) / 180;
        return (
          <div key={t.id} className="line-entry">
            <p className="hint small"><strong>{t.name}</strong>: legs on {project.nodes[t.a]?.name} (holds) and {project.nodes[t.b]?.name} (turned).</p>
            <label className="field"><span className="field-label">Spring</span>
              <select value={t.catalogue ?? ''} onChange={(e) => { const s = TORSION_SPRINGS[e.target.value]; if (s) set(t.id, { catalogue: e.target.value, name: s.name, wire: s.wire, d: mm(s.d), OD: mm(s.OD), coils: s.coils }, false); }}>
                {!t.catalogue && <option value="">Your own</option>}
                {Object.entries(TORSION_SPRINGS).map(([k, s]) => <option key={k} value={k}>{s.name}</option>)}
              </select>
            </label>
            <NumberField label="Wire Ø" unit="mm" min={0.1} step={0.05} value={g3(t.d)} onChange={(v) => set(t.id, { d: Math.max(0.1, v) })} title="Thicker wire: much stiffer (rate grows with the wire Ø to the 4th power)" />
            <NumberField label="Outside Ø" unit="mm" min={1} step={0.5} value={g3(t.OD)} onChange={(v) => set(t.id, { OD: Math.max(t.d * 2.5, v) })} title="Wider coil: softer, in proportion" />
            <NumberField label="Coils" unit="" min={1} step={0.25} value={t.coils} onChange={(v) => set(t.id, { coils: Math.max(1, v) })} title="More coils: softer, in proportion" />
            <NumberField label="Wound at start" unit="°" step={5} value={t.wind} onChange={(v) => set(t.id, { wind: v }, false)} title="How far it is wound up when Play starts. It twists the turned part the positive way about the pin (right-hand rule) as it unwinds; negative winds it the other way." />
            <label className="field" title="Hooked: its legs are fixed to their parts, so it also pulls back if turned past its free position. Resting: they only press, so it lets go at free."><span className="field-label">Legs</span>
              <select value={t.hooked ? 'hooked' : 'resting'} onChange={(e) => set(t.id, { hooked: e.target.value === 'hooked' }, false)}><option value="hooked">Hooked</option><option value="resting">Only resting</option></select>
            </label>
            <div className="stat" title={`k = d⁴ E / (64 D N): E ${SPRING_WIRE[t.wire].E / 1e9} GPa, D ${g3(mm(c.D))} mm mean coil Ø, N ${t.coils} coils`}><span>Rate</span><strong>{g3(perDeg * 1000)} N·mm per °{cat ? ` (catalogue ${g3((cat.rate * Math.PI) / 180 * 1000)})` : ''}</strong></div>
            <div className="stat"><span>Twist at start</span><strong>{g3(perDeg * Math.abs(t.wind) * 1000)} N·mm</strong></div>
            <div className="stat" title="Twisted harder than this, the wire bends past what it springs back from (78 % of its strength): it comes back wound less for good"><span>Takes a set above</span><strong>{g3(c.setMoment * 1000)} N·mm ({g3(c.setMoment / perDeg)}°)</strong></div>
            {playing && r && <div className="stat"><span>Now</span><strong>wound {g3(r.wound)}° · {g3(r.moment * 1000)} N·mm{r.overloaded ? ' · past its set limit' : ''}</strong></div>}
            {cat && <p className="hint small">Numbers from: {cat.source.map((x) => <a key={x.url} href={x.url} target="_blank" rel="noreferrer">{x.label}</a>)}. The legs’ own bending and the spring’s weight ({g3(c.mass * 1000)} g) aren’t counted.</p>}
            {!playing && <button className="text-button" onClick={() => st.commit((q) => { q.torsions = (q.torsions ?? []).filter((x) => x.id !== t.id); })}>Remove spring</button>}
          </div>
        );
      })}
    </Section>
  );
}
