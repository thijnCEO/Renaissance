# The simulation principle

> Written from the owner's own explanation (2026-12-01). This is the rule every simulation feature must follow.

## Build a world, not features

Renaissance must not be "good at hinges", "good at gliders" or "good at cars". It must simulate the **real world** well enough that a hinge, a glider, a car, a knife or anything else *emerges* from what the user builds.

The system only knows general things:

- **Bodies** — rigid clusters of parts (parts connected by rigid joints move as one).
- **Connections** — rigid (glued, bolted, press-fit), **hinge** (rotation about an axis, with limits, friction, spring, optional servo/motor), **slider**, later ball joints, springs, ropes.
- **Materials** — density, stiffness, strength vs temperature, friction, bounciness, heat capacity, conductivity, emissivity, phase temperatures.
- **Surfaces** — every face of every part meets air (or another part).
- **The world** — gravity (any planet or none), air (any atmosphere or vacuum), wind (speed, direction, gusts, altitude profile), sun, ambient temperature.
- **Time** — a single simulation clock: play, pause, step, slow motion.

From those, behaviour must follow without special cases:

| The owner's example | Why it works in a general system |
|---|---|
| A hinge whose top leaf starts 10° off vertical: gravity on → it swings down → it **collides** with the other leaf and stops | revolute joint + gravity + contact |
| A glider with ailerons: deflect an aileron → it rolls | every surface feels the relative wind; a hinged surface at a different angle feels a different force |
| A wind tunnel: see the air flowing over the surfaces, the drag | the same air model, shown as a lens (streamlines, particles, surface pressure) |
| A car at 100 km/h in wind | same bodies, same air, wheels = hinges with friction against the ground |
| Hot spots: battery inside a hollow tube, heat arriving two ways; friction heating; "will it burn?" | heat sources + heat flow through contacts, walls, enclosed air, convection, radiation; material phase limits |

## Lenses, not modes

Visualisations are **lenses** over one simulated state, switchable at any time, also while playing:

- Normal (materials) · Drafting
- Structure (safety factor, loads at connections)
- Wind (streamlines / smoke particles, surface pressure)
- Heat (temperature map; hot spots; time to limit)
- Motion (velocity / acceleration trails)

**Hover anything** (the "loupe"): a small Renaissance-style readout at the cursor — what this point is (part, material), its temperature, stress, local airflow/pressure, state (solid / softening / melting / burning), with "Why?" into the kernel.

## Architecture (layers on one loop)

```
           ┌──────────── World settings (gravity, air, wind, sun, ambient) ────────────┐
 Project → │ Bodies (rigid clusters from connections) · Joints · Colliders · Materials │ → State(t)
           └───────────────────────────────────────────────────────────────────────────┘
 Each fixed step (e.g. 1/240 s):
   1. Forces:  gravity · surface aerodynamics (per face, relative wind) · joint motors · user pushes
   2. Dynamics: rigid bodies + joints + contacts (Rapier, WASM, in the webview)
   3. Heat:     sources (battery I²R, motor loss, friction, aero heating, sun) → conduction / convection / radiation (implicit RC network)
   4. Materials: temperature → stiffness/strength/state; loads → stress → joints may break
   5. Snapshot → lenses + loupe read it (render interpolates)
```

- The **kernel** (laws with provenance) stays the source of truth for static/derived values; the simulation loop is its time-stepping side and must reuse the same laws/data (one material database, one atmosphere, one mass-property engine).
- Every simulated quantity carries its method and confidence; anything approximate says so.
- Everything is switchable (controlled environment): each force/system can be turned off to see its contribution.

## Layered build plan (walk before run)

1. **Play mode core** — rigid bodies from connections (exact mass/inertia from the physics core), colliders from part geometry (hollow parts as wall segments), gravity, ground, contacts with material friction & bounciness; hinges (axis, limits, friction/spring, servo target) and sliders; play / pause / step / reset / slow-mo; push or drag bodies while playing. *Acceptance: the 10° hinge test.*
2. **Air** — wind field (speed, direction, gusts, altitude profile); per-face surface aerodynamics (normal pressure + skin friction from relative wind; wing-shaped parts add lifting-line lift); forces applied every step → gliders glide, control surfaces work, things tumble in wind. **Wind-tunnel lens**: hold the body, blow air, show streamlines/particles + surface pressure + force/moment balance. *Acceptance: aileron deflection rolls a glider; a flat plate in wind shows drag ∝ v².*
3. **Heat** — thermal nodes per part (+ inner/outer wall nodes for hollow parts, enclosed-air nodes), auto-built from geometry, contacts and joints; sources and sinks; transient solve each step; **heat lens** + loupe; coupling to material state and strength. *Acceptance: battery inside a hollow tube warms the wall from inside while airflow cools it outside; times to limits shown.*
4. **Coupling & failure** — aero and inertial loads into the structure check every step; joints and parts break when overloaded; heat softening reduces strength live.
5. **Fidelity tiers** — better aero (VLM / GPU flow), better structures (frame FEM), external solvers, all behind the same interfaces.
