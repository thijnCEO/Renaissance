import { useStore } from '../app/store';
import { useMass } from '../app/derived';
import { principalMoments } from '../core/massProperties';
import { Section, Stat } from './fields';
import { mass as fmtMass, fixed, sci, pct } from './format';

export function MassPanel() {
  const project = useStore((s) => s.project);
  const select = useStore((s) => s.select);
  const { parts, total } = useMass();
  const rows = Object.entries(parts)
    .map(([id, mp]) => ({ id, name: project.nodes[id]?.name ?? id, mass: mp.mass }))
    .sort((a, b) => b.mass - a.mass);
  const max = rows[0]?.mass || 1;
  // suppress floating-point noise in off-diagonal terms
  const scale = Math.max(Math.abs(total.inertia[0]), Math.abs(total.inertia[4]), Math.abs(total.inertia[8]), 1e-30);
  const I = total.inertia.map((v) => (Math.abs(v) < scale * 1e-9 ? 0 : v));
  const P = principalMoments(total);

  return (
    <div className="inspector">
      <Section title="Whole model">
        <Stat label="Total mass" value={fmtMass(total.mass)} />
        <Stat label="Weight" value={`${fixed(total.mass * 9.80665, 4)} N`} />
        <Stat label="Centre of mass X" value={`${fixed(total.com[0] * 1000, 4)} mm`} />
        <Stat label="Centre of mass Y" value={`${fixed(total.com[1] * 1000, 4)} mm`} />
        <Stat label="Centre of mass Z" value={`${fixed(total.com[2] * 1000, 4)} mm`} />
      </Section>


      <Section title="Mass breakdown">
        <div className="breakdown">
          {rows.map((r) => (
            <button key={r.id} className="breakdown-row" onClick={() => select([r.id])}>
              <span className="breakdown-name">{r.name}</span>
              <span className="breakdown-bar"><span style={{ width: `${(r.mass / max) * 100}%` }} /></span>
              <span className="breakdown-value">{fmtMass(r.mass)}</span>
              <span className="breakdown-pct">{total.mass > 0 ? pct(r.mass / total.mass) : ''}</span>
            </button>
          ))}
        </div>
      </Section>

      <Section title="Rotational inertia">
        <p className="hint small">How hard the model is to spin around each axis (about its centre of mass), in kg·m².</p>
        <table className="matrix">
          <tbody>
            {[0, 1, 2].map((r) => (
              <tr key={r}>{[0, 1, 2].map((c) => <td key={c} className={r === c ? 'diag' : ''}>{sci(I[r * 3 + c], 3)}</td>)}</tr>
            ))}
          </tbody>
        </table>
        <Stat label="Principal moments" value={P.map((p) => sci(p, 3)).join(' · ')} />
      </Section>
    </div>
  );
}
