// Inside and outside radius, each on its own (owner #158), with the real mouse and keyboard on the owner's bearing:
// the outer ring's Outside radius typed (the inside stays), Inside radius typed (the outside stays), the inside handle
// dragged in (stops at the balls) and out, and ⌥ + the outside handle (the inside stays).
// Usage: node docs/bench/ui-bore.mjs 'http://localhost:4179/#bench' [shots dir]
import { chromium } from 'playwright-core';
const url = process.argv[2] ?? 'http://localhost:4179/#bench', out = process.argv[3];
const r = 4.9, outerR = 155, wall = 10, pitch = outerR - wall - r, nodes = {}, children = { root: [] };
const part = (id, name, parentId, shape, pos, extra = {}) => { nodes[id] = { id, name, type: 'part', parentId, position: pos, rotation: [0, 0, 0], visible: true, shape, shell: { hollow: false, wall: 2, openEnds: false }, materialId: 'steel-1018', massOverride: null, ...extra }; (children[parentId ?? 'root'] ??= []).push(id); };
nodes.bb = { id: 'bb', name: 'Ball Bearing', type: 'group', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, collapsed: false }; children.root.push('bb'); children.bb = [];
part('outer', 'Outer Ring', 'bb', { kind: 'cylinder', radius: outerR, length: 12 }, [0, 0, 0], { shell: { hollow: true, wall, openEnds: true } });
part('inner', 'Inner Ring', 'bb', { kind: 'cylinder', radius: pitch - r, length: 12 }, [0, 0, 0], { shell: { hollow: true, wall, openEnds: true } });
for (let i = 0; i < 50; i++) { const a = (i / 50) * Math.PI * 2; part('ball' + i, 'Sphere ' + (i + 1), 'bb', { kind: 'sphere', radius: r }, [+(pitch * Math.cos(a)).toFixed(3), 0, +(pitch * Math.sin(a)).toFixed(3)]); }
part('body', 'Body A', null, { kind: 'cylinder', radius: 200, length: 300 }, [0, 0, 0], { shell: { hollow: true, wall: 3, openEnds: true }, materialId: 'al-6061-t6' });
const project = { version: 1, name: 'Bearing', nodes, children, customMaterials: [], joints: [], environment: { altitude: 0, airspeed: 20, temperatureOffset: 0 } };

const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const pg = await b.newPage({ viewport: { width: 1512, height: 860 }, deviceScaleFactor: 1 });
pg.on('pageerror', (e) => console.log('PAGEERROR', e.message));
await pg.goto(url); await pg.waitForFunction(() => window.__renaissance?.store && window.__renaissance.camera, null, { timeout: 30000 });
const ev = (f, a) => pg.evaluate(f, a), wait = (ms) => pg.waitForTimeout(ms);
let fails = 0; const ok = (l, c, x = '') => { if (!c) fails++; console.log(c ? 'ok  ' : 'FAIL', l, x); };
const ring = () => ev(() => { const n = window.__renaissance.store.getState().project.nodes.outer; return { R: n.shape.radius, wall: n.shell.wall, inner: +(n.shape.radius - n.shell.wall).toFixed(2) }; });
const toScreen = (w) => ev((w) => { const { camera, size } = window.__renaissance; camera.updateMatrixWorld(); const v = camera.position.clone().set(...w).project(camera); const r = document.querySelector('canvas').getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * size.width, r.top + (1 - v.y) / 2 * size.height]; }, w);
await ev((p) => { const s = window.__renaissance.store.getState(); s.loadProject(p); s.select(['outer']); s.setView({ contact: true }); s.requestCamera({ kind: 'view', dir: [0, 1, 0.0001] }); }, project);
await wait(1500);

// typed
const field = (label) => pg.locator('label.field', { has: pg.locator('.field-label', { hasText: new RegExp(`^${label}$`) }) }).locator('input');
await field('Outside radius').fill('170'); await field('Outside radius').press('Enter'); await wait(150);
let g = await ring(); ok('Outside radius 170 typed: the inside stays at 145', g.R === 170 && g.inner === 145, JSON.stringify(g));
await pg.keyboard.press('Meta+z'); await wait(150);
await field('Inside radius').fill('148'); await field('Inside radius').press('Enter'); await wait(150);
g = await ring(); ok('Inside radius 148 typed: the outside stays at 155', g.R === 155 && g.inner === 148, JSON.stringify(g));
await pg.keyboard.press('Meta+z'); await wait(150);
g = await ring(); ok('undo: back to 155 / 145', g.R === 155 && g.inner === 145, JSON.stringify(g));

// dragged: the inside handle (on the bore, at −X)
await pg.mouse.click(5, 5); await ev(() => { const s = window.__renaissance.store.getState(); s.select(['outer']); s.setView({ gizmo: 'size' }); }); await wait(500);
const drag = async (from, to, alt = false) => {
  const a = await toScreen(from), z = await toScreen(to);
  await pg.mouse.move(a[0], a[1]); await wait(150); if (alt) await pg.keyboard.down('Alt'); await pg.mouse.down();
  for (let i = 1; i <= 20; i++) { await pg.mouse.move(a[0] + ((z[0] - a[0]) * i) / 20, a[1] + ((z[1] - a[1]) * i) / 20); await wait(25); }
  const text = await pg.locator('.gizmo-readout').textContent().catch(() => '');
  await pg.mouse.up(); if (alt) await pg.keyboard.up('Alt'); await wait(250); return text;
};
let t = await drag([-145, 6, 0], [-135, 6, 0]);
g = await ring(); ok('inside handle dragged inward: stops at the balls, outside stays', g.R === 155 && g.inner >= 144.9 && g.inner <= 145.1, JSON.stringify(g) + ' · ' + t);
t = await drag([-144.9, 6, 0], [-150, 6, 0]);
g = await ring(); ok('inside handle dragged outward about 5 mm: bore ≈ 150, outside 155', g.R === 155 && Math.abs(g.inner - 150) < 0.7, JSON.stringify(g) + ' · ' + t);
if (out) await pg.screenshot({ path: `${out}/bore-inside.png` });
await pg.keyboard.press('Meta+z'); await wait(200);
t = await drag([155, 0, 0], [165, 0, 0], true);
g = await ring(); ok('⌥ + outside handle 10 mm out: outside 165, inside stays 145', Math.abs(g.R - 165) < 0.6 && g.inner === 145, JSON.stringify(g) + ' · ' + t);
t = await drag([g.R, 0, 0], [g.R + 60, 0, 0], true);
g = await ring(); ok('⌥ + outside handle far out: stops at Body A (its inside is 197), inside stays 145', g.R <= 197.3 && g.R > 190 && g.inner === 145, JSON.stringify(g) + ' · ' + t);
await pg.keyboard.press('Meta+z'); await wait(150); await pg.keyboard.press('Meta+z'); await wait(250);
g = await ring(); ok('undo twice: back to 155 / 145', g.R === 155 && g.inner === 145, JSON.stringify(g));
t = await drag([155, 0, 0], [150, 0, 0]);
g = await ring(); ok('outside handle inward without ⌥ (the wall stays, so the bore moves into the balls): it stays', g.R >= 154.7 && g.wall === 10, JSON.stringify(g) + ' · ' + t);
t = await drag([g.R, 0, 0], [165, 0, 0]);
g = await ring(); ok('outside handle outward without ⌥: as before, the wall stays 10 (the bore moves too)', Math.abs(g.R - 165) < 0.6 && g.wall === 10, JSON.stringify(g) + ' · ' + t);
if (out) await pg.screenshot({ path: `${out}/bore-outside.png` });
await b.close();
console.log(fails ? `${fails} FAILED` : 'all ok');
process.exit(fails ? 1 : 0);
