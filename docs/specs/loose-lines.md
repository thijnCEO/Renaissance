# Lines placed on their own (owner #136)

## Request (verbatim)
> same with lines btw. independently placed should be possible

(Context, #134: "cant i just use them as components and link them to two things?") A line should be a thing of its own: placed
loose (lying coiled, hanging from one point), its ends tied to parts or untied afterwards, a loose end grabbed in Play. Today a
line only exists tied between two parts (`ui/Lines.tsx` click → ⌥-click → click).

## What exists (session 10; HANDOFF §0 "Session 10")
- Model `core/model.ts` `Line` {spec, a, b: LineEnd, over?: LineWrap[], drum?: LineWrap, length mm}; data `components/specs.ts`
  `LINES` (dyneema-2, paracord-550, steel-7x7-1: diameter, kgPerM, breaking, EA, mu).
- Engine `sim/lines.ts` `LineRun`: massless. Sections between wraps; tangent points each step; material carried round turning
  parts (`markMids`/`shareOut`); gripping sections = Jolt `DistanceConstraint` (min 0, max rest span, limit spring EA/s) made
  fresh each step (`runtime.ts` `stepLines`/`afterLines`); sliding wraps solved in `lines.ts` rows (capstan e^(μθ)); snaps.
  Drum end (`Line.drum`, `wound`). Slack drawn as a catenary only (`hang`).
- Tests `src/sim/lines.test.ts` (14): stretch, pendulum, slack free fall, snap gentle/snatch, capstan hold/slide, Atwood on a
  608, 2:1 block, 5 g arm calm, winch, pull-pull, example.
- UI `ui/Lines.tsx` (`startLine`, `lineClick`, `LinesSection`), `sim/linePath.ts` (edit path), `viewport/LinesDrawn.tsx`.

## What to build
1. **Line's own weight where it is free or slack.** A free end (or a slack stretch) becomes a chain of short light links
   (bodies or particles) with the line's real g/m, colliding with parts (drapes over a peg, lies on the floor). Taut stretches
   between ties keep the exact massless model. Switch per stretch when it pulls tight / goes slack. Measure first: 20 kg on
   1 m of Dyneema must not shake (light chain + heavy load = the known risk; the components plan suggests Jolt soft bodies or
   own XPBD).
2. **Model:** `LineEnd` may be free: `{ free: true, at: Vec3 world mm }` (or similar). A line may have both ends free (lying).
3. **App:** Components → Lines → click once: it lands loose (coiled or straight on the floor/where clicked). Drag an end onto a
   part = tie it there; ⌥-drag over a round part = runs over it; inspector "Untie". In Play the hand grabs a loose end.
4. **Known answers (tests):** a chain hung from one end hangs straight down; fixed at both ends it takes the catenary
   (`hang()` is the shape); a free end swings like a pendulum (period of a hanging chain: compound pendulum of a uniform rope,
   T ≈ 2π√(2L/3g) for small swings); dropped on a peg it drapes evenly; pulled tight it carries exactly the load (today's tests
   stay green).

## Files (yours now; session 10 hands them over)
`src/sim/lines.ts`, `src/sim/linePath.ts`, the lines section of `src/sim/runtime.ts` (`stepLines`, `afterLines`,
`lineReadings`), `src/ui/Lines.tsx`, `src/viewport/LinesDrawn.tsx`, `src/sim/lines.test.ts`, `LINES` in `specs.ts`.
Others running: roll-out session 12 (`src/app/rollout.ts`, uses `Line.drum` and wraps: keep its API working, tell it before
changing `Line`); git pull --rebase before every push.

## Also open in this area (HANDOFF §0)
- Motors have no rotor inertia: light drums/horns run short (a geared rotor body via Jolt `GearConstraint` misbehaved twice).
- Knots (≈ half the breaking load), cotton/polyester thread and nylon line data.
