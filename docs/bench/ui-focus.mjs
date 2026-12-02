export default async ({ pg, ev, wait, ok, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`);
  await ev(() => { const s = window.__renaissance.store.getState(); s.loadProject(window.__renaissance.examples.find((e) => e.id === 'turbine-30').build()); s.select([]); s.requestCamera({ kind: 'frame' }); }); await wait(900);
  await pg.locator('.row-name', { hasText: /^Cone$/ }).click(); await pg.locator('button', { hasText: 'Work on this only' }).click(); await wait(1000); await pg.screenshot({ path: `${out}/o1.png` });
  ok('focused on the cone', await g((s) => s.focus?.ids.join()) === 'cone' && await pg.locator('.focus-bar').count() === 1);
  await pg.mouse.click(1000, 250); await wait(150); ok('greyed parts can’t be clicked', await g((s) => s.selection.every((id) => id === 'cone' || id === 'bore')), await g((s) => s.selection));
  await pg.locator('button', { hasText: 'Hide the rest' }).click(); await wait(250); await pg.screenshot({ path: `${out}/o2.png` });
  await pg.keyboard.press('Escape'); await pg.keyboard.press('Escape'); await wait(150); ok('Esc leaves', await g((s) => s.focus) === null);
  await pg.locator('.row-name', { hasText: /^Floor$/ }).click(); await wait(80); await pg.locator('.chip', { hasText: '↻' }).first().click(); await wait(100); ok('90° about X by button', await g((s) => Math.abs(Math.abs(s.project.nodes.floor.rotation[0]) - 90) < 1e-3), await g((s) => s.project.nodes.floor.rotation));
  await pg.mouse.move(900, 600); await pg.keyboard.press('Alt+Shift+KeyX'); await wait(100); ok('⌥⇧X turns back', await g((s) => s.project.nodes.floor.rotation.every((v) => Math.abs(v) < 1e-3)), await g((s) => s.project.nodes.floor.rotation));
};
