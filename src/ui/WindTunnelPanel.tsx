// The wind tunnel's panel (engine track, owner #139, first half #156). Its own file so the tools track's UI files stay theirs.
// Settings: on/off, wind speed, altitude (the World tab's), which of roll / pitch / yaw are free. While playing: lift, drag,
// side force, the three moments about the hold point and the attitude, each with a plain-language Why? and its numbers.
// The engine side is sim/windTunnel.ts; the numbers here are exactly the air forces the engine applies (windTunnel.test.ts).

import { useState, type ReactNode } from 'react';
import { useStore } from '../app/store';
import { usePlay, useSmoke, useTunnel, type TunnelView } from '../sim/controller';
import { smokeSlowdown } from '../viewport/TunnelScene';
import { worldOf } from '../kernel/world';
import { useKernel } from '../app/derived';
import type { TunnelReading } from '../sim/windTunnel';
import { NumberField } from './fields';
import { KStat } from './Why';
import { Icon } from './icons';
import { fixed } from './format';
import './windTunnel.css';

/** The switch in the Play bar (shown while stopped). */
export function TunnelToggle() {
  const on = useTunnel((s) => s.on);
  return (
    <label className="hud-button" title="Wind tunnel: the model is held at its centre of mass and the wind blows at its nose (−X end)">
      <input type="checkbox" checked={on} onChange={(e) => useTunnel.getState().set({ on: e.target.checked })} /> Wind tunnel
    </label>
  );
}

/** a reading with its sign; below a millionth it is shown as 0 (no "−0": the sum of many faces is never exactly zero) */
const n = (x: number, unit: string) => (Math.abs(x) < 1e-6 ? `0 ${unit}` : `${x < 0 ? '−' : ''}${fixed(Math.abs(x), 3)} ${unit}`);
const deg = (x: number) => { const r = Math.round(x * 10) / 10; return `${r < 0 ? '−' : r > 0 ? '+' : ''}${Math.abs(r).toFixed(1)}°`; };

export function WindTunnelPanel() {
  const t = useTunnel();
  const status = usePlay((s) => s.status);
  const reading = usePlay((s) => s.tunnel);
  const [folded, setFolded] = useState(false);
  if (!t.on) return null;
  const playing = status === 'playing' || status === 'paused';
  return (
    <div className="tunnel" aria-label="Wind tunnel">
      <header>
        <button className="section-title" onClick={() => setFolded(!folded)} aria-expanded={!folded}>Wind tunnel<Icon name={folded ? 'chevronRight' : 'chevronDown'} size={9} /></button>
        <button className="icon-button" title="Leave the wind tunnel" onClick={() => t.set({ on: false })}><Icon name="close" size={11} /></button>
      </header>
      {!folded && <Settings playing={playing} />}
      {!folded && playing && reading && <Readouts r={reading} />}
      {!folded && !playing && <p className="tunnel-hint">Press Play. The model is held at its centre of mass; nothing slides, and only the axes you free can turn. The wind blows at the nose (the −X end) and no floor is under it.</p>}
    </div>
  );
}

function SmokeAndView({ playing }: { playing: boolean }) {
  const t = useTunnel();
  const { lines, wind, ms } = useSmoke();
  const views: [TunnelView, string, string][] = [
    ['free', 'Free', 'Orbit the camera as usual'],
    ['front', 'Front', 'Locked: from ahead, looking down the wind at the nose'],
    ['side', 'Side', 'Locked: from the side, nose on the left, wind blowing left to right'],
    ['top', 'Top', 'Locked: from above'],
    ['chase', 'Chase', 'Locked behind the model, turning with it'],
  ];
  const slow = smokeSlowdown(lines, wind);
  return (
    <>
      <div className="tunnel-axes" role="group" aria-label="Camera">
        <span>Camera</span>
        {views.map(([v, label, hint]) => (
          <button key={v} className={`chip ${t.view === v ? 'on' : ''}`} aria-pressed={t.view === v} title={hint} onClick={() => t.set({ view: v })}>{label}</button>
        ))}
      </div>
      <label className="tunnel-smoke" title="Smoke lines: where the air goes round the model, traced through the same solved air that pushes on it">
        <input type="checkbox" checked={t.smoke} onChange={(e) => t.set({ smoke: e.target.checked })} /> Smoke
        {t.smoke && <span className="tunnel-key"><i className="slow" />slower <i className="mid" />wind <i className="fast" />faster</span>}
      </label>
      {t.smoke && playing && (
        <p className="tunnel-hint">
          {lines ? <>Puffs slowed {fixed(slow, 2)}× so you can follow them. Lines traced in {fixed(ms / 1000, 2)} s, beside the physics. </> : <>Working out the smoke… </>}
          The lines follow the attached air: where real air tears away behind a blunt shape, they still close in behind it.
        </p>
      )}
    </>
  );
}

function Settings({ playing }: { playing: boolean }) {
  const t = useTunnel();
  const project = useStore((s) => s.project);
  const setEnvironment = useStore((s) => s.setEnvironment);
  const world = worldOf(project);
  const usesAltitude = world.atmosphere === 'isa' || world.atmosphere === 'mars';
  const axes: [keyof typeof t.free, string, string][] = [
    ['roll', 'Roll', 'Roll: turning about the nose-to-tail line (one wing down)'],
    ['pitch', 'Pitch', 'Pitch: nose up or down'],
    ['yaw', 'Yaw', 'Yaw: nose left or right'],
  ];
  return (
    <div className="tunnel-settings">
      <NumberField label="Wind" unit="m/s" min={0} value={t.speed} onChange={(v) => t.set({ speed: v })} title={`${fixed(t.speed * 3.6, 3)} km/h. Changes right away, also while playing.`} />
      {usesAltitude
        ? <NumberField label="Altitude" unit="m" min={-600} step={100} value={project.environment.altitude} onChange={(v) => setEnvironment({ altitude: v })} title="Sets the air: density, temperature and pressure of the standard atmosphere at this height (World tab). Changes right away, also while playing." />
        : <p className="tunnel-hint">Air: {world.preset} (World tab). Altitude applies on Earth and Mars.</p>}
      <div className="tunnel-axes" role="group" aria-label="Free to turn">
        <span>Free to turn</span>
        {axes.map(([k, label, hint]) => (
          <button key={k} className={`chip ${t.free[k] ? 'on' : ''}`} aria-pressed={t.free[k]} title={`${hint}. ${t.free[k] ? 'Free: the air may turn it.' : 'Locked at the angle below.'}`}
            onClick={() => t.set({ free: { ...t.free, [k]: !t.free[k] } })}>{label}</button>
        ))}
      </div>
      <div className="tunnel-at" role="group" aria-label="Held at">
        {axes.map(([k, label, hint]) => (
          <NumberField key={k} label={label} unit="°" min={-180} step={1} value={t.at?.[k] ?? 0}
            onChange={(v) => t.set({ at: { roll: 0, pitch: 0, yaw: 0, ...t.at, [k]: v } })}
            title={`${hint}, from how you built it. Locked: held at this angle. Free: starts here. + = ${k === 'roll' ? 'right wing down' : k === 'pitch' ? 'nose up' : 'nose right'}.`} />
        ))}
      </div>
      {playing && <p className="tunnel-hint">Freeing or locking an axis, or a new angle, takes effect when you Reset and Play again.</p>}
      <SmokeAndView playing={playing} />
      <div className="tunnel-air">
        <KStat label="Air density" entity="world" k="rho" />
        <KStat label="Temperature" entity="world" k="T" />
        <KStat label="Pressure" entity="world" k="p" />
        <KStat label="Gravity" entity="world" k="g" />
      </div>
    </div>
  );
}

type Key = 'lift' | 'drag' | 'side' | 'roll' | 'pitch' | 'yaw' | 'attitude' | 'q';

function Readouts({ r }: { r: TunnelReading }) {
  const [why, setWhy] = useState<Key | null>(null);
  const kernel = useKernel();
  const rho = (kernel.tryGet('world', 'rho') as number | undefined) ?? 0;
  const row = (k: Key, label: string, value: string, hint?: string) => (
    <button className={`stat tunnel-row ${why === k ? 'open' : ''}`} onClick={() => setWhy(why === k ? null : k)} title={hint ?? 'Why this value?'}>
      <span>{label}</span><strong>{value}</strong>
    </button>
  );
  const cdA = r.q > 0 ? r.drag / r.q : 0;
  return (
    <div className="tunnel-readouts" aria-live="off">
      <div className="tunnel-group">Air on the model</div>
      {row('lift', 'Lift', n(r.lift, 'N'))}
      {row('drag', 'Drag', n(r.drag, 'N'))}
      {row('side', 'Side force', n(r.side, 'N'))}
      <div className="tunnel-group">Turning it about the hold</div>
      {row('roll', 'Roll moment', n(r.roll, 'N·m'), 'Positive: right wing down')}
      {row('pitch', 'Pitch moment', n(r.pitch, 'N·m'), 'Positive: nose up')}
      {row('yaw', 'Yaw moment', n(r.yaw, 'N·m'), 'Positive: nose right')}
      <div className="tunnel-group">Attitude</div>
      {row('attitude', 'Roll · pitch · yaw', `${deg(r.attitude.roll)} ${deg(r.attitude.pitch)} ${deg(r.attitude.yaw)}`)}
      {row('q', 'Dynamic pressure', n(r.q, 'Pa'))}
      {why && <Why k={why} r={r} rho={rho} cdA={cdA} />}
    </div>
  );
}

function Why({ k, r, rho, cdA }: { k: Key; r: TunnelReading; rho: number; cdA: number }) {
  const lw = r.weight > 0 ? r.lift / r.weight : 0;
  const text: Record<Key, ReactNode> = {
    lift: <>The air pushes on every face of the model; lift is the part of all those pushes that points straight up. Your model weighs {n(r.weight, 'N')}, so lift ÷ weight = <b>{fixed(lw, 3)}</b>: at 1 it would hold itself up in this wind; below 1 it would sink. Lift grows with the square of the wind speed and with the air's density.</>,
    drag: <>The part of the air's push that points along the wind, the push trying to blow the model away. For any shape, drag = ½ρv² × C<sub>d</sub>A. Here ½ρv² = {n(r.q, 'Pa')}, so this model's drag area C<sub>d</sub>A = drag ÷ ½ρv² = <b>{fixed(cdA * 1e4, 3)} cm²</b>: the size of a flat plate, face-on, that would feel the same drag. Double the wind and drag goes up four times.</>,
    side: <>The air's push sideways, to the model's right (+) or left (−), seen from behind. A model straight in the wind and the same on both sides has none; turn it (yaw) or make one side different and it appears.</>,
    roll: <>How hard the air tries to roll the model about its nose-to-tail line: each face's push times how far it acts from the hold point, added up. Positive rolls the right wing down. Locked, the stand resists exactly this; free, this is what turns it.</>,
    pitch: <>How hard the air tries to tip the nose up (+) or down (−) about the hold point: each push times its distance from the hold, added up. If the model, once turned nose-up, gets a nose-down moment back, it is stable in pitch, the same reason a dart flies straight.</>,
    yaw: <>How hard the air tries to swing the nose right (+) or left (−) about the hold point. A tail fin behind the hold makes this push the nose back into the wind: a weathervane.</>,
    attitude: <>How far the held part has turned since Play started, in the order pilots use: first heading (yaw), then nose up (pitch), then roll. Locked axes stay at 0°; free ones move only because the air (or gravity, if the hold is not at the centre of mass) turns them.</>,
    q: <>½ × air density × wind speed²: the push a face would feel if it stopped the wind dead. Here ½ × {fixed(rho, 4)} kg/m³ × ({fixed(r.speed, 3)} m/s)² = <b>{n(r.q, 'Pa')}</b>. Every air force scales with it: thinner air higher up means less of it at the same speed.</>,
  };
  return (
    <div className="tunnel-why" role="note">
      <span className="eyebrow">Why?</span>
      <p>{text[k]}</p>
      <p className="tunnel-axes-note">Measured in the tunnel's own axes: wind along +X into the nose (−X end), up is +Y. Held at {r.hold.map((x) => fixed(x, 4)).join(', ')} mm (the centre of mass). These are the same air forces that move the model in Play.</p>
    </div>
  );
}
