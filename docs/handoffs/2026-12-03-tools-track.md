# Handoff: tools track (2026-12-03)

## Frame
Renaissance: a general engineering modeller. Everything works because of physics, shapes, connections and materials,
never a label or preset (`CLAUDE.md`). The owner wants exactly **two** sessions now (#145): this one (smaller: building
tools, editing, UI) and the engine track (larger: engine, Play, air, the drone; `docs/specs/engine-track.md`). Start no
other sessions. Don't touch the engine track's files.

## Read first
- `docs/specs/tools-track.md` §Plan step **0c** (next), §Facts, §Files
- `HANDOFF.md` §0: "Tools track, local" and "… second round" (numbers, where the time goes)
- `docs/PROMPT_LOG.md` #152, #156, #158–#172 (the owner's words; #171 = keep surfaces smooth for printing)

## Open (kept current; last: inside / outside radius done, turned-part drag 5× faster, 2026-12-03)
- **Still too slow on the owner's build:** dragging his turned hollow Inlet Cone 220 ms per move (was 1 124), target
  ≈ 30. Cost: `viewport/contactStop.ts` `ContactStop` sub-steps + binary search, each an exact `surfacesCross`
  (`viewport/crossing.ts`) per nearby pair. Plan: spec step 0c (a contact stop that scales to the model, #170).
- **Owner screenshot (#162, `PROMPT_LOG`):** in the editor, not playing, his view is crossed by hundreds of long thin
  lines along the turned parts and big tubes, and the bearing rings draw as wire lattices. Most likely edge / wireframe
  lines of the turned parts' long strips (or an X-ray / outline mode). Find what draws them and what they cost per
  frame before step 0c's contact work; they may be much of "even opening the side menu is slow".
- **Rule (#171):** never speed up by fewer facets; balls, cones and sections stay smooth for printing.
- `docs/bench/ui-bore.mjs` (real-mouse check of the inside / outside radius) needs its expectations updated: the
  inward drag stops at 144.9 at the balls, the outward drag snaps to a guide (use ⌘ for a free drag).
- Waiting on the owner: his project file (⌘S) to copy and measure (#167; copy, never delete his).
- Queued: measure tool between two edges (#166, with step 4). Step 1 leftover: handles on a picked section of an
  any-direction set. Step 2: grabbing a loose end in Play waits on the engine track.
- `docs/bench/ui-lines.cjs` "lines pull while playing" fails, also before this track (its new line goes slack).

## Next step
Spec step 0c: profile `TURNED=1 node docs/bench/bearing.mjs` (built site, `#bench`), then make `ContactStop` measure
the real gap to each neighbour once and skip the sub-steps that can't close it; keep stops exact. The tools track runs
in the owner's `~/Projects/Renaissance`, shared with the engine track: commit only your own files by path, never
`git add -A`; don't commit `package-lock.json` / `tsconfig.tsbuildinfo` unless you changed them on purpose.
