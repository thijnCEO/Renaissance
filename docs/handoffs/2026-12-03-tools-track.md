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

## Open
- Sections as their own things (#88/#147/#148): select and drag a section, its own hollow/wall, guides while resizing
  (#149: inner/outer tube line up); plus section lines in
  any direction with a turnable angle (#113, #142, asked twice, never built). One plan step.
- Loose lines: engine done (19fc089), no way to place them in the app yet (#136).

## Next step
Add your row to `docs/SESSIONS.md` (tools track). Then `npm install && npm test`, and read how section lines work today
(search `section` in `src/core` and `src/viewport`) before plan step 1.
