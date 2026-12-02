# Renaissance — Handoff

> Keep this file current: update it (and CHANGELOG.md) after every meaningful change.
> Last updated: session 2 (planning session, 2026-12-02). Repo: https://github.com/thijnCEO/Renaissance. State: green (66/66 tests, build OK).

## 0. Work in progress right now — READ FIRST

**Who did what:** `docs/SESSIONS.md` (session ledger — add your row when you start).

**Session 2 started as the planning session.** It verified the baseline (66/66, build OK, dev server boots), ran a physics spike of the owner's hinge built only from parts, and wrote **`docs/plan.md`** — the detailed plan for steps 1–7 below (files + line numbers, acceptance tests, risks, knock-on effects). **Read `docs/plan.md` before starting step 1.**

**Key finding (spike, `docs/spikes/`):** with *no hinge code at all* — knuckles = hollow tubes fused to the leaves, a loose steel pin, stopper heads fused to the pin — the leaf swings down and rests on the stop post (35–38°), stays on the pin, and with the stoppers removed and the axis sloped 45° the pin slides out 138 mm and the leaf falls off. **The physics already produces the hinge.** Weak spot: **contact accuracy below ~1–2 mm** (a pin in a bore with 0.5 mm clearance sinks ≈2.3 mm; Rapier's default tolerances are metre-scale). Step 1a fixes or bounds that first.

**Owner decisions (prompt #42, answered the planner's questions):** (a) legacy hinge/slider joints in old files → Play ignores them with a warning; (b) ⌥ / key choices: "whatever makes sense" — but **keybinds must be updated** (`src/app/keymap.ts` + cheatsheet); (c) the physics hand is **only in Play / pause** — edit mode stays free CAD-like placement (rigid clusters move together); (d) ≈1 mm contact accuracy is acceptable if sub-mm isn't reliable; (e) **merge to `main`** and keep a ledger of which session/agent did what → `docs/SESSIONS.md` (add your row when you start); (f) live AI test: owner adds the key later.

Every owner prompt verbatim + interpretation: `docs/PROMPT_LOG.md` (#1–#42). Screenshots: `docs/screenshots/README.md` indexes the owner's 1–9.webp (8–9 = top hinge leaf dragged straight off its "hinge" → proves the abstract hinge is wrong) and 20 verification screenshots in `docs/screenshots/verification/`.

**Hard rules (owner):** (1) build a *world*, not features — `docs/simulation-principle.md`; (2) if it wouldn't work in real life it must not work in the sim, and vice versa — because of physics, shapes, connections, never a label; (3) no preset mechanisms (no "hinge" type) — the user builds mechanisms from shapes; (4) no "vibecoded tells" (pills, dashed help boxes, curved accent bars on rounded cards = "eyebrows", uppercase tracked labels, gradients); (5) TypeScript everywhere, Rust only as Tauri shell; (6) log every prompt + decision + WIP in PROMPT_LOG / HANDOFF / CHANGELOG after every step; commit as you go.

**Exactly where it stopped (do these next, in order — full detail in `docs/plan.md`):**
0. **Step 1a first: contact accuracy** — add `src/sim/contact-accuracy.test.ts` (pin-in-bore rest depth vs geometry), then try in order: polyhedral pin hull instead of the `cylinder` primitive; 32 thicker wall segments; smaller `STEP` + `world.lengthUnit ≈ 0.05`; collider `contactSkin`. Fallback: honest "contact accuracy ≈ 1 mm" with ≥ 1 mm clearances. Spike code: `docs/spikes/*.spike.ts.txt` (copy into `src/sim/` as `*.test.ts` to run).
1. **Physical mechanism tests** (`src/sim/mechanisms.test.ts`, not written yet) — replace the two abstract-hinge tests in `src/sim/sim.test.ts` ("gravity on: the tilted leaf…", "without the stop…"), keep the ball-on-floor and battery-in-tube tests. Planned geometry (mm, axis along Z through pin centre (0,101,0)):
   - bottom leaf box 10×96×50 at y 0–96, **anchored**; two knuckles = hollow open tubes r 4.5 / wall 1.5 (inner r 3.0), length 10, centred z = ±20, rotated x=90 so their axis is Z, **fused** to the bottom leaf;
   - top leaf box 10×100×50 starting at y ≈105 from the pin, tilted 10° left about the pin; one knuckle (same tube) length 24 centred z = 0, **fused** to the top leaf (3 mm axial gaps to the bottom knuckles);
   - **loose pin**: steel cylinder r 2.5 (0.5 mm radial clearance), length 55 along Z; **stopper heads**: cylinders r 4.5, length 2 at z = ±26.5, fused to the pin; no joint between pin and knuckles (contact only); stop post as before.
   - (The spike used stopper heads at z = ±28.5, i.e. just beyond the pin ends, and the top leaf centre 55 mm from the pin.)
   - Expect: top leaf swings down under gravity and rests on the stop; pin stays within clearance + contact accuracy (see step 0); leaf stays on the pin. Plus a negative control (pin through *solid* leaves can't turn) — see `docs/plan.md`. Second case: no stopper heads, whole assembly rotated so the pin axis slopes 45° → pin slides out (> 30 mm), top leaf falls off.
   - Risks: contact stability at 0.5 mm clearance (hollow tubes become 16 convex wall segments; segment shrink 0.3 mm) — if jittery, raise solver iterations / substeps in `src/sim/runtime.ts`.
2. **Remove preset mechanisms from the UI**: in `src/ui/Connections.tsx` limit the kind `<select>` to fused / bonded / bolted / press (show legacy hinge/slider as a disabled option if a file has one), stop rendering `MovingJointControls`; remove the hinge example + Examples `<select>` in `src/App.tsx` / `src/app/examples.ts`. Keep engine revolute/prismatic code dormant (documented). Keep "Fixed in place when playing" (anchored).
3. **Eyebrows**: remove curved inset accent bars on rounded cards — CSS `.toast.ok/.warn` (inset 2px shadow), `.callout`, `.callout.danger`, `.msg.assistant`, `.msg.error`, `.gizmo-readout`, `.gizmo-tag.snap`, `.concept-item.active`, `.quick-prompt`; replace with a small status dot + words. Remove mouse-focus rings on HUD buttons (`:focus:not(:focus-visible){outline:none}`).
4. **Collision report**: in `checkInterference` callers (App.tsx `ViewOverlay`) don't list pairs joined by fused/bonded/bolted/press joints (intended overlap); show "N joined contacts (intended)" separately.
5. **Rigid-cluster editing**: gizmo drag moves everything rigidly joined (union-find over rigid joints, same as `buildSimScene`) unless **⌥ held → detach** (remove those joints, toast "Detached from X — undo to reattach").
6. **Grab-and-drag in Play** (posing with physics): pointer-down on a part while playing → spring "hand" (force k·(target − grabPoint) − c·v at the grab point each step; target on a camera-facing plane); release on pointer-up. Replace the current click-to-push in `src/viewport/Viewport.tsx` (`pushPart`).
7. Verify Play in the browser (Space): falling, battery in tube, the physical hinge built by hand. Then **holes & cuts** (manifold-3d boolean subtract), clearance measuring, pull-out tool, loop cuts, layer 2 air + wind-tunnel lens, layer 3 heat + hover loupe, flight paths, live AI test (owner added a key in their browser; never test with a key yourself without asking).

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
- **Mounts for 3D printing**: e.g. a battery mount inside the tube sized to the battery — how to know it's connected, not floating.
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
