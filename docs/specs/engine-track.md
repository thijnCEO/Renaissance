# Engine track: Play speed, wind tunnel, the roll-out drone, structures, air and heat

This is the larger of the owner's two sessions (#145). It owns the physics engine and everything that runs in Play. The
smaller session (`docs/specs/tools-track.md`) owns building tools and UI. Nothing else builds at the same time.

## Request (verbatim; the full prompts are in `docs/PROMPT_LOG.md`)
> lets continue with renaissance. a lot was going on. i want max 2 new handoff sessions. one for larger, one for smaller. (#145)

> can we get started on a wind tunnel simulation. where the creation stays in one place but i can give controls to control
> surfaces (not directly, i can give controls to rotors, servos, anything that produces powers. and also a setting to reset
> them or keep them at a certain angle. wind tunnel makes it stay in the same place but the altitude can change, the roll
> pitch and yaw can change. with camera locked on different angles. and wind being visible. for this though we still need
> to optimize play A LOT. since its very slow. thats your new priority (#139)

> Well no I want you to build the app. […] I want to build it. Play is also incredibly slow still on complex builds (#130)

> and for bending and snapping take into considereation the screws, maybe any support beams, whatever. effectiveness of glue, etc. (#70)

> And what about heat? Radiator style for example. Air takes heat for example. What if there's a hole. […] Butterfly effect. (#58)

## Facts (found already, with where)
- Play speed so far: air skips slow parts, loop substeps only while loaded, panels made when first needed, flow solves
  in 2–4 helper threads (sessions 9, 11; HANDOFF §0 "Session 11", `src/bench/play.bench.test.ts`, `docs/bench/play-*.mjs`).
  The owner still calls complex builds "very slow" (#139). Nobody has measured Play on the owner's own Mac since then.
- Roll-out drone (`src/app/rollout.ts`, spec `docs/specs/rollout-tailsitter.md` §Plan): steps 1–4 and 5a/5b are done.
  Both wings roll out in 0.74 s on two winches. HANDOFF §0 "Session 12" has every measurement.
- Open line-engine faults (HANDOFF §0, mechanisms block): (1) a guide the line barely touches flips the line;
  (2) 14–16 kN "broken" readings when the wings arrive; (3) holding a stiff line on a reversing drum chatters
  0 ↔ 111 N, and the joint is then driven 65° through its stop. A breakdown is never physics.
- Loose lines, engine done (`src/sim/chain.ts`, 19fc089). The UI belongs to the tools track.
- Never built: structures in Play (bend/snap, #69/#70), boundary-layer separation (stall and flutter from the
  flow, #59), ducts/one flow across bodies (#71/#72), bearing rattle (a rotor loses 1000 → 113 rpm with no air),
  the wind-tunnel lens, heat layer 3 (#58). The full list with details is in `docs/handoffs/2026-12-02-full-plan.md` items 1–8.
- Components still to do (`docs/specs/components.md` §Plan): gears 3 (the showcase has a gear pair only),
  propellers/rotors 5, pumps 6, spark plugs 7.

## Decisions
- Order follows the owner's latest words: speed first (#139 "new priority"), then the wind tunnel he asked for, then
  finish the drone he is building, then the physics that was promised and never built.
- Measure before claiming; every number has a known answer (data sheet or textbook); check in a real browser.

## Files (this track owns them; the tools track doesn't edit them)
`src/sim/**`, `src/core/{air,flow,panel,decimate}.ts`, `src/components/**`, `src/kernel/**`, `src/app/rollout*.ts`,
`src/app/humboldt*.ts`, `src/bench/**`, Play rendering (`viewport/LinesDrawn.tsx` Play part, `SpringsDrawn.tsx`).
Shared files (`core/model.ts` types, `app/store.ts`, `App.tsx`, `app/examples.ts`): small commits, `git pull --rebase`,
and a note in `docs/SESSIONS.md` before changing a shared type.

## Build, test, deploy
`npm install && npm test`; browser checks in `docs/bench/`; ship each finished step with `scripts/ship.sh "message"`
(tests, typecheck, push `main`, deploy branch for Hostinger).

## Open questions (ask the owner only when you reach them)
- Wind tunnel: should "altitude" change the air density only, or also gravity? (Default: density, temperature and
  pressure from the standard atmosphere; gravity follows the World tab.)

## Plan (mark done here)
0. **Crash first (#149 screenshot):** Play showed "The physics stopped unexpectedly." (the worker died,
   `sim/controller.ts` `worker.onerror`) on the owner's build: a dark hollow tube with an aluminium hollow tube inside
   it. Not reproduced in Node with 7 tube-in-tube variants (clear, touching, overlapping, inner bigger, closed ends,
   sectioned `turned` tubes). So it is browser/worker-side: get the owner's file (⌘S) or steps, reproduce in the built
   site (`docs/bench/smoke.mjs` pattern), fix, and show the real reason in the message instead of "unexpectedly".
   **Done:** cause = the page was open across a deploy; `scripts/deploy.sh` deleted the old build's files, so Play's
   background thread (an old file name) could not load. Repro `docs/bench/play-stale.cjs`. Fixed: deploys keep the
   last 10 builds' files; if a thread still can't start, the message says why (page older than the site → reload, model
   comes back); errors inside the free-running loop and the air helpers now arrive with their reason. The tube-in-tube
   itself plays (6 variants, 6 play/reset cycles in the built site).
1. **Play speed on complex builds.** Profile the Humboldt (folded), the roll-out drone, the jet engine and a 100+ part
   build (`docs/bench`): time in the Jolt step vs contacts vs air vs lines/springs vs drawing vs worker messages. Fix
   the biggest cost, measure again, repeat. Show "running at N× real time" in the Play bar. Ask the owner to run the
   bench on his Mac (give him one command) and record his numbers.
   **Round 1 done** (HANDOFF §0 "Engine track"): physics on its own clock, sweeps only where needed, wake layouts in
   helpers; container browser 0.06 → 0.74× (folded Humboldt), 0.06 → 0.39× (roll-out stowed), 4 others → 1.0×. The
   Play bar already showed "running at N× real time". Owner's check: open the app with `#speed`. Left: the Humboldt
   loop's small steps, per-step line springs, helper load.
2. **Wind tunnel (#139).** The model is held at one point. It can be free to roll, pitch and yaw, each switchable, with
   altitude set. Wind blows past at a set speed and is drawn (streamlines or smoke from the real flow). The owner drives
   only things that make force: servos, motors, rotors, winches. Each gets a control with "reset" and "hold at angle";
   surfaces move only through them. The camera locks to front, side, top and chase views. Readouts: lift, drag,
   moments, attitude, each with a Why?.
   **Scope for now (owner #156: the other goals can end when half is achieved; his usage is short):** the first half
   only: the model held at one point with roll / pitch / yaw each switchable, altitude, wind at a set speed, and the
   readouts (lift, drag, moments, attitude, each with a Why?), measured against a known answer. Leave the drawn
   streamlines/smoke, the drive controls and the camera locks for later. Ship it, mark what is left here, then **stop
   and hand off**. Keep out of `kernel/` while the tools track's step 0 (editing speed) runs.
   **First half done** (session E2, local): `src/sim/windTunnel.ts` (axes, attitude, hold point, adding up the air),
   `Simulation.holdInTunnel` / `tunnelReading` / `standLoad` / `setTunnelSpeed` (`sim/runtime.ts`: a Jolt SixDOF joint to
   the world at the model's centre of mass, translations fixed, each rotation free or fixed; wind toward +X), messages
   `play.tunnel`, `tunnelSpeed`, `poses.tunnel` (`sim/protocol.ts`, `simWorker.ts`), `useTunnel` + `usePlay.tunnel`
   (`sim/controller.ts`), panel `src/ui/WindTunnelPanel.tsx` + `windTunnel.css` (own files; switch in the Play bar).
   Known answers (`src/sim/windTunnel.test.ts`, 10 tests; same numbers in the built site): ball C_d 0.508 vs 0.47 (+8 %);
   square plate face-on 1.00 vs 1.17 (−15 %, no base suction until separation, step 5); drag ratio 5 km / sea level
   0.603 vs ρ ratio 0.601; 11 km +1.05 % over the ρ ratio (Reynolds); 2× wind → 4× ½ρv²; the stand's own push (Jolt
   lambdas) = −(air + weight) to 1 %, and its yaw moment = the readout's; a weathervane from parts, yaw free, settles
   downwind from 20° off (in the browser: overshoot to 35°, settles ≈ 20° ± 1.3°, 0.98× real time).
   **Second half (owner #157, cut down by #161), done:** smoke lines from the solved air (`core/flowField.ts`,
   `core/streamlines.ts`, traced in the helpers), camera locks (front, side, top, chase, `viewport/TunnelScene.tsx`),
   held attitude (`TunnelSetup.at`), altitude while playing (`setAir`). Motor hold-at-angle in the engine only.
   **Still left:** drive controls in the tunnel panel (reset / hold, using `drive(…, hold)`); choosing the hold point;
   the plate's 0.42 N lift at 0° and negative drag at ±6° (air model). Not checked in a browser (owner #161: no testing).
   **Was left (second half):** (a) the wind drawn: streamlines or smoke from the real flow (`core/flow.ts` panel velocities;
   `AirLoad.cp` is already there for a pressure tint); (b) drive controls in the tunnel: servos, motors, rotors, winches,
   each with "reset" and "hold at angle", surfaces moving only through them (Play's `DriveControls` already drive them;
   the tunnel needs its own place for them and "hold at angle"); (c) camera locks: front, side, top, chase; (d) set the
   held attitude (e.g. pitch locked at +5° to sweep angle of attack): today a locked axis holds the built attitude;
   (e) altitude while playing (today it applies at the next Play); (f) choose the hold point (today: the centre of mass
   of everything that moves, on the heaviest body).
3. **Line engine faults** (Facts) and the light-drum bug, then roll-out steps 5c–5e, 6, 7 (`docs/specs/rollout-tailsitter.md`).
4. **Structures in Play (#69/#70):** parts bend and snap. Frame solve per rigid group; bolts (size × count: shear,
   pull-out), glue (lap-shear strength × real bonded area), braces carry load by stiffness. Acceptance: the
   10 kg ball on a Ø6 rod bends and snaps; a brace makes it hold; M3 vs M6 at published loads; an overspeeding turbine
   throws a blade.
5. **Air:** separation (stall from the flow, a tilted falling sheet flutters, #59), bearing rattle, ducts and one flow
   across bodies (#71/#72).
6. **Heat (#58):** research spikes, then layer 3 (`docs/plan.md` 7.5b).
7. **Components:** gears (trains of 3+), propellers/rotors, pumps, spark plugs (`docs/specs/components.md`).
