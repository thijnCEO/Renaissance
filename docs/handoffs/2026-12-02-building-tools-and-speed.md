# Handoff: building tools + speed (2026-12-02, end of session 6)

## Frame
Renaissance: general engineering modeller (TypeScript, React, three.js, Jolt, manifold-3d, Tauri). Everything behaves
like the real world because of physics, shapes, connections and materials — never a preset. Owner has no physics
background: plain language, every number gets a Why?. Measure every claim against a known answer; check in the
browser. The owner is now building real models (~40 parts) and hit speed + tool gaps — that is this task.

## Read first
- `docs/specs/session7-building-tools.md` — §Request, §Facts, §Plan (owner #83–#90 verbatim)
- `HANDOFF.md` §0 "session 6" (controls + warping just built: copy in place, circle around a part, cut auto-tick,
  overall dimensions, warp tool)
- `docs/handoffs/2026-12-02-full-plan.md` — the air/physics items that come after this (item 4 = Play speed)

## Open
- Plan steps 1–8 in the spec, in order (speed first).
- Known failing check: drilled NACA 2412 lift ≈ 0 (`it.fails` in `kernel/aero.test.ts`) — air work, step 8.
- Test model for speed + later jet work: Examples → "Jet engine layout from parts" (63 parts; `sim/jet.test.ts`: compressor +89 / turbine −17 / together 3 rpm at 15 m/s — no combustion or shared flow yet).
- Air finding (session 6, owner #105 "The Humboldt" drone, Examples): lift 3 % of lifting-line theory. (1) `core/flow.ts`
  attachment compares the air with `w.te` in full, so a swept trailing edge's sweep reads as stall — fix: use only the
  air's component square to the edge (tried: wing alone then CL 0.057/0.138 at 4°/8°, theory 0.227 at 4°); (2) with
  that, the fused airframe (wing through the turned fuselage) gives −171 N lift, negative drag. `it.fails` in
  `app/humboldt.test.ts`. Not committed (air code is the other session's). Model: wing 2 LOCKED open 60° forward of its base hinge (owner: "for now just lock it") + beer cargo under the flight balance point. Owner then said he meant the OVER-CENTRE LINKAGE lock, not bonding: next = restore the moving version (git 630081a), fix the swing (servo at the base hinge reached 231 mm of travel but ended 370 mm off; other direction blocked at 74 mm) then build the over-centre linkage from parts and test it holds with the servo off (PROMPT_LOG, Humboldt session).
- Warping v1 limits (HANDOFF §0 session 6): uniform refine of the whole part, colliders bridge narrow dents.

## After every step
Owner's prompts verbatim → `docs/PROMPT_LOG.md`; `HANDOFF.md` §0 + `CHANGELOG.md`; `npm test`; commit; push `main`;
`scripts/deploy.sh` (Hostinger serves branch `deploy`); tell the owner it's on `deploy`.

## Next step
Add your row to `docs/SESSIONS.md`, `npm install && npm test`, then plan step 1: profile editing and Play with a
~40-part turbine (blades round a cone, as in the owner's screenshots) before changing anything.
