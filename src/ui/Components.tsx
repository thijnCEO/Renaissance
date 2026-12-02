// The component list (real things by their real names), a component's data and settings in the inspector, and the
// controls of its motors and servos while playing.

import { useState } from 'react';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { CATALOG, componentById, specOf, type Category, type Component } from '../components/catalog';
import { ROTARY, type RotarySpec } from '../components/specs';
import { descendantParts, type Device, type Group } from '../core/model';
import { drive, usePlay } from '../sim/controller';
import { NumberField, Section, Toggle } from './fields';
import { Icon } from './icons';

export const useComponentList = create<{ open: boolean }>(() => ({ open: false }));
const ORDER: Category[] = ['Bearings', 'Servos', 'Motors'];

export function ComponentList() {
  const open = useComponentList((s) => s.open);
  const [q, setQ] = useState('');
  if (!open) return null;
  const close = () => useComponentList.setState({ open: false });
  const hit = (c: Component) => `${c.name} ${c.category} ${c.blurb}`.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <aside className="components" role="dialog" aria-label="Components">
      <header><h2>Components</h2><button className="icon-button" title="Close (Esc)" onClick={close}><Icon name="close" size={13} /></button></header>
      <input className="search" placeholder="Search: servo, bearing, 12 V…" value={q} autoFocus onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Escape') close(); e.stopPropagation(); }} />
      <div className="components-scroll">
        {ORDER.map((cat) => {
          const list = CATALOG.filter((c) => c.category === cat && hit(c));
          return list.length > 0 && (
            <section key={cat}>
              <h3>{cat}</h3>
              {list.map((c) => (
                <button key={c.id} className="component" title="Put one beside your model" onClick={() => { useStore.getState().addComponent(c.id); useStore.getState().requestCamera({ kind: 'frame' }); }}>
                  <strong>{c.name}</strong>
                  <span>{c.blurb}</span>
                  <small>{c.facts.join(' · ')}</small>
                </button>
              ))}
            </section>
          );
        })}
        {!CATALOG.some(hit) && <p className="hint small pad">Nothing by that name yet.</p>}
        <p className="hint small pad">Real products with their real size, weight and data-sheet strength. What they manage to move follows from physics: too heavy a load and they stall, as the real one would.</p>
      </div>
    </aside>
  );
}

const g1 = (v: number) => +v.toPrecision(3);
const kgcm = (nm: number) => g1(nm / 0.0980665);

/** Inspector of a component's group: what it is, where the numbers come from, what it does when Play starts. */
export function ComponentSection({ group }: { group: Group }) {
  const project = useStore((s) => s.project);
  const c = componentById(group.component);
  if (!c) return null;
  const parts = new Set(descendantParts(project, group.id)), devices = (project.devices ?? []).filter((d) => parts.has(d.a) && parts.has(d.b));
  return (
    <Section id="component" title={c.name}>
      <p className="hint small">{c.blurb}</p>
      {devices.map((d) => <DeviceFields key={d.id} d={d} />)}
      {devices.map((d) => { const s = specOf(d); return s && (
        <div key={d.id} className="sources">
          {s.note && <p className="hint small">{s.note}</p>}
          <p className="hint small">Numbers from: {s.source.map((x, i) => <span key={x.url}>{i ? ', ' : ''}<a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></span>)}</p>
        </div>
      ); })}
    </Section>
  );
}

function DeviceFields({ d }: { d: Device }) {
  const { updateDevice } = useStore.getState();
  const s = ROTARY[d.spec];
  const turns = useStore((x) => x.project.nodes[d.b]?.name ?? '?');
  if (d.kind === 'bearing') return <p className="hint small">Fix your shaft to the inner ring and your wheel to the outer one (press-fit): they turn freely against each other.</p>;
  if (!s) return null;
  const volts = d.volts ?? s.volts, k = volts / s.volts;
  return (
    <>
      <p className="hint small">Fix what it should move to its “{turns}”.</p>
      <NumberField label="Supply" unit="V" min={0} step={0.5} value={volts} onChange={(v) => updateDevice(d.id, { volts: Math.min(s.maxVolts, v) })} title={`Made for ${s.minVolts}–${s.maxVolts} V. More volts: faster and stronger, in proportion.`} />
      <div className="stat"><span>Strength standing still</span><strong>{kgcm(s.stall * k)} kg·cm · {g1(s.stall * k * 1000)} mN·m</strong></div>
      <div className="stat"><span>Speed with nothing on it</span><strong>{d.kind === 'servo' ? `60° in ${g1(Math.PI / 3 / (s.free * k))} s` : `${Math.round((s.free * k * 60) / (2 * Math.PI))} rpm`}</strong></div>
      <div className="stat"><span>Current when stalled</span><strong>{g1(s.stallA * k)} A</strong></div>
      {d.kind === 'servo'
        ? <NumberField label="Goes to" unit="°" step={5} value={d.set} onChange={(v) => updateDevice(d.id, { set: Math.max(-s.range!, Math.min(s.range!, v)) })} title={`At the start of Play; ${s.range}° each way. You can change it while playing.`} />
        : <NumberField label="Power" unit="%" step={10} value={Math.round(d.set * 100)} onChange={(v) => updateDevice(d.id, { set: Math.max(-1, Math.min(1, v / 100)) })} title="Share of the supply voltage at the start of Play; negative turns the other way" />}
      <Toggle label="On when Play starts" checked={d.on} onChange={(on) => updateDevice(d.id, { on })} />
    </>
  );
}

/** While playing: a slider for every servo and motor, and what it is doing right now. */
export function DriveControls() {
  const status = usePlay((s) => s.status);
  const devices = useStore((s) => s.project.devices);
  const [folded, setFolded] = useState(false);
  const mine = (devices ?? []).filter((d) => d.kind !== 'bearing' && ROTARY[d.spec]);
  if (status === 'stopped' || status === 'loading' || !mine.length) return null;
  return (
    <div className="drives" aria-label="Motors and servos">
      <header><button className="section-title" onClick={() => setFolded(!folded)} aria-expanded={!folded}>Controls<Icon name={folded ? 'chevronRight' : 'chevronDown'} size={9} /></button></header>
      {!folded && mine.map((d) => <DriveRow key={d.id} d={d} s={ROTARY[d.spec]} />)}
    </div>
  );
}

function DriveRow({ d, s }: { d: Device; s: RotarySpec }) {
  const told = usePlay((x) => x.told[d.id]) ?? { set: d.set, on: d.on };
  const r = usePlay((x) => x.drives.find((y) => y.id === d.id));
  const name = useStore((x) => { for (let g = x.project.nodes[d.a]?.parentId; g; g = x.project.nodes[g]?.parentId ?? null) { const n = x.project.nodes[g]; if (n?.type === 'group' && n.component) return n.name; } return x.project.nodes[d.a]?.name ?? '?'; });
  const servo = d.kind === 'servo', max = servo ? s.range! : 100, value = servo ? told.set : told.set * 100;
  const set = (v: number) => drive(d.id, servo ? v : v / 100, true);
  return (
    <div className="drive">
      <div className="drive-head"><span title={name}>{name}</span><button className="link" onClick={() => drive(d.id, told.set, !told.on)}>{told.on ? 'Switch off' : 'Switch on'}</button></div>
      <div className="drive-set"><input type="range" aria-label={servo ? 'Angle' : 'Power'} min={-max} max={max} step={1} value={value} onChange={(e) => set(Number(e.target.value))} onDoubleClick={() => set(0)} title="Double-click: middle" /><strong>{Math.round(value)}{servo ? '°' : ' %'}</strong></div>
      {r && (
        <div className={`drive-now ${r.stalled ? 'stalled' : ''}`} title="Why? It pushes with what its data sheet says at this speed. The load decides how fast it really goes; current grows with the push.">
          {servo ? `at ${r.angle.toFixed(1)}°` : `${Math.round(r.rpm)} rpm`} · {(Math.abs(r.torque) / 0.0980665).toFixed(2)} kg·cm · {r.amps.toFixed(2)} A{r.stalled ? ' · stalled: too heavy for it' : ''}
        </div>
      )}
    </div>
  );
}
