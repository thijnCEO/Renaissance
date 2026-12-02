export default async ({ pg, ev, wait, ok, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`);
  await g((s) => { s.newProject(); const solid = { hollow: false, wall: 1, openEnds: false };
    s.addPart('box', { id: 'block', parentId: null, name: 'Block', shape: { kind: 'box', width: 80, height: 40, depth: 60, fillet: 2 } });
    for (const [i, x] of [-22, 22].entries()) s.addPart('cylinder', { id: 'd' + i, parentId: null, name: 'Drill ' + (i + 1), shape: { kind: 'cylinder', radius: 9, length: 80 }, shell: solid, position: [x, 0, 0], cutFrom: ['block'] });
    s.select([]); s.requestCamera({ kind: 'view', dir: [0.5, 0.8, 0.7] }); }); await wait(1000);
  await pg.screenshot({ path: `${out}/c1.png` });
  await pg.locator('[title^="Show the cutting shapes"]').click(); await wait(150); await pg.screenshot({ path: `${out}/c2.png` }); ok('ghosts hidden', await g((s) => !s.view.cutters)); await pg.keyboard.press('x'); await wait(50); ok('X shows them', await g((s) => s.view.cutters));
  await pg.locator('.row-name', { hasText: /^Drill 1$/ }).click(); await wait(150); await pg.locator('button', { hasText: 'Apply: keep the hole' }).click(); await wait(200); ok('applied: shape gone, hole kept, block selected', await g((s) => !s.project.nodes.d0 && s.project.nodes.block.holes.length === 1 && s.selection[0] === 'block'));
  await pg.locator('.row-name', { hasText: /^Drill 2$/ }).click(); await wait(80); await pg.mouse.move(700, 800); await pg.keyboard.press('Backspace'); await wait(200); ok('deleted: hole kept', await g((s) => !s.project.nodes.d1 && s.project.nodes.block.holes.length === 2)); console.log(await g((s) => s.notice));
  await pg.locator('.row-name', { hasText: /^Block$/ }).click(); await wait(250); await pg.screenshot({ path: `${out}/c3.png` }); ok('holes listed', await pg.locator('.section-title', { hasText: 'Holes (2)' }).count() === 1);
};
