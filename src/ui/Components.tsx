// The component list (real things by their real names), a component's data and settings in the inspector, and the
// controls of its motors and servos while playing.

import { useState } from 'react';
import { create } from 'zustand';
import { useStore } from '../app/store';
import { CATALOG, componentById, specOf, type Category, type Component } from '../components/catalog';
import { GYROS, LINES, ROTARY, gyroSettings, type RotarySpec } from '../components/specs';
import { startLine } from './Lines';
import { startSpring, startTorsion } from './Springs';
import { SPRINGS, TORSION_SPRINGS, coil, torsionCoil } from '../components/specs';
import { descendantParts, type Device, type Group } from '../core/model';
import { drive, usePlay } from '../sim/controller';
import { NumberField, Section, Toggle } from './fields';
import { Icon } from './icons';

export const useComponentList = create<{ open: boolean }>(() => ({ open: false }));
const ORDER: Category[] = ['Bearings', 'Servos', 'Motors', 'Gyros'];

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
                <button key={c.id} className="component" title="Click where it goes in the model" onClick={() => { useStore.getState().startPlacing({ component: c.id }); useComponentList.setState({ open: false }); }}>
                  <strong>{c.name}</strong>
                  <span>{c.blurb}</span>
                  <small>{c.facts.join(' · ')}</small>
                </button>
              ))}
            </section>
          );
        })}
        {Object.entries(LINES).some(([, l]) => `${l.name} line rope cord thread wire`.toLowerCase().includes(q.trim().toLowerCase())) && (
          <section>
            <h3>Lines</h3>
            {Object.entries(LINES).filter(([, l]) => `${l.name} line rope cord thread wire`.toLowerCase().includes(q.trim().toLowerCase())).map(([k, l]) => (
              <button key={k} className="component" title="Then click the floor to lay it down loose, or click where it is tied, ⌥-click round parts it goes over, and click where the other end is tied (or the floor: that end lies loose)" onClick={() => { close(); startLine(k); }}>
                <strong>{l.name}</strong>
                <span>Pulls, never pushes; goes over pulleys and pins; snaps at its breaking load.</span>
                <small>Ø {l.diameter * 1000} mm · breaks at {Math.round(l.breaking)} N · {Math.round(l.kgPerM * 10000) / 10} g/m</small>
              </button>
            ))}
          </section>
        )}
        {Object.values(SPRINGS).some((x) => `${x.name} spring compression coil`.toLowerCase().includes(q.trim().toLowerCase())) && (
          <section>
            <h3>Springs</h3>
            {Object.entries(SPRINGS).filter(([, x]) => `${x.name} spring compression coil`.toLowerCase().includes(q.trim().toLowerCase())).map(([k, x]) => { const c = coil(x); return (
              <button key={k} className="component" title="Then click where its one end sits, and where the other end sits" onClick={() => { close(); startSpring(k); }}>
                <strong>{x.name}</strong>
                <span>Compression spring, music wire: pushes while squashed, stops dead when solid. Size it as you like after placing.</span>
                <small>{Math.round(x.OD * 10000) / 10} mm outside · {Math.round(x.free * 10000) / 10} mm long · {Math.round(c.k / 100) / 10} N/mm</small>
              </button>
            ); })}
            {Object.entries(TORSION_SPRINGS).filter(([, x]) => `${x.name} spring torsion coil`.toLowerCase().includes(q.trim().toLowerCase())).map(([k, x]) => { const c = torsionCoil(x); return (
              <button key={k} className="component" title="Then click the pin its coil sits on, the part one leg presses on, and the part the other leg turns" onClick={() => { close(); startTorsion(k); }}>
                <strong>{x.name}</strong>
                <span>Torsion spring, music wire: twists back about its pin, like the spring in a clothes peg.</span>
                <small>{Math.round(x.OD * 10000) / 10} mm outside · {x.coils} coils · {Math.round((c.k * Math.PI) / 180 * 1e5) / 100} N·mm per °</small>
              </button>
            ); })}
          </section>
        )}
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
      {c.note && <p className="hint small">{c.note}</p>}
      {c.source && <p className="hint small">Size and weight from: {c.source.map((x, i) => <span key={x.url}>{i ? ', ' : ''}<a href={x.url} target="_blank" rel="noreferrer">{x.label}</a></span>)}</p>}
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
  if (d.kind === 'gyro') return <GyroFields d={d} />;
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

/** A gyro chip's settings: the same choices its data sheet offers, and what they mean. */
function GyroFields({ d }: { d: Device }) {
  const { updateDevice } = useStore.getState();
  const s = GYROS[d.spec];
  if (!s) return null;
  const g = gyroSettings(s, d.range, d.filter), noise = s.noise * Math.sqrt(g.hz), delay = g.ms ?? 1000 / (4 * g.hz);
  return (
    <>
      <p className="hint small">It reads how fast the part it is fixed to turns: about X (along the chip), Y, and Z (out of its top). Fix it to what you want to measure. Its readings show while playing.</p>
      <label className="field" title="Fastest turning it can tell; past this it just reads its maximum. A smaller range gives finer steps.">
        <span className="field-label">Range</span>
        <select value={g.fs} onChange={(e) => updateDevice(d.id, { range: Number(e.target.value) })}>{s.ranges.map((r) => <option key={r.fs} value={r.fs}>±{r.fs} °/s</option>)}</select>
      </label>
      <label className="field" title="Smooths the noise away but makes the reading lag behind. Drones use a fast one, steady instruments a slow one.">
        <span className="field-label">Filter</span>
        <select value={g.hz} onChange={(e) => updateDevice(d.id, { filter: Number(e.target.value) })}>{s.filters.map((f) => <option key={f.hz} value={f.hz}>{f.hz} Hz</option>)}</select>
      </label>
      <div className="stat" title="One count of its output: it can't tell differences smaller than this."><span>Smallest step</span><strong>{g1(1 / g.lsb)} °/s</strong></div>
      <div className="stat" title="How much the reading jitters standing still: noise density × √filter bandwidth, as the data sheet works it out."><span>Jitter standing still</span><strong>{g1(noise)} °/s</strong></div>
      <div className="stat" title={g.ms ? 'From the data sheet’s filter table.' : 'The data sheet gives no delay for this setting: this is the delay of a simple filter of this bandwidth (estimate).'}><span>Lags behind by</span><strong>{g1(delay)} ms{g.ms ? '' : ' (estimate)'}</strong></div>
    </>
  );
}

/** While playing: a slider for every servo and motor, and what it is doing right now. */
export function DriveControls() {
  const status = usePlay((s) => s.status);
  const devices = useStore((s) => s.project.devices);
  const [folded, setFolded] = useState(false);
  const mine = (devices ?? []).filter((d) => d.kind !== 'bearing' && d.kind !== 'gyro' && ROTARY[d.spec]), gyros = (devices ?? []).filter((d) => d.kind === 'gyro' && GYROS[d.spec]);
  if (status === 'stopped' || status === 'loading' || !(mine.length + gyros.length)) return null;
  return (
    <div className="drives" aria-label="Motors, servos and gyros">
      <header><button className="section-title" onClick={() => setFolded(!folded)} aria-expanded={!folded}>Controls<Icon name={folded ? 'chevronRight' : 'chevronDown'} size={9} /></button></header>
      {!folded && mine.map((d) => <DriveRow key={d.id} d={d} s={ROTARY[d.spec]} />)}
      {!folded && gyros.map((d) => <GyroRow key={d.id} d={d} />)}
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

function GyroRow({ d }: { d: Device }) {
  const r = usePlay((x) => x.drives.find((y) => y.id === d.id));
  const name = useStore((x) => { for (let g = x.project.nodes[d.a]?.parentId; g; g = x.project.nodes[g]?.parentId ?? null) { const n = x.project.nodes[g]; if (n?.type === 'group' && n.component) return n.name; } return x.project.nodes[d.a]?.name ?? '?'; });
  const f = (v: number) => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(Math.abs(v) < 100 ? 2 : 0).padStart(6, ' ');
  return (
    <div className="drive">
      <div className="drive-head"><span title={name}>{name}</span></div>
      {r?.rates && (
        <div className={`drive-now gyro-now ${r.saturated ? 'stalled' : ''}`} title="What the chip puts out, in degrees per second about its own X, Y and Z. Why it jitters: every real chip has noise; the data sheet says how much.">
          <span>X {f(r.rates[0])}</span><span>Y {f(r.rates[1])}</span><span>Z {f(r.rates[2])} °/s</span>{r.saturated ? <span>at the end of its range: turning faster than it can tell</span> : null}
        </div>
      )}
    </div>
  );
}
