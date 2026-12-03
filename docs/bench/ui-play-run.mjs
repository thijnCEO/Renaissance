// Play's controls with the physics running by its own clock (engine track): pause stops time, resume goes on, one step
// moves 1/60 s, 0.25× runs at a quarter speed, the hand still pulls, reset goes back. Built site:
//   node docs/bench/ui-play-run.mjs http://localhost:4179 [screenshot.png]
import { createRequire } from 'module';
let pw; try { pw = await import('playwright-core'); } catch { pw = createRequire(import.meta.url)('playwright'); }
const [base = 'http://localhost:4179', shot] = process.argv.slice(2);
const b = await pw.chromium.launch(process.platform === 'darwin' ? { channel: 'chrome', headless: true } : {});
const pg = await b.newPage({ viewport: { width: 1400, height: 850 } });
const errors = []; pg.on('pageerror', (e) => errors.push(e.message));
await pg.goto(base.replace(/\/?(#.*)?$/, '/#bench'));
await pg.waitForFunction(() => window.__renaissance?.store, null, { timeout: 60000 });
const wait = (ms) => pg.waitForTimeout(ms);
const T = () => pg.evaluate(() => window.__renaissance.sim.activeSim()?.time ?? -1);
const checks = [];
const check = (name, ok, got) => { checks.push(ok); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${got}`); };
await pg.evaluate(() => { const R = window.__renaissance; R.store.getState().loadProject(R.examples.find((e) => e.id === 'pin-hinge').build()); R.store.getState().select([]); });
await wait(800);
await pg.keyboard.press('Space');
await pg.waitForFunction(() => window.__renaissance.sim.activeSim(), null, { timeout: 60000 });
await wait(2000);
const t1 = await T(); check('playing: time runs about as fast as the clock', t1 > 1.2 && t1 < 2.3, `${t1.toFixed(2)} s after 2 s`);
await pg.keyboard.press('Space'); await wait(300);
const p1 = await T(); await wait(1000); const p2 = await T();
check('paused: time stands still', Math.abs(p2 - p1) < 1e-9, `${p1.toFixed(3)} → ${p2.toFixed(3)}`);
await pg.evaluate(() => window.__renaissance.sim.stepOnce()); await wait(400);
const p3 = await T(); check('one step: 1/60 s', Math.abs(p3 - p2 - 1 / 60) < 0.002, `+${(p3 - p2).toFixed(4)} s`);
await pg.evaluate(() => window.__renaissance.sim.usePlay.getState().setSpeed(0.25));
await pg.keyboard.press('Space'); await wait(2000);
const p4 = await T(); check('0.25×: a quarter of the clock', p4 - p3 > 0.35 && p4 - p3 < 0.6, `+${(p4 - p3).toFixed(2)} s in 2 s`);
await pg.evaluate(() => window.__renaissance.sim.usePlay.getState().setSpeed(1));
// the hand: grab the top leaf and pull it up; the pull shows
const pulled = await pg.evaluate(async () => {
  const s = window.__renaissance.sim, ok = s.grabPart('top', [0, 30, 0]);
  s.pullTo([0, 200, 0]);
  await new Promise((r) => setTimeout(r, 1200));
  const f = s.usePlay.getState().pull; s.releasePart(); return { ok, f };
});
check('the hand pulls while running', pulled.ok && pulled.f > 0, `${pulled.f?.toFixed(2)} N`);
await pg.keyboard.press('Shift+Space'); await wait(500);
check('reset: stopped', (await pg.evaluate(() => window.__renaissance.sim.usePlay.getState().status)) === 'stopped', 'stopped');
// a complex one: the folded Humboldt swings its wings out within the first few seconds of the clock
await pg.evaluate(() => { const R = window.__renaissance; R.store.getState().loadProject(R.examples.find((e) => e.id === 'humboldt-folded').build()); R.store.getState().select([]); });
await wait(1000);
await pg.keyboard.press('Space');
await pg.waitForFunction(() => window.__renaissance.sim.activeSim(), null, { timeout: 60000 });
await wait(8000);
const h = await T(); check('folded Humboldt: simulated time after 8 s of clock', h > 2, `${h.toFixed(2)} s`);
if (shot) await pg.screenshot({ path: shot });
check('no page errors', errors.length === 0, errors.join(' | ') || 'none');
console.log(`${checks.filter(Boolean).length}/${checks.length} checks`);
await b.close();
