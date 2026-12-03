# Mechanisms showcase (owner #134)

## Request (verbatim)
> build me a showcase of all the simple mechanisms please like over centre hinge lock, 4 bar, 2 bar, gears, energy reversal, whatever. i need to learn

## Goal
A set of examples in the app's Examples list, one per mechanism, each built only from parts, pins (608 bearing devices),
springs, lines, servos/motors — never a "mechanism" label. Each moves in Play by physics alone and carries a short
plain-language card: what it is, where you meet it (a real object), what to watch for in Play, and one number with its Why?.
The owner has no physics background and is learning: plainest words, one idea per card, no formulas without a sentence.

## Facts (found already)
- Pins: `Device` kind 'bearing' spec '608-2rs' (only pin in the catalogue). Drives: servos (MG996R), gearmotors (Pololu), see
  `componentsExample` in `src/app/examples.ts` and `insertComponent`.
- Springs: compression `Project.springs`, torsion `Project.torsions` (session 10, `springHingeExample`). Lines + winch drums:
  `Project.lines`, `Line.drum` (`linesExample`).
- Over-centre lock that works: crank + rod, 4° past in-line onto a stop, keeper spring (`src/app/rollout.ts`, session 11).
  Two links with a knee across the side that opens can NEVER fold (a toggle can't get longer than straight): don't repeat it.
  Light cranks (0.3 g) bounce off stops (PLA restitution 0.4) — keeper springs.
- Closed loops of pins: `LOOP_FINER` substeps while loaded (`runtime.ts` `watchLoops`); 4-bars cost more computing.
- Motors have no rotor inertia: light horns/drums run short (HANDOFF §0, session 10). Give driven parts some mass.
- Gears: not built. Components plan step 3 (`docs/specs/components.md` §Plan 3): involute teeth as geometry; measure tooth
  contact first. A profile outline with teeth (`ProfileShape` 'points') on a pin may be enough to start; measure ratio and
  backlash honestly.
- Touching faces count as overlaps in `checkInterference`: leave 0.05 mm (see `SHUT` in rollout.ts).
- `Simulation.advance` caps at 512 steps per call: tests advance in short calls.

## Where the cards go (decide early, small)
Check `Project` for a notes/description field and how the Learn panel (`src/ui/LearnPanel.tsx`) shows content; prefer showing
the example's card in Learn when that example is open. If nothing fits, add `Project.notes?: string` (markdown-lite) shown in
Learn. Owner's design rules: `docs/design-system.md`.

## Plan (mark done here)
**Done (mechanisms session):** 1 (all listed except Geneva/Scotch yoke), 2 (spur pair, ratio −0.5000; no train yet), 3 (cards in Learn, browser check), 4.
1. File `src/app/mechanisms.ts`, one function per mechanism, one entry each in `EXAMPLES` (a "Mechanisms:" prefix), a test
   file `src/app/mechanisms.test.ts` with one known answer each (clean, no warnings, then the motion):
   - Lever (seesaw on a pin): 1 kg at 100 mm balances 0.5 kg at 200 mm.
   - Two-bar arm (shoulder + elbow, two servos): the hand reaches the point the angles say.
   - Four-bar crank-rocker driven by a gearmotor: rocker swings between the two angles geometry predicts (Grashof).
   - Slider-crank (piston in a bore): stroke = 2 × crank.
   - Over-centre lock (crank-rod, stop, keeper spring): holds a pull with the drive off; short of in-line it gives way.
   - "Energy reversal" = over-centre spring / bistable toggle (light-switch snap): a spring across a pivot flips the arm to
     whichever side it is pushed past centre; two stable positions. Ask the owner if he meant something else.
   - Cam + follower, ratchet + pawl (turns one way only), pulley block (exists: reuse), Geneva or Scotch yoke if time.
2. Gears: spur pair from tooth outlines on pins, motor-driven; measure the ratio (teeth ratio) and any slip/jam; then a
   gear train. If tooth contact is not good enough, say so and leave a plain card.
3. The cards in Learn; browser check each example (container Chromium, `docs/bench/`), screenshots.
4. Log, HANDOFF §0, CHANGELOG, `npm test`, `scripts/ship.sh`.

## Open questions
- "energy reversal": over-centre spring (bistable) is the guess; confirm with the owner.
