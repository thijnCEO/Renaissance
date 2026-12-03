// Sections of a part (core/sections.ts), round or square: a small side view you click, lines you put across, and the
// sizes of the section you picked. Works on any cylinder, cone or box: the first line turns it into a part with sections.

import { useState } from 'react';
import { useStore } from '../app/store';
import { jointWorldPoint, newId, ROOT, worldToLocal, type Part, type Project } from '../core/model';
import { removedByHole, sectionSizes, extentAlong } from '../core/cuts';
import { addLine, angleOf, clean, isThere, lineNow, newSet, removeLine, sameWay, withAngle, type SliceSet } from '../core/sectionsAny';
import type { LinePlan } from '../viewport/SectionLines';
import { moveOrigin } from '../core/edit';
import { alongAxis, asSectioned, axisOf, joinSections, lineY, sectionsLength, simplestShape, splitSections, type Sectioned } from '../core/sections';
import { acrossAxes, cavity, type StackEnd, type StackedShape, type StackSection } from '../core/stacked';
import { bands, wallOf, type TurnedSection, type TurnedShape } from '../core/turned';
import type { Shell } from '../core/shapes';
import { NumberField, Section } from './fields';

const st = () => useStore.getState();

/** Replace a part's sections; `keep`: which end stays where it is. */
export function setSections(p: Project, id: string, next: Sectioned, keep: 'bottom' | 'top' = 'bottom') {
  const n = p.nodes[id] as Part, was = asSectioned(n.shape, axisOf(next));
  if (!was) return;
  const grown = sectionsLength(next) - sectionsLength(was);
  // a section needs some width: one end may be a point or an edge, not both
  if (next.kind === 'turned') next = { ...next, sections: next.sections.map((x) => (Math.max(x.bottom, x.top) < 0.05 ? { ...x, bottom: 0.05, top: 0.05 } : x)) };
  else next = { ...next, sections: next.sections.map((x) => { const b = { ...x.bottom }, t = { ...x.top }; for (const k of ['w', 'd'] as const) if (Math.max(b[k], t[k]) < 0.05) b[k] = t[k] = 0.05; return { ...x, bottom: b, top: t }; }) };
  n.shape = simplestShape(next);
  if (Math.abs(grown) > 1e-9) moveOrigin(p, n, alongAxis(next, ((keep === 'bottom' ? 1 : -1) * grown) / 2));
}

/** Put a line across at height y (along the section axis) and pick the shorter of the two new sections. */
export function placeLine(id: string, y: number) {
  const n = st().project.nodes[id];
  const t = n?.type === 'part' ? asSectioned(n.shape, st().splitAxis ?? undefined) : null, r = t && splitSections(t, y);
  if (!r) { st().setNotice('There is already a line there.'); return; }
  st().commit((p) => { (p.nodes[id] as Part).shape = r.shape; });
  // the shorter one is usually the one you want to change (a foot, a collar)
  const i = r.shape.sections[r.upper - 1].length <= r.shape.sections[r.upper].length ? r.upper - 1 : r.upper;
  useStore.setState({ activeSection: { part: id, i }, splitPick: null, splitAxis: null, notice: n?.type === 'part' && n.shape.kind === 'box' && n.shape.fillet > 0 ? 'A block with sections has sharp edges: the rounded ones are gone.' : null });
}

/** Place the line the pointer shows (viewport/SectionLines.tsx `planLine`): across the part's length, or a line in any
 *  direction (core/sectionsAny.ts), joining a set that runs the same way. */
export function placePlan(plan: LinePlan) {
  const n = st().project.nodes[plan.part];
  if (n?.type !== 'part') return;
  if (plan.native) {
    if (n.shape.kind === 'box') useStore.setState({ splitAxis: (Math.abs(plan.dir[0]) > 0.5 ? 0 : Math.abs(plan.dir[1]) > 0.5 ? 1 : 2) });
    placeLine(plan.part, plan.y);
    return;
  }
  const sets = n.slices ?? [], k = sets.findIndex((x) => sameWay(x.dir, plan.dir));
  let set: SliceSet, i: number;
  if (k >= 0) { const r = addLine(sets[k], plan.x); if (!r) { st().setNotice('There is already a line there.'); return; } set = r.set; i = r.upper; }
  else { set = newSet(newId(), plan.dir, plan.across, plan.x); i = 1; }
  st().commit((p) => { const q = p.nodes[plan.part] as Part; q.slices = k >= 0 ? sets.map((x, j) => (j === k ? set : x)) : [...sets, set]; });
  useStore.setState({ activeSlice: { part: plan.part, set: set.id, i }, activeSection: null, splitPick: null, notice: 'Line placed. It changes nothing yet: pick a section and give it its own length or size, take it away, or saw it off.' });
}

/** Change set `setId` of part `id`. */
function putSet(id: string, setId: string, next: SliceSet | null) {
  st().commit((p) => { const q = p.nodes[id] as Part; q.slices = (q.slices ?? []).map((x) => (x.id === setId ? next : x)).filter((x): x is SliceSet => !!x); if (!q.slices.length) delete q.slices; });
}

/** Saw the part in two at line k of a set: what lies past it (along the set's direction) becomes its own part. */
export function sawOffSlice(id: string, setId: string, k: number): string | null {
  const n0 = st().project.nodes[id];
  if (n0?.type !== 'part') return null;
  const set = n0.slices?.find((x) => x.id === setId);
  if (!set) return null;
  const nid = newId(), at = lineNow(set, k), lo = set.keep?.[0] ?? 0, hi = set.keep?.[1] ?? set.sections.length - 1;
  if (k + 1 <= lo || k >= hi) return null;
  st().commit((p) => {
    const n = p.nodes[id] as Part, b: Part = { ...structuredClone(n), id: nid, name: `${n.name} (cut off)`, support: false };
    const mine = (q: Part, keep: [number, number]) => { q.slices = (q.slices ?? []).map((x) => (x.id === setId ? { ...x, keep } : x)); };
    mine(n, [lo, k]); mine(b, [k + 1, hi]);
    p.nodes[nid] = b;
    const list = (p.children[n.parentId ?? ROOT] ??= []);
    list.splice(list.indexOf(id) + 1, 0, nid);
    const past = (q: [number, number, number]) => q[0] * set.dir[0] + q[1] * set.dir[1] + q[2] * set.dir[2] > at;
    for (const j of p.joints ?? []) {
      if (j.a === id && past(j.point)) j.a = nid;
      else if (j.b === id && past(worldToLocal(p.nodes, id, jointWorldPoint(p.nodes, j)))) j.b = nid;
    }
    for (const c of Object.values(p.nodes)) if (c.type === 'part' && c.cutFrom?.includes(id)) c.cutFrom.push(nid);
    for (const x of [n, b]) { x.holes = x.holes?.filter((h) => removedByHole(p, x.id, h.id) > 1e-15); if (!x.holes?.length) delete x.holes; }
  });
  useStore.setState({ selection: [nid], activeSlice: null });
  return nid;
}

/** Seen from the side: the length lies across, the first section left. For a square part, the wider of its two ways. */
function SideView({ shape, shell, active, pick }: { shape: Sectioned; shell: Shell; active: number | null; pick: (i: number) => void }) {
  let across: 'u' | 'v' = 'u';
  const spans = (shape.kind === 'turned'
    ? shape.sections.map((s) => [[-s.bottom, s.bottom], [-s.top, s.top]])
    : (() => {
      const view = (w: 'w' | 'd', m: 'u' | 'v') => shape.sections.map((s) => [s.bottom, s.top].map((e) => [e[m] - e[w] / 2, e[m] + e[w] / 2])), a = view('w', 'u'), b = view('d', 'v');
      // the way in which the sections differ most tells more
      const differ = (q: number[][][]) => { const f = q.flat(2); return new Set(f.map((x) => x.toFixed(2))).size; };
      if (differ(b) > differ(a)) { across = 'v'; return b; }
      return a;
    })()) as [number, number][][];
  const all = spans.flat(2), lo = Math.min(...all), hi = Math.max(...all), L = sectionsLength(shape), W = 262, H = Math.min(150, Math.max(54, (W * (hi - lo)) / L)), k = Math.min((W - 8) / L, (H - 8) / (hi - lo));
  const x = (y: number) => W / 2 + y * k, v = (q: number) => H / 2 - (q - (lo + hi) / 2) * k;
  return (
    <svg className="side-view" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Side view: click a section">
      {spans.map(([b, t], i) => {
        const x0 = x(lineY(shape, i)), x1 = x(lineY(shape, i + 1));
        return <path key={i} className={i === active ? 'on' : ''} d={`M${x0} ${v(b[1])} L${x1} ${v(t[1])} L${x1} ${v(t[0])} L${x0} ${v(b[0])} Z`} onClick={() => pick(i)}><title>{`Section ${i + 1}`}</title></path>;
      })}
      {/* what is hollow: the empty inside, drawn in the paper's colour (owner #147: "what part is hollow") */}
      {(shape.kind === 'turned'
        ? bands(shape, shell).filter((b) => b.inner).map((b) => [b.y0, b.y1, -b.inner![0], b.inner![0], -b.inner![1], b.inner![1]])
        : cavity(shape, shell).flat().map((q) => [q.y0, q.y1, q.r0[`${across}0`], q.r0[`${across}1`], q.r1[`${across}0`], q.r1[`${across}1`]])
      ).map(([y0, y1, a0, a1, b0, b1], k) => <path key={`h${k}`} className="hollow" d={`M${x(y0)} ${v(a1)} L${x(y1)} ${v(b1)} L${x(y1)} ${v(b0)} L${x(y0)} ${v(a0)} Z`}><title>Hollow</title></path>)}
      {shape.kind === 'turned' && <line x1={2} x2={W - 2} y1={v(0)} y2={v(0)} className="axis" />}
    </svg>
  );
}

export function SectionsSection({ part }: { part: Part }) {
  const picking = useStore((s) => s.splitPick === part.id);
  const turn = useStore((s) => s.splitTurn);
  const own = asSectioned(part.shape);
  const start = () => { useStore.setState({ splitPick: picking ? null : part.id, warpPick: null, splitTurn: 0 }); if (!picking) st().setNotice('Click the part where the line should go. It runs across what you see: seen face-on, across the face. [ ] turn it 15° (⇧ 5°). It snaps to its middle and to where other parts begin or end.'); };
  return (
    <Section title="Sections">
      {own ? <OwnSections part={part} /> : <p className="hint small">Put a line across this part, in any direction, to give a piece of it its own size or to take it away. It stays one part.</p>}
      <div className="button-row">
        <button className={picking ? 'primary' : ''} onClick={start} title="The line runs across the part as you see it">{picking ? 'Click the part… (cancel)' : 'Put a line'}</button>
        {picking && <><button title="Turn the line 15° (key [)" onClick={() => useStore.setState({ splitTurn: ((turn + 15 + 270) % 180) - 90 })}>↺ 15°</button><button title="Turn the line back 15° (key ])" onClick={() => useStore.setState({ splitTurn: ((turn - 15 + 270) % 180) - 90 })}>↻ 15°</button></>}
      </div>
      {picking && turn !== 0 && <p className="hint small">Turned {turn}° from where it first goes.</p>}
      {(part.slices ?? []).map((set, k) => <SetFields key={set.id} part={part} set={set} index={k} />)}
    </Section>
  );
}

function OwnSections({ part }: { part: Part }) {
  const active = useStore((s) => (s.activeSection?.part === part.id ? s.activeSection.i : null));
  const splitAxis = useStore((s) => s.splitAxis);
  const shape = asSectioned(part.shape, splitAxis ?? undefined);
  if (!shape) return null;
  const n = shape.sections.length, i = active != null && active < n ? active : null, ax = 'XYZ'[axisOf(shape)];
  const commit = (next: Sectioned, keep: 'bottom' | 'top' = 'bottom') => st().commit((p) => setSections(p, part.id, next, keep));
  const pick = (k: number | null) => useStore.setState({ activeSection: k == null ? null : { part: part.id, i: k }, ...(k == null ? {} : { activeSlice: null }) });
  return (
    <>
      {n > 1 && <SideView shape={shape} shell={part.shell} active={i} pick={(k) => pick(k === i ? null : k)} />}
      <p className="hint small">{n === 1 ? 'Put a line across this part to give a piece of it its own size: a foot, a step, a point. Seen face-on, the line runs across the face. It stays one part.' : i != null ? `Section ${i + 1} of ${n}, counted from the −${ax} end.` : 'Click a section to change it.'}</p>
      {n === 1 && part.shape.kind === 'box' && (
        <div className="field"><span className="field-label">Lines across</span>
          <div className="chip-row">{([0, 1, 2] as const).map((a) => <button key={a} className={`chip ${axisOf(shape) === a ? 'on' : ''}`} title={`Sections follow each other along ${'XYZ'[a]}`} onClick={() => useStore.setState({ splitAxis: a })}><span className={`axis axis-${'xyz'[a]}`}>{'XYZ'[a]}</span></button>)}</div>
        </div>
      )}
      <div className="button-row">
        <button onClick={() => { const k = i ?? 0; placeLine(part.id, (lineY(shape, k) + lineY(shape, k + 1)) / 2); }} title={i != null ? 'A line across the middle of this section' : 'A line across the middle'}>{i != null && n > 1 ? 'Halve this section' : 'Line in the middle'}</button>
      </div>
      {i != null && n > 1 && (
        <>
          {shape.kind === 'turned' ? <RoundFields shape={shape} i={i} commit={commit} /> : <SquareFields shape={shape} i={i} commit={commit} />}
          <InsideFields shape={shape} shell={part.shell} i={i} commit={commit} />
          <div className="button-row">
            {i > 0 && <button title="Take out the line before this section: the two become one" onClick={() => { commit(joinSections(shape, i)); pick(n > 2 ? i - 1 : null); }}>Remove line before</button>}
            {i < n - 1 && <button title="Take out the line after this section: the two become one" onClick={() => { commit(joinSections(shape, i + 1)); if (n <= 2) pick(null); }}>Remove line after</button>}
            <button title="Take this section away; the others close up" onClick={() => { commit({ ...shape, sections: (shape.sections as unknown[]).filter((_, k) => k !== i) } as Sectioned, i === 0 ? 'top' : 'bottom'); pick(null); }}>Delete section</button>
          </div>
          <div className="button-row">
            {i > 0 && <button title={`Saw the part in two here; what lies toward +${ax} becomes its own part`} onClick={() => st().sawOff(part.id, lineY(shape, i))}>Cut off before it</button>}
            {i < n - 1 && <button title={`Saw the part in two here; what lies toward +${ax} becomes its own part`} onClick={() => st().sawOff(part.id, lineY(shape, i + 1))}>Cut off after it</button>}
          </div>
        </>
      )}
    </>
  );
}

/** One set of lines in any direction: its angle, its sections, and the picked one's length and sizes. */
function SetFields({ part, set, index }: { part: Part; set: SliceSet; index: number }) {
  const active = useStore((s) => (s.activeSlice?.part === part.id && s.activeSlice.set === set.id ? s.activeSlice.i : null));
  const project = useStore((s) => s.project);
  const [, redraw] = useState(0);
  const was = sectionSizes(part, index), n = set.sections.length, { axis, deg } = angleOf(set);
  const i = active != null && active < n && isThere(set, active) ? active : null;
  const pick = (k: number | null) => useStore.setState({ activeSlice: k == null ? null : { part: part.id, set: set.id, i: k }, activeSection: null });
  const put = (next: SliceSet) => { putSet(part.id, set.id, next); redraw((x) => x + 1); };
  const change = (k: number, patch: Partial<SliceSet['sections'][number]>) => put({ ...set, sections: set.sections.map((x, j) => (j === k ? clean({ ...x, ...patch }) : x)) });
  const there = set.sections.map((_, k) => k).filter((k) => isThere(set, k));
  const [lo, hi] = extentAlong(project, part, set.dir);
  return (
    <div className="slice-set">
      <div className="field"><span className="field-label">Lines at</span>
        <NumberField label="Angle" unit="°" value={deg} step={15} onChange={(v) => put(withAngle(set, v))} title={`The lines' angle from the part's ${'XYZ'[axis]} axis, as seen when they were drawn. Turning them turns where every section begins and ends.`} />
      </div>
      <div className="chip-row" role="group" aria-label="Sections of these lines">
        {there.map((k) => <button key={k} className={`chip ${k === i ? 'on' : ''}`} onClick={() => pick(k === i ? null : k)} title={`Section ${k + 1}: ${(was[k]?.len ?? 0).toFixed(1)} mm long as it was`}>{k + 1}</button>)}
      </div>
      <p className="hint small">{i == null ? `${there.length} section${there.length === 1 ? '' : 's'}, counted from one end. Click one to change it, or drag the round handle to turn the lines.` : `Section ${i + 1} of ${there.length}.`}</p>
      {i != null && was[i] && (
        <>
          <NumberField label="Length" unit="mm" min={0.1} value={+(was[i].len * (set.sections[i].along ?? 1)).toFixed(3)} onChange={(v) => change(i, { along: v / was[i].len })} title={i === 0 ? 'It grows away from the others; the rest stays where it is' : 'Everything past it moves along'} />
          <NumberField label="Size along the line" unit="mm" min={0.1} value={+(was[i].u * (set.sections[i].u ?? 1)).toFixed(3)} onChange={(v) => change(i, { u: v / was[i].u })} title="Grows or shrinks about its own middle; a step where it meets its neighbours" />
          <NumberField label="Size the other way" unit="mm" min={0.1} value={+(was[i].v * (set.sections[i].v ?? 1)).toFixed(3)} onChange={(v) => change(i, { v: v / was[i].v })} title="Across the line, the way you looked when you drew it" />
          <div className="button-row">
            <button title="Back to how it was" onClick={() => change(i, { along: 1, u: 1, v: 1 })}>As it was</button>
            <button title="Take this section away; the others close up" onClick={() => { change(i, { along: 0 }); pick(null); }}>Delete section</button>
          </div>
          <div className="button-row">
            {i > 0 && <button title="Take out the line before it: the two become one" onClick={() => { put(removeLine(set, i - 1, lo, hi)); pick(i - 1); }}>Remove line before</button>}
            {i < n - 1 && <button title="Take out the line after it: the two become one" onClick={() => put(removeLine(set, i, lo, hi))}>Remove line after</button>}
          </div>
          <div className="button-row">
            {there.includes(i - 1) && <button title="Saw the part in two at the line before it" onClick={() => sawOffSlice(part.id, set.id, i - 1)}>Cut off before it</button>}
            {there.includes(i + 1) && <button title="Saw the part in two at the line after it; what lies past it becomes its own part" onClick={() => sawOffSlice(part.id, set.id, i)}>Cut off after it</button>}
          </div>
        </>
      )}
      <div className="button-row"><button className="link" title="Take all these lines away (and every change they made)" onClick={() => { putSet(part.id, set.id, null); pick(null); }}>Remove these lines</button></div>
    </div>
  );
}

type Commit = (next: Sectioned, keep?: 'bottom' | 'top') => void;

/** Is section i's hollow closed at its lower (0) or upper (1) end, and by what. */
export function endOf(shape: Sectioned, shell: Shell, i: number, end: 0 | 1): { closed: boolean; by: 'own' | 'part' | 'neighbour' | 'open' } {
  const x = shape.sections[i], j = end === 0 ? i - 1 : i + 1, nb = shape.sections[j];
  if (x.shut?.[end] != null) return { closed: x.shut[end]!, by: x.shut[end] ? 'own' : 'open' };
  if (!nb) { const closed = shape.kind === 'stacked' || !shell.openEnds; return { closed, by: closed ? 'part' : 'open' }; }
  if (wallOf(nb, shell) <= 0) return { closed: true, by: 'neighbour' };
  return nb.shut?.[end === 0 ? 1 : 0] ? { closed: true, by: 'neighbour' } : { closed: false, by: 'open' };
}

/** A section's own inside: solid or hollow, its wall, and whether its ends are closed (owner #147). One material: the
 *  part's (#149). */
function InsideFields({ shape, shell, i, commit }: { shape: Sectioned; shell: Shell; i: number; commit: Commit }) {
  const sec = shape.sections[i], t = wallOf(sec, shell), n = shape.sections.length, ax = 'XYZ'[axisOf(shape)];
  const set = (patch: { wall?: number; shut?: [boolean | null, boolean | null] }) => commit({ ...shape, sections: (shape.sections as (TurnedSection | StackSection)[]).map((x, k) => {
    if (k !== i) return x;
    const y = { ...x, ...patch };
    if (y.shut && y.shut[0] == null && y.shut[1] == null) delete y.shut;
    return y;
  }) } as Sectioned);
  const toggleEnd = (end: 0 | 1) => {
    const now = endOf(shape, shell, i, end), sh: [boolean | null, boolean | null] = [sec.shut?.[0] ?? null, sec.shut?.[1] ?? null];
    sh[end] = !now.closed;
    // opening a wall across: the neighbour's own wall there goes too
    const j = end === 0 ? i - 1 : i + 1, nb = shape.sections[j];
    commit({ ...shape, sections: (shape.sections as (TurnedSection | StackSection)[]).map((x, k) => {
      if (k === i) { const y = { ...x, shut: sh }; if (sh[0] == null && sh[1] == null) delete (y as { shut?: unknown }).shut; return y; }
      if (k === j && now.closed && nb?.shut?.[end === 0 ? 1 : 0]) { const q: [boolean | null, boolean | null] = [nb.shut![0], nb.shut![1]]; q[end === 0 ? 1 : 0] = null; const y = { ...x, shut: q }; if (q[0] == null && q[1] == null) delete (y as { shut?: unknown }).shut; return y; }
      return x;
    }) } as Sectioned);
  };
  const endChip = (end: 0 | 1) => {
    const e = endOf(shape, shell, i, end), side = `${end === 0 ? '−' : '+'}${ax} end`, nbSolid = e.by === 'neighbour' && wallOf(shape.sections[end === 0 ? i - 1 : i + 1], shell) <= 0;
    if (nbSolid) return <span key={end} className="hint small">{side}: closed by section {end === 0 ? i : i + 2} (solid)</span>;
    const inner = end === 0 ? i > 0 : i < n - 1;
    return <button key={end} className={`chip ${e.closed ? 'on' : ''}`} title={e.closed ? (inner ? 'A wall across here: two separate hollows. Click to open it into the next section.' : 'Closed by a wall. Click to leave this end open (a tube).') : (inner ? 'One hollow with the next section. Click to put a wall across.' : 'Open: a tube. Click to close it with a wall.')} onClick={() => toggleEnd(end)}>{side}: {e.closed ? 'closed' : 'open'}</button>;
  };
  return (
    <>
      <div className="field"><span className="field-label">Inside</span>
        <div className="chip-row">
          <button className={`chip ${t <= 0 ? 'on' : ''}`} title="Solid material all through" onClick={() => set({ wall: 0 })}>solid</button>
          <button className={`chip ${t > 0 ? 'on' : ''}`} title="Empty inside, with a wall all round" onClick={() => set({ wall: t > 0 ? t : shell.wall > 0 ? shell.wall : 2 })}>hollow</button>
          {sec.wall != null && <button className="chip" title="Back to what the whole part is (Hollow, above)" onClick={() => set({ wall: undefined, shut: undefined })}>like the part</button>}
        </div>
      </div>
      {t > 0 && (
        <>
          <NumberField label="Wall" unit="mm" min={0.05} step={0.5} value={t} onChange={(v) => set({ wall: v })} title="This section's own wall thickness" />
          <div className="field"><span className="field-label">Ends</span><div className="chip-row">{endChip(0)}{endChip(1)}</div></div>
        </>
      )}
    </>
  );
}
const lengthTitle = (i: number) => (i === 0 ? 'The rest of the part stays where it is' : 'Everything before it stays where it is');

function RoundFields({ shape, i, commit }: { shape: TurnedShape; i: number; commit: Commit }) {
  const sec = shape.sections[i], n = shape.sections.length;
  const set = (patch: Partial<TurnedSection>) => commit({ ...shape, sections: shape.sections.map((x, k) => (k === i ? { ...x, ...patch } : x)) }, i === 0 ? 'top' : 'bottom');
  return (
    <>
      <NumberField label="Length" unit="mm" min={0.1} value={sec.length} onChange={(v) => set({ length: v })} title={lengthTitle(i)} />
      <NumberField label="Radius" unit="mm" min={0.1} value={Math.max(sec.bottom, sec.top)} mixed={Math.abs(sec.bottom - sec.top) > 1e-6} onChange={(v) => set({ bottom: v, top: v })} title="Both ends the same: a straight section" />
      <NumberField label="Radius, lower end" unit="mm" min={0} value={sec.bottom} onChange={(v) => set({ bottom: v })} title="Different at the two ends: a cone" />
      <NumberField label="Radius, upper end" unit="mm" min={0} value={sec.top} onChange={(v) => set({ top: v })} />
      <div className="field"><span className="field-label">Make it</span>
        <div className="chip-row">
          <button className="chip" onClick={() => set({ bottom: Math.max(sec.bottom, sec.top), top: Math.max(sec.bottom, sec.top) })}>straight</button>
          <button className="chip" title="Runs smoothly from the section below to the one above: no steps" onClick={() => set({ ...(i > 0 ? { bottom: shape.sections[i - 1].top } : {}), ...(i < n - 1 ? { top: shape.sections[i + 1].bottom } : {}) })}>cone to neighbours</button>
        </div>
      </div>
    </>
  );
}

function SquareFields({ shape, i, commit }: { shape: StackedShape; i: number; commit: Commit }) {
  const sec = shape.sections[i], n = shape.sections.length, [aw, ad] = acrossAxes(shape.axis), far = `+${'XYZ'[shape.axis]}`, near = `−${'XYZ'[shape.axis]}`;
  const put = (patch: Partial<StackSection>) => commit({ ...shape, sections: shape.sections.map((x, k) => (k === i ? { ...x, ...patch } : x)) }, i === 0 ? 'top' : 'bottom');
  const both = (patch: Partial<StackEnd>) => put({ bottom: { ...sec.bottom, ...patch }, top: { ...sec.top, ...patch } });
  const row = (label: string, k: keyof StackEnd, min: number | undefined, title: string) => (
    <NumberField key={label} label={label} unit="mm" min={min} value={sec.bottom[k]} mixed={Math.abs(sec.bottom[k] - sec.top[k]) > 1e-6} onChange={(v) => both({ [k]: v })} title={title} />
  );
  // line one side up with the neighbour's, so a step is on the other side only
  const beside = shape.sections[i > 0 ? i - 1 : i + 1], ref = i > 0 ? beside.top : beside.bottom;
  const flush = (k: 'u' | 'v', size: 'w' | 'd', sign: 1 | -1) => put({ bottom: { ...sec.bottom, [k]: ref[k] + (sign * (ref[size] - sec.bottom[size])) / 2 }, top: { ...sec.top, [k]: ref[k] + (sign * (ref[size] - sec.top[size])) / 2 } });
  return (
    <>
      <NumberField label="Length" unit="mm" min={0.1} value={sec.length} onChange={(v) => put({ length: v })} title={lengthTitle(i)} />
      {row(`${'XYZ'[aw]} size`, 'w', 0.1, 'Both ends the same')}
      {row(`${'XYZ'[ad]} size`, 'd', 0.1, 'Both ends the same')}
      {([[`at the ${near} end`, 'bottom'], [`at the ${far} end`, 'top']] as const).map(([label, end]) => (
        <div key={end} className="vec3"><span className="field-label">Size {label}</span>
          <div className="vec3-inputs two">
            {([['w', aw], ['d', ad]] as const).map(([k, a]) => <NumberField key={k} label={<span className={`axis axis-${'xyz'[a]}`}>{'XYZ'[a]}</span>} unit="mm" min={0} value={sec[end][k]} onChange={(v) => put({ [end]: { ...sec[end], [k]: v } })} title="Different at the two ends: it tapers; 0 makes an edge (a wedge)" />)}
          </div>
        </div>
      ))}
      <div className="field"><span className="field-label">Line up with</span>
        <div className="chip-row">
          {([[aw, 'u', 'w'], [ad, 'v', 'd']] as const).flatMap(([a, k, size]) => [
            <button key={`${k}-`} className="chip" title={`Level with its neighbour on the −${'XYZ'[a]} side: the step is on the other side only`} onClick={() => flush(k, size, -1)}>−{'XYZ'[a]} side</button>,
            <button key={`${k}+`} className="chip" title={`Level with its neighbour on the +${'XYZ'[a]} side`} onClick={() => flush(k, size, 1)}>+{'XYZ'[a]} side</button>,
          ])}
          <button className="chip" title="In the middle of its neighbour" onClick={() => both({ u: ref.u, v: ref.v })}>middle</button>
        </div>
      </div>
      <div className="field"><span className="field-label">Make it</span>
        <div className="chip-row">
          <button className="chip" onClick={() => put({ top: { ...sec.bottom } })}>straight</button>
          <button className="chip" title="Runs smoothly from the section before to the one after: no steps" onClick={() => put({ ...(i > 0 ? { bottom: { ...shape.sections[i - 1].top } } : {}), ...(i < n - 1 ? { top: { ...shape.sections[i + 1].bottom } } : {}) })}>taper to neighbours</button>
          <button className="chip" title="Comes to a point" onClick={() => { const e = { ...(i === 0 ? sec.bottom : sec.top), w: 0, d: 0 }; put(i === 0 ? { bottom: e } : { top: e }); }}>a point</button>
          <button className="chip" title="Comes to an edge" onClick={() => { const e = { ...(i === 0 ? sec.bottom : sec.top), d: 0 }; put(i === 0 ? { bottom: e } : { top: e }); }}>a wedge</button>
        </div>
      </div>
    </>
  );
}
