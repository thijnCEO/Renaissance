// Sections of a part (core/sections.ts), round or square: a small side view you click, lines you put across, and the
// sizes of the section you picked. Works on any cylinder, cone or box: the first line turns it into a part with sections.

import { useStore } from '../app/store';
import type { Part, Project } from '../core/model';
import { moveOrigin } from '../core/edit';
import { alongAxis, asSectioned, axisOf, joinSections, lineY, sectionsLength, simplestShape, splitSections, type Sectioned } from '../core/sections';
import { acrossAxes, type StackEnd, type StackedShape, type StackSection } from '../core/stacked';
import type { TurnedSection, TurnedShape } from '../core/turned';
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

/** Seen from the side: the length lies across, the first section left. For a square part, the wider of its two ways. */
function SideView({ shape, active, pick }: { shape: Sectioned; active: number | null; pick: (i: number) => void }) {
  const spans = (shape.kind === 'turned'
    ? shape.sections.map((s) => [[-s.bottom, s.bottom], [-s.top, s.top]])
    : (() => {
      const view = (w: 'w' | 'd', m: 'u' | 'v') => shape.sections.map((s) => [s.bottom, s.top].map((e) => [e[m] - e[w] / 2, e[m] + e[w] / 2])), a = view('w', 'u'), b = view('d', 'v');
      // the way in which the sections differ most tells more
      const differ = (q: number[][][]) => { const f = q.flat(2); return new Set(f.map((x) => x.toFixed(2))).size; };
      return differ(b) > differ(a) ? b : a;
    })()) as [number, number][][];
  const all = spans.flat(2), lo = Math.min(...all), hi = Math.max(...all), L = sectionsLength(shape), W = 262, H = Math.min(150, Math.max(54, (W * (hi - lo)) / L)), k = Math.min((W - 8) / L, (H - 8) / (hi - lo));
  const x = (y: number) => W / 2 + y * k, v = (q: number) => H / 2 - (q - (lo + hi) / 2) * k;
  return (
    <svg className="side-view" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Side view: click a section">
      {spans.map(([b, t], i) => {
        const x0 = x(lineY(shape, i)), x1 = x(lineY(shape, i + 1));
        return <path key={i} className={i === active ? 'on' : ''} d={`M${x0} ${v(b[1])} L${x1} ${v(t[1])} L${x1} ${v(t[0])} L${x0} ${v(b[0])} Z`} onClick={() => pick(i)}><title>{`Section ${i + 1}`}</title></path>;
      })}
      {shape.kind === 'turned' && <line x1={2} x2={W - 2} y1={v(0)} y2={v(0)} className="axis" />}
    </svg>
  );
}

export function SectionsSection({ part }: { part: Part }) {
  const active = useStore((s) => (s.activeSection?.part === part.id ? s.activeSection.i : null));
  const picking = useStore((s) => s.splitPick === part.id);
  const splitAxis = useStore((s) => s.splitAxis);
  const shape = asSectioned(part.shape, splitAxis ?? undefined);
  if (!shape) return null;
  const n = shape.sections.length, i = active != null && active < n ? active : null, ax = 'XYZ'[axisOf(shape)];
  const commit = (next: Sectioned, keep: 'bottom' | 'top' = 'bottom') => st().commit((p) => setSections(p, part.id, next, keep));
  const pick = (k: number | null) => useStore.setState({ activeSection: k == null ? null : { part: part.id, i: k } });
  return (
    <Section title="Sections">
      {n > 1 && <SideView shape={shape} active={i} pick={(k) => pick(k === i ? null : k)} />}
      <p className="hint small">{n === 1 ? 'Put a line across this part to give a piece of it its own size: a foot, a step, a point. It stays one part.' : i != null ? `Section ${i + 1} of ${n}, counted from the −${ax} end.` : 'Click a section to change it.'}</p>
      {n === 1 && part.shape.kind === 'box' && (
        <div className="field"><span className="field-label">Lines across</span>
          <div className="chip-row">{([0, 1, 2] as const).map((a) => <button key={a} className={`chip ${axisOf(shape) === a ? 'on' : ''}`} title={`Sections follow each other along ${'XYZ'[a]}`} onClick={() => useStore.setState({ splitAxis: a })}><span className={`axis axis-${'xyz'[a]}`}>{'XYZ'[a]}</span></button>)}</div>
        </div>
      )}
      <div className="button-row">
        <button className={picking ? 'primary' : ''} onClick={() => { useStore.setState({ splitPick: picking ? null : part.id, warpPick: null }); if (!picking) st().setNotice('Click the part where the line should go. It snaps to where other parts begin or end.'); }}>{picking ? 'Click the part… (cancel)' : 'Put a line'}</button>
        <button onClick={() => { const k = i ?? 0; placeLine(part.id, (lineY(shape, k) + lineY(shape, k + 1)) / 2); }} title={i != null ? 'A line across the middle of this section' : 'A line across the middle'}>{i != null && n > 1 ? 'Halve this section' : 'Line in the middle'}</button>
      </div>
      {i != null && n > 1 && (
        <>
          {shape.kind === 'turned' ? <RoundFields shape={shape} i={i} commit={commit} /> : <SquareFields shape={shape} i={i} commit={commit} />}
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
    </Section>
  );
}

type Commit = (next: Sectioned, keep?: 'bottom' | 'top') => void;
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
