# Tools track: building tools, editing and UI

This is the smaller of the owner's two sessions (#145). It owns building, editing and the screen. The larger session
(`docs/specs/engine-track.md`) owns the physics engine and Play. Nothing else builds at the same time.

## Request (verbatim; the full prompts are in `docs/PROMPT_LOG.md`)
> lets continue with renaissance. a lot was going on. i want max 2 new handoff sessions. one for larger, one for smaller. (#145)

> also for the line we can do multiple axis. like if i face it from this way i can put a line to cut for example a half
> circle. if i go sideways i can halve the circle. you know what i mean? make this work for all shapes (#113)

> and i think i already mentioned it but rotate line cutting axis/angle (#142)

> same with lines btw. independently placed should be possible (#136)

> Add a point / cut line / circle on a surface and drag it out into a new structure (pull-out tool); loop cuts 5 cm left
> and right of the middle of a tube → drag that section out into a hump (owner's idea #12, `docs/HANDOFF_PROMPT.md`)

## Facts (found already, with where)
- Section lines exist on round parts and boxes, but only across the part's length (`#101`, `#102`; session 7). #113 and
  #142 were queued twice and never built.
- Loose lines: the engine is done (`src/sim/chain.ts`, `LineEnd.free`, `Line.lay`; 19fc089). Not done: placing a line
  on its own, tying and untying its ends, grabbing a loose end in Play (HANDOFF §0, "Line-engine session").
- Placing (#143) is done. Gaps (HANDOFF §0, "Placing session"): snapping can push the new part into a neighbour
  (no contact stop, unlike dragging); a round part on a slanted face sits a little off it.
- Collision-check false alarm: two parts whose end faces lie in one plane side by side read as overlapping (coplanar
  triangles, three-mesh-bvh). Session 12 worked round it; the checker itself isn't fixed.
- Mechanisms showcase gaps: a gear train (3+), Geneva / Scotch yoke, a loose-line entry. The "energy reversal" card
  asks the owner to confirm what he meant.
- Never built: a clearance readout (pin in a hole shows its radial gap), the pull-out tool / "drill here", loop cuts.

## Decisions
- Order: the owner's most repeated small ask first (#113 → #142, asked twice), then what makes lines usable (#136),
  then the gaps others left, then the older tools.
- Tools change real geometry (mass, collisions, cuts, air), never only the picture. No preset shapes or behaviours.

## Files (this track owns them; the engine track doesn't edit them)
`src/ui/**`, `src/viewport/**` (except the Play drawing of lines and springs), `src/core/{cuts,shapes,warp,sections}*`,
`src/viewport/interference.ts`, `src/app/mechanisms*.ts`, `src/app/keymap.ts`. Shared files (`core/model.ts` types,
`app/store.ts`, `App.tsx`, `app/examples.ts`): small commits, `git pull --rebase`, and a note in `docs/SESSIONS.md`
before changing a shared type. `Line`/`LineEnd` types: the engine track owns them.

## Build, test, deploy
`npm install && npm test`; a real-mouse browser check for every tool (`docs/bench/ui-*.cjs` patterns); ship each
finished step with `scripts/ship.sh "message"`.

## Plan (mark done here)
1. **Section lines in any direction (#113, #142), for every shape.** The line's direction follows the side you look
   from: face-on, a line across a round face halves it into two half-circles. Its angle can be turned (typed or
   dragged), and it snaps where other parts begin and end. Each section keeps working with cuts, warps, mass, collisions
   and air.
2. **Loose lines in the app (#136).** Place a line on its own (lying or hanging), tie or untie each end to a part
   afterwards, grab a loose end in Play with the hand. Plus a showcase entry.
3. **Gaps:** contact stop while placing; round parts flush on slanted faces; the coplanar-faces false alarm in the
   collision check.
4. **Clearance readout:** the radial gap of a pin in a hole and the gap between two selected parts, as a dimension, with a Why?.
5. **Pull-out tool / "drill here":** draw a point, line or circle on a face, drag it out into a fused new solid or in
   for a hole or groove. Then **loop cuts** on tubes, dragged into a hump with a curve control (#12).
6. **Showcase gaps:** a gear train, Geneva / Scotch yoke, a loose-line entry; ask the owner about "energy reversal".
