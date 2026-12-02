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
2. **Gyro.** Physics is ready. A flywheel in two gimbal rings on 608-size or smaller bearings, driven by a listed motor; a
   toy gyroscope with a string-spun wheel fits after step 4. Known answer: precession = m·g·r / (I·ω), within 5 %;
   friction runs it down. (A gyro *sensor* such as MPU-6050 is a different thing: see Open questions.)
3. **Gears.** Real involute teeth as geometry: module, teeth, width, pressure angle 20°, bore, backlash. New shape kind
   (mass exact from the outline; colliders one convex piece per tooth half + the disc). Entries: standard module
   0.5 / 1 / 2 spur gears, rack, then internal ring; a real maker's stock numbers and materials.
   - First **measure** plain tooth contact: 12:36 teeth at 100, 1000, 5000 rpm, loaded. Pass = ratio exact over 100
     turns, torque × 3 within 5 %, no teeth jumping, at ≥ 0.5 × real time.
   - If contact is too coarse at speed: drive the ratio by a gear constraint **only while the teeth's real geometry
     meshes** (parallel axes, centre distance within the tooth depth, same module), checked each step, limited by what the
     teeth can carry (Lewis formula). Pulled apart = it stops driving. Say so in the inspector.
   - A helper that puts a gear at the right distance from another ("Mesh with…").
4. **Thread, rope, line.** A `Line` from point to point on parts, with a material: diameter, g/m, stretch stiffness,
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
- "Gyros": read as spinning gyroscopes (flywheels that keep their direction), not electronic sensors.
- "Rotors": propellers and helicopter-style rotors, not brake or motor rotors.
