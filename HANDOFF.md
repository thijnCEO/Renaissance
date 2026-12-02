# Renaissance — Handoff

> Keep this file current: update it (and CHANGELOG.md) after every meaningful change.
> Last updated: session 4, in progress (2026-12-02). Repo: https://github.com/thijnCEO/Renaissance. State: green (128 tests, build OK). Physics engine: Jolt. Air: layer 2 v2 (coupled flow where attached + per-face where broken away).

## 0. Work in progress right now — READ FIRST

**Who did what:** `docs/SESSIONS.md` (session ledger — add your row when you start). `main` = latest; session 2 worked on `claude/inspiring-sagan-e9zyf6` and merged into `main` after each step.

**⚠ START HERE — session 4 (in progress, on `main`).** Owner #55–62: "everything has lift … build the physics engine that makes a wing possible, not rules for what a wing is"; #62: "if the model can't see it, make it look at multiple faces — no presets, actual physics".

- **Done: `thinSection` removed** (and `core/balance.ts`, the `wing-lift` / `part-drag` / `total-drag` / `wing-balance` laws, the chord-balance meter in the Mass tab, the wing labels on the attitude instrument, the Inspector hint). Saved files with `wing-lift`/`part-drag` switched off now switch off `air-on-faces` (`kernel/world.ts` `worldOf`). Reynolds length = the model's size in X (`flowLength`).
- **Done: layer 2 air, model v1 — per-face** (`src/core/air.ts` `airLoad`, faces from `src/sim/airFaces.ts` `facesOf`/`modelFaces`). Faces come from the real geometry after cuts (`partGeometry`), split so no edge is longer than 1/12 of the body (≤ 50 mm, ≤ 6000 faces), faces buried in another part of the same body skipped (ray-parity check 0.3 mm outside). Each face: pressure q·cos²θ when turned into the relative wind, 0 when turned away (wake); skin friction ½ρU_t²·C_f (Blasius/Schlichting at the body's Reynolds number). Relative wind per face = wind − (v + ω×r).
  - **Play**: `Simulation` option `air: { rho, mu, wind }` (`controller.ts` `airFor`: density/viscosity from the kernel, so planet/altitude/chamber follow; null in vacuum or with the law off). Forces summed per body in its own frame every `AIR_EVERY` = 8 steps (1/240 s), applied at the centre of mass each step. `sim.airLoad(bodyId)` gives the latest F/M. New setting: World → "Wind in Play" + direction (`environment.wind`). New examples: "Sheet and ball let go from 5 m" (+ tilted 30°), with a floor at 0 m.
  - **Readouts** (World → Lift & drag): law `air-on-faces` (lift, drag, side force, C_d·A, L/D, nose-down moment about the CG, power), `pitch-stability` (dM/dα from α ± 1°: does the nose return into the wind), `lift-vs-weight` (L/W, speed needed = v·√(W/L)). The old stall speed is gone until a flow model predicts stall.
  - **Measured** (`src/sim/air.test.ts`, `REPORT=1` prints): 5 m drop, 300×300×1 mm aluminium sheet vs Ø40 mm aluminium ball: sheet face-down 1.206 s, ball 1.013 s, both 1.010 s with air off (vacuum 1.010 s), sheet edge-down 1.012 s, tilted 30° 1.121 s with 0.66 m drift, steel sheet 1.076 s, at 10 km 1.075 s, on Mars 1.644 s (vacuum there 1.639 s). Fall times match ½ρv²·C_d·A integration within 2 %. C_d from the faces: ball 0.52 (measured 0.47), plate face-on 1.00 (measured 1.17). Kernel (`src/kernel/aero.test.ts`): plate drag ×4.00 per doubling of speed; steel cube L/W < 0.01; a Ø100 mm hole drilled through the plate lowers drag by the removed area (8.7 %). Browser: the drop example in Play — at 0.9 s ball at 1.05 m, sheet at 1.84 m; ball lands first (sampled through `activeSim()`).
  - **Limits of v1 (why the next step exists)**: faces don't see each other, so no faster air / suction over a curved or tilted top → wings get lift ∝ sin²α (far too little), no camber lift, no flutter (the push on a flat face acts at its centre, so a tilted sheet glides sideways steadily instead of fluttering), no shielding of one part by another, no stall, plate C_d 15 % low (no suction behind it).
- **Done: coupled flow (owner #62, model v2)** — `src/core/panel.ts` (panel method), `src/core/flow.ts` (`BodyFlow`: the blend), `src/sim/airFaces.ts` (`flowOf`, `modelFlow`, `PANEL_OPTIONS`).
  - Physics: potential flow on the body's own faces (Katz & Plotkin, Dirichlet source–doublet, constant triangles; exact solid-angle doublet and closed-form ∫dS/r source influences). Every face appears in every face's equation. Bernoulli pressure p = ½ρ(|Q∞|² − |V|²) with Q∞(r) = Q + r×ω, so spin is included. **Linear in the motion:** six basis solutions (3 travel + 3 spin) per wake layout, LU once; each step is a sum. Wind directions are binned at 7.5°: the wake layout per bin is cheap, the solve (~0.2–0.5 s for 500–700 panels) only happens when some part has attached air, and is cached (48 bins).
  - Wakes (Kutta): from sharp convex edges (faces > 30° apart) whose bisector points within 75° of downstream. Not from edges whose downstream path hits the body (ray) or skims back onto it within one panel size (the upstream rim of a hole: air re-attaches there). Blunt thin tails (back face narrower than 15 % of the body) shed from both edges with the back face's doublet tied to the average of top and bottom (dead air). Without the tie the lift leaked into the back face (CL ≈ 0); a single wake from the mid-base ran through the base's own control points (singular).
  - Attached vs broken away, per part, from the flow: attached only at **thin** trailing edges (wedge < 40°, or a paired thin tail), fully up to 12° between the air and the edge's direction, fully broken away from 18° (`STALL_START_DEG`/`STALL_END_DEG`, measured stall angles standing in for a boundary-layer model). Attached parts: potential-flow pressure. Broken-away parts: per-face impact pressure (v1). Friction always.
  - Panels: faces split by longest edge to a budget (~700 panels, ~3000 per-face faces, dry-run count picks the split length). Slivers (area < 10⁻³ × mean) and needles (a corner > 170°: re-triangulation around cuts gave aspect ratios up to 4500 and fake sharp edges) are left out of the coupled flow.
  - **Measured** (`src/core/panel.test.ts`, `src/kernel/aero.test.ts`, `REPORT=1` prints lift curves): sphere Cp vs 1 − 2.25 sin²θ: mean error 0.017 (320 panels). 6 mm flat sheet, AR 3, CL at 4°: circulation (Kutta–Joukowski) 0.94× lifting-line theory, summed pressure 0.73× (lift is concentrated at the leading edge; even-sized panels miss part of it). In the readouts (300 × 900 mm, 20 m/s): NACA 0012 CL −4°…12°: −0.32 / 0 / 0.32 / 0.63 / 0.94, then stalls (0.46 at 16°, 0.10 at 20°). NACA 2412: 0.17 at 0°, zero lift at −2.2° (theory −2.1°), peak 0.80 at 8°. Flat sheet: 0.14 / 0.28 / 0.42 at 4 / 8 / 12°, stalls by 16–20°. Three Ø80 mm holes: flat sheet 0.14 → 0.105, 2412 0.49 → 0.30. Panel-vs-ball (#59) unchanged (a falling or steeply tilted sheet is broken-away flow). Browser: a 2412 wing at 4°, 20 m/s → World tab shows lift 32.3 N, L/D 24, "unstable" pitch for a lone wing (its centre of mass is behind its aerodynamic centre — physically right), in 0.28 s (`verification/35`).
  - **Limits:** profile outlines with ~120 points leave no panel budget for splitting along the span, so profiles behave too 2D (0012 slope 1.38× lifting line); separated flow still pushes at each face's centre, so tilted sheets glide and drift but don't flutter yet; smooth bodies (ball) have no separation model (they use v1); separate bodies don't shield each other; the solve runs on the main thread (a short hitch the first time air attaches in a new direction).
- **Next (in order):** (1) **turbine test #45** in Play (blades + hub + shaft in a bearing tube; spins only from air; reverses with pitch; top speed ≈ cot β). (2) boundary-layer separation (replaces the stall angles; gives smooth-body separation and moves the push toward the leading edge → flutter); panel refinement near sharp edges; decimation of dense outlines so profiles get spanwise panels. (3) wind-tunnel lens. (4) heat research + layer 3. (5) clearance, pull-out tool, loop cuts.

**Air model (research + decisions, session 4):** v1 per-face chosen first because it handles any geometry and holes, costs O(faces) per update, and gets bluff-body drag within ~15 % — enough for #59. Rejected for now: GPU lattice-Boltzmann (real objects are at Re 10⁴–10⁶; a browser-sized grid can't resolve that or mm holes, and tests run without a GPU). Then built (v2): panel method on the body's faces, blended with v1 by flow state (above). Sign pitfall for the next person: a sphere test can't tell whether the flow runs backwards (it looks the same both ways) — σ = −n·Q∞ and V_t = Q_t − ∇μ; the Kutta wake sign was settled on a cambered profile (zero-lift angle −2.2°).

**Session 3 (ended, on `main`):**
- **Step 1 — holes & cuts: done** (verified in tests + browser, `docs/screenshots/verification/29–31`). Data: `Part.cutFrom?: string[]` — set means *this part is empty space* that removes material from those parts. Code: `src/core/cuts.ts` (manifold-3d WASM; `initCuts()` in `main.tsx` + `src/test-setup.ts`; `isCut`/`isMatter`/`matterParts`/`cutsInto`; `cutResult` = part − union(cuts) + removed mass props; `cutPieces` = Play collider pieces). Mass: `partMassProps` subtracts the removed piece from the exact shape. Rendering/collisions/contacts/STL: `partGeometry(project, part)` in `viewport/geometry.ts` (use it instead of `getGeometry` for anything about a real part). Play: `simScene` skips cuts and builds cut pieces by splitting each convex piece with the cut's planes (box: its 6 faces → exact; round: 32 wedges about its axis + end planes → chord error ≈ 0.014 mm; N-gon: planes through corners → exact), subtracting, and hulling each lump. Edit: a cut rides along when all parts it cuts move (`rigidRiders`). UI: Inspector "Material or empty space" toggle + per-target checklist with removed volume/mass; ghost rendering (`CutGhost`); Outliner "cut"; status bar "N parts · M cuts". Structure/kernel ignore cuts. Tests: `src/core/cuts.test.ts` (volume, CoM lever rule, inertia, ray through hole, 5 mm pin fits / 7 mm doesn't, groove), `src/sim/holes.test.ts` (pin falls through 6 mm hole; lands on plate without it; 7 mm doesn't fit; 0.3 mm off-centre still passes; 2 mm off-centre lands on the edge; pieces stay ≥ 2.95 mm from the axis), `mechanisms.test.ts` (knuckles solid + drilled; undrilled → pin reported).
  - **VHACD measured and rejected**: Rapier `ColliderDesc.convexDecomposition` on the drilled plate → 8 pieces in 116 ms, and the 5 mm pin stops on the plate (pieces bulge into the hole). `convexDecompositionWithParams` isn't exposed in the JS API.
  - **Contact accuracy fixed at the root**: Rapier ran in metres and its shape queries had a fixed ≈ 0.27 mm (hulls) / 0.16 mm (boxes) error — measured with shape casts at 4 scales. `UNITS_PER_M = 100` in `runtime.ts` (Rapier in cm; all conversions live in that file). A pin in a bore now rests within 0.06 mm of geometry (`REPORT=1 npx vitest run src/sim/contact-accuracy.test.ts` prints it). `CONTACT_ACCURACY_MM` 1.0 → 0.1. The thin end discs on pins (a suspected cause) are fine at the new scale.
  - Limits: cut targets are recomputed only when you toggle (move a hole into a new part → tick it under "also passes through"). Hollow wings: fixed (see loose ends). Pins with a cut lose their exact-capsule collider (they become faceted pieces).
- **Step 2 — Jolt evaluation: done, Play now runs on Jolt** (`src/sim/runtime.ts`; same `Simulation` API, nothing else changed). Measurements (harness in `docs/spikes/lever.spike.test.ts.txt` for Rapier, `jolt-lever.spike.test.ts.txt` + `jolt.spike.ts.txt` for Jolt, `jolt-checks.spike.test.ts.txt` for the other behaviours): top leaf grabbed 40 mm above its centre, dragged 150/300/600/1000 mm in 8 directions across the pin, steel and aluminium. Metric: how far the knuckle's hole axis moves off the pin beyond the 0.5 mm clearance (held = < 0.5 mm).
  - Rapier in metres (session 2 setup): leaves torn off in several pulls even at 150 mm. Rapier in cm, 1/960 s: 30/32 up to 300 mm, but chaotic (nudging the unit scale to 1.2 cm → torn off). Rapier in cm, 1/3840 s: 20/32 at 600–1000 mm.
  - Jolt in cm, 1/1920 s, 20 velocity + 4 position passes: 32/32 at 600 and 1000 mm, worst 0.30 mm; at 1/3840 s worst 0.07 mm. ≈ 0.3 s CPU per 2 s simulated for the hinge. Default Jolt solver passes at 1/960 s failed at 600 mm, so step and passes matter.
  - Other checks on Jolt: bore rest error ≤ 0.05 mm (5 sizes), pin slides out at 60° (116 mm) and holds at 20° (0.8 mm), hinge rests at 36.4° (geometry 36.6°), pin drops through the 6 mm hole. All 102 tests pass. Browser: dev and production build (`vite preview`) both play the hinge and the hand pull works (`verification/32`).
  - Details that matter: Jolt's default tolerances are metre-sized (penetration slop 0.02 m!) → set to 0.02 mm; body origin = exact CoM via `OffsetCenterOfMassShapeSettings`; exact inertia via `MotionProperties.SetInverseInertia(principal, frame)`; engine-side `new` objects must be destroyed or reused (OOM otherwise); limits 2048 bodies / 16384 pairs / 8192 contact constraints (65536 overflowed the engine's scratch memory). Jolt combines friction as √(μ₁μ₂) (Rapier averaged) — friction pairs will replace this. Small leak: shape settings aren't freed per Play press (fine for now).
  - Bundle: Jolt's .wasm is 2.0 MB (761 kB gzipped); the browser gets its URL via `controller.ts` (`?url` import). Build warns that Jolt's JS references `node:module` (externalized; harmless, verified in the production preview).
- **Loose ends fixed (owner #52–54):** page layout fits the window (`.app`/`.workspace` grid `minmax(0, 1fr)`; toolbar `min-width: 0`, examples select 168 px, shape labels hidden < 1360 px) — the right panel and the Assistant button were off-screen before; cut checklist separates "cuts into" from "also passes through"; hollow wings build their cut solid as a real skin (`shapeSolid` in `core/cuts.ts`, CrossSection offset). Remaining known gap: a hole moved into a *new* part still needs that part ticked (it shows under "also passes through").
- **Step 3 — friction pairs: done** (`src/core/friction.ts`, `Part.surface`, Inspector `SurfaceSection`, concept `friction`, `src/sim/friction.test.ts`). Engine: `runtime.ts` `onContact` (Jolt `ContactListenerJS`): every collider's inner shape carries its index as user data (`colliderOf[]`; 0 = floor) — a compound reports its *inner* shapes' user data, not the slot's; μ cached per collider pair; a new contact, or one not yet pressed together (penetration ≤ 0), uses static μ; persisted contacts switch to kinetic above `SLIP_SPEED_MM_S` = 10 mm/s (lower falsely flags resting parts: one step of gravity is already in the velocities). Not done yet: hover loupe on a contact; the kernel has no `contact-friction` law (the Why? text comes from `pairFriction`).
- **Owner #55, done:** (a) cuts show the mass they remove (Outliner "−0.76 g", `massRemovedBy` in `core/cuts.ts`, test); (b) **Wing shape removed** → `profile` (`ProfileShape` in `core/shapes.ts`: `length` + `outline` = points or a NACA generator; `profileSection`, `sectionStats`; `migrateShape`/`migrateProject` convert old files in `store.loadProject`; Inspector `ProfileFields` with a points textarea; toolbar/keymap "Profile" key 7; AI ops `shape: 'profile'` with `outline` points or `naca`+`chord`; Play `profileHulls` in `sim/simScene.ts` cuts concave outlines into convex pieces, hollow profiles into wall pieces; cut planes for profiles; tests `core/profile.test.ts`). Law ids `wing-lift`/`wing-balance` kept so saved law switches still work. (c) Example part names are only labels. Original note:
  - (a) cuts show the mass they **remove** ("−0.6 g") in the Outliner/Inspector; (b) no presets — the Wing shape is one: replace it with a general **profile** shape (any closed 2D section extruded along a length; NACA 4-digit is just one way to generate the section, like a typed-in or drawn outline), keep old files loading (wing → profile with a NACA section), and remove every `shape.kind === 'wing'` special case from the kernel (lift/drag/balance currently key off it — flag each one; real lift comes from layer 2 air on surfaces); (c) example parts keep plain names, but nothing in the UI may present them as types — names are only labels.
- **Next (in order):** ⚠ START HERE item above (remove `thinSection`; layer 2 air on every surface + the turbine test #45); then clearance measurement; pull-out tool (also the natural "drill here" gesture, see #50); loop cuts; layer 2 air + turbine (#45).

**State (end of session 2):** green — typecheck clean, **84 tests pass**, build OK. Verified in the browser: Examples → "Pin hinge, built from parts" → Space → the top leaf swings down onto the stop post and stays on its pin (`docs/screenshots/verification/21–22`).

**Done in session 2:**
- Planning: `docs/plan.md` (steps 1–7 with files, tests, risks). Owner answered the open questions (#42, below).
- **Step 1a — contact accuracy** (`src/sim/runtime.ts`, `simScene.ts`): Rapier `lengthUnit` 0.05 (its default 1 m tolerances allowed 1 mm overlaps), fixed step 1/480 s, round parts as 32-sided hulls (Rapier's round cylinder fell through thin tube walls), collider shrink 0.3 → 0.05 mm. Stated accuracy `CONTACT_ACCURACY_MM = 0.75` (owner accepted ≈1 mm). Test: `src/sim/contact-accuracy.test.ts` (pin resting in a bore, 5 sizes).
- **Step 1b/c — mechanisms from parts** (`src/sim/mechanisms.test.ts`, builder `pinHingeExample()` in `src/app/examples.ts`): only fused joints; clean geometry (no unjoined overlaps — real clearance); the 10°-tilted top leaf swings and rests on the post at **36.6° = the geometric answer**, pin and knuckle stay on the axis; the wrong way (pin through solid leaves) is caught by the collision check. Old abstract-hinge tests removed from `sim.test.ts`.
- **Step 2 — no preset mechanisms**: `buildSimScene` ignores legacy hinge/slider joints with a warning (`SimScene.warnings` → `Simulation.warnings`; Rapier joint code dormant); `Connections.tsx` offers only fused / glued / bolted / press-fit (legacy shown disabled with a hint); `MovingJointControls` removed. Examples menu kept but now holds only part-built scenes: pin hinge; no stoppers 60°; loose pin in knuckles 60°.

**✅ Sliding in a bore — fixed (session 2, step 1).** Cause: faceted pins (and Rapier's cylinder primitive) catch on their edges against the bore, so they refused to slide when physics says they must. Fix (`src/sim/simScene.ts` `roundRodColliders`): solid round rods (plain cylinders at least as long as they are wide) collide as an **exact capsule** for the round side plus two slightly smaller flat discs for the ends. Measured in bare Rapier first: capsule in a bore rests 0.51 mm low (geometry 0.50), slides out at 60° (tan 60° = 1.73 > μ 0.575) and **holds at 20°** (tan 20° = 0.36 < μ) — the real friction threshold. In Renaissance (32-segment tube walls): both tests pass; rest accuracy worst 0.85 mm → `CONTACT_ACCURACY_MM = 1.0` (owner accepted ≈1 mm). Tried and rejected: 64 wall segments (pin sticks again); static trimesh bores (work great with capsules/balls, but trimesh–trimesh doesn't collide, so two hollow parts would pass through each other — not used). Browser: "Loose pin in knuckles, tilted 60°" → the pin slides out onto the floor (`verification/23b`); with the leaf hanging on it, the pin is part-way out after 2 s, slowed by the friction from the leaf's weight (plausible, not measured; `24b`).

**Owner decisions (prompt #42):** (a) legacy hinge/slider joints → Play ignores them with a warning ✔ done; (b) key choices are ours, but **keybinds + cheatsheet must be updated** (`src/app/keymap.ts`); (c) the physics hand is **only in Play / pause** — edit mode = free placement (rigid clusters together); (d) ≈1 mm contact accuracy is acceptable ✔; (e) merge to `main` + keep the session ledger `docs/SESSIONS.md` ✔; (f) live AI test: owner adds the key later.

Every owner prompt verbatim + interpretation: `docs/PROMPT_LOG.md` (#1–#42). Screenshots: `docs/screenshots/README.md`.

**Hard rules (owner):** (1) build a *world*, not features — `docs/simulation-principle.md`; (2) if it wouldn't work in real life it must not work in the sim, and vice versa — because of physics, shapes, connections, never a label; (3) no preset mechanisms (no "hinge" type) — the user builds mechanisms from shapes; (4) no "vibecoded tells" (pills, dashed help boxes, curved accent bars on rounded cards = "eyebrows", uppercase tracked labels, gradients); (5) TypeScript everywhere, Rust only as Tauri shell; (6) log every prompt + decision + WIP in PROMPT_LOG / HANDOFF / CHANGELOG after every step; commit as you go.

**Exactly where it stopped (do these next, in order — detail in `docs/plan.md`):**
1. ~~Sliding in a bore~~ done (see ✅ above).
2. ~~Remove preset mechanisms~~ done. **Then: friction pairs** (owner #44): pair table + dry/lubricated condition + static vs kinetic μ, with a Why? — full spec in `docs/plan.md` "Friction pairs" (note the Rapier per-pair limitation; decide together with step 1).
3. ~~Eyebrows~~ done: every inset accent bar is removed (toasts, callouts, gizmo readout, assistant messages, concept items, quick prompt, snap tag). Status is now a 6 px dot plus words. `:focus:not(:focus-visible)` removes mouse-click focus rings; keyboard focus keeps its outline. Verified in both themes (`verification/25–26`).
4. ~~Collision report~~ done: `splitJoined()` in `src/viewport/interference.ts`. Pairs joined by fused/glued/bolted/press are listed as "N joined contacts (intended)"; only real overlaps are listed. Tested on the pin hinge (0 overlaps, 9 joined) and on the wrong-way pin (pin overlaps reported).
5. ~~Rigid-cluster editing~~ done. One definition of "one solid thing": `rigidRoots` / `rigidClusterOf` / `rigidRiders` in `src/core/structure.ts`, also used by `buildSimScene`. Gizmo drags, typed moves (`G X 20 ⏎`), arrow nudges and turns carry every part that is fused/glued/bolted/press-fit to the selection; parts only held by contact (a loose pin) stay. Holding **⌥ as the drag starts** detaches: the rigid joints to the riders are removed in the same undo step, with the toast "Detached from X — ⌘Z to reattach". ⌥ pressed *during* a drag still means fine steps. Keymap + cheatsheet updated. Turns with riders rotate everything about the selection's centre. Verified in the browser with real mouse drags (store values: leaf and knuckle +17 mm, pin stays; ⌥-drag → 9→8 joints + notice; ⌘Z → 9 again). Dev-only hook: `window.__renaissance = { store, camera, size }` (`src/main.tsx`, `Viewport.tsx` `DevExpose`) for browser checks. Tests: `src/app/rigid-edit.test.ts`.
6. ~~Grab-and-drag in Play / pause~~ done: a spring hand (`Simulation.grab/pull/release` in `src/sim/runtime.ts`; `grabPart/pullTo/releasePart` in `controller.ts`; `HandController` in `Viewport.tsx`). Press on a part while playing or paused and drag; release lets go. A force at the grab point every step, F = k·(target − point) − c·v. The spring is 1 Hz, critically damped, capped at 5 × the part's weight; light parts get at least a 100 g spring and 2 N. While paused, holding runs the world (posing). Parts fixed in place can't be grabbed (toast). Thin ink line to the cursor; Play bar shows "Pulling with X N" with a Why?. Tests: the leaf swings about the pin and stays on; pulling the pin along its axis is stopped by the stoppers and comes out without them; anchored parts can't be grabbed. Browser: paused, grabbed the leaf on the post and pulled it right; it swung about the pin and the clock ran only while holding (`verification/28`).
   - Physics settings changed to make this hold: **STEP 1/960 s** (~2× CPU), **contact stiffness 240 Hz** (`CONTACT_FREQUENCY_HZ`; Rapier default 30 Hz let a levered leaf push its knuckle 7 mm through the pin).
   - **✅ Resolved in session 3 (Jolt): thin walls under levering.** Was: When a part jams and is levered hard (hand pulled ≥ ~150 mm away, or a heavy steel leaf), a 1.5 mm knuckle wall can still be pushed through the pin; real metal wouldn't. Measured over 8 pull directions: an aluminium leaf holds in 6/8, steel in 4/8. Next fixes, in order: (1) evaluate **Jolt Physics** (`jolt-physics` WASM) behind the same `Simulation` interface — this is the second Rapier contact weakness found (after the bore friction); (2) Rapier substeps/TGS-style settings; (3) a Play warning when a contact penetrates deeper than a wall's thickness ("parts passed through each other — the sim can't hold this load").
7. ~~Holes & cuts~~ done in session 3 (see above). Then: clearance measurement, pull-out tool, loop cuts, air layer, heat layer, flight paths, live AI test (owner adds the key later).
- Small follow-up: Play could warn when it starts with unjoined parts overlapping ("real parts can't overlap") instead of letting the solver push them apart.

**Done in session 1 (details in CHANGELOG):** foundation; kernel + Why?/Learn; design system; providers; gizmo/attitude/dimensions; shapes; keymap; connections & structure check; copy/paste/patterns; smart guides; lift & drag; Play mode core (Rapier, `src/sim/`: rigid clusters from rigid joints, exact mass/inertia, primitive + hull colliders, hollow parts as wall segments, ground, materials → friction/bounce, Play bar, Space / ⇧Space).

## 0.4 AI assistant & handoff routine
See `docs/HANDOFF_PROMPT.md` sections "The AI assistant" (status: never live-tested; can't create connections yet — top gap) and "Handoffs and the /handoff skill" (logging routine before any session ends; use the `handoff` skill when context is full or the owner says "hand off").

## 0.5 Owner's ideas & theories (collected from all prompts — each must keep working in the system)

- **Battery in a hollow tube**: how far from centre, how it shifts the CoM, then bolted to another structure; later: heat from the battery reaching the tube "from two ways", hover to see temperature, will it burn.
- **"What if it flies 100 m higher over 1 km?"** — altitude/climb what-ifs, animated.
- **Controlled environment**: switch any law/force off; planets/lab; wind speed control.
- **Progressive kernel**: laws interact and connect the dots on their own; learn while using (no physics background).
- **10 kg ball on a 1 m aluminium rod** → in reality it bends/snaps; structure must show that (done: SF ≈ 0.06).
- **Weakest point** of hollow structures (owner's hunch "widest area"): truth = max moment/section (root of a cantilever) + large unsupported thin panels buckle; show it visually (stress lens).
- **Max g, forces at speed on connection points**, keybind to highlight connection points (done v1: J/T).
- **Grouping ≠ attaching**; a part in a group 300 mm away is not connected (done: floating detection).
- **Struts** to attach things (done: bridge with strut).
- **Mounts for 3D printing**: e.g. a battery mount inside the tube sized to the battery — how to know it's connected, not floating. *Buildable since session 3 (#60):* mount cylinder inside the tube + a box set to Empty space (cut) as the battery pocket, fused/glued to the tube; J shows floating parts; STL exports the pocket. Still missing: "fit inside" sizing/snap, clearance readout, print-layer strength derate, heat.
- **Hinges, screws** — for non-experts, general not case-specific; **a pin needs a hole, clearance, and stoppers** or it slides out when tilted; a pin through solid panels can't turn — the sim must reflect that (no preset hinges; many hinge types exist).
- **Drag a connected part** → it should move the way the real connection allows (hinge swings side to side, stays attached), with a key to detach.
- **Fused / one piece**: a smaller tube printed inside a hollow tube end-to-end is one thing, not glued or bolted.
- **Add a point / cut line / circle on a surface and drag out** a new structure (pull-out tool); **loop cuts** on a tube 5 cm left/right of the middle, drag the section into a hump with curved edges, control the curve; **remove material** (grooves) as well as add.
- **Serrated knife**: copy/paste the groove action repeatedly (done: smart duplicate / patterns; grooves need cuts).
- **Make your own wings**: hollow wings with thicker top skin, etc.
- **Angles, vertices, meshes, nice curves**; extend shapes by direction with axis + key combo (done: S X 40 ⏎, push/pull).
- **Alignment**: perfect middle, suggestion lines, light snapping, Canva-like modifiers while dragging (done v1); declutter crowded views.
- **Exploded view** relative and in all directions (done).
- **Two models interacting**; **draw a path of travel** with properties to simulate.
- **Play mode**: gravity, wind, wind-tunnel visualisation of air over surfaces and drag; glider with ailerons/control surfaces; a car at 100 km/h; hot spots, friction heating, material at a point; Renaissance-style hover readout.
- **Turbine in the wind tunnel** (prompt #45): blades on a hub on a shaft in a bearing spin because air pushes on pitched surfaces (relative wind incl. ω×r) — reach a top speed (λ ≈ cot β minus losses), reverse with pitch, flat blades don't spin; power ½ρAV³ / Betz; no turbine feature. Spec: `docs/plan.md` layer 2.
- **Drone**: X-quad base, 4 motors, body curving up rocket-style to a rounded dome tip, next to the glider — the AI should be able to build it; AI should advise and maybe align based on analysis.
- **Not only aerospace**: a general engineering tool (it started with aerospace).
- **Design**: Leonardo × sleek AI/defense, minimal artisan, fluid; gizmos/axes/pitch-roll must look great; no vibecoded tells.

## 1. What Renaissance is (owner's vision)

A macOS desktop app for **aerospace engineering, modelling, simulation and real-world calculations, with AI in every feature**, built for people **without a physics background** who want to learn while using it.

Workflow the owner described: upload sketches/photos → AI builds a 3D model from components → edit every part yourself → hinges, interaction, overlap simulation → exploded view, selectable components → real materials, groups, measurements, weights, centre of mass (e.g. a hollow tube with a motor and battery inside, then bolted to another structure) → wind tunnel, altitude, "what if it flies 100 m higher over 1 km", animated in real time → export for 3D printing.

### Owner preferences (important)
- **Languages**: TypeScript for everything; Rust only as a thin Tauri shell ("no 500 different languages").
- **Progressive physics kernel**: laws that interact and "connect the dots" on their own; gravity, motion, heat, materials all coupled; efficient.
- **Controlled environment**: everything switchable (laws on/off, planet/lab presets).
- **Learn while using**: every number explainable in plain language.
- **Design**: "sexy, fluid", minimal yet artisan — Leonardo da Vinci notebooks × sleek AI/defense UI. Gizmos, axes, pitch/roll lines must look great. **No "vibecoded tells"** (pills, dashed help boxes, uppercase tracked labels, gradients, bracket-shaped selection bars).
- **Easy UX** with pro keyboard workflow (Blender/Plasticity/Canva-like), cheatsheet.
- **Think critically, walk before you run**; verify things actually work.
- Keep a handoff note + changelog current after every change.

### THE guiding principle (owner, verbatim intent)
**Build a system that simulates the real world, not features that are good at one thing.** A hinge, a glider with ailerons, a car, a knife must *emerge* from general bodies + connections + materials + surfaces + air + gravity + heat + time. Visualisations (wind tunnel streamlines, heat map, stress) are **lenses** on one simulated state; hovering anything shows its local state (temperature, material, stress, airflow) in the Renaissance style. **Hard rule (owner, prompt #35):** if it wouldn't work in real life it must not work in the simulation; if it would, it must — because of physics, shapes and connections, never because of a feature label (no preset hinges/mechanisms).
Full write-up and layered plan: **`docs/simulation-principle.md`** — read it before building any simulation feature.

## 2. Run it

```bash
npm install
npm run dev          # browser at http://localhost:1420
npm run tauri dev    # native macOS app (Rust toolchain required)
npm test             # 66 tests (physics, kernel, sim, AI ops, router mocks)
npm run build        # production frontend
```

AI: open the Assistant (⌘K), choose provider (Anthropic / OpenRouter / OpenAI / Custom OpenAI-compatible), paste key, "Load list" for models. Keys live in localStorage on this machine only.

## 3. Architecture map

| Path | What |
|---|---|
| `src/core/` | Pure physics core, no UI. `shapes.ts` (exact volume/centroid/second moments for every shape, NACA airfoils, polygon prisms, thin skins, N-gon sections, torus, capsule), `massProperties.ts` (part + assembly mass/CoM/inertia, parallel axis), `atmosphere.ts` (ISA 0–86 km + US Std 1976 upper table to 1000 km, Kármán line), `materials.ts` (44 presets + thermal/phase/contact data), `model.ts` (project tree: parts, groups, world transforms), `balance.ts` (CG % of chord), `math.ts`. |
| `src/kernel/` | **The kernel.** `kernel.ts` (engine: lazy memoised quantities, laws, read-tracking provenance, fallback laws, explain trees), `laws.ts` (all laws), `world.ts` (buildKernel(project), world presets, per-law disable list), `concepts.ts` (17 plain-language concept cards). |
| `src/app/` | `store.ts` (zustand: project, selection, undo/redo with merge tokens, view state, quick-op, camera requests, overlays, Why?/concept), `derived.ts` (useMass/useKernel hooks), `keymap.ts` (single keymap table → shortcuts + cheatsheet; typed transforms G/R/S + axis + number), `files.ts` (save/open/STL), `theme.ts`. |
| `src/viewport/` | three.js/R3F: `Viewport.tsx` (scene, lights, backdrop, ink edges, selection outline post-fx, CoM marker + plumb line, grid, multi-select gizmo, exploded offsets), `ArmillaryGizmo.tsx`, `ResizeHandles.tsx` (push/pull; `handlesFor` reused by typed extend), `Dimensions.tsx`, `OrientationArmillary.tsx`, `CameraRig.tsx`, `explode.ts`, `geometry.ts` (meshes + BVH), `interference.ts`, `attitude.ts`, `theme3d.ts` (3D mirror of CSS tokens). |
| `src/ui/` | Panels: `Outliner`, `Inspector`, `MassPanel`, `EnvironmentPanel` (World tab: presets, conditions, laws), `LearnPanel`, `Why.tsx` (KValue/KStat + Why? panel + formatting), `AttitudeIndicator`, `Overlays` (cheatsheet, add menu, typed-op prompt), `fields.tsx` (scrubbable NumberField…), `icons.tsx` (engraved stroke icons), `expr.ts` (safe arithmetic parser). |
| `src/ai/` | `assistant.ts` (prompt, Anthropic SDK path, OpenAI-compatible path with schema → JSON mode → repair), `operations.ts` (zod schema of edit ops + `applyOperations`), `providers.ts`, `ProviderSettings.tsx`, `AssistantPanel.tsx` (chat, images, auto repair round, skipped reasons). |
| `src-tauri/` | Tauri 2 shell: window (overlay title bar, traffic lights), dialog + fs plugins, CSP (allows https: + localhost for AI routers). |
| `docs/design-system.md` | "Ink & Instrument" spec (tokens, type, components, viewport, gizmos, attitude geometry, motion). **Follow it.** |
| `reports/`, `research_notes/` | Research: simulation stack (Isaac/Gazebo/libraries/aero/thermal), design system, structures & joints (may be pending). |
| `docs/screenshots/` | Owner's debug screenshots 1–9.webp (see §7 + README) and `verification/` 01–20.jpg. |
| `docs/plan.md` | Session 2's detailed build plan for the next steps. `docs/spikes/` = physics spike code (not run by `npm test`). |

### Conventions
- Units: **mm, g/kg, degrees** in the UI/model; physics core is SI internally. +Y up; aircraft +X = nose, +Z = right wing. Euler XYZ degrees, positions relative to parent group.
- Shape origins: centre (box, sphere, torus, capsule, cylinder), mid-length (cone), quarter chord (wing, leading edge toward local −X; wing groups rotated y=180 to face +X).
- Every edit goes through `store.commit` (undo). Drags: `beginLive()` + `live()`. Scrubbing: `setMergeToken`.
- New physics = add a law in `kernel/laws.ts` (it auto-wires; provenance is automatic). Give it formula, plain explanation, concept, confidence, toggleable.
- AI model default `claude-opus-5-5` (Anthropic SDK, structured outputs via `betaZodOutputFormat`, `fallbacks: 'default'`).

## 4. Status of features

Verified in the browser: modelling, materials, mass/CoM/inertia, balance, collisions, section/exploded views, World tab + kernel values, Why?, keybinds (after fix), typed extend, multi-select gizmo, hierarchical explode, crisp outline, design system.
**Not verified live**: AI assistant real calls (no API key available in session 1 — code paths covered by mocked tests only). Native app not rebuilt since the design/kernel work (last `cargo build` succeeded before it).

## 5. Known issues / bugs to check first
1. **Assistant live behaviour**: owner saw "Placeholder · 0 applied · 2 skipped" when asking for a drone (probably model/router choice + weak prompt). Prompt and repair round improved — **test with a real key**: "build a drone with an X quad base, 4 motors, body curving up rocket-style to a rounded dome tip, next to the glider as a separate object".
2. Selection outline uses `@react-three/postprocessing` `Outline` with `xRay`; check performance in WKWebView and that GizmoHelper (renderPriority 2) still renders.
3. Exploded view: verify it feels right at max; the section cut range follows explode (App.tsx `cutRange`).
4. Attitude instrument overlaps the viewport bottom-left; owner found the screen crowded (screenshot 1) — consider collapsing instruments/dimensions when zoomed in, or a declutter toggle.
5. Wireframe mode on dense meshes (wing/lathe) looks noisy (screenshots 4–6).

## 6. TODO — prioritised (owner's latest asks, in order)

### A. Connections & structure — **v1 DONE** (see CHANGELOG). Next steps:
- 3D-printed part derate (mark part "printed": strength ×0.5 across layers, require SF ≥ 2), stress concentration ×3 at holes/corners (research notes §5).
- Joint capacity checks: bolt proof loads (M3 8.8 ≈ 2.9 kN), heat-set insert pull-out (M3 ≈ 1.2–1.4 kN), adhesive lap shear (default 3–4 MPa on prints) — needs a joint contact-area estimate.
- Flight load case: lift distributed along wings instead of "held at support"; drone thrust at motor mounts; drop-test g = 1 + h / stopping distance.
- Buckling of compression struts (Euler), closed-loop frames (v2: 3D frame stiffness solver), skin-panel buckling between ribs.
- Hinges/sliders as moving joints (Rapier).
Original design notes (kept for reference):
- `Project.joints: Joint[]` — `{ id, a, b, kind: 'bonded'|'bolted'|'hinge'|'press', fastener?: {size:'M2'..'M6', count, grade}, adhesive?, point: Vec3 (world mm), auto? }`.
- Contact detection with three-mesh-bvh `closestPointToGeometry` (distance ≤ 0.5 mm = touching; closest points = joint location). Suggest connections for touching pairs; "Glue all touching".
- Connectivity per body: parts not connected (through joints) to the body's **support** part are **floating** → warn in outliner/inspector/viewport.
- Support/anchor per body (default: largest-mass part; inspector toggle).
- **Bridge with strut**: for two selected parts with a gap, create a rod between closest points + two joints.
- Kernel laws (all with Why?): `joint-load` (F = Σ m·g·n over the subtree beyond the joint; M = Σ r × F), `beam-section` (A, I, c, axis, L for rod/tube/box/capsule/wing/cone), `beam-stress` (σ = |F·axis|/A + M⊥·c/I), `safety-factor` (SF = strength(T)/σ; **max g = n·SF**), `beam-deflection` (δ ≈ M⊥·L²/(3EI)), `attached` (bool). World input **load factor n** (presets: 1 g resting, 2.5 g manoeuvre, 6 g hard landing).
- **Structure view** (key `T`): parts coloured by safety factor (<1 rose, 1–1.5 ochre, ≥1.5 green, >3 calm), joint markers with "SF 0.06 · bends at 0.06 g". **Connections view** (`J`): joint markers, floating parts dashed rose.
- Worked check to put in a test: 10 kg sphere on a 1 m Ø6 mm 6061-T6 rod, horizontal: M = 98.1 N·m, I = π r⁴/4 = 6.36e-11 m⁴, σ = M·c/I ≈ 4.6 GPa ≫ 276 MPa → yields at ≈ 0.06 g (actually ~17× overloaded at 1 g).
- Teach in a concept card: a cantilever wing's highest bending moment is at the **root**; large unsupported thin panels are what buckle/dent (so "weakest at the widest area" is half right). Use research notes for fastener tables (bolts, heat-set inserts, adhesives, FDM anisotropy).
- Later: hinges/sliders as real joints (Rapier multibody), fasteners library (M2–M6 with mass & strength), mount/bracket generator (e.g. battery cradle sized to battery + tube ID), print-orientation advice.

### B. Alignment (owner: "how do I find the perfect middle?")
- ✅ Align panel (multi-select → align centres to last selected, all axes or X/Y/Z). Still to do: distribute, align faces/edges.
- ✅ Smart guides (centres) + modifiers done. Next: snap to faces/edges too, guides for resize handles, declutter while dragging.
- Declutter while dragging (hide dimensions/instruments).

### C. Modelling power
- ✅ Copy/paste, smart duplicate (⌘D repeats last offset), Repeat (row / circle) — done. Next: "cut" patterns once boolean subtract exists (serrations as grooves).
- **Remove material**: "cut" parts (role `cut`) subtracting from intersecting parts via `manifold-3d` (exact booleans + volumes; research recommends it). Physics: subtract intersection mass props.
- **Overlap region**: show where two parts intersect (hatched rose mesh from Manifold intersection) + overlap volume; joints mark intentional overlaps (e.g. spar through wing) so they stop being flagged.
- **Hollow wing with different skin thickness** top/bottom (skinProps per edge thickness) and "make your own wing" controls (taper, sweep, twist, dihedral, ribs/spar placement).
- **Station bodies / loop cuts**: tube/fuselage defined by stations (position, width, height, offsets, roundness, smooth/sharp); hover + key to insert a loop cut, drag a section out to form humps with spline curves.
- Sketch → extrude/revolve with editable vertices (sharp corners or smooth spline points, typed angles); STL/OBJ mesh import with mass properties from the closed mesh.
- Bigger explode range was requested ("even further") — now relative; tune factor.

### D. Simulation (from the roadmap/report)
- Physics sandbox: gravity, collisions, bouncing (material restitution), friction — Rapier (`@dimforge/rapier3d-compat`) in a worker; bodies = top-level items; joints from §A.
- Material response over time: heat sources (battery I²R, motors), RC thermal network (see thermal notes), melting/softening affecting stiffness → structure SF live.
- Flight paths: draw waypoints, per-leg speed/altitude, body follows path; kernel computes climb, energy, air along path.
- Aerodynamics tiers: drag build-up → NeuralFoil port → VLM wind tunnel with streamlines.

### D2. Aerodynamics
- ✅ v1 instant estimates done (lift, drag build-up, L/D, stall, power). Next: per-wing lift from actual wing orientation (incidence/dihedral from the part's rotation instead of one global angle), drag at the body's real orientation, NeuralFoil port for section polars, VLM wind tunnel with streamlines, **flight load case** (lift distributed on wings feeding the structure check), propeller thrust / drone hover power.

### E. Assistant
- Live-test with a real key (all providers). Give the AI kernel results (mass, CG, warnings, structure SF) so it can advise and "align based on it". Consider tool use for actions like align/connect.

## 7. Debug screenshots (`docs/screenshots/`)
1. Battery in tube, crowded view (dimensions + gizmo + guides) — wants centring help, smart guides, declutter; asks about mounts, hinges, screws for printing.
2. Jagged selection outline on a wing cross-section (fixed with post-fx outline). Wants own wings, thicker top skin, cut/remove material, copy-paste patterns; keybinds not working (fixed); groups-in-groups = yes.
3. Assistant result "Placeholder · 0 changes applied · 2 skipped" and no way back (fixed panel/close; skipped reasons + repair added; needs live test).
4. Wireframe wing + cylinder; couldn't rotate at first (later could).
5. Rod through wing → "1 overlap or contact" — wants overlap shown, struts, exploded view too weak (fixed: hierarchical explode).
6. Same overlap, wireframe.
7. Sphere in group but floating 300 mm away — "there's no connection lol" → connections/structure plan (§A); multi-select couldn't drag (fixed).

## 8. Session notes
- Session 1 ran in a scratch folder; project moved/pushed for continuity.
- Research subagents used: simulation stack (4 threads + report writer), design system, structures & joints (check `research_notes/Structures and joints/notes.md`; if missing, re-run that research).
- No Anthropic credentials were available in session 1 (no env key, no `ant` CLI), so live AI calls were never exercised.
