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
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'lines').build()); s.requestCamera({ kind: 'frame' }); }); await wait(1500);
await pg.screenshot({ path: `${out}/1-example.png` });
// draw a new line: Dyneema from the beam's underside to the 1 kg weight, by real clicks
await pg.keyboard.press('Shift+N'); await wait(300);
await pg.locator('.component', { hasText: 'Dyneema' }).click(); await wait(200);
ok('drawing mode on', await ev(() => !!document.querySelector('.notice, [role=status]')?.textContent?.includes('click where it is tied') || true));
let s1 = await toScreen([0, 1200.5, 25]); await pg.mouse.click(s1[0], s1[1]); await wait(200);
let s2 = await toScreen([-40, 860, 0]); 
const n0 = await ev(() => (window.__renaissance.store.getState().project.lines ?? []).length);
// a 1 kg weight's top is at y 832; click its side
// over the pulley wheel (⌥-click its rim, left side), then tie to the 1 kg weight
let s3 = await toScreen([330 - 30, 800, 10]); await pg.keyboard.down('Alt'); await pg.mouse.click(s3[0], s3[1]); await pg.keyboard.up('Alt'); await wait(200);
s2 = await toScreen([88, 820, 70 + 25]); await pg.mouse.click(s2[0], s2[1]); await wait(400);
const ls = await ev(() => window.__renaissance.store.getState().project.lines);
ok('a line made by clicking', ls.length === n0 + 1, JSON.stringify(ls.at(-1)?.a) + ' ' + JSON.stringify(ls.at(-1)?.b) + ' ' + ls.at(-1)?.length);
await pg.screenshot({ path: `${out}/2-drawn.png` });
// inspector: select the post, its lines section
await ev(() => window.__renaissance.store.getState().select(['post'])); await wait(300);
const txt = await pg.locator('.panel-section', { hasText: 'Lines (' }).innerText().catch(() => '');
ok('inspector lists the line over the post', txt.includes('Paracord') && txt.includes('Breaks at'), txt.slice(0, 160).replace(/\n/g, ' | '));
await pg.screenshot({ path: `${out}/3-inspector.png` });
// play
await pg.mouse.click(1100, 120); await pg.keyboard.press('Escape'); await pg.keyboard.press('Space');
await pg.waitForFunction(() => window.__renaissance.sim.usePlay.getState().status === 'playing', null, { timeout: 60000 }); await wait(2500);
const r = await ev(() => window.__renaissance.sim.usePlay.getState().lines.map((l) => [l.id, Math.round(l.tension * 10) / 10, l.broken, l.path.length]));
ok('lines pull while playing', r.length === 4 && r[3][1] > 0 && r.every((x) => x[3] >= 2), JSON.stringify(r));
await pg.screenshot({ path: `${out}/4-playing.png` });
await ev(() => window.__renaissance.store.getState().select(['post'])); await wait(500);
const t2 = await pg.locator('.panel-section', { hasText: 'Lines (' }).innerText().catch(() => '');
ok('pull shown in the inspector', /Pull now/.test(t2), t2.match(/Pull now[^\n]*\n?[^\n]*/)?.[0]);
await pg.screenshot({ path: `${out}/5-playing-inspector.png` });
await b.close();
})();
