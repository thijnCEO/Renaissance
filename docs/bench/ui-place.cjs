// Placing a new part where you click (owner #143), driven by the real mouse. node docs/bench/ui-place.cjs <shots dir>
// with the dev server on 1420 (npx vite --port 1420).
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
const S = () => 'window.__renaissance.store.getState()';
const bounds = (id) => ev((id) => { const s = window.__renaissance.store.getState(); const n = s.project.nodes[id]; return n ? { pos: n.position, rot: n.rotation, parent: n.parentId } : null; }, id);
// an empty project with one 100 × 50 × 80 box on the floor
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject({ version: 1, name: 'Place', nodes: {}, children: { root: [] }, customMaterials: [], joints: [], environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 } });
  s.addPart('box', { id: 'base', parentId: null, position: [0, 25, 0] }); s.select([]); s.requestCamera({ kind: 'frame' }); }); await wait(1200);
// toolbar Cylinder → placing mode
await pg.locator('button.tool.labeled', { hasText: 'Cylinder' }).click(); await wait(200);
ok('toolbar button enters placing mode', await ev(() => window.__renaissance.store.getState().placing != null));
ok('status bar says what to do', (await pg.locator('.statusbar').innerText()).includes('Placing'));
// hover over the box's top face: the ghost follows
let top = await toScreen([20, 50, 10]); await pg.mouse.move(top[0], top[1]); await wait(300);
await pg.screenshot({ path: `${out}/p1-ghost-on-top.png` });
const n0 = await ev(() => Object.keys(window.__renaissance.store.getState().project.nodes).length);
await pg.mouse.click(top[0], top[1]); await wait(300);
const s1 = await ev(() => { const s = window.__renaissance.store.getState(); return { n: Object.keys(s.project.nodes).length, sel: s.selection, placing: s.placing }; });
const cyl = await bounds(s1.sel[0]);
ok('click on the top face places the cylinder standing on it', s1.n === n0 + 1 && cyl && Math.abs(cyl.pos[1] - 150) < 0.01 && Math.abs(cyl.pos[0] - 20) < 1 && Math.abs(cyl.pos[2] - 10) < 1, JSON.stringify(cyl));
ok('placed part is selected, placing ends', s1.sel.length === 1 && s1.placing == null);
await pg.screenshot({ path: `${out}/p2-placed-on-top.png` });
// keyboard: add menu → sphere, snap 10, ⇧-click on the floor twice, then Esc
await ev(() => { const s = window.__renaissance.store.getState(); s.setView({ snap: 10 }); s.requestCamera({ kind: 'home' }); }); await wait(1000);
await pg.mouse.move(5, 400);
await ev(() => window.__renaissance.store.getState().select([]));
await ev(() => window.__renaissance.store.getState().setOverlay('add')); await wait(150);
await pg.keyboard.press('4'); await wait(150);
ok('add menu key 4 → sphere placing', await ev(() => window.__renaissance.store.getState().placing?.what?.shape === 'sphere'));
let f1 = await toScreen([153, 0, -148]); await pg.mouse.move(f1[0], f1[1]); await wait(200);
await pg.screenshot({ path: `${out}/p3-ghost-on-floor.png` });
await pg.keyboard.down('Shift'); await pg.mouse.click(f1[0], f1[1]); await wait(200);
let f2 = await toScreen([-196, 0, -152]); await pg.mouse.click(f2[0], f2[1]); await pg.keyboard.up('Shift'); await wait(200);
const s2 = await ev(() => { const s = window.__renaissance.store.getState(); return { spheres: Object.values(s.project.nodes).filter((n) => n.type === 'part' && n.shape.kind === 'sphere').map((n) => n.position), placing: s.placing != null }; });
ok('⇧-click twice: two spheres on the floor, snapped to 10 mm, still placing', s2.spheres.length === 2 && s2.placing && s2.spheres.every((p) => Math.abs(p[1] - 40) < 0.01 && p[0] % 10 === 0 && p[2] % 10 === 0), JSON.stringify(s2));
await pg.keyboard.press('Escape'); await wait(100);
ok('Esc stops placing', await ev(() => window.__renaissance.store.getState().placing == null));
// a drag (turning the view) while placing doesn't place anything
await pg.locator('button.tool.labeled', { hasText: 'Box' }).click(); await wait(100);
const n2 = await ev(() => Object.keys(window.__renaissance.store.getState().project.nodes).length);
const c0 = await toScreen([0, 0, 300]); await pg.mouse.move(c0[0], c0[1]); await pg.mouse.down(); await pg.mouse.move(c0[0] + 80, c0[1] + 30, { steps: 6 }); await pg.mouse.up(); await wait(200);
ok('dragging the view places nothing', (await ev(() => Object.keys(window.__renaissance.store.getState().project.nodes).length)) === n2);
await pg.keyboard.press('Escape');
// side face: cylinder on the box's +X face sticks out along X
await ev(() => window.__renaissance.store.getState().requestCamera({ kind: 'frame' })); await wait(800);
await pg.locator('button.tool.labeled', { hasText: 'Cylinder' }).click(); await wait(100);
let side = await toScreen([50, 25, 0]); await pg.mouse.move(side[0], side[1]); await wait(200);
await pg.screenshot({ path: `${out}/p4-ghost-on-side.png` });
await pg.mouse.click(side[0], side[1]); await wait(200);
const sc = await bounds(await ev(() => window.__renaissance.store.getState().selection[0]));
ok('cylinder on the side face points out along +X', sc && Math.abs(sc.pos[0] - 150) < 0.01 && Math.abs(sc.rot[2] + 90) < 0.01, JSON.stringify(sc));
// component from the list
await pg.keyboard.press('Shift+N'); await wait(300);
await pg.locator('.component').first().click(); await wait(200);
ok('component list → placing', await ev(() => 'component' in (window.__renaissance.store.getState().placing?.what ?? {})));
let f3 = await toScreen([0, 0, -250]); await pg.mouse.move(f3[0], f3[1]); await wait(200);
await pg.screenshot({ path: `${out}/p5-component-ghost.png` });
await pg.mouse.click(f3[0], f3[1]); await wait(300);
const comp = await ev(() => { const s = window.__renaissance.store.getState(); const g = s.project.nodes[s.selection[0]]; return g && { type: g.type, component: g.component, pos: g.position }; });
ok('component placed where clicked', comp?.type === 'group' && !!comp.component && Math.abs(comp.pos[2] + 250) < 30, JSON.stringify(comp));
await pg.screenshot({ path: `${out}/p6-component-placed.png` });
await b.close();
})();
