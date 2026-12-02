# Session 7: building tools + speed (owner #83–#90)

## Request (verbatim)
- #85 "also can i select all blades and like group connect them to cone"
- #86 "and also better aligning. if i want to perfectly align lets say a pole inside a hollow cyilinder with 4mm clearance how do i do that? i can easily clip through things."
- #87 "and also the live is INCREDIBLY slow. maybe we need to do a /handoff and continue on desktop or continue here if theres a way i can run it locally on my mac. and maybe search for optimizations.  also for the cutting i get it now, but when i cut something with another shape and delete the shape, the cut is gone. and if i keep it the element is still pink. anyway something to look at"
- #88 "if i extend a cylinder i want to set a line basically to 'cut' it. in this case at the base of the outer ring. and then be able to expand diameter. basically still being 1 object but with a flared kinda base. can also cut off the part i seperate with the line for example. warping also needs some work. lets say i now have an expanded radius of it and extend it so its like 20mm thick. still 1 part. still have the same 'section' selected. how do i get that to be a cone for example?"
- #89 "also is there a way to select all boxes make them taller or something"
- #90 "also for moving while things are bolted on. can i move it while holding something so it moves on its own? and then a little warning line or something when bond breaks (out of reach/contact)"
- Screenshots: owner's turbine build (≈30 blades round a cone, gearbox shafts, nozzle-like cones) — the scale real builds reach.

## Facts (found already, with where)
- Connect: `ui/Connections.tsx` `MultiTools` offers Glue/Bolt/Strut only when exactly 2 parts are selected (`two`). Groups don't connect anything (layout only).
- Multi-select Inspector: only `MultiTools` + `PatternSection`; no shared shape/size editing.
- Align: `alignTo(target, axes)` ("Centre inside" + X/Y/Z) lines up centres with the last selected. No clearance/fit tool, no stop-at-contact while dragging (gizmo `ArmillaryGizmo.tsx` snaps to grid + smart guides on centres only). "Check collisions" (interference) exists.
- Cuts: a cut is a live part (`Part.cutFrom`, `core/cuts.ts`); deleting it removes the hole (by design until now); the cut is drawn as a pink ghost (`CutGhost` in `Viewport.tsx`). No "apply" (bake) and no way to hide ghosts.
- Moving bolted parts: rigid riders move along (`rigidRiders`); ⌥ held at drag start detaches (removes the joints, notice "⌘Z to reattach"). No live warning when a kept connection's parts no longer touch.
- Shapes: cylinder/cone/box/sphere/profile/... (`core/shapes.ts`); exact mass formulas per shape. No multi-section turned shape. Warping (session 6, `core/warp.ts`) moves points, not sections.
- Speed: measured by session 5 (full-plan handoff item 4): headless physics + air per simulated second — drop 6 ms, turbine 23 ms, pin hinge 1811 ms; in a browser without a GPU ~90 % is drawing. Owner's builds now have ~40 parts; editing (not only Play) may be slow: every change rebuilds `partGeometry` (manifold for cut/warped parts), the kernel, mass, interference. Not measured yet on a real Mac.
- Run locally: Node 20+, `npm install`, `npm run dev` → http://localhost:5173 (dev store on `window.__renaissance`). Desktop shell: `src-tauri` (`npm run tauri dev`, needs Rust).

## Decisions
- Speed first (it blocks building). Measure before changing: editing frame time with the owner's ~40-part model, Play frame budget split (physics / air / React / drawing).
- Physics rule holds: tools only shape and place parts; strength, contact and air still come from geometry + materials.

## Plan (numbered; mark done)
1. **Speed.** ✅ done (session 7, HANDOFF §0). Profile editing + Play with a 40-part turbine (Chrome perf, `performance.now` marks): React re-renders per frame, `partGeometry`/manifold rebuilds per edit, kernel recompute, interference; `preserveDrawingBuffer: true` in `Viewport.tsx` (only for screenshots); air solve + physics → Web Worker; "running at N× real time" in the Play bar. Measure before/after.
2. **Connect many at once (#85):** ✅ done. select blades + cone (cone last) → "Connect all to Cone 1" (fused / glued / bolted) — one joint per part at its contact point (`findContact`).
3. **Edit many at once (#89):** ✅ done. with several parts of the same shape kind selected, the Shape fields edit all (blank where they differ; typing sets all; +/− steps all).
4. **Fit with clearance (#86):** ✅ done. "Fit inside" for a rod/pole and a hollow tube: coaxial + a radial gap you type (e.g. 4 mm → tube inner Ø = pole Ø + 8, or report the gap); and drag that stops at contact (no clip-through) unless ⌘ held; show the gap live.
5. **Cuts (#87):** ✅ done. "Apply cut" (bake the hole into the part's shape: the cut solid becomes part of `cutFrom` history so deleting the tool keeps the hole) + a View toggle to hide cut ghosts.
6. **Sections on round parts (#88):** ✅ done. a turned shape: split lines along a cylinder's axis → sections, each with its own length and end radii (a cone = different radii); still one part; "remove section". Exact mass (stack of frustums); air/collision via the lathe mesh.
7. **Moving bonded parts (#90):** ✅ done. document ⌥-drag (moves it on its own, detaches); show a red dashed line + notice when a kept connection's parts no longer touch (out of contact).
8. Then back to the air work (owner #82): ✅ drilled-2412 regression done; next the panel spacing (HANDOFF §0), then the full-plan handoff's items.
