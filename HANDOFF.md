# Renaissance — Handoff

> Keep this file current: update it (and CHANGELOG.md) after every meaningful change.
> Last updated: 2026-12-01, session 1 (continued, local only — no GitHub remote yet). State: **green** (typecheck clean, 61/61 tests, build OK).

## 0. Work in progress right now (update before/after every step)

- **Current step:** Play mode, layer 1 of `docs/simulation-principle.md`.
  - Done in this step so far (uncommitted until the step completes): `@dimforge/rapier3d-compat@0.21.0` installed; `symmetricEigen` (eigenvectors) in `src/core/math.ts`; `Joint` gained `axis`, `limits`, `damping`, `drive`, `collide`; new joint kinds `fused` (one piece) and `slider`; `isRigidJoint()`; `Part.anchored` (fixed to the world in Play).
  - ✅ `src/sim/simScene.ts` (rigid clusters via union-find over rigid joints; exact cluster mass/CoM/principal inertia; convex-hull colliders, hollow parts as wall segments, 0.3 mm shrink) and `src/sim/runtime.ts` (Rapier world, fixed 1/240 s step, ground, material friction/restitution, hinge = revolute with limits/damping/servo, slider = prismatic, push, partMatrix).
  - ✅ Tests `src/sim/sim.test.ts`: hinge acceptance (top leaf 10° → rests on the stop at the exact geometric contact angle 36.6°, sim 36.98°), falls past horizontal without the stop, unconnected ball rests on floor, battery inside hollow tube rests on the inner wall. 65 tests pass.
  - Next: Play controller + viewport reading poses each frame; Play bar (play/pause/step/reset/speed, Space); inspector: hinge axis/limits/damping/servo, "fixed in place" toggle; hide editing tools while playing.
  - Acceptance test (unit + live): upright hinge, top leaf starts 10° to the left, gravity on → swings down and stops against a stop part without passing through.
- **Queued next (in order):** pull-out tool (click a surface → new fused shape grows out along the normal; drag to length) → live assistant test (owner added a key in their browser) → layer 2 air (wind, per-surface aerodynamics, wind-tunnel lens) → layer 3 heat (sources, flow, heat lens, hover loupe).
- **Decisions made this round:** "fused" = one solid piece (full material strength, rigid in Play, one print); hinges/sliders don't collide with their own partner by default (real hinges have clearance; avoids solver fights); jointed bodies start with identity orientation in Rapier and colliders carry the part poses.
- **Paper trail:** every owner prompt verbatim + interpretation in `docs/PROMPT_LOG.md` — append each new prompt.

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
**Build a system that simulates the real world, not features that are good at one thing.** A hinge, a glider with ailerons, a car, a knife must *emerge* from general bodies + connections + materials + surfaces + air + gravity + heat + time. Visualisations (wind tunnel streamlines, heat map, stress) are **lenses** on one simulated state; hovering anything shows its local state (temperature, material, stress, airflow) in the Renaissance style. Full write-up and layered plan: **`docs/simulation-principle.md`** — read it before building any simulation feature.

## 2. Run it

```bash
npm install
npm run dev          # browser at http://localhost:1420
npm run tauri dev    # native macOS app (Rust toolchain required)
npm test             # 47 tests (physics, kernel, AI ops, router mocks)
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
| `docs/screenshots/1–7.webp` | Owner's latest debug screenshots (see §7). |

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
