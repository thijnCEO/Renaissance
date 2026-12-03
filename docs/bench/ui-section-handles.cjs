// A section as its own thing (owner #147–#149), driven by the real mouse: click a section to pick it (tinted), drag its
// own handles (one end's radius: a cone; its length), the guides while resizing (snap where it meets another part, ⌘ /
// Ctrl = free), its own hollow, and the size labels of a part with a section taken away.
// node docs/bench/ui-section-handles.cjs <shots dir>   with the dev server on 1420 (npx vite --port 1420).
const { chromium } = require('playwright');
(async () => {
const out = process.argv[2] || '.';
const b = await chromium.launch();
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
let errors = 0;
pg.on('pageerror', (e) => { errors++; console.log('PAGEERROR', e.message); }); pg.on('console', (m) => m.type() === 'error' && !/404/.test(m.text()) && console.log('ERR', m.text().slice(0, 300)));
await pg.goto('http://localhost:1420'); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 60000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
let fails = 0;
const ok = (l, c, x = '') => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', l, x); };
const toScreen = (w) => ev((w) => { const { camera } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; }, w);
const part = (id) => ev((id) => JSON.parse(JSON.stringify(window.__renaissance.store.getState().project.nodes[id] ?? null)), id);
const mass = async () => { const t = await pg.locator('.statusbar span', { hasText: 'Mass' }).first().innerText(); return parseFloat(t.replace(/[^0-9.]/g, '')); };
const undo = async () => { await pg.keyboard.press('Control+z'); await wait(400); };
const readout = async () => (await pg.locator('.gizmo-readout').allInnerTexts()).join(' | ');
// drag from one world point to another, in steps, with the real mouse; `look` reads the readout just before letting go
const drag = async (from, to, look) => {
  const a = await toScreen(from), z = await toScreen(to);
  await pg.mouse.move(a[0], a[1]); await wait(120); await pg.mouse.down(); await wait(60);
  for (let k = 1; k <= 14; k++) { await pg.mouse.move(a[0] + ((z[0] - a[0]) * k) / 14, a[1] + ((z[1] - a[1]) * k) / 14); await wait(30); }
  await wait(150);
  const r = look ? await readout() : '';
  await pg.mouse.up(); await wait(400);
  return r;
};

// a rod Ø 20 standing up, three sections each 30 long (bottom at 0, top at 90); a block beside its middle section
await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject({ version: 1, name: 'Section handles', nodes: {}, children: { root: [] }, customMaterials: [], joints: [], environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 } });
  s.addPart('cylinder', { id: 'rod', parentId: null, position: [0, 45, 0] }); s.updateNode('rod', { name: 'Rod', shape: { kind: 'turned', sections: [0, 1, 2].map(() => ({ length: 30, bottom: 10, top: 10 })) } });
  s.addPart('box', { id: 'block', parentId: null, position: [35, 60, 0] }); s.updateNode('block', { name: 'Block', shape: { kind: 'box', width: 20, height: 20, depth: 20, fillet: 0 } });
  s.select(['rod']); s.setView({ gizmo: 'size', dimensions: false }); s.requestCamera({ kind: 'view', dir: [0, 0.001, 1] }); });
await wait(900);
await ev(() => window.__renaissance.store.getState().requestCamera({ kind: 'frame' })); await wait(900);
const m0 = await mass();

// click its middle section (it is selected already): that section is picked, and tinted
let c = await toScreen([0, 50, 10]); await pg.mouse.click(c[0], c[1]); await wait(400);
ok('a second click picks the section under the pointer', await ev(() => JSON.stringify(window.__renaissance.store.getState().activeSection) === '{"part":"rod","i":1}'));
await pg.screenshot({ path: `${out}/sh1-picked.png` });

// its end rim pulled out toward the block: it snaps where it meets the block (radius 25) and says so
let r = await drag([10, 60, 0], [24.7, 60, 0], true);
let s = (await part('rod')).shape.sections;
ok('pulling its end rim out: it meets the block and says so', /meets Block/.test(r), r);
ok('…the section ends at radius 25 (a cone from 10), its start and the other sections as they were', Math.abs(s[1].top - 25) < 0.05 && s[1].bottom === 10 && s[0].top === 10 && s[2].bottom === 10, JSON.stringify(s));
// the status bar adds up both parts (same metal): mass goes as the volume of rod + block (8000 mm³)
const cone = (h, R, q) => (Math.PI * h * (R * R + R * q + q * q)) / 3, V0 = 8000 + 3 * Math.PI * 100 * 30, want = (m0 * (8000 + 2 * Math.PI * 100 * 30 + cone(30, 10, s[1].top))) / V0;
ok('…and it is heavier by the cone\'s extra metal', Math.abs((await mass()) / want - 1) < 0.01, `${m0} → ${await mass()} (want ${want.toFixed(4)})`);
await pg.screenshot({ path: `${out}/sh2-cone-meets-block.png` });
await undo();

// on the way there, still short of it: the gap is shown
c = await toScreen([10, 60, 0]); const z = await toScreen([21, 60, 0]);
await pg.mouse.move(c[0], c[1]); await wait(120); await pg.mouse.down();
for (let k = 1; k <= 10; k++) { await pg.mouse.move(c[0] + ((z[0] - c[0]) * k) / 10, c[1] + ((z[1] - c[1]) * k) / 10); await wait(30); }
await wait(150); r = await readout();
await pg.screenshot({ path: `${out}/sh3-gap.png` });
await pg.mouse.up(); await wait(300);
ok('short of the block: the gap still left is shown', /mm gap to Block/.test(r), r);
await undo();

// Ctrl (⌘) held: no snap
await pg.keyboard.down('Control');
r = await drag([10, 60, 0], [24.2, 60, 0], true);
await pg.keyboard.up('Control'); await wait(200);
s = (await part('rod')).shape.sections;
ok('⌘ / Ctrl held: it goes where you put it (no snap)', Math.abs(s[1].top - 24.2) < 0.3 && Math.abs(s[1].top - 25) > 0.2, `${s[1].top} · ${r}`);
await undo();

// its length: pull its end up 10 mm; the rod's bottom stays where it is
await drag([0, 60, 0], [0, 70, 0]);
const rod = await part('rod');
ok('pulling its end: that section is 40 long, the others 30, the bottom stays on the floor', JSON.stringify(rod.shape.sections.map((x) => Math.round(x.length * 10) / 10)) === '[30,40,30]' && Math.abs(rod.position[1] - 50) < 0.05, JSON.stringify([rod.shape.sections.map((x) => x.length), rod.position]));
await undo();

// its own hollow: the side view shows the empty inside; the mass drops by the hole
await pg.locator('.chip', { hasText: /^hollow$/ }).first().click(); await wait(500);
const m2 = await mass(), hole = Math.PI * 8 * 8 * 30;                       // wall 2 (the default), ends closed by the solid sections
ok('section 2 made hollow: lighter by the empty inside (Ø 16 × 30)', Math.abs((m0 - m2) / m0 - hole / V0) < 0.002, `${m0} → ${m2}`);
ok('…the side view shows which part is hollow', (await pg.locator('.side-view path.hollow').count()) > 0);
ok('…its ends say they are closed by the solid sections next to it', (await pg.locator('.hint', { hasText: 'closed by section' }).count()) === 2);
await pg.screenshot({ path: `${out}/sh4-hollow.png` });

// the size labels of a wheel with half of it taken away: 40 across, not Ø 80
await ev(() => { const s = window.__renaissance.store.getState(); s.addPart('cylinder', { id: 'wheel', parentId: null, position: [150, 10, 0] }); s.updateNode('wheel', { name: 'Wheel', shape: { kind: 'cylinder', radius: 40, length: 20 }, slices: [{ id: 'h', dir: [1, 0, 0], across: [0, 0, 1], at: [0], sections: [{}, { along: 0 }] }] }); s.select(['wheel']); s.setView({ gizmo: 'translate', dimensions: true }); s.requestCamera({ kind: 'frame' }); });
await wait(900);
const labels = await pg.locator('.dim-label').allInnerTexts();
ok('half a wheel: the labels give what is there (40 × 20 × 80), not Ø 80', labels.includes('40') && labels.includes('80') && labels.includes('20') && !labels.some((t) => /Ø/.test(t)), JSON.stringify(labels));
await pg.screenshot({ path: `${out}/sh5-half-wheel-sizes.png` });
ok('no page errors', errors === 0);
console.log(fails ? `${fails} FAILED` : 'all ok');
await b.close();
})();
