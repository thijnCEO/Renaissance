// Repeat the selection in a row (serrations, ribs, cooling fins) or around a
// circle (drone arms, bolt circles, fan blades).

import { useState } from 'react';
import { useStore } from '../app/store';
import type { Vec3 } from '../core/math';
import { NumberField, Section, Vec3Field } from './fields';

export function PatternSection({ ids }: { ids: string[] }) {
  const pattern = useStore((s) => s.pattern);
  const project = useStore((s) => s.project);
  const [about, setAbout] = useState('');
  const others = Object.values(project.nodes).filter((n) => n.type === 'part' && !ids.includes(n.id) && !n.cutFrom);
  const hub = about && project.nodes[about] ? project.nodes[about] : null;
  const [kind, setKind] = useState<'linear' | 'circular'>('linear');
  const [count, setCount] = useState(4);
  const [step, setStep] = useState<Vec3>([20, 0, 0]);
  const [axis, setAxis] = useState<0 | 1 | 2>(1);
  const [total, setTotal] = useState(360);

  return (
    <Section title="Repeat">
      <div className="segmented small">
        <button className={kind === 'linear' ? 'active' : ''} onClick={() => setKind('linear')}>In a row</button>
        <button className={kind === 'circular' ? 'active' : ''} onClick={() => setKind('circular')}>Around a circle</button>
      </div>
      <NumberField label="Copies in total" min={2} value={count} onChange={(v) => setCount(Math.max(2, Math.round(v)))} />
      {kind === 'linear' ? (
        <Vec3Field label="Step between copies" unit="mm" value={step} onChange={setStep} />
      ) : (
        <>
          <label className="field">
            <span className="field-label">Around</span>
            <select value={about} onChange={(e) => { setAbout(e.target.value); setAxis(1); }}>
              <option value="">The centre of its group</option>
              {others.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
            </select>
          </label>
          <label className="field">
            <span className="field-label">{hub ? `${hub.name}'s own axis` : 'Around axis'}</span>
            <select value={axis} onChange={(e) => setAxis(Number(e.target.value) as 0 | 1 | 2)}>
              {hub ? (
                <>
                  <option value={1}>Y — its long / round axis (a cylinder's or cone's)</option>
                  <option value={0}>X — its own X</option>
                  <option value={2}>Z — its own Z</option>
                </>
              ) : (
                <>
                  <option value={1}>Y — vertical (arms, bolt circle seen from above)</option>
                  <option value={0}>X — front-to-back</option>
                  <option value={2}>Z — side-to-side</option>
                </>
              )}
            </select>
          </label>
          <NumberField label="Spread over" unit="°" min={1} value={total} onChange={(v) => setTotal(Math.min(360, v))} />
          <p className="hint small">{hub
            ? `Turns copies about the line through ${hub.name}'s centre along its own axis — wherever it sits and however it is tilted. 360° spaces them evenly all the way round.`
            : 'Rotates around the centre of the group the part sits in. 360° spaces copies evenly all the way round.'}</p>
        </>
      )}
      <div className="button-row end">
        <button className="primary" onClick={() => pattern(ids, count, kind === 'linear' ? { kind, step } : { kind, axis, totalDeg: total, about: about || undefined })}>
          Make {count - 1} cop{count - 1 === 1 ? 'y' : 'ies'}
        </button>
      </div>
      <p className="hint small">Tip: ⌘D makes a copy in the same place; move it, then ⌘D again repeats exactly that move.</p>
    </Section>
  );
}
