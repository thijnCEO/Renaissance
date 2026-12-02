// Attitude instrument (design system §7.7): artificial horizon with pitch
// ladder, G1000-style bank scale, sky pointer, red-chalk aircraft symbol and a
// heading tape. Wings get plain names: incidence, dihedral, sweep.

import { useMemo } from 'react';
import { useStore } from '../app/store';
import { useLayout } from '../app/layout';
import { Icon } from './icons';
import { worldTransform, ROOT } from '../core/model';
import { attitudeFromMatrix } from '../viewport/attitude';

const K = 2.4;      // px per degree of pitch
const BALL = 72;    // ball radius
const BEZEL = 82;   // bezel radius
const TAPE_PX = 3;  // px per degree of heading

const BANK: { a: number; kind: 'minor' | 'major' | 'dot' }[] = [
  ...[10, 20, 90].flatMap((a) => [{ a, kind: 'minor' as const }, { a: -a, kind: 'minor' as const }]),
  ...[30, 60].flatMap((a) => [{ a, kind: 'major' as const }, { a: -a, kind: 'major' as const }]),
  { a: 45, kind: 'dot' }, { a: -45, kind: 'dot' },
];

const sgn = (v: number, d = 1) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(d)}`;

export function AttitudeIndicator() {
  const project = useStore((s) => s.project);
  const selection = useStore((s) => s.selection);
  const bodyOf = useStore((s) => s.bodyOf);
  const small = useLayout((s) => s.attitudeSmall);
  const sel = selection.length === 1 ? project.nodes[selection[0]] : undefined;
  // a selected part shows its own angles; a selected group, the attitude of its body
  const id = sel ? (sel.type === 'part' ? sel.id : bodyOf(sel.id)) : (project.children[ROOT] ?? [])[0];
  const node = id ? project.nodes[id] : undefined;
  const att = useMemo(() => (node ? attitudeFromMatrix(worldTransform(project.nodes, node.id).R) : null), [project, node]);
  if (!node || !att) return null;
  const { pitch, roll, heading } = att;

  const fold = <button className="icon-button fold" title={small ? 'Show the instrument' : 'Only the numbers (U hides it)'} onClick={() => useLayout.setState({ attitudeSmall: !small })}><Icon name={small ? 'plus' : 'minimise'} size={11} /></button>;
  const rungs: number[] = [];
  for (let p = -90; p <= 90; p += 2.5) if (p !== 0 && Math.abs(p - pitch) <= 32) rungs.push(p);

  const labels = [['Roll φ', sgn(roll)], ['Nose θ', sgn(pitch)], ['Heading ψ', `${Math.round(heading).toString().padStart(3, '0')}`]];

  if (small) return (
    <div className="attitude small" title="Orientation: roll, nose up/down, heading">
      {fold}
      <div className="ai-readout">{labels.map(([l, v]) => <span key={l}><i>{l}</i>{v}°</span>)}</div>
    </div>
  );
  return (
    <div className="attitude" title="Orientation: roll, nose up/down, heading">
      <span className="bracket tl" /><span className="bracket tr" /><span className="bracket bl" /><span className="bracket br" />
      {fold}
      <span className="ai-title">{node.name}</span>
      <svg viewBox="-84 -84 168 198" width="168" height="198" aria-label={labels.map(([l, v]) => `${l} ${v}°`).join(', ')}>
        <defs>
          <clipPath id="ai-ball"><circle r={BALL} /></clipPath>
          <clipPath id="ai-tape"><rect x={-84} y={-11} width={168} height={22} rx={5} /></clipPath>
          <linearGradient id="ai-sky" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" style={{ stopColor: 'var(--ai-sky)' }} />
            <stop offset="1" style={{ stopColor: 'var(--ai-sky-top)' }} />
          </linearGradient>
          <linearGradient id="ai-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--ai-ground)' }} />
            <stop offset="1" style={{ stopColor: 'var(--ai-ground-bottom)' }} />
          </linearGradient>
        </defs>

        <circle r={BEZEL} className="ai-annulus" />
        {/* ball: roll rotates, pitch translates */}
        <g clipPath="url(#ai-ball)">
          <g transform={`rotate(${-roll}) translate(0 ${pitch * K})`}>
            <rect x={-260} y={-300} width={520} height={300} fill="url(#ai-sky)" />
            <rect x={-260} y={0} width={520} height={300} fill="url(#ai-ground)" />
            <line x1={-260} x2={260} className="ai-horizon" />
            {rungs.map((p) => {
              const y = -p * K;
              const below = p < 0;
              if (p % 10 === 0) {
                const tick = below ? -4 : 4; // end ticks point toward the horizon
                return (
                  <g key={p} className={below ? 'ai-rung below major' : 'ai-rung major'}>
                    <polyline points={`-30,${y + tick} -30,${y} -10,${y}`} fill="none" className={`ai-rung major ${below ? 'below' : ''}`} />
                    <polyline points={`10,${y} 30,${y} 30,${y + tick}`} fill="none" className={`ai-rung major ${below ? 'below' : ''}`} />
                    <text x={-40} y={y + 3} textAnchor="middle" className="ai-num">{Math.abs(p)}</text>
                    <text x={40} y={y + 3} textAnchor="middle" className="ai-num">{Math.abs(p)}</text>
                  </g>
                );
              }
              if (p % 5 === 0) return <line key={p} x1={-14} x2={14} y1={y} y2={y} className={`ai-rung ${below ? 'below' : ''}`} />;
              return Math.abs(p) <= 20 ? <line key={p} x1={-6} x2={6} y1={y} y2={y} className="ai-rung fine" /> : null;
            })}
          </g>
          {/* sky pointer turns with the ball and always points to true up */}
          <g transform={`rotate(${-roll})`}><path d="M0 -70 L-5 -62 L5 -62 Z" className="ai-pointer" /></g>
        </g>
        <circle r={BALL} className="ai-bezel" opacity={0.5} />
        <circle r={BEZEL} className="ai-bezel" />

        {/* fixed bank scale */}
        {BANK.map(({ a, kind }) => (
          <g key={a} transform={`rotate(${a})`}>
            {kind === 'dot' ? <circle cy={-76} r={1.5} className="ai-tick-dot" /> : <line y1={-BALL} y2={-BALL - (kind === 'major' ? 9 : 5)} className={`ai-tick ${kind === 'major' ? 'major' : ''}`} />}
          </g>
        ))}
        <path d={`M0 ${-BALL - 1} L-5 ${-BEZEL + 1} L5 ${-BEZEL + 1} Z`} className="ai-zero" />

        {/* fixed aircraft symbol — the red-chalk mark */}
        <path d="M-38 -1.5 H-12 V5 H-15 V1.5 H-38 Z M38 -1.5 H12 V5 H15 V1.5 H38 Z" className="ai-aircraft" />
        <circle r={2} className="ai-aircraft" />

        {/* heading tape */}
        <g transform="translate(0 103)">
          <rect x={-84} y={-11} width={168} height={22} rx={5} className="ai-tape" />
          <g clipPath="url(#ai-tape)">
            {Array.from({ length: 13 }, (_, k) => {
              const base = Math.round(heading / 5) * 5 + (k - 6) * 5;
              const x = (base - heading) * TAPE_PX;
              const h = ((base % 360) + 360) % 360;
              const major = h % 10 === 0;
              return (
                <g key={base} transform={`translate(${x} 0)`}>
                  <line y1={-11} y2={major ? -2 : -6} className="ai-tick" opacity={major ? 1 : 0.6} />
                  {major && Math.abs(x) > 22 && <text y={8} textAnchor="middle" className="ai-num tape">{h.toString().padStart(3, '0')}</text>}
                </g>
              );
            })}
          </g>
          <path d="M0 -11 L-3 -16 L3 -16 Z" className="ai-lubber" />
          <rect x={-20} y={-2} width={40} height={13} rx={3} className="ai-tape-box" />
          <text y={8} textAnchor="middle" className="ai-tape-val">{Math.round(heading).toString().padStart(3, '0')}°</text>
        </g>
      </svg>
      <div className="ai-readout">
        {labels.map(([l, v]) => {
          const warn = (l.startsWith('Roll') && Math.abs(roll) > 60) || (l.startsWith('Nose') && Math.abs(pitch) > 30);
          return <span key={l} className={warn ? 'warn' : ''}><i>{l}</i>{v}°</span>;
        })}
      </div>
    </div>
  );
}
