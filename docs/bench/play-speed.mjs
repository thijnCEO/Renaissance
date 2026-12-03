// Play speed on the complex builds, in a real browser (engine track, plan step 1; owner #139 "optimize play A LOT").
// For each model: load it, press Play, run it for N seconds of wall time, and report how much simulated time it got
// through (1.00× = real time). Uses the built site.
//
//   npm run build && npx vite preview --port 4179
//   node docs/bench/play-speed.mjs http://localhost:4179 [seconds per model, default 15] [example ids, comma-separated]
//
// On a Mac it uses the installed Chrome with the real graphics chip; elsewhere the bundled Chromium (software drawing:
// compare runs on the same machine only). Prints one line per model and a summary to paste back.
import { createRequire } from 'module';
import os from 'os';
let pw; try { pw = await import('playwright-core'); } catch { pw = createRequire(import.meta.url)('playwright'); }
const mac = process.platform === 'darwin';
const [base = 'http://localhost:4179', secs = '15', only] = process.argv.slice(2);
/** what to run; `drive`: motors switched on once Play runs (the roll-out winches at 30 %, as in src/app/rollout.test.ts) */
const MODELS = [
  { id: 'humboldt-folded', what: 'Humboldt, wings folded (servos swing them out)' },
  { id: 'rollout-stowed', what: 'Roll-out drone, stowed, both winches on 30 %', drive: [['winchR', 0.3], ['winchL', 0.3]] },
  { id: 'humboldt', what: 'Humboldt, wings out, 2 beers' },
  { id: 'rollout-latch', what: 'Roll-out drone, wings out, latches' },
  { id: 'jet-engine', what: 'Jet engine layout, 15 m/s wind' },
  { id: 'turbine-30', what: '129-part turbine, 8 m/s wind' },
].filter((m) => !only || only.split(',').includes(m.id));

const b = await pw.chromium.launch(mac ? { channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] } : {});
const pg = await b.newPage({ viewport: { width: 1400, height: 850 } });
pg.on('pageerror', (e) => console.log('PAGE ERROR', e.message.slice(0, 200)));
await pg.goto(base.replace(/\/?(#.*)?$/, '/#bench'));
await pg.waitForFunction(() => window.__renaissance?.store, null, { timeout: 60000 });
console.log(`Renaissance Play speed — ${mac ? 'Chrome' : 'Chromium'} on ${os.cpus()[0]?.model ?? '?'} (${os.cpus().length} cores), ${secs} s per model`);
const rows = [];
for (const m of MODELS) {
  const r = await pg.evaluate(async ({ id, drive, secs }) => {
    const R = window.__renaissance, { play, usePlay, activeSim, reset } = R.sim;
    R.store.getState().loadProject(R.examples.find((e) => e.id === id).build());
    R.store.getState().select([]);
    await new Promise((r) => setTimeout(r, 800));
    const t0 = performance.now();
    play();
    while (!activeSim() && !usePlay.getState().error && performance.now() - t0 < 120000) await new Promise((r) => setTimeout(r, 50));
    const ready = performance.now() - t0;
    for (const [d, v] of drive ?? []) R.sim.drive(d, v, true);
    const t1 = performance.now(), s0 = activeSim()?.time ?? 0;
    const frames = []; let last = t1;
    while (performance.now() - t1 < secs * 1000) { await new Promise(requestAnimationFrame); const t = performance.now(); frames.push(t - last); last = t; }
    const wall = (performance.now() - t1) / 1000, sim = (activeSim()?.time ?? 0) - s0;
    frames.sort((a, b) => a - b);
    const out = { ready: ready / 1000, pace: sim / wall, sim, frame: frames[frames.length >> 1], error: usePlay.getState().error };
    reset(); await new Promise((r) => setTimeout(r, 500));
    return out;
  }, { id: m.id, drive: m.drive, secs: +secs });
  rows.push({ ...m, ...r });
  console.log(`${m.what.padEnd(48)} ${r.pace.toFixed(2).padStart(5)}× real time   (${r.sim.toFixed(2)} s in ${secs} s; Play ready after ${r.ready.toFixed(1)} s; frame ${r.frame.toFixed(0)} ms)${r.error ? '  ERROR ' + r.error : ''}`);
}
console.log('\nsummary: ' + rows.map((r) => `${r.id} ${r.pace.toFixed(2)}x`).join(', '));
await b.close();
