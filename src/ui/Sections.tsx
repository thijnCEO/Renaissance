// Sections of a round part (core/turned.ts): a small side view you click, lines you put across, and the sizes of
// the section you picked. Works on any cylinder or cone: the first line turns it into a part with sections.

import { useStore } from '../app/store';
import type { Part } from '../core/model';
import { moveOrigin } from '../core/edit';
import { asTurned, joinBelow, lineY, simplest, splitAt, turnedLength, turnedRadius, type TurnedSection, type TurnedShape } from '../core/turned';
import { NumberField, Section } from './fields';

const st = () => useStore.getState();

/** Replace a part's sections; the part's bottom end stays where it is. */
export function setSections(p: { nodes: Record<string, unknown> } & Parameters<typeof moveOrigin>[0], id: string, next: TurnedShape, keep: 'bottom' | 'top' = 'bottom') {
  const n = p.nodes[id] as Part, was = asTurned(n.shape);
  if (!was) return;
  const grown = turnedLength(next) - turnedLength(was);
  // a section needs some width: one end may be a point, not both
  next = { ...next, sections: next.sections.map((x) => (Math.max(x.bottom, x.top) < 0.05 ? { ...x, bottom: 0.05, top: 0.05 } : x)) };
  n.shape = simplest(next);
  if (Math.abs(grown) > 1e-9) moveOrigin(p, n, [0, ((keep === 'bottom' ? 1 : -1) * grown) / 2, 0]);
}

/** Put a line across at height y (part frame) and pick the section above it (or, near the bottom, below it). */
export function placeLine(id: string, y: number) {
  const n = st().project.nodes[id];
  const t = n?.type === 'part' ? asTurned(n.shape) : null, r = t && splitAt(t, y);
  if (!r) { st().setNotice('There is already a line there.'); return; }
  st().commit((p) => { (p.nodes[id] as Part).shape = r.shape; });
  // the shorter of the two new sections is usually the one you want to change (a foot, a collar)
  const i = r.shape.sections[r.upper - 1].length <= r.shape.sections[r.upper].length ? r.upper - 1 : r.upper;
  useStore.setState({ activeSection: { part: id, i }, splitPick: null, notice: null });
}

function SideView({ shape, active, pick }: { shape: TurnedShape; active: number | null; pick: (i: number) => void }) {
  const L = turnedLength(shape), R = turnedRadius(shape), W = 262, H = Math.min(150, Math.max(54, (W * 2 * R) / L)), k = Math.min((W - 8) / L, (H - 8) / (2 * R));
  const x = (y: number) => W / 2 + y * k, c = H / 2;       // lying down: bottom end left
  return (
    <svg className="side-view" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Side view: click a section">
      {shape.sections.map((s, i) => {
        const x0 = x(lineY(shape, i)), x1 = x(lineY(shape, i + 1));
        return (
          <path key={i} className={i === active ? 'on' : ''} d={`M${x0} ${c - s.bottom * k} L${x1} ${c - s.top * k} L${x1} ${c + s.top * k} L${x0} ${c + s.bottom * k} Z`} onClick={() => pick(i)}>
            <title>{`Section ${i + 1}`}</title>
          </path>
        );
      })}
      <line x1={2} x2={W - 2} y1={c} y2={c} className="axis" />
    </svg>
  );
}

export function SectionsSection({ part }: { part: Part }) {
  const active = useStore((s) => (s.activeSection?.part === part.id ? s.activeSection.i : null));
  const picking = useStore((s) => s.splitPick === part.id);
  const shape = asTurned(part.shape);
  if (!shape) return null;
  const n = shape.sections.length, i = active != null && active < n ? active : null, sec = i != null ? shape.sections[i] : null;
  const apply = (f: (s: TurnedSection[]) => TurnedSection[], keep: 'bottom' | 'top' = 'bottom') => st().commit((p) => setSections(p, part.id, { ...shape, sections: f(shape.sections.map((x) => ({ ...x }))) }, keep));
  const set = (patch: Partial<TurnedSection>) => apply((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x)), i === 0 && n > 1 ? 'top' : 'bottom');
  const pick = (k: number | null) => useStore.setState({ activeSection: k == null ? null : { part: part.id, i: k } });
  return (
    <Section title="Sections">
      {n > 1 && <SideView shape={shape} active={i} pick={(k) => pick(k === i ? null : k)} />}
      <p className="hint small">{n === 1 ? 'Put a line across this part to give a piece of it its own width: a flared foot, a collar, a cone. It stays one part.' : sec ? `Section ${i! + 1} of ${n}, counted from the bottom (−Y) end.` : 'Click a section to change it.'}</p>
      <div className="button-row">
        <button className={picking ? 'primary' : ''} onClick={() => { useStore.setState({ splitPick: picking ? null : part.id, warpPick: null }); if (!picking) st().setNotice('Click the part where the line should go. It snaps to where other parts begin or end.'); }}>{picking ? 'Click the part… (cancel)' : 'Put a line'}</button>
        <button onClick={() => { const k = i ?? 0; placeLine(part.id, (lineY(shape, k) + lineY(shape, k + 1)) / 2); }} title={sec ? 'A line across the middle of this section' : 'A line across the middle'}>{sec && n > 1 ? 'Halve this section' : 'Line in the middle'}</button>
      </div>
      {sec && n > 1 && (
        <>
          <NumberField label="Length" unit="mm" min={0.1} value={sec.length} onChange={(v) => set({ length: v })} title={i === 0 ? 'The rest of the part stays where it is' : 'Everything below it stays where it is'} />
          <NumberField label="Radius" unit="mm" min={0.1} value={Math.max(sec.bottom, sec.top)} mixed={Math.abs(sec.bottom - sec.top) > 1e-6} onChange={(v) => set({ bottom: v, top: v })} title="Both ends the same: a straight section" />
          <NumberField label="Radius, lower end" unit="mm" min={0} value={sec.bottom} onChange={(v) => set({ bottom: v })} title="Different at the two ends: a cone" />
          <NumberField label="Radius, upper end" unit="mm" min={0} value={sec.top} onChange={(v) => set({ top: v })} />
          <div className="field"><span className="field-label">Make it</span>
            <div className="chip-row">
              <button className="chip" onClick={() => set({ bottom: Math.max(sec.bottom, sec.top), top: Math.max(sec.bottom, sec.top) })}>straight</button>
              {(i! > 0 || i! < n - 1) && <button className="chip" title="Runs smoothly from the section below to the one above: no steps" onClick={() => set({ ...(i! > 0 ? { bottom: shape.sections[i! - 1].top } : {}), ...(i! < n - 1 ? { top: shape.sections[i! + 1].bottom } : {}) })}>cone to neighbours</button>}
            </div>
          </div>
          <div className="button-row">
            {i! > 0 && <button title="Take out the line below this section: the two become one" onClick={() => { st().commit((p) => setSections(p, part.id, joinBelow(shape, i!))); pick(i! - 1 < n - 2 || n > 2 ? i! - 1 : null); }}>Remove line below</button>}
            {i! < n - 1 && <button title="Take out the line above this section: the two become one" onClick={() => st().commit((p) => setSections(p, part.id, joinBelow(shape, i! + 1)))}>Remove line above</button>}
            <button title="Take this section away; the others close up" onClick={() => { apply((s) => s.filter((_, k) => k !== i), i === 0 ? 'top' : 'bottom'); pick(null); }}>Delete section</button>
          </div>
          <div className="button-row">
            {i! > 0 && <button title="Saw the part in two at this line; everything above becomes its own part" onClick={() => st().sawOff(part.id, lineY(shape, i!))}>Cut off below it</button>}
            {i! < n - 1 && <button title="Saw the part in two at this line; everything above becomes its own part" onClick={() => st().sawOff(part.id, lineY(shape, i! + 1))}>Cut off above it</button>}
          </div>
        </>
      )}
    </Section>
  );
}
