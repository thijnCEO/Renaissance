// The Play speed check, in the owner's own browser (engine track, plan step 1; owner #139): open the app with #speed
// behind the address. It plays each complex example for a while and shows how fast it ran (1.00× = real time), with a
// line to copy back. Nothing to install. The same check from a terminal: docs/bench/play-speed.mjs.
import type { Project } from '../core/model';
import * as sim from '../sim/controller';
import { useStore } from '../app/store';

/** what to play; `drive`: motors switched on once Play runs (the roll-out winches at 30 %, as in src/app/rollout.test.ts) */
export const SPEED_MODELS: { id: string; what: string; drive?: [string, number][] }[] = [
  { id: 'humboldt-folded', what: 'Humboldt, wings folded (servos swing them out)' },
  { id: 'rollout-stowed', what: 'Roll-out drone, stowed, both winches on 30 %', drive: [['winchR', 0.3], ['winchL', 0.3]] },
  { id: 'humboldt', what: 'Humboldt, wings out, 2 beers' },
  { id: 'rollout-latch', what: 'Roll-out drone, wings out, latches' },
  { id: 'jet-engine', what: 'Jet engine layout, 15 m/s wind' },
  { id: 'turbine-30', what: '129-part turbine, 8 m/s wind' },
];
const SECONDS = 15;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function speedCheck(examples: { id: string; build: () => Project }[]) {
  const box = document.createElement('div');
  box.setAttribute('role', 'status');
  box.style.cssText = 'position:fixed;left:50%;top:72px;transform:translateX(-50%);z-index:50;max-width:640px;padding:14px 18px;border-radius:var(--r-l);background:var(--surface-3);color:var(--text-1);box-shadow:var(--shadow-3);font:13px/1.5 var(--font-ui)';
  const rows: string[] = [];
  const show = (now: string, done = false) => {
    box.innerHTML = `<div style="font:600 15px var(--font-display);margin-bottom:6px">Play speed check</div>`
      + `<div style="color:var(--text-2);margin-bottom:8px">Each example plays for ${SECONDS} s; 1.00× means as fast as real time. Why? It shows how much of real time this computer can work out, model by model.</div>`
      + `<pre style="margin:0;font:12px/1.6 var(--font-mono);white-space:pre-wrap">${rows.join('\n')}</pre>`
      + `<div style="margin-top:8px;color:var(--text-2)">${now}</div>`
      + (done ? '<button class="hud-button" style="margin-top:8px">Copy the results</button>' : '');
    box.querySelector('button')?.addEventListener('click', () => navigator.clipboard?.writeText(rows.join('\n')));
  };
  document.body.appendChild(box);
  rows.push(`${navigator.hardwareConcurrency ?? '?'} cores · ${navigator.userAgent.match(/(Chrome|Firefox|Safari)\/[\d.]+/)?.[0] ?? 'browser'}`);
  for (const m of SPEED_MODELS) {
    const ex = examples.find((e) => e.id === m.id);
    if (!ex) continue;
    show(`Playing: ${m.what}…`);
    useStore.getState().loadProject(ex.build());
    useStore.getState().select([]);
    await wait(800);
    const t0 = performance.now();
    void sim.play();
    while (!sim.activeSim() && !sim.usePlay.getState().error && performance.now() - t0 < 120000) await wait(50);
    for (const [d, v] of m.drive ?? []) sim.drive(d, v, true);
    const t1 = performance.now(), s0 = sim.activeSim()?.time ?? 0;
    await wait(SECONDS * 1000);
    const pace = ((sim.activeSim()?.time ?? 0) - s0) / ((performance.now() - t1) / 1000);
    rows.push(`${m.what.padEnd(48)} ${pace.toFixed(2)}×`);
    sim.reset();
    await wait(500);
  }
  show('Done. Copy the results and send them back.', true);
}
