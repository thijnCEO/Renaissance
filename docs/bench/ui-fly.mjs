export default async ({ pg, ev, wait, ok }) => {
  const cam = () => ev(() => window.__renaissance.camera.position.toArray()), d = (a, b) => Math.hypot(...a.map((v, i) => v - b[i]));
  await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'turbine-30').build()); s.select([]); s.requestCamera({ kind: 'frame' }); }); await wait(900);
  const hold = async (keys, ms) => { const a = await cam(); for (const k of keys) await pg.keyboard.down(k); await wait(ms); for (const k of keys) await pg.keyboard.up(k); await wait(350); return d(a, await cam()); };
  const w = await hold(['w'], 400), s = await hold(['s'], 400), a = await hold(['a'], 400); ok('W, S, A fly', w > 200 && s > 200 && a > 200, [w, s, a].map(Math.round)); await hold(['d'], 400);
  const f = await hold(['Shift', 'd'], 400); ok('⇧ about four times as fast', f > 2.5 * a && f < 5.5 * a, Math.round(f)); await hold(['Shift', 'a'], 400);
  const y0 = (await cam())[1]; await hold(['e'], 300); ok('E goes up', (await cam())[1] > y0 + 100); await hold(['q'], 300);
  const c = await cam(); await wait(600); ok('stops when let go', d(c, await cam()) < 0.5);
  const fr = await ev(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyD', key: 'd' })); const r = []; let l = performance.now(); for (let i = 0; i < 60; i++) { await new Promise(requestAnimationFrame); const n = performance.now(); r.push(n - l); l = n; } window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyD', key: 'd' })); r.sort((x, y) => x - y); return r[30]; }); ok('smooth while flying (ms per frame)', fr < 20, fr.toFixed(1));
  await wait(500); await pg.locator('.row-name', { hasText: /^Cone$/ }).dblclick(); const b = await cam(); await pg.keyboard.type('wasd'); await wait(200); ok('typing a name doesn’t fly', d(b, await cam()) < 0.5); await pg.keyboard.press('Escape');
  await pg.mouse.move(900, 400); const z = await cam(); await pg.mouse.wheel(0, -300); await wait(400); ok('scroll zooms', d(z, await cam()) > 50);
};
