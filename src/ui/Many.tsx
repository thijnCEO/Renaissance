// Several things selected: pick out one kind, join them all to one part, change all their sizes or their material.

import { useMemo, useState } from 'react';
import { useStore } from '../app/store';
import { useMaterials, useSettledProject } from '../app/derived';
import { isRigidJoint, type JointKind, type Part, type Project } from '../core/model';
import { DIMS, dimValue, partsIn, partsInOrder, type Keep } from '../core/edit';
import { fitOf, rodRadius } from '../core/fit';
import type { ShapeKind } from '../core/shapes';
import { MATERIAL_CATEGORIES } from '../core/materials';
import { touchingPairs } from '../viewport/contacts';
import { NumberField, Section, Toggle } from './fields';
import { Icon } from './icons';

const ONE: Record<ShapeKind, [string, string]> = { box: ['box', 'boxes'], cylinder: ['cylinder', 'cylinders'], cone: ['cone', 'cones'], sphere: ['ball', 'balls'], torus: ['ring', 'rings'], capsule: ['capsule', 'capsules'], profile: ['profile', 'profiles'], turned: ['turned part', 'turned parts'], stacked: ['block with sections', 'blocks with sections'] };
const count = (n: number, k: ShapeKind) => `${n} ${ONE[k][n === 1 ? 0 : 1]}`;

function byKind(parts: Part[]) {
  const m = new Map<ShapeKind, Part[]>();
  for (const p of parts) (m.get(p.shape.kind) ?? m.set(p.shape.kind, []).get(p.shape.kind)!).push(p);
  return [...m];
}

/** "Select all" chips when nothing is selected; "only" chips when the selection is mixed. */
export function KindChips({ within }: { within?: string[] }) {
  const project = useStore((s) => s.project);
  const select = useStore((s) => s.select);
  const kinds = byKind((within ? partsIn(project, within) : partsInOrder(project)).filter((p) => !p.cutFrom));
  if (!kinds.length || (within && kinds.length < 2)) return null;
  return (
    <div className="chip-row">
      {kinds.map(([k, parts]) => (
        <button key={k} className="chip" title={within ? `Keep only the ${ONE[k][1]} selected` : `Select every ${ONE[k][0]} in the model`} onClick={() => select(parts.map((p) => p.id))}>
          <Icon name={k} size={12} /> {count(parts.length, k)}
        </button>
      ))}
    </div>
  );
}

/** A part with the same shape and sizes as others: pick them all. */
export function SelectAlike({ part }: { part: Part }) {
  const project = useStore((s) => s.project);
  const alike = useMemo(() => {
    const key = (p: Part) => JSON.stringify([p.shape, p.shell.hollow ? p.shell : null, !!p.cutFrom, p.holes?.map((h) => [h.shape, h.position, h.rotation])]), k = key(part);
    return partsInOrder(project).filter((p) => p.shape.kind === part.shape.kind && key(p) === k).map((p) => p.id);
  }, [project, part]);
  if (alike.length < 2) return null;
  return <button className="link alike" title="Parts with exactly this shape and size" onClick={() => useStore.getState().select([...alike.filter((id) => id !== part.id), part.id])}>Select all {alike.length} like this</button>;
}

const KINDS: [JointKind, string, string][] = [
  ['fused', 'One piece', 'Printed, welded or cast together'], ['bonded', 'Glue', 'Held by glue where they touch'], ['bolted', 'Bolt', '2 × M3 each; change it per part under Connections'],
];

/** What the selected parts touch, most-touched first: other selected parts and parts outside the selection. */
function touchedBy(p: Project, ids: string[]): { id: string; n: number }[] {
  const inside = new Set(partsIn(p, ids).filter((x) => !x.cutFrom).map((x) => x.id)), n = new Map<string, number>();
  for (const [a, b] of touchingPairs(p)) { if (inside.has(a)) n.set(b, (n.get(b) ?? 0) + 1); if (inside.has(b)) n.set(a, (n.get(a) ?? 0) + 1); }
  return [...n].map(([id, c]) => ({ id, n: c })).sort((x, y) => y.n - x.n);
}

export function ConnectMany({ ids }: { ids: string[] }) {
  const project = useStore((s) => s.project);
  const still = useSettledProject();
  const [chosen, setChosen] = useState<string | null>(null);
  const [kind, setKind] = useState<JointKind>('fused');
  const { connectAll, disconnectAll, bridgeWithStrut, setNotice } = useStore.getState();
  const parts = useMemo(() => partsIn(project, ids).filter((p) => !p.cutFrom), [project, ids]);
  const touched = useMemo(() => touchedBy(still, ids), [still, ids]);
  const outside = touched.map((t) => project.nodes[t.id]).filter((n): n is Part => n?.type === 'part' && !parts.some((p) => p.id === n.id));
  // join to: your choice, else the part most of them touch (the cone, for a ring of blades: selected or not),
  // else the last one selected
  const last = parts[parts.length - 1], best = touched[0], lastN = touched.find((t) => t.id === last?.id)?.n ?? 0;
  const guess = best && best.n > lastN ? best.id : last?.id;
  const target = [...parts, ...outside].find((p) => p.id === chosen) ?? [...parts, ...outside].find((p) => p.id === guess) ?? last;
  if (parts.length < 2 || !target) return null;
  const others = parts.filter((p) => p.id !== target.id);
  const inside = new Set([...parts, target].map((p) => p.id));
  const joints = (project.joints ?? []).filter((j) => inside.has(j.a) && inside.has(j.b) && isRigidJoint(j.kind));
  const joined = new Set(joints.filter((j) => (j.a === target.id || j.b === target.id) && j.kind === kind).map((j) => (j.a === target.id ? j.b : j.a)));
  const name = (id: string) => project.nodes[id]?.name ?? '?';
  const run = () => {
    const r = connectAll(others.map((p) => p.id), target.id, kind);
    const left = r.apart.length ? ` ${r.apart.slice(0, 4).map(name).join(', ')}${r.apart.length > 4 ? ` and ${r.apart.length - 4} more` : ''} ${r.apart.length === 1 ? "doesn't" : "don't"} touch it, so ${r.apart.length === 1 ? "it can't" : "they can't"} be joined: move ${r.apart.length === 1 ? 'it' : 'them'} against it first.` : '';
    setNotice(`${r.joined ? `${r.joined} part${r.joined === 1 ? '' : 's'} joined to ${target.name}.` : `Nothing joined to ${target.name}.`}${left}`);
  };
  return (
    <Section title="Connect">
      <label className="field">
        <span className="field-label">Join to</span>
        <select value={target.id} onChange={(e) => setChosen(e.target.value)}>
          {outside.length > 0 && <optgroup label="They touch">{outside.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>}
          <optgroup label="Selected">{parts.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
        </select>
      </label>
      <div className="segmented small">
        {KINDS.map(([k, label, hint]) => <button key={k} className={kind === k ? 'active' : ''} title={hint} onClick={() => setKind(k)}>{label}</button>)}
      </div>
      <div className="button-row">
        <button className="primary" disabled={joined.size === others.length} onClick={run}>
          {joined.size === others.length ? `${others.length === 1 ? 'Joined' : `All ${others.length} joined`} to ${target.name}` : `Join ${others.length === 1 ? others[0].name : `all ${others.length}`} to ${target.name}`}
        </button>
        {joints.length > 0 && <button title="Remove the connections between the selected parts" onClick={() => disconnectAll([...ids, target.id])}>Take apart</button>}
        {parts.length === 2 && joints.length === 0 && <button onClick={() => bridgeWithStrut(parts[0].id, parts[1].id)} title="Adds a rod between the closest points and connects both ends">Bridge with a strut</button>}
      </div>
      <p className="hint small">Each part is joined where it touches {target.name}. Joined parts move together and are one solid thing in Play.</p>
    </Section>
  );
}

const KEEP: [Keep | 'held', string, string][] = [
  ['held', 'Where it’s held', 'The end with the connection stays put (a blade’s root on its hub); the middle when nothing holds it'],
  ['middle', 'Middle', 'Grows the same at both ends'], ['low', '− end', 'The end toward the part’s own −X / −Y / −Z stays put'], ['high', '+ end', 'The end toward the part’s own +X / +Y / +Z stays put'],
];

/** Sizes of all selected parts of one shape: typing sets all, arrows and dragging the label change each by the same amount. */
export function SizesMany({ ids }: { ids: string[] }) {
  const project = useStore((s) => s.project);
  const { resizeMany, updateMany } = useStore.getState();
  const [keep, setKeep] = useState<Keep | 'held'>('held');
  const kinds = byKind(partsIn(project, ids));
  if (!kinds.length) return null;
  return (
    <>
      {kinds.filter(([k, parts]) => DIMS[k].length > 0 && (parts.length > 1 || kinds.length === 1)).map(([k, parts]) => {
        const pids = parts.map((p) => p.id);
        const same = <T,>(f: (p: Part) => T) => parts.every((p) => f(p) === f(parts[0]));
        return (
          <Section key={k} id={`sizes-${k}`} title={`Size of ${parts.length === 1 ? parts[0].name : `all ${count(parts.length, k)}`}`}>
            {DIMS[k].map((d) => (
              <NumberField key={d.key} label={d.label} unit="mm" min={d.min ?? 0.01} value={dimValue(parts[0].shape, d.key)} mixed={!same((p) => dimValue(p.shape, d.key))}
                title="Type a size to give it to all; type +5 or −5 (or use ↑ ↓, or drag the label) to change each by that much"
                onChange={(v) => resizeMany(pids, d.key, { to: v }, keep)} onStep={(by) => resizeMany(pids, d.key, { by }, keep)} />
            ))}
            <div className="field"><span className="field-label">Stays in place</span>
              <div className="chip-row">{KEEP.map(([id, label, hint]) => <button key={id} className={`chip ${keep === id ? 'on' : ''}`} title={hint} onClick={() => setKeep(id)}>{label}</button>)}</div>
            </div>
            <Toggle label="Hollow" checked={parts.every((p) => p.shell.hollow)} onChange={(v) => updateMany(pids, { shell: { ...parts[0].shell, hollow: v } })} />
            {parts.every((p) => p.shell.hollow) && <NumberField label="Wall thickness" unit="mm" min={0.05} step={0.5} value={parts[0].shell.wall} mixed={!same((p) => p.shell.wall)} onChange={(v) => useStore.getState().commit((q) => { for (const id of pids) { const n = q.nodes[id]; if (n.type === 'part') n.shell = { ...n.shell, wall: v }; } })} />}
          </Section>
        );
      })}
    </>
  );
}

export function MaterialMany({ ids }: { ids: string[] }) {
  const project = useStore((s) => s.project);
  const materials = useMaterials();
  const parts = partsIn(project, ids).filter((p) => !p.cutFrom);
  if (parts.length < 2) return null;
  const same = parts.every((p) => p.materialId === parts[0].materialId);
  return (
    <Section id="material-many" title="Material of all">
      <label className="field">
        <span className="field-label">Material</span>
        <select value={same ? parts[0].materialId : ''} onChange={(e) => useStore.getState().updateMany(parts.map((p) => p.id), { materialId: e.target.value })}>
          {!same && <option value="" disabled>mixed</option>}
          {MATERIAL_CATEGORIES.map((cat) => {
            const list = materials.list.filter((m) => m.category === cat);
            return list.length ? <optgroup key={cat} label={cat}>{list.map((m) => <option key={m.id} value={m.id}>{m.name}{m.custom ? ' (custom)' : ''}</option>)}</optgroup> : null;
          })}
        </select>
      </label>
    </Section>
  );
}

/** Two things selected, one round and one with a round hole: put one in the other with a gap you choose. */
export function FitInside({ ids }: { ids: string[] }) {
  const project = useStore((s) => s.project);
  const [swap, setSwap] = useState(false);
  const [gapText, setGap] = useState<number | null>(null);
  const [change, setChange] = useState<'hole' | 'rod' | 'none'>('hole');
  const [centre, setCentre] = useState(true);
  const two = ids.length === 2 ? ids : null;
  const options = two ? [fitOf(project, two[0], two[1]), fitOf(project, two[1], two[0])].filter((f) => !!f) : [];
  if (!options.length) return null;
  // both could go in the other (two tubes): the thinner one is the rod
  const fit = [...options].sort((a, b) => b.gap - a.gap)[swap && options.length > 1 ? 1 : 0];
  const rod = project.nodes[fit.rod] as Part, host = project.nodes[fit.bore.owner] as Part, r = rodRadius(rod)!, mm = (v: number) => +v.toFixed(2);
  const gap = gapText ?? (fit.gap > 0.01 ? mm(fit.gap) : 0.5);
  const inLine = fit.off < 0.02 && fit.tilt < 0.05;
  const now = fit.gap < 0 ? `${rod.name} is Ø${mm(2 * r)}, the hole Ø${mm(2 * fit.bore.radius)}: it doesn't go in.`
    : inLine ? `Centred, ${mm(fit.gap)} mm free all round.`
    : fit.tilt > 0.05 ? `Not in line yet (${fit.tilt.toFixed(1)}° apart).`
    : `${mm(fit.off)} mm off centre: ${fit.off < fit.gap ? `${mm(fit.gap - fit.off)} mm free at the tightest side` : 'it runs into the wall'}.`;
  return (
    <Section title="Fit inside">
      <p className="hint small" role="status">{now}</p>
      <NumberField label="Gap all round" unit="mm" min={0} step={0.1} value={gap} onChange={setGap} title="The free space on each side: the hole is the rod plus twice this" />
      <div className="field"><span className="field-label">Change</span>
        <div className="chip-row">
          <button className={`chip ${change === 'hole' ? 'on' : ''}`} onClick={() => setChange('hole')} title={fit.bore.cut || fit.bore.hole ? 'The hole becomes as wide as needed' : 'The tube becomes wider or narrower; its wall keeps its thickness'}>the hole → Ø{mm(2 * (r + gap))}</button>
          <button className={`chip ${change === 'rod' ? 'on' : ''}`} onClick={() => setChange('rod')}>{rod.name} → Ø{mm(Math.max(0, 2 * (fit.bore.radius - gap)))}</button>
          <button className={`chip ${change === 'none' ? 'on' : ''}`} onClick={() => setChange('none')} title="Only line them up">nothing</button>
        </div>
      </div>
      <Toggle label="Middle to middle" hint="Off: it keeps its place along the hole and is only put on its axis" checked={centre} onChange={setCentre} />
      <div className="button-row">
        <button className="primary" onClick={() => { const e = useStore.getState().fitInside(rod.id, host.id, gap, change, centre); useStore.getState().setNotice(e ?? `${rod.name} sits in ${host.name} with ${change === 'none' ? mm(fit.gap) : gap} mm free all round.`); }}><Icon name="fit" size={14} /> Put {rod.name} in {host.name}</button>
        {options.length > 1 && <button onClick={() => setSwap(!swap)}>Swap</button>}
      </div>
    </Section>
  );
}
