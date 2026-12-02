import { useEffect, useRef, useState, type ReactNode } from 'react';
import { evaluate } from './expr';
import { useStore } from '../app/store';

export function NumberField({
  label, value, onChange, unit, min, step = 1, title,
}: {
  label?: ReactNode; value: number; onChange: (v: number) => void; unit?: string; min?: number; step?: number; title?: string;
}) {
  const [text, setText] = useState(String(value));
  const [focused, setFocused] = useState(false);
  const [scrubbing, setScrubbing] = useState(false);
  const scrub = useRef<{ x: number; v: number } | null>(null);
  useEffect(() => { if (!focused) setText(String(round(value))); }, [value, focused]);

  // Drag the label left/right to change the value (⇧ ×10, ⌥ ×0.1). One undo step per drag.
  const scrubHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.button !== 0) return;
      e.preventDefault();
      (e.currentTarget as Element).setPointerCapture(e.pointerId);
      scrub.current = { x: e.clientX, v: value };
      useStore.getState().setMergeToken(`scrub-${Math.random()}`);
      setScrubbing(true);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!scrub.current) return;
      const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
      let v = round(scrub.current.v + Math.round((e.clientX - scrub.current.x) / 3) * step * mult);
      if (min != null) v = Math.max(min, v);
      if (v !== value) onChange(v);
    },
    onPointerUp: () => { scrub.current = null; setScrubbing(false); useStore.getState().setMergeToken(null); },
  };

  const commit = (t = text) => {
    let v = evaluate(t);
    if (v == null) { setText(String(round(value))); return; }
    if (min != null) v = Math.max(min, v);
    if (v !== value) onChange(v);
    setText(String(round(v)));
  };

  return (
    <label className={`field ${scrubbing ? 'scrubbing' : ''}`} title={title}>
      {label != null && <span className="field-label scrubbable" {...scrubHandlers}>{label}</span>}
      <span className="field-input">
        <input
          value={text}
          onFocus={(e) => { setFocused(true); e.target.select(); }}
          onBlur={() => { setFocused(false); commit(); }}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            if (e.key === 'Escape') { setText(String(round(value))); (e.target as HTMLInputElement).blur(); }
            if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
              e.preventDefault();
              const mult = e.shiftKey ? 10 : e.altKey ? 0.1 : 1;
              const next = round((evaluate(text) ?? value) + (e.key === 'ArrowUp' ? 1 : -1) * step * mult);
              setText(String(next));
              commit(String(next));
            }
          }}
        />
        {unit && <span className="field-unit">{unit}</span>}
      </span>
    </label>
  );
}

const round = (v: number) => Math.round(v * 1e6) / 1e6;

export function Vec3Field({ label, value, onChange, unit, step }: { label: string; value: [number, number, number]; onChange: (v: [number, number, number]) => void; unit?: string; step?: number }) {
  return (
    <div className="vec3">
      <span className="field-label">{label}</span>
      <div className="vec3-inputs">
        {(['X', 'Y', 'Z'] as const).map((axis, i) => (
          <NumberField
            key={axis}
            label={<span className={`axis axis-${axis.toLowerCase()}`}>{axis}</span>}
            value={value[i]}
            unit={unit}
            step={step}
            onChange={(v) => { const n = [...value] as [number, number, number]; n[i] = v; onChange(n); }}
          />
        ))}
      </div>
    </div>
  );
}

export function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (v: boolean) => void; hint?: string }) {
  return (
    <label className="toggle" title={hint}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-track"><span className="toggle-thumb" /></span>
      <span>{label}</span>
    </label>
  );
}

export function Section({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="panel-section">
      <header><h3>{title}</h3>{right}</header>
      {children}
    </section>
  );
}

export function Stat({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="stat" title={hint}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
