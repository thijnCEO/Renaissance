# Handoff: roll-out by line (2026-12-03, after session 11)

## Frame
Renaissance: things work only through physics, shapes, connections and materials (`CLAUDE.md`). The owner's roll-out
tail-sitter now exists from parts with both joint locks (session 11). Next: make it roll out and stow by itself, driven by
lines from the body. Plain language; measure first; tests advance in short calls (512-step cap per `advance`).

## Read first
- `docs/specs/rollout-tailsitter.md` §Concept, §Plan steps 5–7
- `HANDOFF.md` §0 "Session 11" (rollout.ts geometry, locks, what was found) and "Session 10" (winch drums, pull-pull lines,
  motor-under-delivery finding)
- `src/app/rollout.ts` (header comment explains the joints and locks), `src/app/rollout.test.ts`

## Done (session 11)
- Air in helper threads (`sim/solvePool.ts`, `solveWorker.ts`; `BodyFlow.load({async})`): folded Humboldt 4.4× in the built site.
- `rolloutExample({ lock: 'none'|'latch'|'overcentre', release })`: out pose only, body on a fixed stand, level flight.
  Lift holds joints shut with no lock; latch (≤1.7°) and crank-rod over-centre with keeper spring (≤0.7°) hold 2 N from
  above; released, both fold. Over-centre ≈ 4× more computing (pin loops).

## Open
- Stowed pose: segments wrapped round the ring (inner radius 63.5 = stowed circle; root and mid joint each turn 60°;
  segment 2 must not hit the stand — the stand sits under the body, where the stowed wings end; move it or hold the body
  by the nose/tail).
- Roll-out line: a top-side "tendon" from segment 2's tip over round guides on segment 1 and the fitting to a winch drum in
  the body (session 10's `Line.drum`); pulling closes the joints (≈ 30–40 mm of line). Watch the light-drum motor finding.
- Locks engaging by themselves: hook needs a ramp (catch passes under, hook drops behind); crank must be pushed over in-line
  as the joint shuts. Release lines from the body to pawl tail / crank.
- Then step 5's control surfaces (pull-pull over hinge-axis pulleys, ±0.5° while rolling out), step 6 covers, step 7 payload
  (inside the body in the recesses, fixed to the wings — owner #131).
- Done by session 10 (`4cfb8b4`): zero/negative-size parts left out of Play with a warning.
- Session 10 may still be building (lines/springs files); split by files, `git pull --rebase` before pushing.

## Next step
Add `wings: 'stowed' | 'out'` to `rolloutExample` and a test that the stowed version is clean and stays put under gravity.
