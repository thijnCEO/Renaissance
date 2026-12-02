export default async ({ pg, ev, wait, ok }) => {
  await ev(() => { const s = window.__renaissance.store.getState(); s.setEnvironment({ airspeed: 20 }); s.setRightTab('environment'); });
  await wait(500); const a = await pg.locator('.sidebar.right [role=status]').allInnerTexts();
  const fr = await ev(async () => { let w = 0, l = performance.now(); const t = l; while (performance.now() - t < 9000) { await new Promise(requestAnimationFrame); const n = performance.now(); w = Math.max(w, n - l); l = n; } return Math.round(w); });
  const txt = await pg.locator('.panel-section', { hasText: 'Lift & drag' }).innerText(); console.log(txt.replace(/\n/g, ' | ').slice(0, 900));
  ok('says it is working', a.join().includes('Working out'), a.join()); ok('page never froze (worst frame ms)', fr < 120, fr); ok('numbers arrive', /Drag\W+[\d.]+ ?N/.test(txt));
};
