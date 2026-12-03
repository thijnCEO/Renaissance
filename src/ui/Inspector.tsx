import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../app/store';
import { useMass, useMaterials, useKernel, useSettledProject } from '../app/derived';
import { KStat } from './Why';
import { ConnectionsSection, StrengthSection, MultiTools } from './Connections';
import { ConnectMany, FitInside, KindChips, MaterialMany, SelectAlike, SizesMany } from './Many';
import { ComponentSection } from './Components';
import { LineInspector, LinesSection, useLinePick } from './Lines';
import { SpringsSection, TorsionSection } from './Springs';
import { SectionsSection } from './Sections';
import { turnedLength, turnedRadius } from '../core/turned';
import { PatternSection } from './Pattern';
import { WarpSection } from './WarpSection';
import { nodeMassProps } from '../core/massProperties';
import { MATERIAL_CATEGORIES, specificStiffness, specificStrength, type Material } from '../core/materials';
import type { Part, Group, SceneNode } from '../core/model';
import { removedByCut, removedByHole } from '../core/cuts';
import { pairFriction, SURFACE_LABEL, type SurfaceCondition } from '../core/friction';
import { touchingPairs } from '../viewport/contacts';
import { isRigidJoint } from '../core/model';
import { overlapsOf } from '../viewport/interference';
import { defaultShape, shapeExtents, profileSection, sectionStats, type Shape, type Shell, type ProfileShape } from '../core/shapes';
import { radialWall, withInner, withOuter } from '../core/shapesWall';
import { NumberField, Vec3Field, Toggle, Section, Stat } from './fields';
import { mass as fmtMass, volume as fmtVol, fixed } from './format';
import { MaterialDialog } from './MaterialDialog';
import { Icon } from './icons';

export function Inspector() {
  const selection = useStore((s) => s.selection);
  const project = useStore((s) => s.project);
  const line = useLinePick((s) => s.id);
  if (selection.length === 0 && line && project.lines?.some((l) => l.id === line)) return <LineInspector id={line} />;
  if (selection.length === 0) return <NothingSelected />;
  if (selection.length > 1) return <MultiSelection ids={selection} />;
  const node = project.nodes[selection[0]];
  if (!node) return <NothingSelected />;
  return node.type === 'part' ? <PartInspector part={node} /> : <GroupInspector group={node} />;
}

function NothingSelected() {
  const { total } = useMass();
  const count = Object.values(useStore((s) => s.project).nodes).filter((n) => n.type === 'part').length;
  return (
    <div className="inspector">
      <Section title="Project">
        <Stat label="Parts" value={count} />
        <Stat label="Total mass" value={fmtMass(total.mass)} />
        <Stat label="Centre of mass" value={total.com.map((c) => fixed(c * 1000, 4)).join(', ') + ' mm'} />
      </Section>
      <Section title="Select all">
        <KindChips />
      </Section>
      <p className="hint">Click a part to edit its shape, material and position. ⌘-click picks several; in the list, ⇧-click picks everything in between.</p>
    </div>
  );
}

function MultiSelection({ ids }: { ids: string[] }) {
  const { groupSelection, deleteNodes, duplicate } = useStore.getState();
  return (
    <div className="inspector">
      <Section id="selected" title={`${ids.length} items selected`}>
        <p className="hint small">Drag the handles to move or rotate them together. Grouping is optional.</p>
        <div className="button-row">
          <button onClick={groupSelection}><Icon name="group" size={14} /> Group</button>
          <button onClick={() => duplicate(ids)}><Icon name="duplicate" size={14} /> Duplicate</button>
          <FocusButton ids={ids} />
          <button className="danger" onClick={() => deleteNodes(ids)}><Icon name="trash" size={14} /> Delete</button>
        </div>
        <KindChips within={ids} />
        <QuarterTurns />
      </Section>
      <FitInside key={ids.join()} ids={ids} />
      <ConnectMany ids={ids} />
      <SizesMany ids={ids} />
      <MaterialMany ids={ids} />
      <MultiTools ids={ids} />
      <PatternSection ids={ids} />
    </div>
  );
}

function ResetButton({ title, onClick }: { title: string; onClick: () => void }) {
  return <button className="icon-button reset" title={title} onClick={onClick}><Icon name="reset" size={13} /></button>;
}

function BodyLine({ node }: { node: SceneNode }) {
  const bodyOf = useStore((s) => s.bodyOf);
  const project = useStore((s) => s.project);
  const body = bodyOf(node.id);
  const isBody = body === node.id;
  if (node.type === 'part' && node.cutFrom) return <div className="body-line">Empty space — it removes material and moves with the parts it cuts.</div>;
  return (
    <div className="body-line">
      {isBody
        ? <>Independent body — moves on its own and can collide with others.</>
        : <>In <button className="link" onClick={() => useStore.getState().select([body])}>{project.nodes[body]?.name}</button></>}
    </div>
  );
}

/** Typing only changes the text here; the part is renamed once, on Enter or when you click away (one undo step). */
function NameInput({ id, name }: { id: string; name: string }) {
  const [text, setText] = useState(name);
  useEffect(() => setText(name), [name]);
  const finish = () => { const t = text.trim(); if (t && t !== name) useStore.getState().updateNode(id, { name: t }); else setText(name); };
  const latest = useRef(finish);
  latest.current = finish;
  return (
    <input className="name-input" value={text} aria-label="Name"
      onFocus={(e) => e.target.select()}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => latest.current()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        if (e.key === 'Escape') { latest.current = () => setText(name); (e.target as HTMLInputElement).blur(); }
      }} />
  );
}

function CommonHeader({ node }: { node: SceneNode }) {
  const { deleteNodes, duplicate, ungroup } = useStore.getState();
  return (
    <>
    <div className="inspector-header">
      <NameInput key={node.id} id={node.id} name={node.name} />
      <button className="icon-button" title="Duplicate (⌘D)" onClick={() => duplicate([node.id])}><Icon name="duplicate" size={14} /></button>
      {node.type === 'group' && <button className="icon-button" title="Ungroup — keep the parts (⇧⌘G)" onClick={() => ungroup([node.id])}><Icon name="ungroup" size={14} /></button>}
      <button className="icon-button danger" title="Delete (⌫)" onClick={() => deleteNodes([node.id])}><Icon name="trash" size={14} /></button>
    </div>
    <BodyLine node={node} />
    <div className="button-row pad"><FocusButton ids={[node.id]} /></div>
    </>
  );
}

function TransformSection({ node }: { node: SceneNode }) {
  const project = useStore((s) => s.project);
  const { updateNode, reparent } = useStore.getState();
  const groups = Object.values(project.nodes).filter((n): n is Group => n.type === 'group' && n.id !== node.id);
  return (
    <Section title="Placement" right={<ResetButton title="Reset position and rotation" onClick={() => updateNode(node.id, { position: [0, 0, 0], rotation: [0, 0, 0] })} />}>
      <Vec3Field label="Position" unit="mm" value={node.position} onChange={(v) => updateNode(node.id, { position: v })} />
      <Vec3Field label="Rotation" unit="°" step={5} value={node.rotation} onChange={(v) => updateNode(node.id, { rotation: v })} />
      <QuarterTurns />
      <label className="field">
        <span className="field-label">Attached to</span>
        <select value={node.parentId ?? ''} onChange={(e) => reparent(node.id, e.target.value || null)}>
          <option value="">— Nothing (top level) —</option>
          {groups.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
      </label>
      <p className="hint small">Positions are relative to the group a part is attached to. Moving a group moves everything in it.</p>
    </Section>
  );
}

/** Right angles in one click, for one thing or everything selected together. */
function QuarterTurns() {
  const { turnSelection, straighten } = useStore.getState();
  return (
    <div className="field"><span className="field-label">Turn 90°</span>
      <div className="chip-row">
        {(['X', 'Y', 'Z'] as const).map((ax, i) => (
          <button key={ax} className="chip" title={`Turn 90° about ${ax} (⌥${ax}); ⇧-click turns the other way`} onClick={(e) => turnSelection(i as 0 | 1 | 2, e.shiftKey ? -90 : 90)}><span className={`axis axis-${ax.toLowerCase()}`}>{ax}</span> ↻</button>
        ))}
        <button className="chip" title="Turn it to the nearest right angles" onClick={straighten}>Straighten</button>
      </div>
    </div>
  );
}
/** Work on a few parts with the rest greyed out. */
function FocusButton({ ids }: { ids: string[] }) {
  const focus = useStore((s) => s.focus);
  const { setFocus } = useStore.getState();
  return <button title="Only these can be clicked and changed; the rest is greyed out (/)" onClick={() => setFocus(focus ? null : ids)}><Icon name="focus" size={14} /> {focus ? 'Show everything' : 'Work on this only'}</button>;
}

/**
 * A profile is any outline stretched along a length. The outline is typed as points (x, y in mm, one pair
 * per line) or generated by a formula — NACA 4-digit airfoils are one formula, not a part type.
 */
function ProfileFields({ part, shape }: { part: Part; shape: ProfileShape }) {
  const set = (patch: Partial<ProfileShape>) => useStore.getState().updateNode(part.id, { shape: { ...shape, ...patch } });
  const o = shape.outline;
  const asText = (pts: [number, number][]) => pts.map(([x, y]) => `${+x.toFixed(2)}, ${+y.toFixed(2)}`).join('\n');
  const [text, setText] = useState(o.from === 'points' ? asText(o.points) : '');
  const st = sectionStats(shape);
  return (
    <>
      <NumberField label="Length (Z)" unit="mm" min={0.01} value={shape.length} onChange={(v) => set({ length: v })} />
      <label className="field">
        <span className="field-label">Outline</span>
        <select value={o.from} onChange={(e) => {
          if (e.target.value === 'points') { const pts = profileSection(shape).filter((_, i, a) => a.length <= 40 || i % Math.ceil(a.length / 40) === 0); setText(asText(pts)); set({ outline: { from: 'points', points: pts } }); }
          else set({ outline: { from: 'naca', code: '2412', chord: st.chord } });
        }}>
          <option value="points">Points (any shape)</option>
          <option value="naca">NACA 4-digit formula</option>
        </select>
      </label>
      {o.from === 'naca' ? (
        <>
          <NumberField label="Chord (X)" unit="mm" min={0.01} value={o.chord} onChange={(v) => set({ outline: { ...o, chord: v } })} />
          <label className="field" title="NACA 4-digit: max camber %, camber position (tenths), thickness %">
            <span className="field-label">NACA code</span>
            <input className="text" value={o.code} maxLength={4} onChange={(e) => /^\d{0,4}$/.test(e.target.value) && set({ outline: { ...o, code: e.target.value } })} onBlur={(e) => e.target.value.length !== 4 && set({ outline: { ...o, code: '0012' } })} />
          </label>
        </>
      ) : (
        <label className="field stacked">
          <span className="field-label">Points: x, y (mm), one per line</span>
          <textarea className="text points" rows={6} value={text} onChange={(e) => {
            setText(e.target.value);
            const pts = e.target.value.split('\n').map((l) => l.split(/[ ,;\t]+/).filter(Boolean).map(Number)).filter((q) => q.length >= 2 && q.every(isFinite)).map((q) => [q[0], q[1]] as [number, number]);
            if (pts.length >= 3) set({ outline: { from: 'points', points: pts } });
          }} />
        </label>
      )}
      <p className="hint small">Measured from its outline: {fixed(st.chord, 4)} mm long in X, {(st.thickness * 100).toFixed(1)} % thick, {(st.camber * 100).toFixed(1)} % camber. Air pushes on its faces like on any other part’s.</p>
    </>
  );
}

function ShapeFields({ part }: { part: Part }) {
  const update = (patch: Partial<Shape>) => useStore.getState().updateNode(part.id, { shape: { ...part.shape, ...patch } as Shape });
  const s = part.shape;
  const n = (label: string, key: string, value: number, hint?: string) => (
    <NumberField key={key} label={label} unit="mm" min={0.01} value={value} title={hint} onChange={(v) => update({ [key]: v } as Partial<Shape>)} />
  );
  switch (s.kind) {
    case 'box': return <>{n('Width (X)', 'width', s.width)}{n('Height (Y)', 'height', s.height)}{n('Depth (Z)', 'depth', s.depth)}{n('Corner radius', 'fillet', s.fillet, 'Rounds every edge and corner')}</>;
    case 'cylinder': return <>{n('Radius', 'radius', s.radius, 'Centre to corner for faceted columns')}{n('Length', 'length', s.length)}<SidesField part={part} /></>;
    case 'cone': return <>{n('Bottom radius', 'radiusBottom', s.radiusBottom)}{n('Top radius', 'radiusTop', s.radiusTop)}{n('Length', 'length', s.length)}<SidesField part={part} /></>;
    case 'sphere': return <>{n('Radius', 'radius', s.radius)}</>;
    case 'torus': return <>{n('Ring radius', 'radius', s.radius, 'Centre of the ring to the centre of the tube')}{n('Tube radius', 'tube', s.tube)}</>;
    case 'capsule': return <>{n('Radius', 'radius', s.radius)}{n('Length', 'length', s.length, 'Tip to tip')}</>;
    case 'profile': return <ProfileFields part={part} shape={s} />;
    case 'stacked': return <><Stat label="Overall" value={shapeExtents(s).map((v) => +v.toFixed(2)).join(' × ') + ' mm'} /></>;
    case 'turned': return <><Stat label="Length" value={`${+turnedLength(s).toFixed(2)} mm`} /><Stat label="Widest" value={`Ø ${+(2 * turnedRadius(s)).toFixed(2)} mm`} /><SidesField part={part} /></>;
  }
}

/** Outside and inside radius of a hollow round part, each on its own (owner #158): change one and the other stays. */
function InsideOutside({ part }: { part: Part }) {
  const w = radialWall(part.shape, part.shell);
  if (!w) return null;
  const set = (r: { shape: Shape; shell: Shell } | null) => { if (r) useStore.getState().updateNode(part.id, { shape: r.shape, shell: r.shell }); };
  const corner = w.sides ? ' (centre to corner)' : '';
  return (
    <>
      <NumberField label="Outside radius" unit="mm" min={0.05} step={0.5} value={+w.outer.toFixed(3)} title={`The inside stays where it is; the wall gets thicker or thinner${corner}`} onChange={(v) => set(withOuter(part.shape, part.shell, v))} />
      <NumberField label="Inside radius" unit="mm" min={0} step={0.5} value={+w.inner.toFixed(3)} title={`The outside stays where it is; the wall gets thinner or thicker${corner}`} onChange={(v) => set(withInner(part.shape, part.shell, v))} />
      {part.shape.kind === 'cylinder' && !part.shell.openEnds && <p className="hint small">Closed ends are as thick as the wall, so a thicker wall also makes the ends thicker.</p>}
    </>
  );
}

const SHAPE_LABEL: Record<string, string> = { box: 'Box', cylinder: 'Cylinder', cone: 'Cone', sphere: 'Sphere', torus: 'Torus', capsule: 'Capsule', profile: 'Profile', turned: 'Turned, with sections', stacked: 'Block with sections' };

const SIDE_PRESETS = [0, 3, 4, 5, 6, 8, 12];

/** Round, or a faceted column / pyramid with N flat sides. */
function SidesField({ part }: { part: Part }) {
  if (part.shape.kind !== 'cylinder' && part.shape.kind !== 'cone' && part.shape.kind !== 'turned') return null;
  const sides = part.shape.sides ?? 0;
  const set = (v: number) => useStore.getState().updateNode(part.id, { shape: { ...part.shape, sides: v } as Shape });
  return (
    <div className="field sides-field">
      <span className="field-label">Sides</span>
      <div className="chip-row">
        {SIDE_PRESETS.map((n) => (
          <button key={n} className={`chip ${sides === n ? 'on' : ''}`} onClick={() => set(n)} title={n ? `${n} flat sides` : 'Perfectly round'}>
            {n ? n : '○'}
          </button>
        ))}
        <NumberField value={sides} min={0} onChange={(v) => set(v >= 3 ? Math.min(64, Math.round(v)) : 0)} />
      </div>
    </div>
  );
}

/**
 * Material or empty space. Any shape can become a cut: a cylinder becomes a drilled hole, a box a
 * groove or slot. It removes material from the parts it was cut into — their mass, look, collision
 * check and Play shape all change, exactly as drilling would (core/cuts.ts).
 */
function CutSection({ part }: { part: Part }) {
  const project = useStore((s) => s.project);
  const { updateNode, setNotice } = useStore.getState();
  const materials = useMaterials();
  const isCut = !!part.cutFrom;
  const still = useSettledProject();
  // parts this solid is sunk into and not joined to (a joint overlaps on purpose)
  const inside = useMemo(() => {
    if (isCut || still.nodes[part.id] !== part) return [];
    const joined = new Set((still.joints ?? []).filter((j) => isRigidJoint(j.kind) && (j.a === part.id || j.b === part.id)).map((j) => (j.a === part.id ? j.b : j.a)));
    return overlapsOf(still, part.id).filter((id) => !joined.has(id) && removedByCut(still, part.id, id, [id]) * 1e9 > 1);
  }, [still, part, isCut]);
  const makeCut = (on: boolean) => {
    if (!on) return updateNode(part.id, { cutFrom: undefined });
    const into = overlapsOf(project, part.id);
    updateNode(part.id, { cutFrom: into });
    setNotice(into.length
      ? `Now empty space: removes material from ${into.map((id) => project.nodes[id]?.name ?? id).join(', ')}.`
      : 'Now empty space — move it into a part, then tick that part below to cut it.');
  };
  if (!isCut) {
    return (
      <Section title="Material or empty space">
        <Toggle label="Empty space (cut)" checked={false} hint="Turns this shape into a hole, groove or cut-out. It removes material from the parts it overlaps: a cylinder through a part is a drilled hole. Mass, looks, collisions and Play all follow." onChange={makeCut} />
        {inside.length > 0 && (
          <div className="button-row">
            <button title="Makes a pocket of exactly this shape in the parts it overlaps, and keeps this part: a battery sunk into foam" onClick={() => {
              const done = useStore.getState().applyCut(part.id, { into: inside, keep: true });
              setNotice(done.length ? `${done.map((id) => project.nodes[id]?.name).join(', ')} now ${done.length > 1 ? 'have' : 'has'} a pocket that ${part.name} fits in exactly.` : 'Nothing to cut there.');
            }}>Cut its shape out of {inside.length === 1 ? project.nodes[inside[0]]?.name : `${inside.length} parts`}</button>
          </div>
        )}
      </Section>
    );
  }
  const candidates = [...new Set([...part.cutFrom!, ...overlapsOf(project, part.id)])].filter((id) => project.nodes[id]?.type === 'part');
  return (
    <Section title="Empty space (cut)">
      <Toggle label="Empty space (cut)" checked hint="Switch off to make this shape solid material again." onChange={makeCut} />
      <p className="hint small">Removes material from the ticked parts — like drilling or milling them. It has no mass and never collides.</p>
      {part.cutFrom!.length > 0 && (
        <div className="button-row">
          <button className="primary" title="The hole becomes part of what it cuts and this pink shape is gone. You can take it out again under the part’s Holes." onClick={() => {
            const done = useStore.getState().applyCut(part.id);
            setNotice(done.length ? `The hole is now part of ${done.map((id) => project.nodes[id]?.name).join(', ')}.` : 'It doesn’t reach into the ticked parts, so there is no hole to keep.');
          }}>Apply: keep the hole, drop this shape</button>
        </div>
      )}
      {candidates.length === 0 && <p className="hint small">It doesn't overlap any part yet. Move it into the part you want to cut.</p>}
      {candidates.filter((id) => part.cutFrom!.includes(id)).map((id) => {
        const target = project.nodes[id] as Part;
        const r = removedByCut(project, part.id, id);
        const m = materials.get(target.materialId);
        return (
          <Toggle
            key={id}
            label={target.name}
            checked
            hint={`Removes ${fixed(r * 1e9, 3)} mm³ (${fmtMass(r * (m?.density ?? 0))} of ${m?.name ?? 'material'}). Why? Removed volume = the overlap of this shape with the part; mass = that volume × the material's density.`}
            onChange={() => updateNode(part.id, { cutFrom: part.cutFrom!.filter((x) => x !== id) })}
          />
        );
      })}
      {candidates.some((id) => !part.cutFrom!.includes(id)) && (
        <p className="hint small">Also passes through these, without cutting them — like a pin sitting in the hole. Tick one to cut it too.</p>
      )}
      {candidates.filter((id) => !part.cutFrom!.includes(id)).map((id) => (
        <Toggle key={id} label={(project.nodes[id] as Part).name} checked={false} onChange={() => updateNode(part.id, { cutFrom: [...part.cutFrom!, id] })} />
      ))}
    </Section>
  );
}


/**
 * How the part's surface is prepared, and the friction it has with every part it touches. Friction belongs
 * to the pair of surfaces (core/friction.ts); Play uses exactly these numbers for each contact.
 */
/** Holes that belong to the part (applied cuts): each can be resized, taken out as a shape again, or filled. */
function HolesSection({ part }: { part: Part }) {
  const project = useStore((s) => s.project);
  const materials = useMaterials();
  const { takeOutHole, fillHole, commit } = useStore.getState();
  if (!part.holes?.length) return null;
  const density = materials.get(part.materialId)?.density ?? 0;
  const set = (id: string, key: string, v: number) => commit((p) => { const h = (p.nodes[part.id] as Part).holes?.find((x) => x.id === id); if (h) h.shape = { ...h.shape, [key]: v } as Shape; });
  return (
    <Section id="Holes" title={`Holes (${part.holes.length})`}>
      {part.holes.map((h) => (
        <div key={h.id} className="joint-row">
          <div className="joint-head">
            <span><Icon name={h.shape.kind} size={12} /> {h.name}</span>
            <span className="row-mass" title="The mass this hole takes away, on its own">−{fmtMass(removedByHole(project, part.id, h.id) * density)}</span>
          </div>
          {h.shape.kind === 'cylinder' && <NumberField label="Radius" unit="mm" min={0.05} step={0.5} value={h.shape.radius} onChange={(v) => set(h.id, 'radius', v)} />}
          <div className="button-row">
            <button className="ghost" title="Makes it a cutting shape of its own again, to move or turn it" onClick={() => takeOutHole(part.id, h.id)}>Take out to move</button>
            <button className="ghost" onClick={() => fillHole(part.id, h.id)}>Fill</button>
          </div>
        </div>
      ))}
    </Section>
  );
}

function SurfaceSection({ part }: { part: Part }) {
  const project = useStore((s) => s.project);
  const materials = useMaterials();
  const { updateNode, openConcept } = useStore.getState();
  const [why, setWhy] = useState<string | null>(null);
  const still = useSettledProject();
  const touching = useMemo(() => touchingPairs(still, part.id).map(([a, b]) => (a === part.id ? b : a)).filter((id) => project.nodes[id]?.type === 'part'), [still, project, part.id]);
  const joined = new Set((project.joints ?? []).filter((j) => isRigidJoint(j.kind) && (j.a === part.id || j.b === part.id)).map((j) => (j.a === part.id ? j.b : j.a)));
  const sliding = touching.filter((id) => !joined.has(id));
  const me = materials.get(part.materialId);
  return (
    <Section title="Surface & friction" right={<button className="link" onClick={() => openConcept('friction')}>What is friction?</button>}>
      <label className="field">
        <span className="field-label">Surface</span>
        <select value={part.surface ?? 'dry'} onChange={(e) => updateNode(part.id, { surface: e.target.value === 'dry' ? undefined : (e.target.value as SurfaceCondition) })}>
          {(Object.keys(SURFACE_LABEL) as SurfaceCondition[]).map((k) => <option key={k} value={k}>{SURFACE_LABEL[k]}</option>)}
        </select>
      </label>
      {sliding.length === 0 && <p className="hint small">Touches nothing it could slide on. Friction is shown here for every part it rests on or rubs against.</p>}
      {sliding.map((id) => {
        const other = project.nodes[id] as Part;
        const f = pairFriction(me, materials.get(other.materialId), part.surface ?? 'dry', other.surface ?? 'dry');
        return (
          <div key={id} className="friction-row">
            <div className="stat">
              <span>On {other.name}</span>
              <strong>μ {f.static.toFixed(2)} · {f.kinetic.toFixed(2)}{f.derived ? ' est.' : ''}</strong>
            </div>
            <button className="link" onClick={() => setWhy(why === id ? null : id)}>{why === id ? 'Hide' : 'Why?'}</button>
            {why === id && <p className="hint small">{f.why}</p>}
          </div>
        );
      })}
      {sliding.length > 0 && <p className="hint small">First number: grip before it starts to slide (static). Second: drag while sliding (kinetic). Parts fused, glued, bolted or press-fit to it don't slide, so they aren't listed.</p>}
    </Section>
  );
}

function PartInspector({ part }: { part: Part }) {
  const { updateNode } = useStore.getState();
  const materials = useMaterials();
  const { parts } = useMass();
  const mp = parts[part.id];
  const mat = materials.get(part.materialId);
  const [dialog, setDialog] = useState(false);
  const canOpen = part.shape.kind === 'cylinder' || part.shape.kind === 'cone' || part.shape.kind === 'turned';
  const effDensity = mp && mp.volume > 0 ? mp.mass / mp.volume : 0;

  return (
    <div className="inspector">
      <CommonHeader node={part} />
      <LinesSection partId={part.id} />
      <SpringsSection partId={part.id} />
      <TorsionSection partId={part.id} />

      <Section title={`Shape · ${SHAPE_LABEL[part.shape.kind]}`} right={<ResetButton title="Reset shape to defaults" onClick={() => updateNode(part.id, { shape: defaultShape(part.shape.kind), shell: { hollow: false, wall: 2, openEnds: false } })} />}>
        <ShapeFields part={part} />
        <SelectAlike part={part} />
        <Toggle
          label="Hollow"
          checked={part.shell.hollow}
          hint="Hollow parts are a shell with a wall thickness — like a tube or a moulded casing."
          onChange={(v) => updateNode(part.id, { shell: { ...part.shell, hollow: v } })}
        />
        {part.shell.hollow && (
          <>
            <InsideOutside part={part} />
            <NumberField label="Wall thickness" unit="mm" min={0.05} step={0.5} value={part.shell.wall} title="The outside stays; the inside moves" onChange={(v) => updateNode(part.id, { shell: { ...part.shell, wall: v } })} />
            {canOpen && <Toggle label="Open ends (tube)" checked={part.shell.openEnds} onChange={(v) => updateNode(part.id, { shell: { ...part.shell, openEnds: v } })} />}
            {part.shape.kind === 'profile' && <p className="hint small">A hollow profile is a thin skin, open at both ends (no ribs or spar) — add those as separate parts.</p>}
          </>
        )}
      </Section>

      <SectionsSection part={part} />
      <HolesSection part={part} />
      <CutSection part={part} />
      {!part.cutFrom && <WarpSection part={part} />}

      {!part.cutFrom && <Section title="Material" right={<><button className="link" onClick={() => setDialog(true)}><Icon name="plus" size={12} /> Custom</button><ResetButton title="Reset material" onClick={() => updateNode(part.id, { materialId: 'al-6061-t6', massOverride: null })} /></>}>
        <label className="field">
          <span className="field-label">Material</span>
          <select value={part.materialId} onChange={(e) => updateNode(part.id, { materialId: e.target.value })}>
            {MATERIAL_CATEGORIES.map((cat) => {
              const list = materials.list.filter((m) => m.category === cat);
              return list.length ? (
                <optgroup key={cat} label={cat}>
                  {list.map((m) => <option key={m.id} value={m.id}>{m.name}{m.custom ? ' (custom)' : ''}</option>)}
                </optgroup>
              ) : null;
            })}
          </select>
        </label>
        {mat && <MaterialCard m={mat} />}
        <Toggle
          label="Use known mass instead"
          checked={part.massOverride != null}
          hint="For bought components (batteries, motors): enter the mass from the datasheet. Shape still sets the volume and centre of mass."
          onChange={(v) => updateNode(part.id, { massOverride: v ? Math.round((mp?.mass ?? 0.1) * 1000) / 1000 : null })}
        />
        {part.massOverride != null && (
          <NumberField label="Known mass" unit="g" min={0} value={Math.round(part.massOverride * 1e6) / 1000} onChange={(v) => updateNode(part.id, { massOverride: v / 1000 })} />
        )}
      </Section>}

      <TransformSection node={part} />
      {!part.cutFrom && <SurfaceSection part={part} />}
      {!part.cutFrom && <ConnectionsSection part={part} />}
      {!part.cutFrom && <StrengthSection part={part} />}
      <PatternSection ids={[part.id]} />

      {mp && (
        <Section title="Calculated · click a value for “why?”">
          <KStat label="Mass" entity={part.id} k="m" />
          <KStat label="Material volume" entity={part.id} k="V0" />
          {part.massOverride != null && <Stat label="Effective density" value={`${fixed(effDensity, 4)} kg/m³`} />}
          <KStat label="Centre of mass" entity={part.id} k="com" hint="World coordinates" />
          <KStat label="Weight" entity={part.id} k="W" />
        </Section>
      )}

      <Section title="In this environment">
        <KStat label="Temperature" entity={part.id} k="T" />
        <StateRow id={part.id} />
        <KStat label="Size change" entity={part.id} k="scale" hint="1 = drawn size. Above 1: grown with heat." />
        <KStat label="Stiffness now" entity={part.id} k="E" />
        <KStat label="Strength now" entity={part.id} k="strength" />
      </Section>

      {dialog && <MaterialDialog base={mat} onClose={() => setDialog(false)} onCreate={(m) => { useStore.getState().addCustomMaterial(m); updateNode(part.id, { materialId: m.id }); setDialog(false); }} />}
    </div>
  );
}

const STATE_COPY: Record<string, { label: string; tone: 'ok' | 'warn' | 'danger' | 'info' }> = {
  solid: { label: 'Solid', tone: 'ok' }, softening: { label: 'Softening', tone: 'warn' }, melted: { label: 'Melted', tone: 'danger' },
  decomposing: { label: 'Decomposing', tone: 'danger' }, frozen: { label: 'Frozen', tone: 'info' }, liquid: { label: 'Liquid', tone: 'info' },
  boiling: { label: 'Boiling', tone: 'danger' }, runaway: { label: 'Thermal runaway risk', tone: 'danger' },
};

function StateRow({ id }: { id: string }) {
  const kernel = useKernel();
  const setWhy = useStore((s) => s.setWhy);
  const state = kernel.tryGet(id, 'state') as string | undefined;
  if (!state) return null;
  const next = kernel.tryGet(id, 'next') as string | undefined;
  const margin = kernel.tryGet(id, 'margin') as number | undefined;
  const c = STATE_COPY[state] ?? { label: state, tone: 'info' };
  return (
    <div className="stat">
      <span>State</span>
      <button className={`state-pill ${c.tone}`} onClick={() => setWhy(`${id}.state`)} title="Why?">
        {c.label}{next && margin != null && isFinite(margin) ? ` · ${next} (${Math.round(margin)} °C away)` : ''}
      </button>
    </div>
  );
}

function MaterialCard({ m }: { m: Material }) {
  const ss = specificStrength(m);
  return (
    <div className="material-card">
      <div className="material-name"><span className="swatch" style={{ background: m.color }} />{m.name}</div>
      <div className="material-grid">
        <Stat label="Density" value={`${fixed(m.density, 4)} kg/m³`} />
        <Stat label="Stiffness (E)" value={`${fixed(m.youngsModulus, 3)} GPa`} />
        {m.yieldStrength != null && <Stat label="Yield strength" value={`${m.yieldStrength} MPa`} />}
        {m.tensileStrength != null && <Stat label="Tensile strength" value={`${m.tensileStrength} MPa`} />}
        <Stat label="Specific stiffness" value={`${fixed(specificStiffness(m), 3)} MN·m/kg`} hint="E/ρ — higher is better for light, stiff structures" />
        {ss != null && <Stat label="Specific strength" value={`${fixed(ss, 3)} kN·m/kg`} hint="Strength/ρ — higher is better for light, strong structures" />}
        {m.thermalConductivity != null && <Stat label="Thermal conductivity" value={`${m.thermalConductivity} W/m·K`} />}
        {m.maxServiceTemp != null && <Stat label="Max service temp" value={`${m.maxServiceTemp} °C`} />}
      </div>
      {m.notes && <p className="hint small">{m.notes}</p>}
    </div>
  );
}

function GroupInspector({ group }: { group: Group }) {
  const project = useStore((s) => s.project);
  const { parts } = useMass();
  const mp = nodeMassProps(project, group.id, parts);
  return (
    <div className="inspector">
      <CommonHeader node={group} />
      <ComponentSection group={group} />
      <Section title="Assembly">
        <Stat label="Mass" value={fmtMass(mp.mass)} />
        <Stat label="Centre of mass" value={mp.com.map((c) => fixed(c * 1000, 4)).join(', ') + ' mm'} />
        <Stat label="Material volume" value={fmtVol(mp.volume)} />
        <Stat label="Contents" value={`${(project.children[group.id] ?? []).length} items`} />
      </Section>
      <TransformSection node={group} />
      <ConnectMany ids={[group.id]} />
      <SizesMany ids={[group.id]} />
      <PatternSection ids={[group.id]} />
      <p className="hint small">Drag parts onto this group in the outliner to attach them.</p>
    </div>
  );
}
