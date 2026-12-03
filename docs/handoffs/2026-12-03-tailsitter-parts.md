# Handoff: the roll-out tail-sitter from parts (2026-12-03, after session 10)

> Superseded: done in session 11. Next: `docs/handoffs/2026-12-03-rollout-by-line.md`.

## Frame
Renaissance: things work only through physics, shapes, connections and materials (`CLAUDE.md`). The owner (no physics
background) wants a roll-out tail-sitter: curved wing segments wrapped round the body roll out, driven by lines from the body,
with spring-loaded covers. Plain language; measure first.

## Read first
- `HANDOFF.md` §0, "Session 10" block (lines + springs: files, how, what was found)
- `docs/specs/rollout-tailsitter.md` §Plan steps 4–6

## Done (session 10, deployed `5c33423`)
- Lines (`sim/lines.ts`, `ui/Lines.tsx`): Dyneema 2 mm, paracord 550, 1 mm wire rope; pull-only, real stretch, grip or slide over
  round parts (capstan), snap; draw: click = tie, ⌥-click = over a round part. 11 tests.
- Springs (`ui/Springs.tsx`, `runtime.ts` springs): compression coil springs, k = G d⁴/8D³n vs Century Spring catalogue, solid
  stop, set limit. 7 tests.

## Open / watch
- Line sections and stiff springs use Jolt's soft limit, which is implicit: loses energy on light parts (spring throw was 22 %
  short before the direct push). Lines don't trigger loop substeps (`watchLoops` watches devices only).
- Not built: torsion and extension springs, winding many turns on a drum, knots, line/spring own weight in the motion.
- Owner answers (#131): payload inside the body in the cut-outs, fixed to the wings; build BOTH joint locks (spring latch and
  over-centre) and compare; air flow solves in other threads (second worker, per-face push until a solve arrives) — see spec
  §Open questions. Folded Humboldt drop+swing is the speed test for that (HANDOFF §0, session 9).
- Another session (owner's Mac) may build: check `docs/SESSIONS.md` and `git log`; one builder at a time.

## Next step
Plan step 4: `rolloutExample` from parts — body + dome, wing-root ring, 2 curved segments per side on hinge pins with top stop
faces, latch. Test: a push in the lift direction holds with no actuator; a push from above opens unless latched. Then step 5:
roll-out by line from a servo in the body; lines over hinge-axis pulleys to each control surface (surface angle within ± 0.5°
while the wing rolls out). `Simulation.advance` caps at 512 steps per call: tests advance in short calls.
