# Tools track: building tools, editing and UI

This is the smaller of the owner's two sessions (#145). It owns building, editing and the screen. The larger session
(`docs/specs/engine-track.md`) owns the physics engine and Play. Nothing else builds at the same time.

## Request (verbatim; the full prompts are in `docs/PROMPT_LOG.md`)
> lets continue with renaissance. a lot was going on. i want max 2 new handoff sessions. one for larger, one for smaller. (#145)

> also for the line we can do multiple axis. like if i face it from this way i can put a line to cut for example a half
> circle. if i go sideways i can halve the circle. you know what i mean? make this work for all shapes (#113)

> and i think i already mentioned it but rotate line cutting axis/angle (#142)

> if i extend a cylinder i want to set a line basically to 'cut' it. in this case at the base of the outer ring. and then be
> able to expand diameter. basically still being 1 object but with a flared kinda base. […] lets say i now have an expanded
> radius of it and extend it so its like 20mm thick. still 1 part. still have the same 'section' selected. how do i get
> that to be a cone for example? (#88)

> also depends on who does it, you orchestrate, but when i said i want draggable sections (with the ring example). like
> also what part is hollow etc etc. (#147)

> like treat sections as their own thing when seperated (#148)

> no no different material. didnt start anything. but i do want to know if we can add the same alignemnt thing we have for
> these things. not connected but it'd be cool to know when inner tube or outer tube aligns with eachother when expanding (#149)

> same with lines btw. independently placed should be possible (#136)

> Add a point / cut line / circle on a surface and drag it out into a new structure (pull-out tool); loop cuts 5 cm left
> and right of the middle of a tube → drag that section out into a hump (owner's idea #12, `docs/HANDOFF_PROMPT.md`)

## Facts (found already, with where)
- Section lines exist on round parts (`turned`, `core/turned.ts`) and boxes (`stacked`, `core/stacked.ts`; shared
  `core/sections.ts`, UI `ui/Sections.tsx`, `viewport/SectionLines.tsx`, handles in `ResizeHandles.tsx`; session 7). But
  only across the part's length (#113/#142 queued twice, never built). Each section has its own radii/rectangles, set by
  typing in the Inspector. **Hollow/wall is one setting for the whole part**, and a section can't be picked or dragged
  in the viewport on its own (#147/#148).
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

## Open questions
- ~~Material per section?~~ **Answered (#149): no** — one part = one material. Another material = a separate part.

## Plan (mark done here)
0. **Done (tools track, local, 2026-12-03; numbers in HANDOFF §0).** **FIRST, the owner's priority (#152, #156): moving and editing must be fast, outside Play.** The owner builds a ball
   bearing from separate parts (a group "Ball Bearing" of about 50 Sphere parts, 3.879 g each, ≈ 310 mm ring, inside a
   build with Nose Dome, Body A, Inlet Cone, Inlet Frame) and finds moving it "impossible". Play speed is the engine
   track's and already had a round; this step is editing only: drag, turn, resize, select, rename, hide, copy, the
   collision check, with many parts that touch each other.
   - Get the facts first. Ask the owner for his file (⌘S) or build the same case: two rings with ~50 balls between them,
     touching both rings, grouped. Measure on the owner's Mac in real Chrome (`docs/bench/bench.mjs` pattern, built
     site `#bench`): ms per drag step, per drawn frame while dragging, select, rename, resize, collision check. Compare
     with session 7's 129-part rotor (≈ 13–28 ms): the bearing differs in that its parts touch each other.
   - Find the biggest cost with a profile, not a guess; fix it without changing what the tools do (contact stop, guides,
     joined parts moving together, mass, collisions all stay exact); measure again; repeat until dragging the bearing
     feels smooth (target: a drag step and a drawn frame under ≈ 30 ms, like the 129-part case).
   - Files: this step may also touch the editing paths of `app/derived.ts`, `kernel/**` and `viewport/contactStop.ts`
     / `contacts.ts`; note it in `docs/SESSIONS.md` row T before editing a `kernel/` file (the engine track keeps out of
     `kernel/` while this runs).
   - **When this step is shipped: stop and hand off** (owner #156: other goals can end halfway; his usage is short).
- **Step 1, done so far (tools track, 2026-12-03):** section lines in any direction (#113/#142): placing from the view, [ ] turn, typed angle, drag handles, on every shape, each section's length / sizes across / delete / saw off, real solid (`core/sectionsAny.ts`, `core/cuts.ts`). Then (same day): sections as their own things (#147/#148): pick by clicking (tinted), its own handles (each end's radius / sizes alone → cone or taper, its length), its own hollow / wall / open or closed ends shown in the side view; guides while resizing (#149) from the other parts' real surfaces and ends, snap + guide line + "meets X" / gap, ⌘ free; gizmo and size labels of reshaped parts. Dragging one end of a section makes a step to its neighbour (they stay one fused part); the whole-part handle at a line still moves both. **Step 1 done** except handles on a picked section of an any-direction set (panel fields only). Next: step 2.
0b. **Done (tools track, local, 2026-12-03; HANDOFF §0 "second round").** Inside and outside radius, each on its own (#158, #159), for round parts (tubes,
   rings, hollow cylinders and cones, …): widen the outside and the bore stays (the wall thickens), or the other way
   round. Typed in the Inspector and dragged with the handles; mass, collisions, cuts and Play follow the real shape.
0c. **NEXT (owner #164, #165, #169, #170, #171): editing fast with the owner's real build, by a smart contact stop.**
   - Case: his build (Nose Dome, Body A, the turned hollow Inlet Cone Ø360 × 780.5 mm wall 4, Inlet Frame, Nose Dome Prop,
     the ball bearing group). Bench: `TURNED=1 node docs/bench/bearing.mjs '<built site>#bench'` (prints each drag's
     long tasks). Now: cone drag 220 ms per move; target ≈ 30 ms per move and per frame.
   - The cost is `viewport/contactStop.ts` `ContactStop`: sub-steps of 0.8 × the thinnest wall plus a binary search, a
     full exact crossing test (`crossing.ts surfacesCross`) per nearby pair each time. Make it scale (#170): measure the
     real gap between the moving part and each neighbour once (closest-point distance), skip every sub-step that can't
     close that gap, check only parts that can be reached this move, size steps by the parts' own scale. Answers must
     stay exact (stop at first contact, never pass through a thin wall).
   - **Never by fewer facets (#171):** balls, cones and sections stay smooth for printing. A coarse copy may only be a
     first look; the exact smooth surface decides and is what is shown and exported.
   - Also: first select of the bearing group 0.76 s; select ball 0.14 s; collision check 0.4 s.
   - Waiting on the owner: his project file (⌘S) to copy and measure (#167; copy only, never delete his).
1. **Sections as their own things (#88, #147, #148) + section lines in any direction (#113, #142), for every shape.**
   Once a part is split, each section behaves like a thing of its own while the part stays one object (one body, one
   material, fused):
   - Click a section in the viewport to select it (outlined; the Inspector shows that section).
   - Drag its own handles: its end radius or rectangle at either cut (flare it, the ring example), its length. Turn it
     into a cone by dragging one end. Neighbours stay joined at the shared cut.
   - Each section has its own **hollow / wall thickness / open or closed end**. "What part is hollow" is shown on the
     part (section view and Inspector).
   - Saw a section off into its own part (exists: `sawOff`), and join sections back.
   - Mass, centre of mass, collisions, cuts, warps and air all follow each section's real geometry. Test with known
     volumes: a hollow section next to a solid one, a flared section.
   - **Guides while resizing (#149)**, like the smart guides for moving: while a radius, length or section end is
     dragged, it soft-snaps with a guide line and a label when it lines up with another part, connected or not:
     an inner tube's outside reaching the outer tube's inside (and the gap left, e.g. "0.5 mm clearance"), the two
     outsides or insides equal, ends flush. ⌘ = no snapping, as for dragging. Works for whole parts and for sections.
   Then the direction: The line's direction follows the side you look
   from: face-on, a line across a round face halves it into two half-circles. Its angle can be turned (typed or
   dragged), and it snaps where other parts begin and end. Each section keeps working with cuts, warps, mass, collisions
   and air.
2. **Done (tools track, 2026-12-03), except grabbing a loose end in Play (engine track: a grab for a chain's end bead).** **Loose lines in the app (#136).** Place a line on its own (lying or hanging), tie or untie each end to a part
   afterwards, grab a loose end in Play with the hand. Plus a showcase entry.
3. **Gaps:** contact stop while placing; round parts flush on slanted faces; the coplanar-faces false alarm in the
   collision check.
4. **Clearance readout:** the radial gap of a pin in a hole and the gap between two selected parts, as a dimension, with a Why?. Plus a **measure tool between two edges** (#166): pick two edges, show the distance as a dimension line.
5. **Pull-out tool / "drill here":** draw a point, line or circle on a face, drag it out into a fused new solid or in
   for a hole or groove. Then **loop cuts** on tubes, dragged into a hump with a curve control (#12).
6. **Showcase gaps:** a gear train, Geneva / Scotch yoke, a loose-line entry; ask the owner about "energy reversal".
