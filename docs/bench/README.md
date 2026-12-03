# Speed checks in a real browser

`bench.mjs` times renaming, dragging, selecting, hiding and Play on a 129-part model; `ui.mjs` drives the app with a real
mouse and keyboard. Both use the installed Chrome on the real graphics chip, against the dev server:

    npm run dev
    mkdir -p /tmp/pw && cd /tmp/pw && npm init -y && npm i playwright-core && cp <repo>/docs/bench/*.mjs .
    node bench.mjs http://localhost:1420
    mkdir -p shots && node ui.mjs shots
    EXTRA=$PWD/ui-sections.mjs PLAY=300 node ui.mjs shots     # one tool in detail: layout, many, fit, cuts, sections, alone, air

The built site (faster than development): `npm run build && npx vite preview --port 4179`, then
`node bench.mjs 'http://localhost:4179/#bench'`.

Editing speed with many parts that touch (the owner's 50-ball bearing, #152): `node bearing.mjs 'http://localhost:4179/#bench'`
(select, rename, hide, drag steps and frames, a real mouse drag of the group and of one ball, collision check, hitches).

Play speed on the complex builds (engine track; six examples, 15 s each, simulated ÷ wall time):
`node docs/bench/play-speed.mjs http://localhost:4179`. The same in any browser, nothing to install: open the app with
`#speed` after the address. Play's controls with the physics running by itself: `node docs/bench/ui-play-run.mjs http://localhost:4179`.

Play speed with air (simulated vs wall time): `node play-air.mjs http://localhost:4179 humboldt-folded 40` (`SHOT=x.png` saves the end).

**Before every deploy** (the built site, like a person would; any page error fails): `node smoke.mjs http://localhost:4179`.

Without a browser: `REPORT=1 npx vitest run src/bench --reporter=verbose`.
