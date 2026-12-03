# Handoff: tools track (2026-12-03)

## Frame
Renaissance: a general engineering modeller. Everything works because of physics, shapes, connections and materials,
never a label or preset (`CLAUDE.md`). The owner wants exactly **two** sessions now (#145): this one (smaller: building
tools, editing, UI) and the engine track (larger: engine, Play, air, the drone; `docs/specs/engine-track.md`). Start no
other sessions. Don't touch the engine track's files.

## Read first
- `docs/specs/tools-track.md` (whole; it is the plan)
- `HANDOFF.md` §0: the "Placing session" and "Line-engine session" blocks
- `docs/PROMPT_LOG.md` #88, #101–#102, #113, #136, #142, #143, #147–#149 (the owner's words)

## Open (kept current; last: step 2 shipped)
- Step 1 done (section lines in any direction, sections as their own things, own hollow, guides while resizing). Left
  over: handles on a picked section of an any-direction set (the panel fields work).
- Step 2 done in the app (#136): lay a line down loose, tie at one end + loose other end, drag loose ends (keeps its
  length), drop on a part = tied, untie, length, click a line to pick it, showcase "loose-lines". **Waiting on the engine
  track:** grabbing a loose end in Play with the hand (needs a grab for a chain's end bead in `sim/`, and the click on the
  Play drawing of lines, both theirs; asked in `docs/SESSIONS.md` row T).
- `docs/bench/ui-lines.cjs` "lines pull while playing" fails, also before this track's changes: the new line is tied to
  the 1 kg weight that the 1.2 kg one pulls up over the post, so it goes slack (0 N); the check expects a pull.

## Next step
**Plan step 0 first (owner #152, #156): editing speed outside Play** — moving a ~50-ball bearing built from parts is
"impossible". Measure on the owner's Mac in real Chrome, fix the biggest cost, measure again (details in the spec).
Ship it with `scripts/ship.sh`, then stop and hand off. Step 3 (placing contact stop, round parts on slanted faces,
coplanar-faces false alarm) waits for a later session.
