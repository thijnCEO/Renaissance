# Handoff: engine track (2026-12-03)

## Frame
Renaissance: a general engineering modeller. Everything works because of physics, shapes, connections and materials,
never a label or preset (`CLAUDE.md`). The owner wants exactly **two** sessions now (#145): this one (larger: engine,
Play, air, the drone) and the tools track (smaller: building tools and UI, `docs/specs/tools-track.md`). Start no
other sessions. Don't touch the tools track's files.

## Read first
- `docs/specs/engine-track.md` (whole; it is the plan)
- `HANDOFF.md` §0: the "Session 12", "Line-engine session" and "Session 11" blocks (measurements and open faults)
- `docs/specs/rollout-tailsitter.md` §Plan (the drone, for plan step 3)
- `docs/PROMPT_LOG.md` #130, #139 (the owner's words on speed and the wind tunnel)

## Open
- A Play crash on the owner's tube-in-tube build (#149; spec plan step 0): not reproduced in Node; needs his file.
- Play is "very slow" on complex builds (#139), the owner's top priority. Not measured on his Mac since sessions 9 and 11.
- 3 line-engine faults + the light-drum bug block holding the drone's wings out.
- Never built: structures in Play, separation/flutter, ducts, heat (spec §Facts).

## Next step
Add your row to `docs/SESSIONS.md` (engine track). Then `npm install && npm test`; ask the owner for the crash file (plan step 0); while waiting, profile Play on
the folded Humboldt and the roll-out drone (plan step 1).
