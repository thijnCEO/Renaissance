// Inspector sections for how a part is attached and how strong it is,
// plus lining up several selected things.

import { useMemo } from 'react';
import { useStore } from '../app/store';
import { useKernel, useSettledProject } from '../app/derived';
import type { JointKind, Part, BoltSize } from '../core/model';
import { brokenJoints, findContact, suggestConnections } from '../viewport/contacts';
import { Section, Toggle } from './fields';
import { KStat } from './Why';
import { Icon } from './icons';

const KIND_LABEL: Record<JointKind, string> = { fused: 'One piece (fused / printed together)', bonded: 'Glued / bonded', bolted: 'Bolted / screwed', press: 'Press-fit', hinge: 'Hinge (old file, not simulated)', slider: 'Slider (old file, not simulated)' };
/** Connections only say how material is joined. Mechanisms (hinges, sliders…) are built from parts and
 *  held by contact — never a connection type (owner, prompts #34–#35). */
const CHOOSABLE: JointKind[] = ['fused', 'bonded', 'bolted', 'press'];
const BOLTS: BoltSize[] = ['M2', 'M2.5', 'M3', 'M4', 'M5', 'M6'];

export function ConnectionsSection({ part }: { part: Part }) {
  const project = useStore((s) => s.project);
  const kernel = useKernel();
  const { connect, disconnect, updateJoint, setSupport, select } = useStore.getState();
  const joints = (project.joints ?? []).filter((j) => j.a === part.id || j.b === part.id);
  const still = useSettledProject();
  const suggestions = useMemo(() => suggestConnections(still, part.id).filter(({ a, b }) => project.nodes[a] && project.nodes[b] && !joints.some((j) => (j.a === a && j.b === b) || (j.a === b && j.b === a))), [still, project, part.id]);
  const gaps = useMemo(() => new Map(brokenJoints(still).filter((j) => j.a === part.id || j.b === part.id).map((j) => [j.id, findContact(still, j.a, j.b)?.distance ?? 0])), [still, part.id]);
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
                {CHOOSABLE.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
                {!CHOOSABLE.includes(j.kind) && <option value={j.kind} disabled>{KIND_LABEL[j.kind]}</option>}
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
            {gaps.has(j.id) && <p className="callout danger">They don’t touch{gaps.get(j.id)! > 0 ? ` (${gaps.get(j.id)!.toFixed(gaps.get(j.id)! < 10 ? 1 : 0)} mm apart)` : ''}, so this holds nothing. Move them together, or remove it.</p>}
            {!CHOOSABLE.includes(j.kind) && <p className="hint small">Play ignores this old connection. Build the mechanism from parts instead — e.g. a pin through hollow knuckles, with clearance and stoppers (see Examples).</p>}
          </div>
        );
      })}
      {!joints.length && !isSupport && <p className="hint small">No connections yet.</p>}

      {suggestions.length > 0 && (
        <div className="suggestions">
          <span className="eyebrow">Touching, not connected</span>
          {suggestions.length > 1 && (
            <div className="suggestion">
              <span>All {suggestions.length}</span>
              {([['fused', 'One piece'], ['bonded', 'Glue'], ['bolted', 'Bolt']] as const).map(([k, label]) => (
                <button key={k} className="ghost" onClick={() => useStore.getState().connectAll(suggestions.map(({ a, b }) => (a === part.id ? b : a)), part.id, k)}>{label}</button>
              ))}
            </div>
          )}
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
  const { alignTo } = useStore.getState();
  const target = ids[ids.length - 1];
  return (
    <>
      <Section id="Align" title={`Align to “${project.nodes[target]?.name}”`}>
        <p className="hint small">Lines up the centres of the other selected items with the last one you selected.</p>
        <div className="button-row">
          <button onClick={() => alignTo(target, [true, true, true])}><Icon name="com" size={14} /> Centre inside</button>
          <button onClick={() => alignTo(target, [true, false, false])}><span className="axis axis-x">X</span></button>
          <button onClick={() => alignTo(target, [false, true, false])}><span className="axis axis-y">Y</span></button>
          <button onClick={() => alignTo(target, [false, false, true])}><span className="axis axis-z">Z</span></button>
        </div>
      </Section>
    </>
  );
}
