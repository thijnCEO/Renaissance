// How fast Play runs for every example, in a real browser: simulated time per wall-clock second after 6 s of Play.
// Run against the dev server or the built site: node play-pace.cjs [url] [filter]
const { chromium } = require('playwright');
(async () => {
const url = process.argv[2] || 'http://localhost:1420', filter = new RegExp(process.argv[3] || '.');
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 } });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await pg.goto(url); await pg.waitForFunction(() => window.__renaissance?.store, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
const ids = await ev(() => window.__renaissance.examples.map((e) => e.id));
for (const id of ids.filter((x) => filter.test(x))) {
  await ev((id) => { const r = window.__renaissance, s = r.store.getState(); r.sim.reset(); s.loadProject(r.examples.find((e) => e.id === id).build()); }, id); await wait(800);
  await pg.mouse.click(700, 120); await pg.keyboard.press('Escape'); await pg.keyboard.press('Space');
  const t0 = Date.now();
  await pg.waitForFunction(() => window.__renaissance.sim.usePlay.getState().status === 'playing', null, { timeout: 120000 }).catch(() => {});
  const prep = (Date.now() - t0) / 1000, s0 = await ev(() => window.__renaissance.sim.usePlay.getState().time), w0 = Date.now();
  await wait(6000);
  const s1 = await ev(() => window.__renaissance.sim.usePlay.getState().time);
  console.log(`${id.padEnd(28)} start ${prep.toFixed(1)} s, ${((s1 - s0) / ((Date.now() - w0) / 1000)).toFixed(2)}× real time`);
  await pg.keyboard.press('Space'); await wait(500);
}
await b.close();
})();
