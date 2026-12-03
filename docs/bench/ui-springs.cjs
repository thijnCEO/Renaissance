const { chromium } = require('playwright');
(async () => {
const out = process.argv[2];
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message)); pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 300)));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
const ok = (l, c, x = '') => console.log(c ? 'ok  ' : 'FAIL', l, x);
const toScreen = (w) => ev((w) => { const { camera } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, w);
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'springs').build()); s.requestCamera({ kind: 'frame' }); }); await wait(1500);
await pg.screenshot({ path: `${out}/s1-example.png` });
// place a third spring by clicks: base top at x=0, then the block's side
await pg.keyboard.press('Shift+N'); await wait(300);
await pg.locator('.component', { hasText: '71491CS' }).click(); await wait(200);
let a = await toScreen([0, 20, 30]); await pg.mouse.click(a[0], a[1]); await wait(200);
let c = await toScreen([-70, 60, 25]); await pg.mouse.click(c[0], c[1]); await wait(400);
const n = await ev(() => window.__renaissance.store.getState().project.springs.length);
ok('spring placed by two clicks', n === 3, n);
await ev(() => window.__renaissance.store.getState().select(['block'])); await wait(300);
const t = await pg.locator('.panel-section', { hasText: 'Springs (' }).innerText().catch(() => '');
ok('inspector: rate vs catalogue, solid, set limit', /Rate/.test(t) && /catalogue/.test(t) && /Takes a set/.test(t), t.match(/Rate[^\n]*\n?[^\n]*/)?.[0]);
await pg.screenshot({ path: `${out}/s2-inspector.png` });
// undo the extra spring, then play
await ev(() => window.__renaissance.store.getState().undo()); await wait(200);
await pg.mouse.click(1100, 120); await pg.keyboard.press('Escape'); await pg.keyboard.press('Space');
await pg.waitForFunction(() => window.__renaissance.sim.usePlay.getState().status === 'playing', null, { timeout: 60000 }); await wait(250);
await pg.screenshot({ path: `${out}/s3-playing.png` });
await wait(2500);
const r = await ev(() => window.__renaissance.sim.usePlay.getState().springs.map((s) => [s.id, Math.round(s.length * 100) / 100, Math.round(s.force * 100) / 100]));
ok('springs push while playing', r.length === 2, JSON.stringify(r));
await pg.screenshot({ path: `${out}/s4-later.png` });
await b.close();
})();
