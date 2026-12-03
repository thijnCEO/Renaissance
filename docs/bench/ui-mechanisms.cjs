// Browser check of the simple mechanisms (owner #134): pick each from the Examples list like a person would, see its card in
// Learn, press Play, screenshot before and after. Run against the dev server: node ui-mechanisms.cjs <shots dir>
const { chromium } = require('playwright');
(async () => {
const out = process.argv[2];
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
let errors = 0;
pg.on('pageerror', (e) => { errors++; console.log('PAGEERROR', e.message); }); pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 300)));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
const ok = (l, c, x = '') => console.log(c ? 'ok  ' : 'FAIL', l, x);
const ids = await ev(() => window.__renaissance.examples.filter((e) => e.id.startsWith('mech-')).map((e) => e.id));
for (const id of ids) {
  if (await ev(() => window.__renaissance.sim.usePlay.getState().status !== 'stopped')) { await pg.keyboard.press('Space'); await wait(400); }
  await pg.selectOption('select.examples', id); await wait(1500);
  const card = await pg.locator('.concept-card').first().innerText().catch(() => '');
  ok(`${id}: card in Learn`, /Mechanism/i.test(card) && /Watch in Play/i.test(card), card.split('\n')[1]);
  await pg.screenshot({ path: `${out}/${id}-0.png` });
  await pg.mouse.click(700, 120); await pg.keyboard.press('Escape'); await pg.keyboard.press('Space');
  await pg.waitForFunction(() => window.__renaissance.sim.usePlay.getState().status === 'playing', null, { timeout: 60000 }).catch(() => {});
  await wait(2500);
  ok(`${id}: playing`, await ev(() => window.__renaissance.sim.usePlay.getState().status === 'playing'));
  await pg.screenshot({ path: `${out}/${id}-1.png` });
  await pg.keyboard.press('Space'); await wait(300);
}
ok('no page errors', errors === 0, errors);
await b.close();
})();
