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
Wind tunnel second half shipped cut down (owner #161): smoke, camera locks, held attitude, live altitude; **not checked
in a browser** (owner said no testing): first thing next session, open the built site, tunnel on, Play, and look. Owner
#161 also says Play is "still super slow": likely the next step (plan step 1 follow-up). Drive controls in the tunnel
panel and choosing the hold point are still open (spec step 2).

(Before:) Plan step 2's **first half is done** (spec step 2, HANDOFF §0 "Engine track": held model, roll/pitch/yaw switches,
altitude, wind speed, readouts with Why?, measured). Owner #156 said stop at half: ask the owner which comes next,
the wind tunnel's second half (listed in the spec under step 2 "Left") or plan step 3 (line-engine faults, the drone).
Still open from step 1: the owner's `#speed` numbers from his Mac. Keep out of `kernel/` while the tools track's
editing-speed step runs. Ship with the shared-folder rule while both run in one folder (`docs/RESUME.md`): never
`scripts/ship.sh` there (it runs `git add -A`).
