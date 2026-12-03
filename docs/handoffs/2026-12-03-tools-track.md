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
Step 0 (editing speed, #152/#156) is done (HANDOFF §0, "Tools track, local"). **Next (owner #158/#159): inside and
outside radius, each on its own** (spec step 0b). Then step 3 (placing contact stop, round parts on slanted faces,
coplanar-faces false alarm). The tools track runs in the owner's `~/Projects/Renaissance`, shared with the engine track:
commit only your own files by path, never `git add -A` or `scripts/ship.sh`.
