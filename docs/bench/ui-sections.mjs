export default async ({ pg, ev, wait, ok, toScreen, out }) => {
  const g = (f) => ev(`(${f})(window.__renaissance.store.getState())`), secs = () => g((s) => s.project.nodes.pipe.shape.sections ?? s.project.nodes.pipe.shape);
  await g((s) => { s.newProject();
    s.addPart('cylinder', { id: 'pipe', parentId: null, name: 'Pipe', shape: { kind: 'cylinder', radius: 25, length: 200 }, shell: { hollow: false, wall: 2, openEnds: false }, position: [0, 100, 0] });
    s.addPart('cylinder', { id: 'ring', parentId: null, name: 'Ring', shape: { kind: 'cylinder', radius: 45, length: 18 }, shell: { hollow: true, wall: 19, openEnds: true }, position: [0, 9, 0] });
    s.select([]); s.requestCamera({ kind: 'view', dir: [0.3, 0.35, 1] }); }); await wait(1000);
  await pg.locator('.row-name', { hasText: /^Pipe$/ }).click(); await wait(100); await pg.locator('button', { hasText: 'Put a line' }).click();
  const c = await toScreen([0, 23, 25]); await pg.mouse.move(c[0] + 2, c[1] + 2); await wait(40); await pg.mouse.move(c[0], c[1]); await wait(120); await pg.screenshot({ path: `${out}/s1.png` }); console.log('hover:', await pg.locator('.gizmo-readout').allInnerTexts());
  await pg.mouse.click(c[0], c[1]); await wait(250); ok('line snapped to the top of the ring (18 mm)', Math.abs((await secs())[0].length - 18) < 0.02, JSON.stringify(await secs()));
  ok('foot picked', await g((s) => 0) === 0 && (await ev(() => window.__renaissance.store.getState().activeSection.i)) === 0);
  const f = (name) => pg.locator('.panel-section', { hasText: 'Sections' }).locator('.field', { hasText: name }).first().locator('input');
  const type = async (name, v) => { await f(name).click(); await f(name).fill(v); await f(name).press('Enter'); await wait(120); };
  await type('Radius', '60'); await type('Length', '20'); let s = await secs(); ok('foot Ø120 × 20, rest unchanged, still one part', s[0].bottom === 60 && s[0].top === 60 && s[0].length === 20 && s[1].bottom === 25 && s.length === 2, JSON.stringify(s));
  await pg.screenshot({ path: `${out}/s2.png` });
  await pg.locator('.chip', { hasText: 'cone to neighbours' }).click(); await wait(150); s = await secs(); ok('foot is a cone now', s[0].bottom === 60 && s[0].top === 25, JSON.stringify(s[0])); 
  await pg.keyboard.press('Escape'); await wait(50); await pg.locator('.row-name', { hasText: /^Pipe$/ }).click(); await pg.mouse.move(1000, 600); await pg.keyboard.press('v'); await pg.keyboard.press('Escape'); await wait(250); await pg.screenshot({ path: `${out}/s3.png` });
  // click the upper section in 3D
  await g((s) => { s.setView({ gizmo: 'none' }); s.select(['pipe']); }); await wait(100); const t = await toScreen([0, 150, 25]); await pg.mouse.click(t[0], t[1]); await wait(120); ok('second click picks the section', await ev(() => window.__renaissance.store.getState().activeSection?.i) === 1);
  await pg.locator('button', { hasText: 'Cut off before it' }).click(); await wait(250); ok('cut off: cone foot + plain cylinder', await g((s) => s.project.nodes.pipe.shape.kind === 'cone' && s.project.nodes[s.selection[0]].shape.kind === 'cylinder')); await pg.screenshot({ path: `${out}/s4.png` });
};
