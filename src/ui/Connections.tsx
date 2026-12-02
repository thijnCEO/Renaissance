// Inspector sections for how a part is attached and how strong it is,
// plus the multi-selection tools (connect, bridge with strut, align).

import { useMemo } from 'react';
import { useStore } from '../app/store';
import { useKernel } from '../app/derived';
import type { JointKind, Part, BoltSize } from '../core/model';
import { suggestConnections } from '../viewport/contacts';
import { Section, Toggle, NumberField } from './fields';
import { KStat } from './Why';
import { Icon } from './icons';

const KIND_LABEL: Record<JointKind, string> = { fused: 'One piece (fused / printed together)', bonded: 'Glued / bonded', bolted: 'Bolted / screwed', press: 'Press-fit', hinge: 'Hinge (rotates)', slider: 'Slider (slides)' };
const BOLTS: BoltSize[] = ['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6'];

export function ConnectionsSection({ part }: { part: Part }) {
  const project = useStore((s) => s.project);
  const kernel = useKernel();
  const { connect, disconnect, updateJoint, setSupport, select } = useStore.getState();
  const joints = (project.joints ?? []).filter((j) => j.a === part.id || j.b === part.id);
  const suggestions = useMemo(() => suggestConnections(project, part.id), [project, part.id]);
  const attached = kernel.tryGet(part.id, 'attached') as boolean | undefined;
  const hangsFrom = kernel.tryGet(part.id, 'hangsFrom') as string | undefined;
  const isSupport = hangsFrom === 'it is the support';

  return (
    <Section title="Connections">
      {attached === false && (
        <p className="callout danger">
          Not attached. This part isn’t connected to the rest of its body, so in reality it would fall off. Connect it to a part it touches
          {suggestions.length ? ' (suggested below)' : ', or select it and another part and use “Bridge with strut”'}.
        </p>
      )}
      {isSupport ? (
        <p className="hint small">This part carries the body — loads flow into it. Everything else hangs from it through connections.</p>
      ) : (
        hangsFrom && attached && <p className="hint small">Hangs from <strong>{hangsFrom}</strong>.</p>
      )}
      <Toggle label="Holds up this body (support)" checked={!!isSupport} onChange={(v) => v && setSupport(part.id)}
        hint="The part that is held, mounted or carries the lift. The structure check pulls everything else down onto it." />
      <Toggle label="Fixed in place when playing" checked={!!part.anchored} onChange={(v) => useStore.getState().updateNode(part.id, { anchored: v })}
        hint="Bolted to the world — a table, a wall, a test stand. It won't move in Play mode; everything else can." />

      {joints.map((j) => {
        const other = project.nodes[j.a === part.id ? j.b : j.a];
        return (
          <div key={j.id} className="joint-row">
            <div className="joint-head">
              <button className="link" onClick={() => other && select([other.id])}>{other?.name ?? '?'}</button>
              <button className="icon-button" title="Remove this connection" onClick={() => disconnect(j.id)}><Icon name="close" size={11} /></button>
            </div>
            <div className="joint-controls">
              <select value={j.kind} onChange={(e) => updateJoint(j.id, { kind: e.target.value as JointKind })}>
                {(Object.keys(KIND_LABEL) as JointKind[]).map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
              </select>
              {j.kind === 'bolted' && j.fastener && (
                <>
                  <select value={j.fastener.count} onChange={(e) => updateJoint(j.id, { fastener: { ...j.fastener!, count: Number(e.target.value) } })}>
                    {[1, 2, 3, 4, 6, 8].map((n) => <option key={n} value={n}>{n}×</option>)}
                  </select>
                  <select value={j.fastener.size} onChange={(e) => updateJoint(j.id, { fastener: { ...j.fastener!, size: e.target.value as BoltSize } })}>
                    {BOLTS.map((b) => <option key={b}>{b}</option>)}
                  </select>
                </>
              )}
            </div>
            {(j.kind === 'hinge' || j.kind === 'slider') && <MovingJointControls jointId={j.id} />}
          </div>
        );
      })}
      {!joints.length && !isSupport && <p className="hint small">No connections yet.</p>}

      {suggestions.length > 0 && (
        <div className="suggestions">
          <span className="eyebrow">Touching, not connected</span>
          {suggestions.map(({ a, b }) => {
            const other = project.nodes[a === part.id ? b : a];
            return (
              <div key={a + b} className="suggestion">
                <span>{other?.name}</span>
                <button className="ghost" onClick={() => connect(part.id, other!.id, 'bonded')}>Glue</button>
                <button className="ghost" onClick={() => connect(part.id, other!.id, 'bolted')}>Bolt</button>
              </div>
            );
          })}
        </div>
      )}
    </Section>
  );
}

const AXES: { label: string; v: [number, number, number] }[] = [
  { label: 'X', v: [1, 0, 0] }, { label: 'Y', v: [0, 1, 0] }, { label: 'Z', v: [0, 0, 1] },
];

/** Axis, limits, friction and servo for hinges and sliders. */
function MovingJointControls({ jointId }: { jointId: string }) {
  const j = useStore((s) => (s.project.joints ?? []).find((x) => x.id === jointId));
  const a = useStore((s) => (j ? s.project.nodes[j.a]?.name : ''));
  const { updateJoint } = useStore.getState();
  if (!j) return null;
  const hinge = j.kind === 'hinge';
  const axis = j.axis ?? [0, 1, 0];
  const axisIdx = AXES.findIndex((x) => x.v.every((c, i) => c === axis[i]));
  const unit = hinge ? '°' : 'mm';
  return (
    <div className="moving-joint">
      <div className="field">
        <span className="field-label">{hinge ? 'Turns around' : 'Slides along'}</span>
        <div className="chip-row">
          {AXES.map((x, i) => (
            <button key={x.label} className={`chip ${axisIdx === i ? 'on' : ''}`} onClick={() => updateJoint(jointId, { axis: x.v })} title={`${a}'s own ${x.label} axis`}>
              <span className={`axis axis-${x.label.toLowerCase()}`}>{x.label}</span>
            </button>
          ))}
        </div>
      </div>
      <Toggle label={hinge ? 'Limit how far it turns' : 'Limit how far it slides'} checked={!!j.limits}
        onChange={(v) => updateJoint(jointId, { limits: v ? (hinge ? [-90, 90] : [-50, 50]) : null })} />
      {j.limits && (
        <div className="limit-row">
          <NumberField label="From" unit={unit} value={j.limits[0]} onChange={(v) => updateJoint(jointId, { limits: [v, j.limits![1]] })} />
          <NumberField label="To" unit={unit} value={j.limits[1]} onChange={(v) => updateJoint(jointId, { limits: [j.limits![0], v] })} />
        </div>
      )}
      <NumberField label="Friction" min={0} step={0.01} value={j.damping ?? 0} onChange={(v) => updateJoint(jointId, { damping: v })}
        title="0 swings freely; higher values resist motion like a stiff hinge" />
      <Toggle label={hinge ? 'Servo (drives to an angle)' : 'Actuator (drives to a position)'} checked={!!j.drive}
        onChange={(v) => updateJoint(jointId, { drive: v ? { target: 0, stiffness: 5 } : null })} />
      {j.drive && (
        <>
          <NumberField label="Target" unit={unit} value={j.drive.target} onChange={(v) => updateJoint(jointId, { drive: { ...j.drive!, target: v } })} />
          <NumberField label="Strength" min={0} step={0.5} value={j.drive.stiffness} onChange={(v) => updateJoint(jointId, { drive: { ...j.drive!, stiffness: v } })} title="How hard it pushes towards the target" />
        </>
      )}
      <Toggle label="The two parts can bump into each other" checked={!!j.collide} onChange={(v) => updateJoint(jointId, { collide: v })}
        hint="Off by default: real hinges have a little clearance at the pin." />
      <p className="hint small">Angles and positions count from where it is now. Press Space to play.</p>
    </div>
  );
}

export function StrengthSection({ part }: { part: Part }) {
  const kernel = useKernel();
  if (kernel.tryGet(part.id, 'jFmag') === undefined) return null;
  const verdict = kernel.tryGet(part.id, 'verdict') as string | undefined;
  const sf = kernel.tryGet(part.id, 'sf') as number | undefined;
  const tone = sf == null ? 'info' : sf < 1 ? 'danger' : sf < 1.5 ? 'warn' : sf < 3 ? 'ok' : 'info';
  const sag = kernel.tryGet(part.id, 'deflect') as number | undefined;
  const len = kernel.tryGet(part.id, 'L') as number | undefined;
  const sagTrustworthy = sag != null && len != null && (sf ?? 0) >= 1 && sag <= 0.1 * len;
  return (
    <Section title="Strength at its connection">
      {verdict && <p className={`verdict ${tone}`}>{verdict[0].toUpperCase() + verdict.slice(1)}</p>}
      <KStat label="Force on connection" entity={part.id} k="jFmag" />
      <KStat label="Bending moment" entity={part.id} k="jMmag" />
      {kernel.tryGet(part.id, 'sigma') !== undefined ? (
        <>
          <KStat label="Peak stress" entity={part.id} k="sigma" />
          <KStat label="Material strength now" entity={part.id} k="strength" />
          <KStat label="Safety factor" entity={part.id} k="sf" hint="Above 1.5 is the usual target" />
          <KStat label="Max load" entity={part.id} k="maxG" hint="Multiples of gravity before it fails" />
          {sagTrustworthy
            ? <KStat label="Sag at the far end" entity={part.id} k="deflect" />
            : sag != null && <div className="stat"><span>Sag at the far end</span><strong className="muted">too large to predict</strong></div>}
        </>
      ) : (
        <p className="hint small">This shape isn’t a slender beam, so only the load on its connection is shown.</p>
      )}
      <p className="hint small">Load case: the body is held at its support and pulled by gravity × the load factor (World tab).</p>
    </Section>
  );
}

/** Tools when two or more things are selected. */
export function MultiTools({ ids }: { ids: string[] }) {
  const project = useStore((s) => s.project);
  const { connect, bridgeWithStrut, alignTo } = useStore.getState();
  const target = ids[ids.length - 1];
  const parts = ids.filter((id) => project.nodes[id]?.type === 'part');
  const two = parts.length === 2;
  return (
    <>
      <Section title={`Align to “${project.nodes[target]?.name}”`}>
        <p className="hint small">Lines up the centres of the other selected items with the last one you selected.</p>
        <div className="button-row">
          <button onClick={() => alignTo(target, [true, true, true])}><Icon name="com" size={14} /> Centre inside</button>
          <button onClick={() => alignTo(target, [true, false, false])}><span className="axis axis-x">X</span></button>
          <button onClick={() => alignTo(target, [false, true, false])}><span className="axis axis-y">Y</span></button>
          <button onClick={() => alignTo(target, [false, false, true])}><span className="axis axis-z">Z</span></button>
        </div>
      </Section>
      {two && (
        <Section title="Connect">
          <div className="button-row">
            <button onClick={() => connect(parts[0], parts[1], 'bonded')} title="⌘J">Glue together</button>
            <button onClick={() => connect(parts[0], parts[1], 'bolted')}>Bolt together</button>
            <button onClick={() => bridgeWithStrut(parts[0], parts[1])} title="Adds a rod between the closest points and connects both ends">Bridge with strut</button>
          </div>
        </Section>
      )}
    </>
  );
}
