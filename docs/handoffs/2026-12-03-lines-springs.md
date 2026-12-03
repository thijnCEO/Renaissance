# (superseded by 2026-12-03-tailsitter-parts.md) Handoff: lines and springs, then the roll-out tail-sitter (2026-12-03, after session 9)

## Frame
Renaissance: an engineering modeller where things work only through physics, shapes, connections and materials
(`CLAUDE.md`). The owner (no physics background) wants to build a roll-out tail-sitter drone: wing segments wrap round
the body, roll out, are driven by lines from the body and covered by spring-loaded covers. Plain language; measure first.

## Read first
- `HANDOFF.md` §0 – the "session 9" block (what step 1 changed, what is left)
- `docs/specs/rollout-tailsitter.md` – §Plan steps 2–3 (rest when needed)
- `docs/specs/components.md` – §Plan step 4 (lines) and §Files for a new component

## Done (session 9, plan step 1, deployed `ed65a0e`)
- Profile bench: `REPORT=1 npx vitest run src/bench/play.bench.test.ts --reporter=verbose`.
- Air: no flow solve where it can't push a part 1 % of its weight; panels made on first need; simplify work cap 80 M checks.
- Loop substeps (`LOOP_FINER` 8) only while a loop pin opens > 0.12 mm (`watchLoops`).
- Humboldt: Play start 20+ s → ~2 s; idle wings-out 2.64 → 0.62 s computing per simulated s (Node).

## Open
- Folded Humboldt drop + swing: small linkage parts need 15–24 flow solves each in 2 s (0.4–0.9 s apiece).
  Two fixes tried and dropped (HANDOFF §0). Left: solve in a second worker, or faster LU. Do only if cheap.
- A one-sided 20 N push on ONE wing 2 folds the lock 11° even at 8 substeps (tests push both).
- Owner questions: payload inside the module or hung from the wing roots; spring latch or over-centre per joint.
- Ask the owner to run `docs/bench` on his Mac (headless container numbers are not his).
- Another session (components, owner's Mac) may build: check `docs/SESSIONS.md` and `git log`; one builder at a time.

## Next step
Plan step 2: Lines (Dyneema, pulls never pushes, over pulleys by contact, snaps at breaking load), with the known
answers in components step 4. `Simulation.advance` caps at 512 steps per call: tests advance in short calls.
