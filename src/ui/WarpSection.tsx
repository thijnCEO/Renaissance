// Inspector: the warps on a part (core/warp.ts) — add one by clicking the part, then set how far it
// moves, how wide the pull spreads and the curve of its slope.

import { useStore } from '../app/store';
import type { Part } from '../core/model';
import { WARP_CURVES, type Warp } from '../core/warp';
import { NumberField, Vec3Field, Toggle, Section } from './fields';

export function WarpSection({ part }: { part: Part }) {
  const pick = useStore((s) => s.warpPick);
  const active = useStore((s) => s.activeWarp);
  const { updateNode, setNotice } = useStore.getState();
  const warps = part.warps ?? [];
  const set = (id: string, patch: Partial<Warp>) => updateNode(part.id, { warps: warps.map((w) => (w.id === id ? { ...w, ...patch } : w)) });
  const picking = pick === part.id;
  return (
    <Section title="Warp (push & pull the shape)">
      <p className="hint small">Pull a point out (a hill, a boss) or push it in (a dent, a pocket). The new shape is the real part: its mass, balance, collisions and the air on it all change.</p>
      <div className="button-row">
        <button className={picking ? 'primary' : ''} onClick={() => {
          useStore.setState({ warpPick: picking ? null : part.id });
          if (!picking) setNotice('Click a point on the part — it snaps to corners and edge middles.');
        }}>{picking ? 'Click the part… (cancel)' : 'Add a warp point'}</button>
      </div>
      {warps.map((w, i) => {
        const on = active?.part === part.id && active.id === w.id;
        return (
          <div key={w.id} className={`warp-item ${on ? 'active' : ''}`}>
            <div className="button-row">
              <button className="link" onClick={() => useStore.setState({ activeWarp: on ? null : { part: part.id, id: w.id } })}>{on ? '▾' : '▸'} Warp {i + 1} — {Math.hypot(...w.move).toFixed(1)} mm, {w.radius > 0 ? `spread ${w.radius} mm` : 'this corner only'}</button>
              <button className="link" title="Remove this warp" onClick={() => { updateNode(part.id, { warps: warps.filter((x) => x.id !== w.id) }); if (on) useStore.setState({ activeWarp: null }); }}>✕</button>
            </div>
            {on && (
              <>
                <Vec3Field label="Move (drag the handle: out/in; ⇧ slide along the surface; ⇧⌥ free)" unit="mm" value={w.move} onChange={(v) => set(w.id, { move: v })} />
                <NumberField label="Spread (radius)" unit="mm" min={0} value={w.radius} onChange={(v) => set(w.id, { radius: Math.max(0, v) })} title="How far around the point the surface follows. 0 = only this corner moves; straight edges stay straight." />
                {w.radius === 0 && <p className="hint small">Radius 0 moves only the corner at the point — the faces stay flat (drag a pane's corner to its middle for a triangle).</p>}
                <label className="field">
                  <span className="field-label">Slope</span>
                  <select value={w.curve} onChange={(e) => set(w.id, { curve: e.target.value as Warp['curve'] })} disabled={w.radius === 0}>
                    {WARP_CURVES.map((c) => <option key={c.id} value={c.id} title={c.hint}>{c.label}</option>)}
                  </select>
                </label>
                <p className="hint small">{WARP_CURVES.find((c) => c.id === w.curve)?.hint}</p>
                <Toggle label="Through the part" checked={w.through} onChange={(v) => set(w.id, { through: v })} hint="On: front and back move together — a thin pane bends as a whole. Off: only the surface you clicked moves — a hump or dent on a thick block." />
              </>
            )}
          </div>
        );
      })}
    </Section>
  );
}
