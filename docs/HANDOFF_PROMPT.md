# Handoff prompt (paste this into the new Claude Code session)

You are continuing **Renaissance**, my macOS app for engineering modelling and real-world simulation. It started as aerospace (aircraft, drones, rockets) but it's a **general engineering tool**: I want to build anything — a hinge, a glider, a car, a drone, a serrated knife, a battery mount — and have it behave like it would in real life. I have **no physics background**; I want to learn while using it. AI is built into every feature.

Repo: https://github.com/thijnCEO/Renaissance (branch `main`). Stack: Tauri 2 (thin Rust shell only) + React + three.js / react-three-fiber + a TypeScript physics kernel + Jolt Physics (WASM) for dynamics + zustand. TypeScript everywhere; Rust only for the native shell — "no 500 different languages".

## First steps
1. Clone, `npm install`, `npm test` (112 should pass), `npm run build`, `npm run dev` (http://localhost:1420), `npm run tauri dev` for the native app.
2. Read in this order: `HANDOFF.md` (§0 exact state, §0.5 my ideas), **`docs/plan.md` (the detailed plan for the next steps, from the session-2 planning pass)**, `docs/simulation-principle.md`, `docs/PROMPT_LOG.md` (all of my prompts verbatim + interpretation), `CHANGELOG.md`, `docs/design-system.md`, `docs/screenshots/README.md` (open the screenshots), `reports/Simulation stack for Renaissance.md`, `research_notes/` (structures & joints, thermal, aerodynamics, libraries, Isaac Sim/Gazebo, design).

## The core philosophy (most important — my own words, summarised)
- **Build a system that simulates the real world, not features that are good at one thing.** Don't build "a hinge feature" or "an airplane simulator". The system only knows bodies, connections, materials, surfaces, air, gravity, heat and time. Hinges, gliders, cars emerge from that.
- **If it wouldn't work in real life, it must not work in the simulation. If it would, it must.** Because of physics, shapes and connections — never because "it's a hinge in the program".
- **No preset mechanisms.** There are many ways to build a hinge (pin + knuckles, living hinge, ball joint, pivot bolt…). Give me the capabilities to build them (holes, cuts, loose parts held by contact, clearance, stoppers, physics), not a hinge type.
- **Think steps ahead and reason about consequences**: what happens when I do X, and what follows from that.
- **Visualisations are lenses on one simulated state**: wind (air over surfaces, drag), heat (hot spots), stress (forces at connections), motion. **Hover anything** → a Renaissance-style readout of what's there: material, temperature, stress, airflow, will it burn — with a "Why?".
- **Controlled environment / progressive kernel**: every law can be switched off; laws interact and connect the dots on their own; planets, lab, altitude, wind, gravity are all settable.
- **Walk before you run. Think critically. Verify things actually work** (in the browser, with tests) before saying so.

## My examples and thought experiments (each must work in the system, by physics)
1. **Hinge**: an upright hinge whose top leaf starts 10° to the left. Gravity on → it swings down → it **collides** with a part and stops; it doesn't pass through. But it's only a real hinge if it's built like one: a pin through **holes** in knuckles (not through solid panels), **clearance** between leaves, the pin able to spin around, and **stoppers** on the pin — otherwise tilting the axis lets the pin slide out. The previous attempt (abstract "hinge" label, pin through solid leaves, no clearance) was wrong; screenshots 8–9 show the leaf dragged straight off it.
2. **Dragging a connected part**: it should move the way its real connection allows (a hinge leaf swings side to side and stays attached), with a key to detach on purpose.
3. **Glider with ailerons / control surfaces**: build it, connect it, then play: wind speed, gravity, flight — and the control surfaces actually work because air pushes on every surface.
4. **Wind tunnel**: a visualisation of air going across the surfaces, the drag — because the system can, not because it's a special tool.
5. **Car / aircraft at 100 km/h** with atmospheric wind at an altitude, gravity, materials: where are the hot parts, friction, what's warming up; hover → how hot, what material, will it burn.
6. **Battery inside a hollow tube** with a motor: how far from centre, how it moves the centre of mass, then bolted to another structure; heat coming "from two ways" (battery inside, air outside). How is the battery **mounted** (a mount sized to the battery, for 3D printing)? How do I know it's connected, not floating?
7. **10 kg sphere on a 1 m aluminium rod (3 mm radius)** attached to a wing: in real life it bends or snaps (done: σ ≈ 4.6 GPa vs 276 MPa yield → safety factor 0.06, bends permanently).
8. **Weakest point**: my hunch was "a hollow wing is weakest at its widest area". Truth: max moment / section (the root of a cantilever) plus large unsupported thin panels buckle — show it with a stress view, teach it plainly.
9. **Max g, forces at speed on hinges/connection points**, a key to highlight connection points and see what each can take (done v1: J / T views).
10. **Grouping is not attaching**: a sphere in a group 300 mm from a wing is not connected (done: floating detection). **Struts** to attach things (done: bridge with strut).
11. **One piece**: a smaller tube printed inside a hollow tube end-to-end is one thing, not glued or bolted (done: "fused" connection).
12. **Add a point / cut line / circle on a surface and drag it out** into a new structure (pull-out tool); **loop cuts** 5 cm left and right of the middle of a tube → drag that section out into a hump or a "tri" shape with curved edges, with control over the curve; **remove material** too (grooves).
13. **Serrated knife**: copy/paste the groove action repeatedly (done: smart duplicate ⌘D + row/circle patterns; grooves still need cuts).
14. **Make your own wings**: hollow wings with a thicker top skin, etc.
15. **Angles, vertices, meshes, nice curves**; extend a shape in a direction with axis + key (done: push/pull, `S X 40 ⏎`).
16. **Perfect middle**: suggestion lines, light snapping, Canva-like modifier keys while dragging (done v1: smart guides, ⌘ free / ⌥ fine / ⇧ coarse, Align panel "centre inside").
17. **Exploded view** relative and in all directions (done).
18. **"What if it flies 100 m higher over 1 km?"** — what-ifs, animated (partial: World tab).
19. **Two models interacting**; **draw a path of travel** with properties to simulate along it.
20. **Drone**: X-quad base, 4 motors, body curving up rocket-style to a rounded dome tip, next to the glider — the AI assistant should be able to build it, give good advice, and align things based on its analysis.
21. **Gravity at 1000 km** looked "too strong" — it's correct (~7.3 m/s²); astronauts float because they're falling. Teach that (done: orbit concept card).
22. **A turbine that spins in the wind tunnel**: blades fused to a hub on a shaft in a bearing. It spins only because air pushes on pitched surfaces (relative wind including the blades' own motion), reaches a top speed, and reverses with the pitch. Flat blades don't spin. No turbine feature. Acceptance spec in `docs/plan.md` (layer 2, air).

## Keyboard shortcuts
Single source of truth: `src/app/keymap.ts` (the `BINDINGS` table drives both the shortcuts and the in-app cheatsheet, `?`). Add or change keys only there. Highlights: `⇧A` add part · `W`/`E`/`S` move / rotate / resize handles · `G X 20 ⏎`, `R Z 90 ⏎`, `S X 40 ⏎` typed move/rotate/extend · arrows / PgUp/PgDn nudge, `[ ]` turn · `⌘C ⌘V ⌘D` copy, paste, smart duplicate · `⌘G` / `⇧⌘G` group / ungroup · `⌘J` connect two parts · `F` frame, `1 3 7 0` views · `B` explode, `C` section, `Z` wireframe, `D` dimensions, `⇧G` grid, `⇧S` snap · `O` centre of mass, `I` collisions, `J` connections view, `T` structure view, `A` attitude · `Space` play/pause, `⇧Space` reset · `⌘K` assistant · `Tab` next panel · drag modifiers ⌘ free, ⌥ fine, ⇧ coarse. Known pitfall (fixed): shortcuts must only be blocked inside text-entry fields, never after using a slider, toggle or dropdown.

## Design rules
"Ink & Instrument" (`docs/design-system.md`): Leonardo da Vinci notebooks × sleek AI/defense UI; minimal, artisan, fluid; warm graphite (Atelier) and parchment (Codex) themes; one sanguine accent; verdigris for live data; Cormorant Garamond / Inter / Geist Mono. Gizmos, axes, pitch/roll instruments must look great. **No "vibecoded tells"**: no pills/badges, dashed help boxes, curved accent bars on rounded cards ("eyebrows"), uppercase tracked labels, gradients, focus rings on mouse clicks.

## What exists (see CHANGELOG for details)
Exact mass/CoM/inertia for all shapes (box with fillets, cylinder/tube/N-sided columns, cone/pyramid, sphere, torus, capsule, profile = any outline × length (NACA is one outline generator), hollow variants; holes & cuts); 44 materials with mechanical, thermal and phase data; the **kernel** (`src/kernel/`: laws with automatic provenance → "Why?" on every value, law switches, Earth/Mars/Moon/Orbit/Lab presets, ISA + upper atmosphere, orbit); Learn tab; connections (fused/glued/bolted/press) + structure check (joint loads, bending stress, safety factor, max g, weakest link, load-case presets); lift & drag estimates; copy/paste, smart duplicate, patterns; smart guides, Align; armillary gizmo, push/pull, attitude instrument, dimensions; keymap + `?` cheatsheet; multi-provider AI (Anthropic, OpenRouter, OpenAI, OpenAI-compatible/local); **Play mode core** (`src/sim/`: Jolt rigid bodies from rigid connections, exact mass, primitive + hull colliders, hollow parts as wall segments, ground, material friction/bounce; Space to play).

## Exactly where it stopped — do these in order (details in HANDOFF §0 and `docs/plan.md`)
Done in session 2: contact accuracy (≈1 mm), a pin hinge built only from parts (swings and rests at the geometric 36.6°), no preset hinges, **sliding in a bore fixed** (round rods collide as capsules: a pin slides out at 60° and friction holds it at 20°), eyebrows removed, a collision report that ignores intended joins, rigid-cluster editing with ⌥-detach, and a **spring hand in Play/pause**. All of it is verified in the browser; 84 tests pass. Next:
1. ~~**Holes & cuts**~~ done in session 3: any part can be "empty space (cut)"; mass, rendering, collisions and Play follow; the pin hinge has drilled knuckles. Contact accuracy is now ≈0.05 mm (the physics engine runs in centimetres).
2. ⚠ **First: remove the thickness rule that decides what lifts (`thinSection`) and build air on every surface** (owner #55–56: "everything has lift — a steel cube just doesn't have enough surface area; build the physics that makes a wing possible, not rules for what a wing is"). Session 3 already replaced the Wing shape with a general Profile.
3. ~~**Thin walls under hard levering**~~ done in session 3: Play now runs on **Jolt Physics** (holds a steel leaf levered with a 1 m drag in all 8 directions; Rapier tore it off).
4. ~~**Friction pairs**~~ done in session 3 (pair table, static/kinetic, dry/oiled/PTFE, per contact in Play).
4. Clearance measurement, pull-out tool, loop cuts, then layer 2 air: wind, per-surface forces, the wind-tunnel lens and **the turbine test** (#45). Then layer 3 heat, flight paths, and a live AI test (I'll add my key later).
Session ledger (who did what): `docs/SESSIONS.md`. Add your row when you start; merge your branch into `main` after each finished, green step. Dev-only browser hook for checks: `window.__renaissance = { store, camera, size }`.

## The AI assistant (⌘K) — how it works and its honest status
- **Code:** `src/ai/assistant.ts` (system prompt, both provider paths), `src/ai/operations.ts` (zod schema of edit operations + `applyOperations`), `src/ai/providers.ts` + `ProviderSettings.tsx` (provider/key/model UI, live model lists), `src/ai/AssistantPanel.tsx` (chat, image/sketch drop, apply, auto-repair round, skipped reasons). Tests: `src/ai/operations.test.ts`, `src/ai/routers.test.ts` (mocked HTTP).
- **Providers:** Anthropic direct (official `@anthropic-ai/sdk`, model `claude-opus-5-5`, structured outputs via `betaZodOutputFormat`, server-side `fallbacks: 'default'`, effort high) · OpenRouter · OpenAI · any OpenAI-compatible endpoint incl. local Ollama/LM Studio (strict JSON schema → JSON mode → validated repair). Keys live in the browser's localStorage on my machine only; I added my key in my browser. Never paste or log keys; ask me before spending on live calls.
- **How it edits:** the model returns `{reply, operations[]}` (add_part / add_group / update / delete with shapes, dims, hollow/wall, material, mass, position, rotation). Applied as ONE undo step. If operations are skipped, the reasons are shown and the model gets one automatic repair round. The prompt includes shape-origin conventions, a multi-part build recipe (X-frame arms at 45°, stacking primitives into curved bodies, dome tips), a JSON example and the scene bounds so new objects go beside existing ones.
- **Status:** **never tested live.** My drone request ("X quad base, 4 motors, curved rocket-style body to a rounded dome tip, next to the glider") failed earlier with "Placeholder · 0 changes · 2 skipped" (screenshot 3) — before the prompt/repair improvements. Unknown which provider/model I had selected then.
- **Gaps to fix (priority):**
  1. **It cannot create connections** (fused/glued/bolted/press), set supports or "fixed in place" — so AI-built models are all floating parts. Extend the operation schema + `applyOperations` (joints referenced by part refs; joint point = contact point via `findContact`).
  2. It must obey the physics principle too: no fake mechanisms; build things the way they'd really work (holes, clearance, stoppers) and say when something can't work.
  3. Feed it the kernel's results (mass, CG/balance, floating parts, weakest link / safety factors, lift vs weight) so it can **advise** and **fix** ("align based on it", "this strut fails at 0.06 g — make it a 25 mm tube").
  4. Consider tool use for app actions (align, connect, pattern, run Play) instead of only raw operations.
  5. Add an opt-in live smoke test (e.g. `ANTHROPIC_API_KEY=… npm test -- live`), skipped by default; then run the drone prompt live with my OK.

## Handoffs and the /handoff skill
- My usage can cut off at any time, and context fills up in long sessions. **Before anything else ends a session**: append my latest prompts verbatim + your interpretation to `docs/PROMPT_LOG.md`, rewrite `HANDOFF.md` §0 (exact state, files touched, decisions, next steps in order), update `CHANGELOG.md`, update `docs/HANDOFF_PROMPT.md` if the big picture changed, add any new screenshots to `docs/screenshots/` + README, run `npm test`, commit and **push**.
- **`/handoff` skill:** if it's available in your session's skill list, it hands the next task to a fresh Claude Code session instead of compacting the conversation. Use it (call the Skill tool with skill `handoff`) when the context is getting full and the work moves on to a new task, or when I say "hand off" / "new session" / "start fresh". Compact instead only when you're still in the middle of the same task. Always do the logging routine above first, and make the next session's brief point at `docs/HANDOFF_PROMPT.md` + `HANDOFF.md` §0 so it resumes exactly where you stopped. If the skill isn't available, do the routine and give me a paste-ready prompt (like this one) instead.

## How to work with me
- After **every** step: append my new prompts **verbatim** with your interpretation to `docs/PROMPT_LOG.md`; update `HANDOFF.md` §0 (exact state, decisions, next steps) and `CHANGELOG.md`; commit and push. My usage can cut off at any time — we must be able to continue exactly where we left off.
- Explain things in plain language. Give me honest status: what works, what's verified, what isn't.
