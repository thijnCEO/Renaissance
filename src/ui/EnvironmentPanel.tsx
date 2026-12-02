// The World tab: a controlled environment. Pick a planet or a lab, set the
// conditions, and switch individual laws of physics on or off.

import { useMemo, useState } from 'react';
import { useStore } from '../app/store';
import { useAirReadout } from '../sim/airReadout';
import { useKernel } from '../app/derived';
import { atmosphere } from '../core/atmosphere';
import { PRESETS, worldOf, type WorldPreset, type WorldSettings } from '../kernel/world';
import type { Domain } from '../kernel/kernel';
import { NumberField, Section, Stat } from './fields';
import { KStat, toggleLaw } from './Why';
import { fixed, pct } from './format';

function setWorld(patch: Partial<WorldSettings>) {
  useStore.getState().commit((p) => { p.environment.world = { ...worldOf(p), ...patch }; });
}

export function EnvironmentPanel() {
  const project = useStore((s) => s.project);
  const setEnvironment = useStore((s) => s.setEnvironment);
  const kernel = useKernel();
  const env = project.environment;
  const world = worldOf(project);
  const hasAir = world.atmosphere !== 'none';
  const usesAltitude = world.atmosphere === 'isa' || world.atmosphere === 'mars';

  return (
    <div className="inspector">
      <Section title="World">
        <div className="segmented small presets">
          {(Object.keys(PRESETS) as WorldPreset[]).map((id) => (
            <button key={id} className={world.preset === id ? 'active' : ''} onClick={() => setWorld({ preset: id, ...PRESETS[id].settings })}>{PRESETS[id].label}</button>
          ))}
        </div>
        <p className="hint small">{PRESETS[world.preset].blurb}</p>
      </Section>

      <Section title="Conditions">
        {usesAltitude && (
          <>
            <NumberField label="Altitude" unit="m" min={-600} step={100} value={env.altitude} onChange={(v) => setEnvironment({ altitude: v })} />
            <input className="slider" type="range" min={0} max={20000} step={50} value={Math.min(env.altitude, 20000)} onChange={(e) => setEnvironment({ altitude: Number(e.target.value) })} />
            <div className="chip-row stops">
              {ALT_STOPS.map(([h, label]) => (
                <button key={h} className={`chip ${env.altitude === h ? 'on' : ''}`} onClick={() => setEnvironment({ altitude: h })} title={`${h.toLocaleString()} m`}>{label}</button>
              ))}
            </div>
            <NumberField label="Day temperature" unit="± K" step={5} value={env.temperatureOffset} onChange={(v) => setEnvironment({ temperatureOffset: v })} title="0 = a standard day. +15 = a hot summer day." />
          </>
        )}
        {!usesAltitude && (
          <NumberField label={hasAir ? 'Chamber temp.' : 'Surroundings'} unit="°C" step={5} value={world.labT} onChange={(v) => setWorld({ labT: v, preset: world.preset })} />
        )}
        {world.atmosphere === 'lab' && <NumberField label="Chamber pressure" unit="kPa" min={0} step={5} value={world.labP / 1000} onChange={(v) => setWorld({ labP: v * 1000 })} />}
        {(world.preset === 'lab') && <NumberField label="Gravity" unit="m/s²" min={0} step={0.5} value={world.g0} onChange={(v) => setWorld({ g0: v })} />}
        {hasAir && <NumberField label="Airspeed" unit="m/s" min={0} value={env.airspeed} onChange={(v) => setEnvironment({ airspeed: v })} title={`${fixed(env.airspeed * 3.6, 3)} km/h`} />}
      {hasAir && <NumberField label="Wind in Play" unit="m/s" min={0} value={env.wind?.speed ?? 0} onChange={(v) => setEnvironment({ wind: { speed: v, toward: env.wind?.toward ?? 0 } })} title="Moving air while playing. Anchor a model and turn this up for a wind tunnel." />}
      {hasAir && (env.wind?.speed ?? 0) > 0 && <NumberField label="Wind blows toward" unit="°" step={15} value={env.wind?.toward ?? 0} onChange={(v) => setEnvironment({ wind: { speed: env.wind?.speed ?? 0, toward: v } })} title="0° = along +X, 90° = along −Z" />}
      </Section>

      <Section id="air" title={hasAir ? 'The air' : 'Space around the model'}>
        <KStat label={hasAir ? 'Temperature' : 'Surroundings'} entity="world" k="T" />
        <KStat label="Pressure" entity="world" k="p" />
        <KStat label="Air density" entity="world" k="rho" hint="Thinner air = less lift, less drag, less cooling" />
        {hasAir && <KStat label="Speed of sound" entity="world" k="a" />}
        {hasAir && <KStat label="Viscosity" entity="world" k="mu" />}
        <KStat label="Gravity" entity="world" k="g" />
      </Section>

      {world.atmosphere === 'isa' && env.altitude > 100_000 && (
        <p className="callout">Above the Kármán line (100 km) the air is too thin to act like a fluid: wings stop working, and speed of sound, Mach and Reynolds number no longer apply.</p>
      )}

      {(world.preset === 'orbit' || (usesAltitude && env.altitude >= 50_000) || world.atmosphere === 'none') && world.g0 > 0 && (
        <Section title="Space">
          <KStat label="Gravity vs surface" entity="world" k="gFrac" hint="Still strong in orbit — astronauts float because they are falling around the planet." />
          <KStat label="Orbital speed here" entity="world" k="vOrbit" />
          <KStat label="Time for one orbit" entity="world" k="period" />
        </Section>
      )}

      {hasAir && !(world.atmosphere === 'isa' && env.altitude > 100_000) && (
        <Section title="Flow around the model">
          <KStat label="Dynamic pressure" entity="world" k="q" hint="½ρv² — scales every aerodynamic force" />
          <KStat label="Mach number" entity="world" k="mach" />
          <KStat label="Reynolds number" entity="world" k="Re" hint="Based on the largest wing chord" />
        </Section>
      )}

      {hasAir && !(world.atmosphere === 'isa' && env.altitude > 100_000) && env.airspeed > 0 && <Aerodynamics />}

      {usesAltitude && world.atmosphere === 'isa' && <WhatIf />}

      <StructureTest />

      <LawSwitches />

      {usesAltitude && world.atmosphere === 'isa' && (
        <Section title="Atmosphere profile">
          <AtmosphereChart altitude={env.altitude} deltaT={env.temperatureOffset} />
        </Section>
      )}
      <p className="hint small pad">Click any value to see why it is what it is. {kernel.quantities.size} quantities computed by {new Set([...kernel.quantities.values()].map((q) => q.law).filter(Boolean)).size} laws.</p>
    </div>
  );
}

function Aerodynamics() {
  const aoa = useStore((s) => s.project.environment.angleOfAttack ?? 4);
  const setEnvironment = useStore((s) => s.setEnvironment);
  const kernel = useKernel();
  const on = !kernel.isDisabled('air-on-faces');
  const working = useAirReadout((s) => s.working);
  const known = on && kernel.tryGet('model', 'drag') !== undefined;
  const lw = kernel.tryGet('model', 'LW') as number | undefined;
  return (
    <Section title="Lift & drag">
      <p className="hint small">Air pushing on every face of the model, held still in this wind. Where air stays attached, faces see each other (air speeds up over curved tops); where it tears away, each face is pushed on its own. Estimates: compare designs, check the Why? for limits.</p>
      <NumberField label="Air arrives from below by" unit="°" step={1} value={aoa} onChange={(v) => setEnvironment({ angleOfAttack: v })} title="Angle of attack: how far the air comes up from under the nose (−X end)" />
      {on && !known && <p className="hint small" role="status">{working ? 'Working out the air on every face… you can keep building.' : 'No moving air here: set an airspeed, or add a part.'}</p>}
      {on ? (
        <>
          {lw != null && <p className={`verdict ${lw >= 1 ? 'ok' : 'warn'}`}>{lw >= 1 ? 'Enough lift to fly' : 'Not enough lift to fly'}</p>}
          <KStat label="Lift" entity="model" k="lift" />
          <KStat label="Lift ÷ weight" entity="model" k="LW" hint="1 = level flight" />
          <KStat label="Speed needed at this angle" entity="model" k="vNeeded" />
          <KStat label="Drag" entity="model" k="drag" />
          <KStat label="Drag area (C_d·A)" entity="model" k="CdA" />
          <KStat label="Lift-to-drag" entity="model" k="LD" hint="Glide ratio: metres forward per metre lost" />
          <KStat label="Pitch" entity="model" k="stable" />
          <KStat label="Power to overcome drag" entity="model" k="power" />
        </>
      ) : (
        <p className="hint small">The air law is switched off.</p>
      )}
    </Section>
  );
}

const LOAD_CASES: [number, string, string][] = [
  [1, 'Resting', 'Just gravity'], [2.5, 'Gentle turns', 'Everyday flying / handling'], [4, 'Sport', 'Sport RC flying'],
  [8, 'Aerobatic', 'Hard manoeuvres'], [20, 'Bumpy landing', 'Landing on soft gear'], [100, 'Drop on floor', '30 cm drop onto a hard floor'],
];

function StructureTest() {
  const n = useStore((s) => s.project.environment.loadFactor ?? 1);
  const setEnvironment = useStore((s) => s.setEnvironment);
  const hasJoints = (useStore((s) => s.project.joints) ?? []).length > 0;
  return (
    <Section title="Structure test">
      <p className="hint small">The model is held at its support and pulled by gravity × this load factor. Real life adds turns, bumps and drops.</p>
      <NumberField label="Load factor" unit="g" min={0} step={0.5} value={n} onChange={(v) => setEnvironment({ loadFactor: v })} />
      <div className="chip-row stops">
        {LOAD_CASES.map(([g, label, hint]) => (
          <button key={g} className={`chip ${n === g ? 'on' : ''}`} title={`${hint} — about ${g} g`} onClick={() => setEnvironment({ loadFactor: g })}>{label}</button>
        ))}
      </div>
      {hasJoints ? (
        <>
          <KStat label="Weakest part" entity="model" k="weakest" />
          <KStat label="Whole model holds up to" entity="model" k="maxGAll" />
        </>
      ) : (
        <p className="hint small">Connect parts (select two, ⌘J) to see how the structure carries load. Press T for the structure view.</p>
      )}
    </Section>
  );
}

const ALT_STOPS: [number, string][] = [[0, 'Sea level'], [3000, '3 km'], [10000, 'Airliner'], [20000, 'Stratosphere'], [100000, 'Kármán'], [400000, 'ISS']];

const DOMAIN_ORDER: Domain[] = ['Gravity', 'Atmosphere', 'Flow', 'Materials', 'Thermal', 'Mass', 'Geometry', 'Motion'];

function LawSwitches() {
  const kernel = useKernel();
  const [open, setOpen] = useState(false);
  const toggleable = kernel.laws.filter((l) => l.toggleable);
  const fired = new Set([...kernel.firings.keys()].map((k) => k.split('@')[0]));
  const byDomain = DOMAIN_ORDER.map((d) => [d, kernel.laws.filter((l) => l.domain === d)] as const).filter(([, ls]) => ls.length);

  return (
    <Section title="Laws of physics" right={<button className="link" onClick={() => setOpen((o) => !o)}>{open ? 'Show switches only' : 'Show all laws'}</button>}>
      <p className="hint small">Switch a law off to see what it contributes. The kernel falls back to a simpler rule.</p>
      {(open ? byDomain : [['Switchable' as Domain, toggleable] as const]).map(([domain, laws]) => (
        <div key={domain} className="law-group">
          {open && <span className="eyebrow">{domain}</span>}
          {laws.map((l) => {
            const off = kernel.isDisabled(l.id);
            return (
              <div key={l.id} className={`law ${off ? 'off' : ''} ${fired.has(l.id) ? 'active' : ''}`}>
                <div className="law-text">
                  <span className="law-name">{l.name}</span>
                  <code>{l.formula}</code>
                </div>
                {l.toggleable ? (
                  <label className="toggle compact" title={off ? 'Turn on' : 'Turn off'}>
                    <input type="checkbox" checked={!off} onChange={() => toggleLaw(l.id)} />
                    <span className="toggle-track"><span className="toggle-thumb" /></span>
                  </label>
                ) : (
                  <span className={`badge ${l.confidence}`}>{l.confidence === 'exact' ? 'exact' : l.confidence === 'standard' ? 'model' : 'estimate'}</span>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </Section>
  );
}

function WhatIf() {
  const env = useStore((s) => s.project.environment);
  const kernel = useKernel();
  const [dh, setDh] = useState(100);
  const [dist, setDist] = useState(1000);
  const M = (kernel.tryGet('model', 'M') as number) ?? 0;
  const g = (kernel.tryGet('world', 'g') as number) ?? 9.80665;
  const here = atmosphere(env.altitude, env.temperatureOffset);
  const up = atmosphere(env.altitude + dh, env.temperatureOffset);
  const energy = M * g * dh;
  return (
    <Section title="What if it climbs?">
      <NumberField label="Climb" unit="m" value={dh} onChange={setDh} step={50} />
      <NumberField label="Over a distance" unit="m" min={1} value={dist} onChange={setDist} step={100} />
      <Stat label="Climb angle" value={`${fixed((Math.atan2(dh, dist) * 180) / Math.PI, 3)}°`} />
      <Stat label="Air density change" value={pct(up.density / here.density - 1)} />
      <Stat label="Speed for the same lift" value={`${fixed(env.airspeed * Math.sqrt(here.density / up.density), 4)} m/s`} hint="Lift ∝ ρv², so thinner air needs more speed" />
      <Stat label="Energy to lift the mass" value={`${fixed(energy, 4)} J · ${fixed(energy / 3600, 3)} Wh`} hint="m·g·Δh only — drag and propulsion losses come on top" />
    </Section>
  );
}

function AtmosphereChart({ altitude, deltaT }: { altitude: number; deltaT: number }) {
  const W = 280, H = 190, pad = { l: 34, r: 34, t: 8, b: 22 };
  const maxAlt = 20000;
  const data = useMemo(() => {
    const out: { h: number; rho: number; T: number }[] = [];
    for (let h = 0; h <= maxAlt; h += 250) {
      const a = atmosphere(h, deltaT);
      out.push({ h, rho: a.density, T: a.temperature - 273.15 });
    }
    return out;
  }, [deltaT]);
  const y = (h: number) => pad.t + (1 - h / maxAlt) * (H - pad.t - pad.b);
  const xr = (rho: number) => pad.l + (rho / 1.4) * (W - pad.l - pad.r);
  const xT = (T: number) => pad.l + ((T + 70) / 100) * (W - pad.l - pad.r);
  const rhoPath = data.map((d, i) => `${i ? 'L' : 'M'}${xr(d.rho).toFixed(1)},${y(d.h).toFixed(1)}`).join('');
  const tPath = data.map((d, i) => `${i ? 'L' : 'M'}${xT(d.T).toFixed(1)},${y(d.h).toFixed(1)}`).join('');
  const hh = Math.min(altitude, maxAlt);
  const cur = atmosphere(hh, deltaT);
  return (
    <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Air density and temperature versus altitude">
      {[0, 5000, 10000, 15000, 20000].map((h) => (
        <g key={h}>
          <line x1={pad.l} x2={W - pad.r} y1={y(h)} y2={y(h)} className="gridline" />
          <text x={pad.l - 4} y={y(h) + 3} textAnchor="end" className="tick">{h / 1000}k</text>
        </g>
      ))}
      <path d={rhoPath} className="series-a" />
      <path d={tPath} className="series-b" />
      <line x1={pad.l} x2={W - pad.r} y1={y(hh)} y2={y(hh)} className="marker-line" />
      <circle cx={xr(cur.density)} cy={y(hh)} r={3.5} className="dot-a" />
      <circle cx={xT(cur.temperature - 273.15)} cy={y(hh)} r={3.5} className="dot-b" />
      <text x={pad.l} y={H - 6} className="legend-a">— density (0–1.4 kg/m³)</text>
      <text x={W - pad.r} y={H - 6} textAnchor="end" className="legend-b">— temp (−70…30 °C)</text>
    </svg>
  );
}
