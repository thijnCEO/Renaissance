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
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'pin-hinge').build()); s.requestCamera({ kind: 'frame' }); }); await wait(1500);
// place a torsion spring by clicks: pin end, bottom leaf, top leaf
await pg.keyboard.press('Shift+N'); await wait(300);
await pg.locator('.component', { hasText: 'TO-5080R' }).click(); await wait(200);
for (const w of [[0, 101, 27], [0, 30, 25], [-12, 150, 12]]) { const s = await toScreen(w); await pg.mouse.click(s[0], s[1]); await wait(250); }
const t = await ev(() => window.__renaissance.store.getState().project.torsions);
ok('torsion spring placed by three clicks', t?.length === 1, JSON.stringify(t?.[0] && { a: t[0].a, b: t[0].b, axis: t[0].axis.map((v) => Math.round(v * 100) / 100) }));
await ev(() => window.__renaissance.store.getState().select(['top'])); await wait(300);
const txt = await pg.locator('.panel-section', { hasText: 'Torsion springs (' }).innerText().catch(() => '');
ok('inspector shows its rate vs catalogue', /catalogue/.test(txt), txt.match(/Rate[^\n]*\n?[^\n]*/)?.[0]);
await pg.screenshot({ path: `${out}/t1-placed.png` });
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'spring-hinge').build()); s.requestCamera({ kind: 'frame' }); }); await wait(1200);
await pg.mouse.click(1100, 120); await pg.keyboard.press('Escape'); await pg.keyboard.press('Space');
await pg.waitForFunction(() => window.__renaissance.sim.usePlay.getState().status === 'playing', null, { timeout: 60000 }); await wait(3000);
const r = await ev(() => window.__renaissance.sim.usePlay.getState().torsions);
ok('torsion spring works while playing', r.length === 1 && Math.abs(r[0].moment) > 0, JSON.stringify(r));
await pg.screenshot({ path: `${out}/t2-playing.png` });
await b.close();
})();
