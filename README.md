# Renaissance

Aerospace engineering, modelling and simulation for macOS — with AI in every step.

Build a model from parts (or let Claude build it from your sketches), give every part a real material, and see mass, centre of gravity, balance, collisions and flight conditions update instantly.

## Run it

```bash
npm install
npm run tauri dev      # native macOS app (Tauri)
npm run dev            # same app in a browser at http://localhost:1420
npm test               # physics + AI-operation test suite
npm run tauri build    # Renaissance.app + .dmg in src-tauri/target/release/bundle
```

The AI assistant (⌘K) needs an Anthropic API key, entered in the assistant panel and stored only on this Mac.

## What v0.1 does

| Area | Features |
|---|---|
| Modelling | Box (rounded edges), cylinder, tube, cone, sphere, NACA 4-digit wing. Any part can be hollow with a wall thickness. Groups / sub-assemblies with nested placement, drag-to-attach in the outliner, move/rotate gizmo, undo/redo |
| Materials | 44 preset engineering materials (metals, composites, 3D-printing plastics, woods, foams, fluids, batteries) with density, stiffness, strength, thermal data; custom materials; "known mass" override for bought components |
| Physics | Exact volume, mass, centre of mass and full inertia tensor for every shape (incl. hollow), combined through the assembly tree with the parallel-axis theorem. Principal moments. Wing balance (CG as % of chord, stable-range check), wing area and loading |
| Environment | International Standard Atmosphere 0–86 km (temperature, pressure, density, speed of sound, viscosity, gravity), hot/cold days, dynamic pressure, Mach, Reynolds, "what if it climbs 100 m over 1 km" |
| Views | Exploded view, section (cut-away) view, centre-of-mass marker, wireframe, collision / overlap check (hollow cavities count as free space) |
| AI | Claude builds and edits the model from text, sketches and photos. Every AI change is a validated list of operations applied as one undo step |
| Files | Save/open `.renaissance` projects, export STL (Z-up, mm) for slicers |

## How it's built

- **TypeScript everywhere**, plus a thin **Rust** shell (Tauri 2) for the native macOS window and file dialogs.
- `src/core/` — the physics core: pure functions, no UI, fully unit-tested. Every number in the app comes from here.
- `src/viewport/` — three.js / react-three-fiber 3D view, mesh generation, BVH collision checks.
- `src/ui/` — panels (outliner, inspector, mass & balance, flight).
- `src/ai/` — Claude integration (`claude-opus-5-5`, structured output → operations).
- `src-tauri/` — native shell config.

## Roadmap

Based on the research in [reports/Simulation stack for Renaissance.md](reports/Simulation%20stack%20for%20Renaissance.md):

| Phase | Adds |
|---|---|
| 0 · Sim foundation | Simulation loop in a worker, specific heat/emissivity in materials, exact overlap volume (Manifold), 3MF + URDF export |
| 1 · Instant answers | Drag build-up, NeuralFoil airfoil polars, point-mass flight performance; steady-state thermal network (batteries, motors, convection by altitude, radiation, insulation) |
| 2 · Engineering tier | Vortex-lattice wind tunnel with streamlines and stability; transient thermal over a mission; hinges, joints and mechanisms with live collision (Rapier) |
| 3 · Flight & import | 6-DOF flight, parameter sweeps, STEP import, GPU smoke-tunnel visualisation |
| 4 · Optional fidelity | 3D GPU CFD, export to SU2 / OpenFOAM / CalculiX, OpenCascade for fillets & STEP export |

Every result will carry its method, validity range and uncertainty, so beginners can tell an exact mass from a ±20 % convection estimate.
