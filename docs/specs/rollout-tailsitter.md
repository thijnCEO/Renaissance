# Roll-out tail-sitter, lines and springs, Play speed

## Request (verbatim, owner #122–#130; full prompts in `docs/PROMPT_LOG.md`)
> Let's say I want kind of like a curved wing instead of flat fixed. And I want it in segments so it can roll out. Like
> normally it wraps around the body and then it rolls out in segments. […] With like a over center hinge lock or something.

> Just a concept. A dome rocket shape. […] Each segment will have control surfaces. I want an incredibly maneuverable drone

> No so when it's flying horizontal there's 2 wings segment

> What if we don't use servos but just lines. Tethers. Also for control services. What if they're in the main body. Now
> here's the nice part. Outside the body we can cut shapes into it having an interchangeable body for perhaps a payload
> carried by the wings, when folded out

> Spring loads. When wings are covered they remain pressed against it, when wings are out springs bring covers up to the surface

> Well no I want you to build the app. /handoff with what was planned but also this. I want to build it. Play is also
> incredibly slow still on complex builds

Sketch: `docs/specs/rollout/owner-sketch.png` (top = side view, bottom = view from below). Illustration made with the
owner: `docs/specs/rollout/illustration.html` (also https://claude.ai/artifact/FDUGKPWoFtLYBfTVaxr9Rv, owner-only).

## The concept (as agreed in chat)
- Tail-sitter: dome nose, round body, ducted fan in the tail. Hovers standing on the fan; tips over to fly level.
- Wings: per side 2 **curved** segments (curve = body's), wrapped round the body when stowed, rolled out for level flight.
- Joint lock: hinge pin on the **bottom** skin, flat stop faces on the **top** skin → lift presses the joint shut. A latch
  (spring or over-centre) for loads from above (hard push-overs, inverted).
- Control surface on **every** segment (owner). Driven by **lines (tethers) from the body**, not servos in the wing:
  pull-pull loops; lines cross each wing joint over a pulley **centred on the hinge pin** so folding doesn't move the
  surface. Roll-out also by a line per side from a winch/servo in the body.
- Recesses cut in the body where the segments lie; **spring-loaded covers**: pressed down by the stowed wing, sprung up
  flush (against a stop lip) when it rolls out. Springs also kick the roll-out. Spring > air pressure × cover area.
- Structure: a stiff **wing-root ring**; nose, payload module and fan module plug onto it (bolted, swappable, like the
  Humboldt's bottle brackets). Payload near the balance point (hover: on the fan's axis).
- Fan: fixed guide vanes (stop the body spinning) + 4 movable exhaust vanes (control at zero airspeed).
- Illustrative sizes: body Ø 120 × 360 mm, segments ~80 mm span × 150 mm chord, span ~0.39 m.

## Facts (found already)
- Devices (`core/model.ts` `Device`): bearing / motor / servo / gyro; each a Jolt hinge (`sim/runtime.ts` `addDevice`).
  Servo goal is clamped to ±range **from the pose Play starts in** (`applyDrives`).
- No springs, no lines in the app yet. Lines = components plan step 4 (`docs/specs/components.md` §Plan 4).
- Closed loops of devices: pins give way at the normal step (Humboldt lock folded at 3 N, shaft slid 2.7 mm). Fixed by
  `LOOP_FINER = 8` substeps when `hasLoop(devices)` (`runtime.ts`); holds 20 N. Cost: Humboldt 0.8 → 4.9 s of computing per
  simulated second (Node, `humboldtExample({wings:'folded'})`, gravity + floor). 4 substeps was slower than 8 (shaking).
  255 solver passes instead of substeps held only 3 N at the same cost.
- `Simulation.advance(dt)` caps at 512 steps per call (0.27 s at STEP 1/1920) — tests must advance in short calls.
- Humboldt airframe = one body with ~490 colliders (hollow shells split into convex pieces).
- Built-site Play was ≈ 1× real time on the 129-part bench (session 7, `docs/bench/bench.mjs`). Owner says complex
  builds are still "incredibly slow" — not measured on his Mac yet this session. The cloud container's browser is
  software-rendered and useless for timing (0.03–0.08× with or without the loop change).

## Decisions
- Speed before new physics: lines (chains of short bodies) and springs add constraints, which makes Play slower still.
- Lines first as a real component (thread/rope/line step), then springs, then the tail-sitter from parts.
- Thrust from the fan must come from the air model (components step 5), never a number; until then the tail-sitter is
  tested on the ground and in wind (roll-out, locks, covers, control surface throw), not in flight.

## Files
- Engine: `src/sim/runtime.ts`, `src/sim/simScene.ts`, `src/sim/simWorker.ts`, `src/sim/controller.ts`
- Components: `src/components/specs.ts`, `src/components/catalog.ts`, `src/core/model.ts`
- Examples/tests: `src/app/examples.ts`, `src/app/humboldt.test.ts`; benches `docs/bench/`

## Build, test, deploy
`npm install && npm test` (≈ 2.5 min), `npx tsc -b --noEmit`; browser timing only on the owner's Mac or the built site;
ship with `scripts/ship.sh "message"` (main → `deploy`). Log prompts, HANDOFF §0, CHANGELOG every step.

## Open questions
- Answered (#131): payload sits inside the body, in the cut-out recesses, but is fixed to the wings (wing structure carries it).
- Answered (#131): joint lock — build BOTH, a spring latch and an over-centre lock, and compare them in Play (hold in the lift
  direction, release by line, what each costs in parts and weight).
- Answered (#131): Play speed leftover — work out the air's flow solves in other threads (second background worker; the body
  keeps its per-face push until its solve arrives).

## Plan (mark done here)
0. Fetch; check `docs/SESSIONS.md` / `git log` — the components session (owner's Mac) may be building; one builder at a
   time. Push the Humboldt commit if it isn't on `origin/main` yet (`b190279`).
1. **Play speed, measured first.** (session 9: air + loop substeps done; session 11: panels and flow solves in helper threads, folded Humboldt 4.4× — HANDOFF §0) Profile Play on (a) the Humboldt folded, (b) the 129-part bench, (c) the jet engine:
   time in Jolt step vs contacts vs air vs drives vs worker messaging. Candidates: substep only the bodies in a device loop
   (a separate small Jolt system, or Jolt soft constraint settings) instead of the whole world; fewer colliders per fused
   airframe (merge convex pieces of one rigid body, skip pieces no other body can reach); air updated less often while
   slow. Target: Humboldt ≥ 0.5× real time in the built site, the bench ≥ 1×. Ask the owner to run `docs/bench`.
2. ~~**Lines**~~ **done** (session 10; HANDOFF §0). (components step 4, as written there): Dyneema first (barely stretches), pulls never pushes, over pulleys by
   contact, snaps at breaking load; known answers in that step.
3. ~~**Springs**~~ **done** (session 10: compression springs; torsion/extension not yet): a real compression/torsion spring part (wire Ø, coil Ø, turns, material → rate k = G d⁴ / 8 D³ n),
   preload, solid length; known answer: rate and period of a mass on it vs the formula and a maker's catalogue spring.
4. ~~**Tail-sitter from parts**~~ **done** (session 11, `src/app/rollout.ts`, both locks; HANDOFF §0) (`rolloutExample`): body + dome, wing-root ring, 2 curved segments per side on hinge pins
   with top stop faces, latch; test: lift-direction push holds with no actuator, push from above opens unless latched.
5. (session 12: 5a stowed pose + fold springs done — HANDOFF §0) Roll-out by line from a servo/winch in the body; lines over hinge-axis pulleys to each control surface (pull-pull);
   test: surface angle unchanged (± 0.5°) while the wing rolls out; surface throw from the body servo.
6. Spring covers in the recesses with stop lips; test: flush when out, held flush at 30 m/s, pressed in when stowed.
7. Swappable payload modules bolted to the ring; balance point readout per module.
8. Fan thrust and exhaust vanes after components step 5 (propellers); then hover and transition in Play.
