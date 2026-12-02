# Session 5: air that spins, separates and shows itself; then heat

## Request (verbatim)
The owner's brief is prompt #63 in `docs/PROMPT_LOG.md` (verbatim, with the work list 1–6 and the rules), plus:
> it also caught some mistakes about air lift etc. so please be thorough.

## Facts (found already, with where)
- State at hand-off: `main` @ `fe75dca` + the handoff commit; 132 tests pass, 4 report-only skipped; build OK. Physics: Jolt (cm units, 1/1920 s).
- Air today (HANDOFF §0 "⚠ START HERE — session 4"): v1 per-face push (`src/core/air.ts`) + v2 panel method where air stays attached (`src/core/panel.ts`, blend in `src/core/flow.ts`, faces/panels from real cut geometry in `src/sim/airFaces.ts`, Play in `src/sim/runtime.ts`, readouts in `src/kernel/laws.ts`). All measurements and limits are listed there — read them, don't re-derive.
- Known gaps (HANDOFF §0 limits): turbine tops out at tip-speed ratio 0.5 at mid-blade vs no-loss cot β = 1.73 (wakes aren't laid along each part's own spinning air); stall from measured angles 12–18° (`STALL_START_DEG`/`STALL_END_DEG`), no boundary layer; separated flow pushes at face centres → tilted sheets glide but don't flutter; flat sheets ~25 % low lift (even panels miss the leading-edge peak); profiles too 2D (no spanwise panels); bodies > 1600 panels lose coupled flow (turbine skin 2028); solve on the main thread.
- Mistakes session 4 already hit (be thorough, re-check against known answers): a sphere test can't tell if the flow runs backwards — settle signs on a cambered profile (zero-lift −2.2°); stitched skins of fused parts gave a −3140 N garbage push (use `unionSkin`); round rod ends mistaken for thin tails (4.8 N fake thrust); loads held in world frame went stale on a fast rotor.
- Heat: nothing built yet; research plan in `docs/plan.md` step 7.5b.

## Decisions (with reasons)
- No preset, label or rule decides what something is: every effect must come from geometry + flow + materials (owner #55–62).
- Measure every claim against an analytic or published answer and record the numbers in HANDOFF (owner #63: session 4 found mistakes).

## Files
`src/core/{air,panel,flow,cuts,shapes}.ts`, `src/sim/{airFaces,runtime,simScene,controller}.ts`, `src/kernel/laws.ts`, `src/app/examples.ts`; tests `src/core/panel.test.ts`, `src/kernel/aero.test.ts`, `src/sim/{air,turbine}.test.ts` (`REPORT=1` prints measurements).

## Build, test, deploy
`npm install`, `npm test`, `npm run build`, `npm run dev` (port 1420). Browser checks with Playwright via the dev hook `window.__renaissance`; restart the dev server after many edits (HMR duplicates modules). After every step: prompt log, HANDOFF §0, CHANGELOG, test, commit, push to `main`.

## Open questions
- Helical wake: free (relaxed) vs prescribed along Q + r×ω — start prescribed, measure against blade-element-momentum theory.
- Boundary layer: integral method (Thwaites laminar + Head turbulent) on panel streamlines is the likely route; check cost.
- Heat model choice (finite volume on mesh vs RC network) — decide after the 7.5b spikes.

## Plan (mark each step done as you go)
1. [ ] Helical wakes for spinning parts → turbine near cot β minus losses; propeller/fan thrust from the same code (BEM comparison).
2. [ ] Boundary-layer separation from the flow → stall, ball separation, centre of pressure moving forward → falling tilted sheet flutters (#59).
3. [ ] Accuracy & speed: edge refinement (flat-sheet lift), mesh decimation (spanwise panels, < 1600 cap), solve in a Web Worker.
4. [ ] Wind-tunnel lens: surface pressure + streamlines.
5. [ ] Heat research spikes (7.5b), then layer 3 heat coupled to air, contacts, expansion, materials, friction.
6. [ ] Clearance measurement, pull-out tool ("drill here"), loop cuts.
