import { useStore } from '../app/store';
import { useMass } from '../app/derived';
import { principalMoments } from '../core/massProperties';
import { wingBalance, CG_RANGE } from '../core/balance';
import { Section, Stat } from './fields';
import { mass as fmtMass, fixed, sci, pct } from './format';

export function MassPanel() {
  const project = useStore((s) => s.project);
  const select = useStore((s) => s.select);
  const { parts, total } = useMass();
  const balance = wingBalance(project, total.com);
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

      {balance && (
        <Section title="Balance (wing)">
          <div className={`balance-meter ${balance.verdict}`}>
            <div className="balance-track">
              <div className="balance-band" style={{ left: `${CG_RANGE[0] * 100}%`, width: `${(CG_RANGE[1] - CG_RANGE[0]) * 100}%` }} />
              <div className="balance-marker" style={{ left: `${Math.min(100, Math.max(0, balance.cgFraction * 100))}%` }} />
            </div>
            <div className="balance-labels"><span>Leading edge</span><span>Trailing edge</span></div>
          </div>
          <Stat label="CG along mean chord" value={pct(balance.cgFraction)} />
          <p className="hint small">
            {balance.verdict === 'good' && 'Centre of gravity is in the typical stable range (25–35 % of chord) for a conventional aircraft.'}
            {balance.verdict === 'nose-heavy' && 'CG is ahead of the usual range — stable but nose-heavy; it may need more elevator to flare. Move mass backward or the wing forward.'}
            {balance.verdict === 'tail-heavy' && 'CG is behind the usual range — likely unstable in pitch. Move heavy parts (battery) forward or the wing backward.'}
          </p>
          <Stat label="Wing area" value={`${fixed(balance.area * 1e4, 4)} cm²`} />
          <Stat label="Wing loading" value={`${fixed((total.mass * 1000) / (balance.area * 100), 3)} g/dm²`} hint="Mass per wing area. Lower = slower, gentler flight." />
        </Section>
      )}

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
