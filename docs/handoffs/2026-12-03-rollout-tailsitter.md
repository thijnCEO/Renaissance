> Superseded by `docs/handoffs/2026-12-03-lines-springs.md` (step 1 done in session 9).

> Superseded by `docs/handoffs/2026-12-03-lines-springs.md` (step 1 done in session 9).

# Handoff: Play speed, lines and springs, then the roll-out tail-sitter (2026-12-03)

## Frame
Renaissance: an engineering modeller where things work only through physics, shapes, connections and materials
(`CLAUDE.md`). The owner wants to build a new drone in it: a tail-sitter whose curved wing segments wrap round the body
and roll out, locked by lift, driven by lines from the body, with spring covers and swappable payload modules. He also
says Play is "incredibly slow" on complex builds. Plain language for the owner; measure before claiming.

## Read first
- `docs/specs/rollout-tailsitter.md` – §Concept, §Facts, §Plan (everything else when needed)
- `docs/specs/components.md` – §Plan step 4 (lines) and §Files for a new component
- `HANDOFF.md` §0 – the "Humboldt session" paragraph (over-centre lock, `LOOP_FINER`)
- `docs/bench/README.md` – how Play speed is measured

## Open
- Commit `b190279` (Humboldt over-centre lock + `LOOP_FINER = 8`) was made in a cloud session and could not be pushed
  there; check it is on `origin/main` before starting (`git log origin/main --oneline | grep "locks over centre"`).
- Not deployed to `deploy` yet.
- Owner questions open: payload inside the module or hung from the wing roots; spring latch or over-centre per joint.
- Another session (components, owner's Mac) may be building: check `docs/SESSIONS.md`, one builder at a time.

## Next step
Plan step 1: profile Play on the Humboldt (folded), the 129-part bench and the jet engine, find where the time goes,
and make loop substepping cost only the bodies in the loop.
