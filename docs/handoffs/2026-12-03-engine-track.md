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
- Plan step 0 (crash, #149): **done** (a page left open across a deploy lost its files; deploys now keep 10 builds).
- Plan step 1 (Play speed, #139): **round 1 done** (HANDOFF §0 "Engine track"). Waiting on the owner's numbers from his
  Mac: he opens the app with `#speed` and sends the copied lines; record them in HANDOFF §0 and the spec. Left for a
  round 2: the folded Humboldt's loop small steps, the roll-out's per-step line springs, the helpers' load.
- 3 line-engine faults + the light-drum bug block holding the drone's wings out (plan step 3).
- Never built: structures in Play, separation/flutter, ducts, heat (spec §Facts).

## Next step
Plan step 2, the wind tunnel (#139; spec step 2 and `docs/PROMPT_LOG.md` #139). Altitude default (said to the owner,
no answer yet): air from the standard atmosphere at that height; gravity from the World tab. If HANDOFF §0 "Engine
track" lists a half-done wind-tunnel piece, continue that first (it is committed, switched off until usable).
**Owner #156: only the first half of the wind tunnel for now** (held model, roll/pitch/yaw switches, altitude, wind
speed, readouts with Why?, checked against a known answer); ship it, mark the rest in the spec, then stop and hand off.
Keep out of `kernel/` while the tools track's editing-speed step runs.
