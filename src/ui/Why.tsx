// "Why?" — every computed number can explain itself: which law produced it,
// the formula, the inputs (themselves explainable), and a concept card.

import { useStore } from '../app/store';
import { useKernel } from '../app/derived';
import type { ExplainNode, Quantity, Value } from '../kernel/kernel';
import { CONCEPTS } from '../kernel/concepts';
import { fixed, sci } from './format';
import { Icon } from './icons';

/** Format a kernel value with a friendly unit. */
export function formatQuantity(q: Pick<Quantity, 'value' | 'unit' | 'key'>): string {
  const v: Value = q.value;
  if (typeof v === 'string') return v;
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (Array.isArray(v)) {
    if (v.length === 3 && q.unit === 'm') return v.map((x) => fixed(x * 1000, 4)).join(', ') + ' mm';
    if (v.length === 9) return 'tensor (see Mass tab)';
    return v.map((x) => fixed(x, 4)).join(', ');
  }
  if (!isFinite(v)) return '—';
  if ((q.key === 'maxG' || q.key === 'maxGAll') && v > 1000) return '> 1000 g (barely loaded)';
  if (q.key === 'sf' && v > 1000) return '> 1000';
  switch (q.unit) {
    case 'K': return q.key === 'margin' ? `${fixed(v, 3)} °C` : `${fixed(v - 273.15, 4)} °C`;
    case 'kg': return v < 1 ? `${fixed(v * 1000, 4)} g` : `${fixed(v, 4)} kg`;
    case 'm³': return v * 1e6 < 1000 ? `${fixed(v * 1e6, 4)} cm³` : `${fixed(v * 1000, 4)} L`;
    case 'Pa': return v >= 1000 ? `${fixed(v / 1000, 4)} kPa` : `${fixed(v, 4)} Pa`;
    case 'm': return `${fixed(v * 1000, 4)} mm`;
    case '': return q.key === 'cgChord' ? `${(v * 100).toFixed(1)} %` : Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? sci(v, 3) : fixed(v, 4);
    default: return `${Math.abs(v) >= 1e5 || (Math.abs(v) < 1e-3 && v !== 0) ? sci(v, 3) : fixed(v, 4)} ${q.unit}`;
  }
}

/** A kernel value you can click to see why it is what it is. */
export function KValue({ entity, k, fallback = '—' }: { entity: string; k: string; fallback?: string }) {
  const kernel = useKernel();
  const setWhy = useStore((s) => s.setWhy);
  const q = kernel.quantity(entity, k);
  if (!q) return <span className="kvalue missing">{fallback}</span>;
  return (
    <button className="kvalue" onClick={(e) => { e.stopPropagation(); setWhy(q.id); }} title="Why this value?">
      {formatQuantity(q)}
    </button>
  );
}

/** Stat row whose value is a kernel quantity. */
export function KStat({ label, entity, k, hint }: { label: string; entity: string; k: string; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <span>{label}</span>
      <strong><KValue entity={entity} k={k} /></strong>
    </div>
  );
}

const CONF_LABEL = { exact: 'Exact', standard: 'Standard model', estimate: 'Estimate' } as const;

export function WhyPanel() {
  const why = useStore((s) => s.why);
  const setWhy = useStore((s) => s.setWhy);
  const openConcept = useStore((s) => s.openConcept);
  const kernel = useKernel();
  if (!why) return null;
  const node = kernel.explain(why, 3);
  if (!node) return null;
  const { quantity: q, law } = node;
  const concept = law?.concept ? CONCEPTS[law.concept] : undefined;

  return (
    <aside className="why" role="dialog" aria-label={`Why is ${q.label} ${formatQuantity(q)}?`}>
      <header>
        <span className="eyebrow">Why?</span>
        <button className="icon-button" onClick={() => setWhy(null)} aria-label="Close"><Icon name="close" size={13} /></button>
      </header>
      <div className="why-head">
        <span className="why-label">{q.label}</span>
        <span className="why-value">{formatQuantity(q)}</span>
      </div>

      {law ? (
        <>
          <div className="why-law">
            <span className="why-law-name">{law.name}</span>
            <span className={`badge ${law.confidence}`}>{CONF_LABEL[law.confidence]}</span>
          </div>
          <code className="formula">{law.formula}</code>
          <p className="why-explain">{law.explain}</p>
          {node.inputs.length > 0 && (
            <div className="why-inputs">
              <span className="eyebrow">Because</span>
              {node.inputs.map((n) => <InputRow key={n.quantity.id} node={n} />)}
            </div>
          )}
          <div className="why-actions">
            {concept && <button className="ghost" onClick={() => openConcept(concept.id)}><Icon name="sparkle" size={12} /> Learn: {concept.title}</button>}
            {law.toggleable && (
              <button className="ghost" onClick={() => toggleLaw(law.id)}>
                {kernel.isDisabled(law.id) ? 'Turn law on' : 'Turn this law off'}
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="why-explain">This is an input — something you set (or a material property from the library). Change it and everything that depends on it updates.</p>
      )}
    </aside>
  );
}

function InputRow({ node }: { node: ExplainNode }) {
  const setWhy = useStore((s) => s.setWhy);
  const q = node.quantity;
  return (
    <button className="why-input" onClick={() => setWhy(q.id)}>
      <span className="why-input-label">{q.label}{entityTag(q.entity)}</span>
      <span className="why-input-value">{formatQuantity(q)}</span>
      <span className="why-input-law">{node.law ? node.law.name : 'input'}</span>
    </button>
  );
}

function entityTag(entity: string) {
  if (entity === 'world' || entity === 'model') return '';
  const n = useStore.getState().project.nodes[entity];
  return n ? ` · ${n.name}` : '';
}

export function toggleLaw(id: string) {
  const st = useStore.getState();
  st.commit((p) => {
    const env = p.environment;
    const w = env.world ?? { ...defaultWorldLazy() };
    const set = new Set(w.disabled ?? []);
    if (set.has(id)) set.delete(id); else set.add(id);
    env.world = { ...w, disabled: [...set] };
  });
}

// lazy import to avoid a cycle at module load
import { defaultWorld } from '../kernel/world';
const defaultWorldLazy = () => defaultWorld();
