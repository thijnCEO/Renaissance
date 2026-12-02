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
- Session 5 (part 1) built: helical wakes (`core/panel.ts` Spin/airDir/wakeLine; verified on a spinning arm), watertight panel pipeline (`core/decimate.ts` decimate + splitConforming; `FaceOptions.simplify`), two-ring μ gradient + dead-air TE pressure (blade meshes now agree with blade-element theory), Jolt spin cap fix. The pipeline is OFF in `PANEL_OPTIONS`: the turbine rotor skin has a near-singular doublet mode (flat blades run away). Numbers and suspects: HANDOFF §0 "START HERE — session 5".
- Web deploy: branch `deploy` (Hostinger Git deploy, PHP/HTML route), `scripts/deploy.sh`; projects kept in the browser (`app/shelf.ts`).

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
1. [~] Helical wakes for spinning parts (core done + verified; turbine blocked by the near-singular mode, see Facts) → turbine near cot β minus losses; propeller/fan thrust from the same code (BEM comparison).
1b. [ ] **Structures in Play (owner #69): parts bend and snap.** Today fused parts are one rigid body, so a 10 kg ball on a Ø6 mm × 1 m aluminium rod just hangs (the structure readout already says safety factor 0.06). Each step: the load carried across every fused/glued/bolted joint from the motion of the parts on each side (Newton on the sub-assembly: forces + moments), stress from the joint's real cross-section (cut geometry) and material; above yield → a permanent bend (the joint becomes a stiff hinge that keeps its new angle), above breaking strength → the joint is gone and the parts separate. Acceptance: the 10 kg ball rod bends down and snaps; a Ø20 mm steel rod holds it; an overspeeding turbine throws a blade (σ ≈ ρω²r²). Measure against beam theory (σ = M·c/I).
   Owner #70 — include screws, support beams, glue: (a) **load paths**: a rigid group becomes a small frame each step (parts as beams/solids with their real cross-section and stiffness E·I, joints as connections with their own stiffness), solved for the force in every part and joint — so a brace takes load because it is stiff, not because it is a brace; (b) **bolts/screws**: either real parts (a rod through holes: shear/tension of its own section, bearing of the hole wall) or the `bolted` joint's size × count: capacity = min(bolt shear, bolt tension/pull-out, hole tear-out in the thinner part) + clamp friction; (c) **glue**: adhesive shear strength (new glue materials: PVA wood glue, epoxy, CA, hot glue — published lap-shear strengths) × the real bonded (touching) area from the geometry: a lap joint holds, a butt joint on an edge barely; (d) **fused**: the weaker material over the contact section. Acceptance adds: a diagonal brace makes the 10 kg rod hold and its share matches a hand frame calc; M3 vs M6 bolt fail at their published shear loads; glued lap vs butt joint break at strength × area.
1c. [ ] **Ducts and nozzles (owner #71):** a shrouded turbine or ducted fan must gain (or not) by itself. Needs (a) one coupled flow solve across bodies (rotor + anchored duct see each other; today each body has its own), (b) a wake that slows/widens behind a turbine and speeds/narrows behind a propeller (relaxed/free wake, or the wake convected at the momentum-balance speed), also the owner's jet-engine case (#72): one machine — a rotor (fan/compressor) spinning inside its own casing that narrows into a nozzle; the casing is a separate rigid body from the rotor even when built as one structure, so (a) is required; thrust = mass flow × (exit speed − flight speed) + (exit pressure − ambient) × exit area must come out of the flow by itself. Later needs: compressible flow (panel method is incompressible: fine below ~Mach 0.3, i.e. < ~100 m/s) and heat added to the air (layer 3 + combustion) for a real jet; first target a ducted fan/nozzle without burning. Checked against actuator-disc theory (Betz 16/27 for an open rotor; published diffuser-augmented gains per rotor area ~1.5–2×, ~1× per total frontal area) and ducted-fan static thrust data.
2. [ ] Boundary-layer separation from the flow → stall, ball separation, centre of pressure moving forward → falling tilted sheet flutters (#59).
3. [ ] Accuracy & speed: edge refinement (flat-sheet lift), mesh decimation (spanwise panels, < 1600 cap), solve in a Web Worker.
4. [ ] Wind-tunnel lens: surface pressure + streamlines.
5. [ ] Heat research spikes (7.5b), then layer 3 heat coupled to air, contacts, expansion, materials, friction.
6. [ ] Clearance measurement, pull-out tool ("drill here"), loop cuts.
