# Components: real things under their real names

## Request (verbatim, owner #99)
> now im going to break my own rule a little bit but in a good way.
>
> we need to add components. like a component list. […] i want:
>
> threads and rope/line physics (with different material), gears, servos, rotors, sparkplugs, pumps, (fuel lines but could just use cylinders for that), gyros
>
> […] make sure physics still check out in the real world though. and that all servos/rotors/whatever things i use ACTUALLY work like real life counterparts. use their names aswell

(The whole message is in `docs/PROMPT_LOG.md` #99. Its other wishes, 90° turns and working on a selection, are done.)

## Decisions
1. **The rule, relaxed "in a good way":** a component is *ordinary parts* (real outside size, real weight, real material)
   plus, only where the real thing has insides we don't model, a `Device` that carries its **data sheet**. Everything
   else (reaction on the housing, sagging, balance, air, gyro effect, rubbing) follows from the same physics as
   anything the owner draws. Never "a gear turns the other gear because it is a gear".
2. **Real products, real names, sourced numbers.** Every entry has `source` links and a `note` that says plainly which
   numbers are estimates or where sellers disagree. No source for a number: say so, or leave the product out.
3. **Nothing is invented for looks.** A component that can't work yet (spark plug without fuel and heat) shows what is
   true today (size, thread, gap, voltage needed) and says in plain words what it doesn't do yet.
4. **Every component gets a known-answer test** (data sheet or textbook) before it is listed.
5. A component moves as one thing while editing; its own pieces don't collide with each other.

## Done: step 1 (session 7)
Catalog: ball bearing 608-2RS; servos TowerPro SG90, MG996R; Pololu 1101, 3201 (4.4:1), 3205 (47:1) gearmotors.

| Where | What |
|---|---|
| `src/components/catalog.ts` | `CATALOG`, `Builder` (`part`, `fuse`, `turn`), `insertComponent`. **Add a product here.** |
| `src/components/specs.ts` | data sheets (SI), `motorTorque`, `motorAmps`, sources |
| `src/core/model.ts` | `Device` {kind bearing/motor/servo, spec, a, b, point, axis, set, volts, on}, `Project.devices`, `Group.component` |
| `src/sim/runtime.ts` | `addDevice`, `applyDrives` (each step: torque limit from the torque–speed line; bearing friction from its load), `finerSteps` (1–8 substeps for fast spin), gyroscopic force on, up to 40 000 rpm |
| `src/ui/Components.tsx` | the list (⇧N), data sheet in the inspector, sliders + live readings in Play |
| `src/components/components.test.ts`, `src/sim/gyro.test.ts` | known answers |
| `docs/bench/ui-components.mjs` | browser check; screenshot `verification/48` |

## Done: step 2, gyro chips (session 8, owner #111–#112)
"Gyro" means the small electronic rate sensor in a drone's flight controller or a plane's stabiliser (owner #112), not a
flywheel. Catalog: **MPU-6050 on Adafruit's board 3886** (26 × 17.8 × 4.6 mm, 1.8 g, Adafruit's page) and the bare
**TDK ICM-42688-P** (3 × 2.5 × 0.91 mm; weight not published, 0.016 g estimated from its size, said in the app).

| Where | What |
|---|---|
| `src/components/specs.ts` | `GYROS` (ranges + counts per °/s, filter table with delays, noise density, offsets/tolerances), `gyroSettings` |
| `src/core/model.ts` | `Device.kind 'gyro'` (a = b = the chip), `range`, `filter`. Axes: X along the part, Z out of its top (part Y), Y = Z × X |
| `src/sim/simScene.ts` | a gyro device carries its world axes at the start (`frame`) |
| `src/sim/runtime.ts` | `senseGyros` after every engine step: body's ω on the chip's turning axes → one-pole filter with the data sheet's delay → noise of exactly density × √bandwidth (same filter shape, repeatable random numbers) → whole counts → clipped at ±32767 counts |
| `src/ui/Components.tsx` | range and filter choices, step / jitter / lag in plain words; X Y Z °/s in the Controls while playing |
| `src/components/gyro.test.ts` | known answers (below); `components.test.ts`: the example's wheel gyro reads rpm × 6 |

Known answers, all passing: noise standing still 0.05 °/s (MPU-6050) and 0.028 °/s (ICM-42688-P) at 100 Hz, within 10 %
(data sheets: 0.005 and 0.0028 °/s/√Hz × √100); a tilted board tumbling freely reads exactly its own turning on its own axes
(within 0.25 °/s); past its range it reads 32767 counts (1998 °/s at ±2000) and says so; outputs are whole counts; lag
after a sudden turn = register 26's delay for 98, 42, 20, 10, 5 Hz within 10 %; free fall and a push read no turning.
Browser (Chrome, `docs/bench/ui-components.mjs`): on the example's wheel at 110 rpm the MPU-6050 reads +660 °/s about Z; screenshot `docs/screenshots/verification/49-gyro-chips.jpg`.

Data sheets read: PS-MPU-6000A-00 rev 3.1 §6.1, RM-MPU-6000A-00 rev 4.0 register 26, DS-000347 rev 1.2 Table 1 (URLs in `specs.ts`).
Not modelled, and said in the app: start-up offset and scale error (they start calibrated), MPU-6050's 0.1 °/s per g,
temperature drift, the output data rate (it updates every engine step). The accelerometer half of both chips is not built.

**Found on the way (flywheel gyroscope, not shipped):** a 240 g brass wheel at 2200 rpm in two gimbals precesses at the
textbook rate (m·g·r / I·ω, 1.33–1.37 vs 1.38 rad/s, the gap being its pivot bearings' friction), but with no friction at all
its spin axis still sinks ≈ 2–3 °/s, and less with smaller steps (1/1920 s: 12.8° after 4 s; 1/15360 s: 6.1°). That is the
engine, not physics. Fix this before building a flywheel gyroscope or anything that must hold its tilt for minutes.

## Facts found (check again before using; links go in `specs.ts`)
- **Spark plugs:** NGK CR7HSA: 10 mm thread, 12.7 mm reach, 16 mm hex, 0.7 mm gap (sources disagree on pitch, 1.0 or
  1.25: check NGK). NGK BPR6ES: M14 × 1.25, 19 mm reach, 20.8 mm hex, 0.9 mm gap. Weights not found.
- **Pump R385** (12 V diaphragm): 1.5–2 L/min free flow, 3 m head at no flow, 2 m suction, 0.5–0.7 A (0.23 A idle),
  90 × 40 × 35 mm, 110 g, hose 6 mm inside / 8.5 mm outside. Seller data, they conflict.
- **Dyneema SK75 line:** 2 mm ≈ 120 kg breaking load, 3 g/m; 3 mm ≈ 370 kg, 6 g/m; stretches 3.5 % at break. The 2 and
  3 mm numbers don't scale with area: different products, find one maker's table.
- Not looked up yet: cotton/polyester sewing thread, paracord 550, steel wire rope, nylon fishing line; a brushless motor
  with a published thrust table and its propeller; stock gears.

## Pitfalls already paid for
- A connection only holds where parts touch (≤ 0.5 mm). Check every example and test with `brokenJoints(p)`.
- A shaft 0.5 mm loose in a plain hole circles round inside it above ≈ 750 rpm once gyro forces are on (real).
- Servo in the example "stuck" at −7°: the arm really hit its block. Look for real contact before blaming the drive.
- Engine lengths are scaled (`K` in `runtime.ts`): torque × K², force × K. Impulses read back belong to the previous
  substep (`lastDt`).
- React hooks before any early return; `scripts/check-hooks.sh` runs on deploy.

## Plan (in this order; mark done here)
1. ~~Bearings, servos, gearmotors, gyro effect, list, controls~~ **done**
2. ~~**Gyro.**~~ **done** as gyro chips (owner #112). A flywheel gyroscope can come later; see the engine drift above.
2b. **Section lines in any direction** (owner #113): seen face-on, a line across a round part's face cuts it into two
   half-circles; from the side, the other way. The line's direction follows the side you look from, for every shape.
3. **Gears.** Real involute teeth as geometry: module, teeth, width, pressure angle 20°, bore, backlash. New shape kind
   (mass exact from the outline; colliders one convex piece per tooth half + the disc). Entries: standard module
   0.5 / 1 / 2 spur gears, rack, then internal ring; a real maker's stock numbers and materials.
   - First **measure** plain tooth contact: 12:36 teeth at 100, 1000, 5000 rpm, loaded. Pass = ratio exact over 100
     turns, torque × 3 within 5 %, no teeth jumping, at ≥ 0.5 × real time.
   - If contact is too coarse at speed: drive the ratio by a gear constraint **only while the teeth's real geometry
     meshes** (parallel axes, centre distance within the tooth depth, same module), checked each step, limited by what the
     teeth can carry (Lewis formula). Pulled apart = it stops driving. Say so in the inspector.
   - A helper that puts a gear at the right distance from another ("Mesh with…").
4. ~~**Thread, rope, line.**~~ **done** for Dyneema, paracord 550, 1 mm wire rope (session 10, `sim/lines.ts`, HANDOFF §0); cotton/polyester thread and nylon line not sourced yet; winding many turns on a drum and knots not yet. A `Line` from point to point on parts, with a material: diameter, g/m, stretch stiffness,
   breaking load. Plays as a chain of short segments: pulls, never pushes; sags; wraps over pulleys and drums by contact;
   snaps at its breaking load. Materials: cotton thread, polyester thread, nylon line, paracord 550, Dyneema, steel wire.
   - Known answers: hanging chain shape; stretch = F·L/(E·A); capstan T₂ = T₁·e^(μθ); pendulum period; breaks at the load.
   - Risk: stiff light line + heavy load shakes. Try the engine's soft-body/distance constraints first, then own
     position solver (XPBD) coupled to the bodies; measure with 20 kg on 1 m Dyneema.
   - Drawing one: click a point on part A, then on B; slack as a length; "over this pulley" by adding points.
5. **Rotors and propellers.** A brushless motor (Kv, resistance, no-load current → same torque line) with a maker's
   thrust table, and a propeller with real diameter, pitch and blade section as geometry. Thrust comes from the existing
   air model, never from the table; the table is the **test** (aim ± 15 %; report honestly). Then a helicopter-style rotor.
   Watch panel count and the step size above 10 000 rpm.
6. **Pumps and fuel lines.** Pump curve (pressure falls with flow) + pipes that really connect (inside bores that line
   up): pressure loss by Hagen–Poiseuille / Darcy, height, and the weight of the liquid inside. Start with steady flow in a
   network of hoses and tanks; tanks fill and empty; no splashing. Known answers: R385 at its sheet's points, a siphon.
   A hose is a `Line` with a hole (step 4) or ordinary hollow cylinders, as the owner said.
7. **Spark plugs.** NGK CR7HSA, BPR6ES: real body, thread, hex, gap. Shows the voltage its gap needs (Paschen, rises with
   pressure). Lighting fuel waits for heat and burning gas (full-plan step 5).

## Files for a new component, in order
`specs.ts` (data + sources) → `catalog.ts` (parts) → test with a known answer → example in `src/app/examples.ts` →
`docs/bench/ui-components.mjs` → screenshot → docs.

## Build, test, deploy
`npm test`; `npm run dev` + `docs/bench/README.md` for the browser checks; `scripts/ship.sh "message"` commits, pushes
`main`, deploys and refreshes the owner's local copy; then `node smoke.mjs http://localhost:4180`.

## Open questions (none blocks; assume the first reading)
- "Threads": read as sewing thread/string ("threads and rope/line … different material"), not screw threads.
- ~~"Gyros"~~: answered by the owner (#112): the electronic rate sensor in a drone or a plane. Done as step 2.
- "Rotors": propellers and helicopter-style rotors, not brake or motor rotors.
