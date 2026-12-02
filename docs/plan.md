# Build plan: session 2 onward

> Written by the planning session (session 2, 2026-12-02). It expands HANDOFF §0 "Exactly where it stopped" steps 1–7 into concrete work: files, approach, acceptance tests, browser checks, risks and knock-on effects.
> **Rules for every step:** follow `docs/simulation-principle.md` (build a world, not features; physics decides, never a label). `npm test` green before each commit. Check it in the browser (`npm run dev`, Playwright screenshot) before calling it done. Then log the owner's prompts verbatim in `docs/PROMPT_LOG.md`, update HANDOFF §0 + `CHANGELOG.md`, commit, push.
> **Owner decisions (prompt #42):** legacy hinge joints ignored with a warning ✔ · key choices up to us but keymap + cheatsheet must be updated ✔ · physics hand only in Play/pause (edit = free placement) ✔ · ≈1 mm contact accuracy acceptable ✔ · merge to `main`, ledger in `docs/SESSIONS.md` ✔ · AI key later.
> **Baseline when this was written:** 66/66 tests, build OK, typecheck clean (on commit `ebf84e8` + planning docs).

---

## What the planning session measured (read before step 1)

A spike built the owner's hinge **from plain parts only**: no hinge label, just two leaves, hollow knuckle tubes fused to them, a loose steel pin, and stopper heads fused to the pin. The code is in `docs/spikes/physical-hinge.spike.ts.txt` and `docs/spikes/pin-in-bore-accuracy.spike.ts.txt`. To run one, copy it into `src/sim/` as `*.test.ts`. They are kept out of `npm test`.

| Case | Result |
|---|---|
| Stoppers on, axis upright, stop post | Leaf swings down and rests on the post at **35–38°**. The geometric answer is ≈37°. It stays on the pin. ✅ |
| No stoppers, whole hinge tilted so the axis slopes 45° | Pin slides out **138 mm** and the top leaf falls **131 mm**. ✅ This is the owner's prediction. |
| Stoppers on, axis sloped 45° | Pin moves only ~6 mm, which is the clearance plus contact slop. ✅ |
| **Pin resting in a bore with 0.5 mm clearance** (knuckle r 4.5, wall 1.5, pin r 2.5) | The pin sinks **≈2.3 mm** below the centre. It should be ≈0.5–0.8 mm, so it is partly inside the wall. With a bigger bore (r 10, wall 3) it sinks ≈0.9 mm. ⚠️ |

**So the physics already produces the hinge behaviour, with no hinge code.** The weak spot is **contact accuracy below ~1–2 mm**. Why: Rapier is tuned for metre-sized objects by default. It ignores overlaps under 1 mm and starts predicting contacts 20 mm away. Things tried in the spike:
- `world.lengthUnit` 0.1 / 0.02 / 0.01: the overlap is smaller but the contact jitters.
- `numSolverIterations` 16: no clear gain.
- `SHRINK_MM` 0.3 → 0.05 / 0: small gain.

**Not tried yet** (do these in step 1a, in this order, and stop at the first that works):
1. Make the pin a polyhedral `convexHull` (for example 24 sides) instead of Rapier's round `cylinder` primitive. Cylinder-against-thin-hull contact is a known weak case.
2. Use 32 wall segments for small tubes and thicker hulls. For example, let each wall segment reach slightly outward past the outer radius (the collider only, never the mass) so GJK isn't working on 1.5 mm slivers.
3. Use a smaller fixed step (`STEP` 1/480 or 1/960) together with `lengthUnit` ≈ 0.05.
4. Set the collider `contactSkin` to 0, and check the `normalizedPredictionDistance`.
5. Fallback, if none of these works: accept a stated contact accuracy of about 1 mm. Show it honestly: a "Contact accuracy ≈ 1 mm" line in Play, with a Why?. Use ≥ 1 mm clearance in the tests and examples.

Write the pin-in-bore accuracy probe as a real test first (`src/sim/contact-accuracy.test.ts`). It measures rest depth against the geometric value for three sizes, so every later change to colliders or solver settings is measured.

---

## Status after session 2
Steps 1a, 1b/c and 2 are **done** (see HANDOFF §0). A new blocker was found: **sliding in a bore**. A loose pin doesn't slide out of a sloped bore when physics says it should. This is a Rapier friction artefact, reproduced in bare Rapier. It is the next task, time-boxed. The ideas are listed in HANDOFF §0. One deviation from this plan: the Examples menu was **kept**, and now holds only scenes built from ordinary parts (the pin hinge). It is useful for learning and for checking in the browser.

## Friction pairs (owner prompt #44) — ✅ done in session 3 (see HANDOFF §0 step 3)
**Why:** real friction belongs to a *pair* of surfaces and their condition, not to one material. Steel on aluminium is ≈ 0.5 dry and ≈ 0.1 oiled, PTFE on steel is ≈ 0.05, rubber on concrete is ≈ 0.8. Today Play averages two single-material values. It also has one μ, with no difference between "starting to slide" (static) and "sliding" (kinetic). That difference is why a stuck drawer jerks loose.
- **Data:** add `src/core/friction.ts` with a symmetric pair table `{ a, b, static, kinetic, lubricated?: {static, kinetic}, source }`.
  - Look up by material id first, then by material category (metal / polymer / composite / wood / elastomer).
  - Fall back to today's average, labelled "estimate".
  - Start with about 15 common pairs: steel–steel, steel–aluminium, aluminium–aluminium, steel–PTFE, steel–brass/bronze, PLA–PLA, PETG–PLA, nylon–steel, wood–wood, wood–metal, rubber–concrete/ground, CFRP–aluminium. Cite a source for each (engineering handbook tables). Mark them all as estimates.
- **Contact condition:** a per-part (later per-contact) setting: dry / lubricated (oil, grease) / PTFE-coated. In the inspector it reads as plain words, e.g. "Surface: dry".
- **Kernel + Why?:** a `contact-friction` law (inputs: the two materials and the condition; output: μ static and μ kinetic; plain explanation; confidence "estimate"). Hovering a contact or the loupe shows "steel on aluminium, dry: starts sliding at μ ≈ 0.6, slides at ≈ 0.5 — Why?". Add a Learn concept card on friction: static vs kinetic, why lubrication matters, and why friction belongs to pairs.
- **Engine constraint (checked):** Rapier JS can't set friction per *pair*. Each collider has one friction value plus a combine rule (Average / Min / Multiply / Max), and its JS `PhysicsHooks` only filter contacts; they can't modify solver contacts. Options:
  - (a) Pick each collider's value and the combine rule so the common pairs come out close (approximate).
  - (b) Split a part's colliders by the material they face (only for single-partner contacts, like a pin).
  - (c) If the bore-sliding work moves to **Jolt** (idea 3 there), Jolt's contact listener sets the combined friction **per contact**, so the pair table maps exactly. Decide together with the bore-sliding outcome.
  - Static vs kinetic: neither engine has it natively. Emulate it by switching a pair's μ when its relative sliding speed passes a small threshold. Measure whether that's stable before shipping it.
- **Tests:** a block on a ramp sliding exactly at tan θ = μ_static (it holds just below and slides just above) and accelerating at g(sin θ − μ_k cos θ), for dry and lubricated pairs. The pin-in-bore test with "lubricated" must slide out.

## Step 1: physical mechanism tests (`src/sim/mechanisms.test.ts`)
- **1a** Contact accuracy (see above). Add the probe test and pick solver settings. Settings go in `src/sim/runtime.ts` (`Simulation` constructor: `world.lengthUnit`, `numSolverIterations`, `STEP`) and collider building goes in `src/sim/simScene.ts` (`partHulls`, `primitiveCollider`, `SHRINK_MM`).
- **1b** Port the spike into `mechanisms.test.ts` with real assertions:
  1. With stoppers and the stop post, the leaf comes to rest at the geometric contact angle ±2°, never passes through the post, and settles (angular speed < 0.5 rad/s). The pin stays within (clearance + accuracy) of the knuckle axis. The top knuckle stays coaxial: its distance from the axis is within the same tolerance.
  2. With no stoppers and the axis sloped 45°, the pin travels more than 30 mm along its axis and the top leaf ends more than 50 mm from its start.
  3. With stoppers and the axis sloped 45°, the pin travels less than (end gap + 2 mm).
  4. **Negative control (the owner's point, prompt #32):** run the same geometry with the pin passing through *solid* leaves, i.e. no knuckles and no holes. The pin overlaps solid parts, so it must be reported by the collision check. If it is fused, nothing turns. Assert that the leaf does not rotate about the pin.
- **1c** Delete the two abstract-hinge tests in `src/sim/sim.test.ts` ("gravity on: the tilted leaf…", "without the stop…"). Keep the ball-on-floor and battery-in-tube tests.
- Helper to write: `buildPinHinge({ stoppers, axisSlopeDeg, clearance })`. Put it in the test file (not in `src/app/examples.ts` yet).
- **Knock-on effect:** whatever solver settings step 1a picks change *all* Play behaviour. Re-run the whole suite and check that the ball and battery still settle.

## Step 2: remove preset mechanisms from the UI
- `src/ui/Connections.tsx`: the kind `<select>` offers only fused / bonded / bolted / press. If a joint is a legacy `hinge`/`slider`, show it as a disabled option labelled "Hinge (old file, not simulated)". Delete the rendering of `MovingJointControls` and the component itself (lines ~67, ~96–140).
- `src/App.tsx` (~line 96): remove the Examples `<select>`. In `src/app/examples.ts`, delete `hingeExample`. Keep the file only if another example remains. The physical hinge can come back later as a *learning example built from parts*, once holes exist.
- **Decision (default; confirm with the owner):** the simulation **ignores** legacy hinge/slider joints. `buildSimScene` creates no Rapier joint for them and adds a warning: "This file has a 'hinge' connection from an older version. Play ignores it — build the hinge from parts." Keep the revolute/prismatic code in `runtime.ts`, but nothing reaches it. Document that in a comment.
- `src/ai/` has no joint operations at all, so there is nothing to remove there. Checked: no `hinge`/`slider` in `src/ai/*.ts`. This is the known top AI gap. When joint ops are added later, offer only the four rigid kinds.
- Tests: a legacy hinge joint produces no sim joint and does produce the warning.

## Step 3: remove the "eyebrows" (`src/styles.css`)
- Remove the `inset 2px 0 0` / `inset 1px 0 0` accent bars at `.callout` (~175), `.toast.ok/.warn` (~353–354), `.gizmo-readout` (~365), `.msg.assistant` (~431), `.msg.error` (~432), `.concept-item.active` (~479), `.quick-prompt` (~517), `.callout.danger` (~547) and `.gizmo-tag.snap` (~567). Status goes in the words plus a small round status dot (`::before` 6 px circle in `--ok` / `--danger` / `--instrument`), as the design system's "dot + word" rule says. The active concept item gets a quiet surface fill instead.
- Add `:focus:not(:focus-visible) { outline: none; }`. Make sure buttons get no `box-shadow` focus ring on mouse click. Keep the keyboard `:focus-visible` outline (accessibility).
- Check: screenshot a toast, a callout, an assistant message and the Learn list in both themes (Atelier and Codex) and compare with the owner's prompt #33 screenshot description.

## Step 4: collision report ignores deliberate joins
- `src/viewport/interference.ts` `checkInterference` returns pairs. Add a `joinedPairs(project)` helper (any joint of kind fused/bonded/bolted/press between the two parts). The callers are `App.tsx` (~155) and `keymap.ts` (~153). Split the pairs into "overlaps" and "joined (intended)". The toast says "2 overlaps · 3 joined contacts (intended)" and lists only the real overlaps.
- **Knock-on effect:** knuckles fused to leaves overlap the leaf by design, so after this they stop showing up. A pin overlapping a *solid* leaf is not joined, so it is still reported. That is the negative control from step 1.
- Test: unit test on a small project (fused overlap not reported, unjoined overlap reported).

## Step 5: rigid-cluster editing
- Pull the union-find out of `buildSimScene` (`src/sim/simScene.ts` ~203–210) into a shared helper, for example `rigidClusterOf(project, partId)` in `src/core/structure.ts`. Edit mode and Play then use the **same** definition of "one body".
- When a gizmo drag starts on a part (`src/viewport/Viewport.tsx` ~435–470, `beginLive`/`live`), the moved set becomes the selection plus everything rigidly joined to it. Apply the **world-space** delta to each node, converting through each parent group's inverse world matrix, because parts can sit in different groups. Rotation: rotate every cluster member about the shared pivot.
- **⌥ held at drag start → detach:** remove the rigid joints between the dragged selection and the rest of its cluster (one undo step with the move), and show the toast "Detached from X — ⌘Z to reattach". Conflict to resolve: ⌥ is currently "fine 0.1 mm" while dragging (smart guides). Default proposal: **⌥ at drag *start* = detach, ⌥ pressed *during* the drag = fine**. Alternatively use a different key (D is taken by dimensions). Confirm with the owner.
- Anchored parts move in edit mode as well. "Fixed in place" only means something in Play.
- Tests: store-level test that moving the leaf moves its fused knuckle and keeps their relative transform, and that the detach path removes the joints.

## Step 6: grab and drag in Play (a spring "hand")
- Replace `pushPart` (`src/sim/controller.ts` ~76, called from `Viewport.tsx` ~220).
  - **pointer-down** on a part while playing or paused: record the grab point in body-local coordinates and a drag plane through it that faces the camera.
  - **pointer-move:** the target is where the ray meets that plane.
  - **pointer-up:** release.
- Every fixed step (inside `Simulation.advance`, before `world.step()`), apply a force at the grab point: F = k·(target − grabPoint) − c·v(grabPoint), with k = m·ω², c = 2ζ·m·ω (ω ≈ 2π·4 Hz, ζ ≈ 0.7). Add a small angular damping while grabbed so the part doesn't spin. **Cap |F|** at about 30 × the body's weight. Why the cap: an uncapped hand could push parts through each other, which can't happen in real life. Use `resetForces` + `addForceAtPoint`.
- Draw a thin ink line from the grab point to the cursor target. Optional readout: "Pulling with 3.2 N", with a Why?.
- Paused: allow the hand to step the world while dragging. That gives a "pose" mode.
- Acceptance (test): on the physical hinge, pull the top leaf sideways → it rotates about the pin and stays on it. Pull straight up along the pin with stoppers → it stays. Without stoppers → it slides off. Anchored parts can't be grabbed (cursor shows "Fixed in place").
- **Knock-on effect:** this is what really answers the owner's prompt #36 ("it should just go side to side, still connected"). Edit-mode dragging stays CAD-like placement. *Open question for the owner:* should dragging a part that is only held by contact, in edit mode, use the physics hand automatically?

## Step 7: verify, then the next layers (each one is its own step with tests and a browser check)
1. **Browser check of Play**: falling, battery in tube, the physical hinge built by hand in the UI (the test geometry, typed in). Take Playwright screenshots into `docs/screenshots/verification/`. Note whatever is hard to build by hand; that feeds 7.2.
2. **Holes & cuts** (`manifold-3d`, WASM, TypeScript API): parts with role `cut` subtract from the parts they intersect.
   - Mass properties come from the exact manifold volume and inertia (or subtract the cut's intersection mass properties).
   - Rendering uses the manifold mesh.
   - **Colliders:** Rapier 0.21 has `ColliderDesc.convexDecomposition` (VHACD) and `voxels`. Risk: VHACD may close small holes. Check that a 6 mm hole in a 10 mm plate stays open to a 5 mm pin. If it closes, build an analytic decomposition (slab + ring segments around a cylindrical hole) or use a fine voxel grid.
   - Then the physical hinge can be made the owner's way: leaves with drilled knuckles, a pin through holes.
3. **Clearance measurement**: the BVH closest distance between two selected parts (`src/viewport/contacts.ts` already has closest points). Show it as "0.5 mm clearance" with a dimension line. Hovering a pin in a hole shows radial clearance.
4. **Pull-out tool** (point / line / circle on a surface → drag into a fused new solid) and **loop cuts** on tubes (stations, spline profile control). Requires the station-body representation (HANDOFF §6C).
5. **Air model research (owner #56–57, do before building layer 2).** Rule: no part is a wing by label or by a thickness rule — air pushes on every face, and holes, slopes and curves must change the result by themselves. Compare, with a small spike each, on: flat plate drag ∝ v², a cube (barely lifts), a cambered profile (lifts at 0° and stalls), a wing with drilled holes (less lift), the turbine (#45):
   - **Per-face impact model** (each face pushed by the wind hitting it, Newtonian/"sail" style): fast and handles holes and any shape, but it can't make air speed up over a curved top, so camber lift and the suction side are missing — likely only a fallback.
   - **Panel / vortex-lattice methods** (potential flow on the part's surface mesh): air speeds up over slopes and curves, lift from camber and angle, pressure on every panel; fast enough for interactive use; needs a wake model, and viscosity/stall added on top (e.g. boundary-layer or empirical separation). Strong candidate for wings, blades, sails.
   - **Grid CFD** (lattice-Boltzmann on the GPU via WebGPU): handles holes, gaps, bluff bodies, separation and turbines with no special cases; heavier; resolution vs. mm-sized holes is the risk.
   - Possibly a hybrid: panels for streamlined surfaces + per-face drag for bluff parts — chosen by geometry and flow state, never by name.
   Sources to read: Katz & Plotkin *Low-Speed Aerodynamics* (panel/VLM), Drela *Flight Vehicle Aerodynamics*, Anderson *Fundamentals of Aerodynamics* (why air speeds up over curves: circulation/Bernoulli, not "equal transit time"), blade-element-momentum theory for rotors, lattice-Boltzmann (Krüger et al.) for GPU CFD. Record the decision with measurements in HANDOFF.
5b. **Heat and coupling research (owner #58, alongside 5; build after air).** Heat is not a feature: it moves by the same rules everywhere, and every law feeds the others ("butterfly effect"). Find out how real physics couples and how simulators do it, then pick a model with small spikes:
   - **Conduction in solids**, on the real (cut) geometry: a hot spot spreading across a plate and down a rod; thin parts as 2D sheets, chunky parts as 3D cells (finite-volume on a mesh or voxel grid, or an RC network built from geometry). Spike: a plate heated at one corner → temperature over time vs. the analytic solution.
   - **Across contacts**: thermal contact conductance depends on pressure, area and surfaces (bolted vs. glued vs. resting; thermal paste); contact areas come from the physics engine's contacts.
   - **Convection = the air layer's job**: the heat-transfer coefficient comes from the local air speed over each face (Reynolds/Nusselt correlations for forced flow; buoyancy-driven natural convection when still). So fins add surface and cool more, a hole adds edges and lets air through, a part in another part's wake cools less — all from the flow, never a "radiator" type. Spike: a finned vs. flat plate in the same wind.
   - **Radiation**: emissivity × σ·T⁴ to surroundings (and between facing parts later).
   - **Sources**: electrical losses (battery I²R, motor), **friction work** from the contacts (μ·N·slip speed — the same friction pairs), aerodynamic heating at speed.
   - **Feedback**: thermal expansion (α per material, already in the data) changes sizes → clearances close/open (a pin jams when hot); strength and stiffness drop with temperature (structure check); phase changes (PLA softening ~60 °C, melting); hot air rises (buoyancy in the air layer).
   - **Time scales**: heat is slow (seconds–hours), contact dynamics fast (1/1920 s): couple by stepping each at its own rate and exchanging boundary values (operator splitting), with a time-warp control for heat.
   - Sources: Incropera & DeWitt *Fundamentals of Heat and Mass Transfer*; Lienhard *A Heat Transfer Textbook* (free); fin efficiency & extended surfaces; conjugate heat transfer (solid + fluid together); thermal contact conductance (Yovanovich); how multiphysics tools couple fields (e.g. COMSOL/OpenFOAM conjugate heat transfer docs). Acceptance later (layer 3): battery in a tube warms the wall from inside while air cools it outside; a finned part cools faster than a flat one in the same wind; drilling holes changes the cooling; a hot pin binds in its bore through expansion. Record the decision in HANDOFF.
6. **Layer 2, air** (`docs/simulation-principle.md`): wind field + per-face aerodynamic forces each step. Acceptance: a flat plate's drag grows with v², and an aileron deflection rolls a glider. Then the wind-tunnel lens (streamlines + surface pressure).
   - **First acceptance test: panel vs ball (owner prompt #59).** Same height, same material: the face-down panel lands later than the ball because drag ≈ ½ρv²C_dA is far larger for its area per mass (measure fall time vs. the analytic terminal-speed curve within a stated band). Controls and consequences: air law off → both land together; edge-down panel ≈ ball; tilted panel drifts sideways / flutters / tumbles with no extra code; heavier panel → faster; Mars or high-altitude air → faster. Nothing in the code knows "panel" or "ball".
   - **Acceptance test: a turbine spins in the wind tunnel (owner prompt #45).** There is no turbine feature. The user builds blades (thin plates or profile parts) fused to a hub, on a shaft through a hollow bearing tube with clearance and stoppers. The spin comes only from air pushing on every surface plus contact. What must follow from physics:
     1. **Per-face force uses the *relative* wind** at each surface point: wind velocity − (body velocity + ω × r). Without the ω × r part, a spinning blade would keep accelerating forever. With it, the blade "runs away" from the wind and reaches a top speed.
     2. **Pitched blades spin; flat ones don't.** Blades lying in the rotation plane, facing the wind like a plate, only push the turbine backwards (thrust on the bearing), with no torque, so no spin. Blades tilted by β get torque. Reversing β reverses the direction. Symmetric blades at 0°, edge-on to the wind, do nothing.
     3. **Top speed (Why?):** an untwisted flat blade stops speeding up roughly where the relative wind lines up with it: tip-speed ratio λ = ωR / V ≈ cot β at the blade's middle, minus losses (drag, bearing friction). Test: rpm within a stated band of that estimate. Rpm grows with wind speed, and the turbine slows down when the wind stops (bearing friction + air drag).
     4. **Power teaching:** power in the wind = ½·ρ·A·V³; shaft power = torque × ω. Show what fraction is captured and teach the Betz limit (59.3 %) in a concept card. Hover readouts: rpm, torque, power, tip speed, each with a Why?.
     5. **Couplings that must emerge later:** spin-up depends on the bearing (friction pairs, lubricated or dry; the same contact issue as "sliding in a bore", because a shaft turning in a bore is that contact). Centrifugal stress at high rpm (σ ≈ ρ·ω²·r² for a rod-like blade) goes into the structure check, so an overspeeding turbine can fail a blade (layer 4). Gyroscopic effects come free from rigid-body dynamics.
     - The wind-tunnel lens shows streamlines bending through the rotor and pressure on the blade faces.
6. **Layer 3, heat**: an RC thermal network from geometry and contacts, the heat lens, and the hover loupe. Acceptance: a battery in a tube warms the wall from inside while air cools it outside.
7. Flight paths, then a **live AI test**. The owner's key is in their browser on their Mac, not in this cloud container. A test here needs the owner to add a credential for `api.anthropic.com` (via the environment's network secrets) or to run it themselves. Always ask before spending.

---

## Things that can't be checked in this cloud container
- `npm run tauri dev` / the native macOS app (Linux container, no macOS). The owner runs it on their Mac.
- Live AI calls (no key here; see 7.7).
