# Reusable open-source libraries for Renaissance (physics, collision, CAD, export, GPU) — as of 1 Dec 2026

Research method note: these notes come from 17 searches and fetches on 2026-12-01. Facts with a link were seen in this session. Items marked **[prior knowledge, not re-verified]** come from the researcher's background knowledge, not from a page fetched here. The report writer should treat them as likely but unconfirmed. Several package pages (npmjs.com) returned 403, so some "latest version" figures come from mirrors such as Socket, jsDelivr or pkgstats, and may be stale.

## Rigid-body physics: Rapier vs Jolt vs PhysX vs Bullet/ammo.js vs MuJoCo vs cannon-es

### Takeaway
Rapier is the best fit for Renaissance. Upstream Rust work is very active in 2026: 8 releases between July and October 2026, with multibody joints, motors and limits, opt-in bitwise determinism, and MJCF/URDF import. It also comes in two forms, an npm WASM package and a Rust crate that can run behind Tauri commands, so the same engine can live on either side. Jolt (JoltPhysics.js) is the strongest alternative for game-style constraints and is actively maintained. MuJoCo now has official DeepMind WASM bindings and is the most "engineering-accurate" option for articulated mechanisms, but its JS bindings are labelled WIP. PhysX WASM is maintained by a single community author. ammo.js and cannon-es look stale.

### Cited Findings
**Rapier (dimforge; Rust crate `rapier3d`, npm `@dimforge/rapier3d` / `@dimforge/rapier3d-compat`)**
- Upstream release cadence in 2026: v0.34.0 (04 Jul 2026), v0.35.0-beta.0 (02 Aug), v0.35.0 and v0.35.1 (08 Aug), v0.35.2 (15 Aug), v0.35.3 (28 Aug), v0.36.0 (24 Sep), v0.36.1 (4 Oct 2026) — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Joint changes in v0.35.0: angular limits are no longer restricted to (-π, π), limit corrections are capped by `max_corrective_velocity`, prismatic joints with a non-x axis get a consistent frame, and `joints_between` returns every joint between two bodies. v0.35.0-beta.0 added a `warmstart_joints` solver knob — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Multibody (reduced-coordinate articulations), useful for mechanisms: v0.34.0 added per-DoF armature, per-DoF springs and holonomic DoF coupling (gear-like coupling between joints). v0.35.2 made multibody motors and limits honor compliance and guarded against Coriolis-term instability. v0.36.0 added DoF-coupling management APIs. v0.36.1 added Python access to reduced-coordinate state and motors — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Robotics and engineering model import: v0.34.0 added MJCF tendon, equality-constraint and actuator support. v0.35.3 made MJCF frictionloss a real constraint. `rapier3d-urdf` exists (fixed RPY composition in v0.36.1) — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Determinism: the `enhanced-determinism` feature can now be combined with `parallel` and stays bitwise identical across thread-pool sizes. It is still incompatible with `simd8`. Cross-platform reproducibility needs matching numeric features (`block-solver`, f32 vs f64). v0.35.0 added canonical signed zeros in contact impulses to reduce cross-platform divergence — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Other 2026 additions: v0.36.0 added soft bodies (ropes, cloth, volumes), an experimental FEM solver, tearing and cutting, and `PhysicsWorld::detect_collisions`. v0.35.0-beta.0 added a thread-pool API, NaN/infinity quarantine and a `block-solver` feature — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Bindings: v0.36.0 moved the C, Python and JS/TS bindings into a `bindings/` directory and added C bindings for 2D/3D and f32/f64. v0.35.0-beta.0 added an `unsync-callbacks` feature so JS closures can run on the stepping thread — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- JS package version: the newest snapshot found lists `@dimforge/rapier3d-compat` at 0.19.1 (115 versions). Snyk shows 0.17.3 and an npm mirror shows 0.14.0, so the version is unconfirmed. Run `npm view` to check. The `-compat` package inlines the WASM as base64 — [Socket.dev](https://socket.dev/npm/package/@dimforge/rapier3d-compat/overview/0.19.1); [Snyk](https://security.snyk.io/package/npm/%40dimforge%2Frapier3d-compat/0.15.0)
- There is also a `@dimforge/rapier3d-simd-compat` npm package — [npm](https://npmjs.com/package/@dimforge/rapier3d-simd-compat)
- An unofficial fork (OrigoZero/rapier) had Oct–Nov 2026 PRs on multibody spherical-joint swing/twist limits, deterministic angle math and linear limits. None are confirmed as merged upstream — [PR #18](https://github.com/OrigoZero/rapier/pull/18), [PR #21](https://github.com/OrigoZero/rapier/pull/21), [PR #77](https://github.com/OrigoZero/rapier/pull/77)
- **[prior knowledge, not re-verified]** Rapier's impulse joints include fixed, spherical, revolute, prismatic, rope, spring and a generic 6-DoF joint, with motors (position/velocity targets) and limits on revolute and prismatic joints. Rapier is Apache-2.0. The JS WASM is roughly 1.5–2 MB uncompressed. See [rapier.rs docs](https://rapier.rs/docs/user_guides/javascript/joints).

**Jolt Physics (`jolt-physics` npm, jrouwe/JoltPhysics.js)**
- Recent releases (years not shown on the page): 1.1.2 (21 Nov), with bug fixes including `JobSystemThreadPool` and `HeightFieldShape` issues. 1.1.1 (23 Oct) updated to the latest Jolt, exposed `EstimateCollisionResponse` and **removed `PhysicsSettings.mDeterministicSimulation`**. 1.1.0 (11 Jul) updated to Jolt 5.6.0 (the hair system is not exposed because its GPU compute is not JS-compatible). 1.0.1 (03 Jul). 1.0.0 (28 Dec), Jolt v5.5.0 — [JoltPhysics.js releases](https://github.com/jrouwe/JoltPhysics.js/releases)
- 1.1.2 also added `HingeConstraint::SetTargetOrientationBS` to set the target angle in body space — [JoltPhysics.js releases (via search summary)](https://github.com/jrouwe/JoltPhysics.js/releases)
- Inference on dates: 1.0.0 (28 Dec) precedes 1.0.1 (03 Jul), so 1.0.0 is most likely 28 Dec 2025 and 1.1.x are July–November 2026. Treat this as likely but not confirmed.
- A motor demo shows powered hinge constraints (a windmill) and a powered slider constraint — [JoltPhysics.js motor demo](https://jrouwe.github.io/JoltPhysics.js/motor.html)
- C++ Jolt v5.3.0 fixed a HingeConstraint limits bug at ±π and added hinge drive via `Ragdoll::DriveToPoseUsingMotors` — [Jolt release notes](https://jrouwe.github.io/JoltPhysics/md__docs_2_release_notes.html)
- A fork (CrispStrobe/JoltPhysics.js, "1.1.0-bw.8", 28 Oct 2026) adds an optional native hinge rotor and itself says the release "doesn't establish physical accuracy" — [CrispStrobe fork release](https://github.com/CrispStrobe/JoltPhysics.js/releases/tag/bw.8-qualified-20261028)
- **[prior knowledge, not re-verified]** Jolt is MIT-licensed. Its constraints include Fixed, Point, Distance, Hinge, Slider, Cone, SwingTwist, SixDOF, Path, Gear, RackAndPinion and Pulley, plus a vehicle system. Motors and limits are on hinge, slider and 6DOF. The C++ engine is deterministic when built consistently. JoltPhysics.js ships WASM and multithreaded WASM builds (threads need SharedArrayBuffer and cross-origin isolation).

**MuJoCo (official `@mujoco/mujoco`)**
- `@mujoco/mujoco` is DeepMind's official package. It ships the WASM module, JS bindings and TypeScript declarations, and is ESM-only. Its README (v3.9.0) says "These bindings are still a WIP" — [MuJoCo JS README @3.9.0](https://cdn.jsdelivr.net/npm/@mujoco/mujoco@3.9.0/README.md); [mujoco/wasm README](https://raw.githubusercontent.com/google-deepmind/mujoco/main/wasm/README.md)
- An older unscoped `mujoco` npm package (3.1.16) and community wrappers (`mujoco-js`, `@vuer-ai/mujoco-ts`, zalo/mujoco_wasm, a React Three Fiber wrapper) also exist — [jsDelivr mujoco](https://www.jsdelivr.com/package/npm/mujoco); [zalo/mujoco_wasm](https://github.com/zalo/mujoco_wasm); [three.js forum mujoco-react](https://discourse.threejs.org/t/mujoco-react-a-react-three-fiber-wrapper-around-mujoco-js-wasm-bindings/89991)
- **[prior knowledge, not re-verified]** MuJoCo is Apache-2.0. It uses generalized coordinates with hinge, slide, ball and free joints, actuators, tendons and equality constraints. It is aimed at robotics and biomechanics accuracy rather than games. Models are authored in MJCF XML, which does not map naturally onto an interactive CAD-assembly editor.

**PhysX WASM (`physx-js-webidl`, fabmax)**
- npm lists v2.7.3, "bindings for Nvidia PhysX 5.6.1". The README says 5.6.0. The repo is MIT and needs an Emscripten SDK to rebuild — [GitHub fabmax/physx-js-webidl](https://www.github.com/fabmax/physx-js-webidl); [pkgstats](https://www.pkgstats.com/pkg:physx-js-webidl)
- Forks such as `trident-physx-js-webidl` (0.4.13) are stale — [npm](https://www.npmjs.com/package/trident-physx-js-webidl)
- **[prior knowledge, not re-verified]** The binding is maintained by one person (fabmax, for the kool engine). It exposes PhysX articulations (reduced-coordinate) and D6 joints. The WASM is several MB.

**Bullet/ammo.js and cannon-es**
- No 2025–2026 maintenance evidence turned up for either in this session's searches.
- **[prior knowledge, not re-verified]** ammo.js (zlib) has not had meaningful upstream releases in years. cannon-es (MIT) last released 0.20.0 in 2022 and is effectively unmaintained. It is pure JS, with no WASM, and has limited joint accuracy. Neither is recommended for new engineering-oriented work.

### Inferences
- For mechanisms (hinged linkages, gears, servos) Rapier's **multibody** joints are preferable to impulse joints, because reduced coordinates do not drift apart at joints. The 2026 changelog shows dimforge investing exactly here (armature, DoF coupling, compliance-aware motors, MJCF import), which suggests a robotics/engineering push.
- Determinism: Rapier offers documented, opt-in bitwise determinism in the Rust crate. Whether the npm WASM build enables `enhanced-determinism` by default was not verified, but WASM float semantics are themselves deterministic. JoltPhysics.js removing `mDeterministicSimulation` in 1.1.1 should be checked before relying on Jolt for replays.
- Integration paths: (a) `@dimforge/rapier3d-compat` in the webview. It has no extra language and is simple, but its float-heavy work is single-threaded unless run in a Web Worker. (b) The `rapier3d` crate in the Tauri Rust side. It gives native SIMD/parallel speed and f64 support, but state must be serialized over IPC every frame, which is awkward for 60 Hz rendering. Recommendation: start with (a) in a Web Worker and keep (b) as an option for heavy offline sims, since it is the same engine and API.
- MuJoCo is worth deferring as an optional "accuracy mode" or validator for flight and mechanism dynamics, once its JS bindings leave WIP.

### Gaps
- Exact current npm version and publish date of `@dimforge/rapier3d-compat` / `@dimforge/rapier3d`, and whether the JS bindings track Rust v0.36 (the npm version scheme is separate, 0.x).
- Exact years on JoltPhysics.js releases, `jolt-physics` npm bundle size, and its current determinism story after 1.1.1.
- WASM bundle sizes for Rapier, Jolt, PhysX and MuJoCo were not measured or sourced in this session.
- No benchmark comparing accuracy (energy drift, joint error) of Rapier vs Jolt vs MuJoCo for engineering mechanisms was found.
- cannon-es and ammo.js maintenance status is not confirmed by a fetched source.

## Collision / interference detection and overlap volume

### Takeaway
Use three-mesh-bvh (MIT) in the webview for fast yes/no interference and distance queries between part meshes. Use Manifold's boolean intersection plus volume for exact overlap volume. Rapier/parry contact queries cover dynamic collision during simulation.

### Cited Findings
- three-mesh-bvh is MIT-licensed, has about 3.6k stars, and each BVH type implements a core "shapecast & raycastObject3D" API with a "Shape intersection" example. It has WebGPU compute examples (path tracing, SDF generation) and a separate WEBGPU_API.md. three-bvh-csg is linked as a related project — [three-mesh-bvh GitHub](https://github.com/gkjohnson/three-mesh-bvh)
- Manifold v3.4.0 added MinkowskiSum/MinkowskiDifference (described as possibly slow and memory-heavy). v3.5.0 (23 May 2025) added cross-platform determinism and a boolean progress/cancellation API — [Manifold releases](https://github.com/elalish/manifold/releases)
- Rapier v0.36.0 exposes `PhysicsWorld::detect_collisions` — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- **[prior knowledge, not re-verified]** three-mesh-bvh's `MeshBVH` has `intersectsGeometry(geometry, geometryToBvhMatrix)` (boolean triangle–triangle overlap), `closestPointToGeometry`, `shapecast` and `bvhcast`. parry3d (the Rust collision library under Rapier, Apache-2.0) provides `intersection_test`, `distance`, `contact` and TriMesh queries. Manifold computes volume directly via `manifold.volume()` in 3.x (older versions used `getProperties().volume`).

### Inferences
- A practical interference-check pipeline:
  1. A broadphase AABB check.
  2. three-mesh-bvh `intersectsGeometry` for a boolean yes/no. This is fast and suits continuous checks while dragging parts.
  3. If they intersect, `Manifold.intersection(a, b).volume()` for overlap volume, plus a mesh for highlighting the clash region in red.

  Manifold requires watertight (manifold) input, which CAD-generated parts usually are. Imported STL may need repair.
- Touching faces (zero-volume contact) will report as "intersecting" in three-mesh-bvh, so use a volume threshold to distinguish clearance from interference. Manifold's exact booleans give a clean volume of zero for flush contact.

### Gaps
- No benchmark of three-mesh-bvh `intersectsGeometry` vs Manifold intersection time on typical part sizes was found.
- No fetched source confirms the exact Manifold JS method name for volume in the current version.

## Solid modelling / CAD kernels and STEP interop

### Takeaway
No pure-TS or pure-Rust B-rep kernel is production-ready in late 2026. Fornjot is archived, and truck's status is unclear. The realistic choice is two kernels:
- **Manifold** (`manifold-3d`, mesh-based, fast, robust booleans; small) for v1 booleans and printable meshes.
- **OpenCascade via WASM** (opencascade.js or `replicad` with `replicad-opencascadejs`) when true B-rep features are needed: fillets, shells, sweeps/lofts, STEP export. It costs tens of MB of WASM and brings an LGPL license.

`occt-import-js` is a lightweight way to read STEP into meshes.

### Cited Findings
**Manifold (`manifold-3d`)**
- Latest release on GitHub is v3.5.5 (13 Nov 2025), which added Python input validation. v3.5.4 (25 Sep 2025) fixed the WASM bindings failing under a CSP without 'unsafe-eval', which is relevant to Tauri's CSP. v3.5.0 (23 May 2025) added cross-platform determinism and boolean cancellation, exposed WarpBatch in WASM, and ManifoldCAD got 3MF export ordering. v3.4.1 added a 3MF importer to ManifoldCAD. v3.4.0 added Minkowski and glTF import — [Manifold releases](https://github.com/elalish/manifold/releases)
- npm lists 3.5.5 as latest. Exact publish dates could not be confirmed — [npm manifold-3d](https://www.npmjs.com/package/manifold-3d)
- The README advertises "a novel and powerful suite of refining functions for smooth mesh interpolation" (`smooth`/`refine`) — [npm manifold-3d (via search)](https://www.npmjs.com/package/manifold-3d)
- Inference: no Manifold release after Nov 2025 was found. That suggests either a stable, mature library or a slower cadence, so verify before committing.
- **[prior knowledge, not re-verified]** Manifold is Apache-2.0, used by OpenSCAD (Manifold backend), Blender and three.js examples. Its WASM is around 1 MB. It supports extrude, revolve, hull, level-set (SDF), split by plane, and per-vertex properties. It has no fillets or sweeps-with-twist of B-rep quality, and works on meshes only.

**OpenCascade.js / replicad**
- Official opencascade.js docs: `opencascade.full.wasm` is about 48.9 MB uncompressed, about 9.1 MB compressed for the full build. A custom build example is 7.1 MB (2.4 MB compressed) — [ocjs.org file size note](https://ocjs.org/docs/getting-started/file-size)
- replicad's OCCT build: a PR moving to OCCT 8.0.1 at -O3 reports about 2x faster booleans, fillets and meshing, but WASM grew from 11.4 MB to 24.7 MB. The same PR says the OCCT 8 toolchain (taucad/opencascade.js v3) rewrote the binding API — [w1ne/replicad-opencascadejs PR #3](https://github.com/w1ne/replicad-opencascadejs/pull/3)
- Tau CAD uses `replicad-opencascadejs 0.23.0-beta.2`. The replicad JS layer is about 26 kB, excluding WASM — [taucad/tau PR #2598](https://github.com/taucad/tau/pull/2598)
- Fork builds of opencascade.js 2.0.0 with OCCT 8.0.1 / emsdk 6.0.10 exist. Known issue: running out of WASM memory (4 GB cap) traps instead of throwing — [msegec/opencascade.js release](https://github.com/msegec/opencascade.js/releases/tag/v2.0.0-msegec.occt801.1)
- No official opencascade.js v2 release announcement was found. Activity appears spread across forks (msegec, taucad v3, w1ne) — same sources as above.
- **[prior knowledge, not re-verified]** replicad (MIT, by sgenoud, replicad.xyz) is a TS API over OCCT providing sketches, extrude, revolve, loft, sweep, fillet, chamfer, shell, booleans and STEP/STL export. OCCT itself is LGPL-2.1 with an exception, and opencascade.js is LGPL-2.1. Dynamic loading of the WASM is the usual way to comply.

**STEP import**
- `occt-import-js` 0.0.23 (LGPL-2.1, published around 3 Dec 2024) reads STEP/IGES/BREP to triangulated meshes via `occt.ReadStepFile(buffer, null)`. It ships a JS file plus a separate `.wasm` — [jsDelivr occt-import-js](https://www.jsdelivr.com/package/npm/occt-import-js); [README](https://cdn.jsdelivr.net/npm/occt-import-js@0.0.23/README.md)
- Other OCCT WASM packages exist (`occt-wasm` by andymai, `bitbybit-occt-worker`) — [occt-wasm GitHub](https://github.com/andymai/occt-wasm); [bitbybit-occt-worker](https://cdn.jsdelivr.net/npm/bitbybit-occt-worker@0.11.8/package.json)

**Rust B-rep kernels**
- Fornjot was archived by its owner on 19 Jun 2026 ("No longer in development") — [Fornjot GitHub](https://github.com/hannobraun/fornjot)
- A third-party kernel (arris) describes Fornjot as validation-first and says it "never reached booleans", and calls truck "the original pure-Rust NURBS B-Rep" — [arris docs.rs](https://docs.rs/crate/arris/0.8.0)
- Newer experimental Rust kernels exist (`brepkit`, from-scratch B-rep targeting WASM, in active development) — [brepkit GitHub](https://github.com/andymai/brepkit)
- **[prior knowledge, not re-verified]** truck (ricosjp, Apache-2.0) has NURBS B-rep, booleans (`truck-shapeops`, historically fragile), meshing, and STEP output in progress. It is not a full replacement for OCCT fillets or shells.

**CadQuery / build123d**: Python on OCCT. They cannot be used directly in a webview. Embedding Python in Tauri (sidecar) is possible but goes against the "few languages" goal. Not researched further.

### Inferences
- Simplest coherent v1: Manifold for all solid operations (booleans, extrude/revolve, hull, smooth), with STL/3MF output directly from its mesh. This keeps the app TS-only for geometry and the bundle small.
- Add replicad/OCCT later, lazy-loaded in a Web Worker, only when users need real fillets, shells, lofts or STEP export. Expect a 10–25 MB WASM download (bundled locally in the Tauri app, so download time matters less than memory and startup). Watch the LGPL obligations; these are generally manageable for a dynamically loaded WASM.
- For STEP import only, `occt-import-js` is a much smaller and simpler path than full opencascade.js.

### Gaps
- Exact current replicad npm version and release date.
- Whether truck is still actively maintained in 2026 (no source found).
- Size of `occt-import-js` WASM was not confirmed (prior knowledge suggests about 7–8 MB).

## Mesh export: STL, 3MF, OBJ, glTF

### Takeaway
three.js covers STL, OBJ, glTF/GLB and PLY exports out of the box. 3MF export needs a third-party library: `three-3mf-exporter` or `threejs-exporter-pc` for colour/paint data, or `bambu-3mf` for Bambu-specific project files. Manifold/ManifoldCAD also has 3MF import/export logic.

### Cited Findings
- `three-3mf-exporter`: supports multiple materials and colors and is "BambuStudio compatible". Version listings conflict (45.0.0 vs 45.2.0) — [npm three-3mf-exporter](https://www.npmjs.com/package/three-3mf-exporter); [jsDelivr](https://www.jsdelivr.com/package/npm/three-3mf-exporter)
- `threejs-exporter-pc` (Polar3D, v1.1.0, MIT) extends three-3mf-exporter with per-triangle paint data and is "tested with Bambu Studio/Slicer" — [GitHub Polar3D/threejs-exporter-pc](https://github.com/Polar3D/threejs-exporter-pc)
- `bambu-3mf` (v0.1.0, MIT) generates BambuStudio-compatible 3MF packages with process/filament/printer parameters, multi-colour, modifiers, per-triangle painting, variable layer height and multi-plate. three is an optional peer dependency — [GitHub Vivapercuore/bambu-3mf](https://github.com/Vivapercuore/bambu-3mf)
- A three.js forum thread reports a 3MF exporter working in BambuStudio. An earlier post noted material arrays were unsupported — [three.js forum](https://discourse.threejs.org/t/export-to-3mf-format/72189/15)
- ManifoldCAD gained a 3MF importer (v3.4.1) and 3MF export topological sort (v3.5.0) — [Manifold releases](https://github.com/elalish/manifold/releases)
- **[prior knowledge, not re-verified]** three.js ships `STLExporter`, `OBJExporter`, `GLTFExporter`, `PLYExporter` and `USDZExporter` in `three/examples/jsm/exporters`, and a `3MFLoader` but no 3MF exporter. A minimal 3MF is a ZIP (OPC) with `3D/3dmodel.model` XML, `[Content_Types].xml` and `_rels/.rels`. It can be written in about 100 lines of TS using fflate/JSZip, which is a reasonable alternative to a dependency.

### Inferences
- For v1, write plain core-spec 3MF (geometry, units in mm, optional base colours) with a small in-house writer or `three-3mf-exporter`. Both Bambu Studio and PrusaSlicer accept core 3MF. Defer Bambu-specific project metadata (`bambu-3mf`) because those packages are very young (0.1.0) and slicer-version-coupled.
- Use binary STL as the universal fallback and GLB for sharing or preview.

### Gaps
- PrusaSlicer compatibility of these 3MF exporters was not verified.
- Maintenance and activity levels of the three 3MF packages were not established.

## GPU compute in Tauri's WKWebView on macOS

### Takeaway
WebGPU shipped on by default in Safari 26 (macOS Tahoe 26). Because WKWebView uses the system WebKit, a Tauri 2 app on macOS 26+ should get `navigator.gpu` without flags. At least one shipped WKWebView app requires macOS 26 for exactly this reason. No official Tauri statement or test confirming it end to end was found. On macOS 15 and earlier, assume no WebGPU and fall back to WebGL2, CPU in a Worker, or Rust-side compute (wgpu/Metal) via Tauri commands.

### Cited Findings
- WebKit's Safari 26.0 release notes list WebGPU as shipping — [WebKit Features in Safari 26.0](https://webkit.org/blog/17333/webkit-features-in-safari-26-0/); [WWDC25 WebKit news](https://webkit.org/blog/16993/news-from-wwdc25-web-technology-coming-this-fall-in-safari-26-beta/)
- Secondary sources say WebGPU is on by default in Safari 26 on macOS Tahoe 26 and later, and not on Sonoma and earlier — [Cinevva news](https://app.cinevva.com/news/2025-09-15-safari-webgpu); [webgpu.com](https://webgpu.com/news/webgpu-hits-critical-mass-all-major-browsers/)
- Tauri issue #6381: WKWebView feature flags cannot be toggled by the app, so WebGPU appears when Apple enables it in the system WebKit. The maintainer suggested a possible one-line change in Wry if it were opt-in — [tauri-apps/tauri#6381](https://github.com/tauri-apps/tauri/issues/6381)
- The musetric project raised its macOS minimum to 26, described as "the first with WebGPU in WKWebView" — [musetric PR #1118](https://github.com/musetric/musetric/pull/1118)
- Jolt's GPU-based hair system is not exposed in JoltPhysics.js because its compute "is not yet JS compatible" — [JoltPhysics.js releases](https://github.com/jrouwe/JoltPhysics.js/releases)
- three-mesh-bvh ships WebGPU compute examples (SDF generation, path tracing) — [three-mesh-bvh GitHub](https://github.com/gkjohnson/three-mesh-bvh)

### Inferences
- Renaissance should feature-detect `navigator.gpu`. If the app targets macOS 26+ only, WebGPU can be relied on (three.js `WebGPURenderer`, TSL compute). Otherwise keep WebGL2 as the renderer and treat GPU compute as an optional accelerator.
- None of the recommended physics or CAD libraries need GPU compute, so WebGPU is not on the critical path for v1.
- An alternative path that avoids WebKit entirely is `wgpu` in the Rust side, but it adds Rust complexity and IPC copies. Defer it.

### Gaps
- No fetched source verified `navigator.gpu` inside a Tauri 2 (wry) window on macOS 26. A 5-line smoke test in the app would settle it.
- WebGPU limits (max buffer size, timestamp queries, f16) in WKWebView vs Safari were not researched.
- Whether SharedArrayBuffer / cross-origin isolation (needed for multithreaded WASM such as Jolt MT and Rapier parallel) works in Tauri's custom protocol was not researched.

## Recommendation: a minimal, coherent v1 stack and what to defer

### Takeaway
- **v1:** three.js plus three-mesh-bvh (interference queries), `@dimforge/rapier3d-compat` in a Web Worker (rigid bodies, joints and multibody mechanisms), `manifold-3d` (booleans, overlap volume, printable meshes), three.js STL/GLB exporters, a small 3MF writer (or `three-3mf-exporter`), and `occt-import-js` for STEP import.
- **Defer:** full OCCT/replicad (fillets, shells, lofts, STEP export), MuJoCo (accuracy validation), native Rust physics via Tauri commands, and WebGPU compute.

Everything in v1 is TS/WASM and runs in the webview, so Rust stays a thin shell.

### Cited Findings
- Rapier's 2026 work on multibody, motors and limits, and determinism makes it suitable for mechanisms — [Rapier CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/HEAD/CHANGELOG.md)
- Manifold's WASM works under a strict CSP since v3.5.4, which matters for Tauri's default CSP — [Manifold releases](https://github.com/elalish/manifold/releases)
- OCCT WASM is 7–49 MB depending on the build (9.1 MB compressed for full; 24.7 MB for replicad's OCCT 8 -O3 build), so lazy-loading is advisable — [ocjs.org](https://ocjs.org/docs/getting-started/file-size); [w1ne PR #3](https://github.com/w1ne/replicad-opencascadejs/pull/3)
- The pure-Rust kernel landscape is thin (Fornjot archived Jun 2026) — [Fornjot GitHub](https://github.com/hannobraun/fornjot)

### Inferences
- Summary comparison:

| Need | v1 pick | Lang/path | License | Maturity | Alt / later |
|---|---|---|---|---|---|
| Rigid bodies + joints | Rapier (`@dimforge/rapier3d-compat`) | WASM npm in a Worker; same crate available in Rust | Apache-2.0* | Very active (8 releases Jul–Oct 2026) | Jolt (MIT*), MuJoCo (`@mujoco/mujoco`, WIP), physx-js-webidl (MIT) |
| Interference yes/no, distance | three-mesh-bvh | TS | MIT | Mature, about 3.6k stars | parry3d via Rapier |
| Overlap volume, booleans | manifold-3d | WASM npm | Apache-2.0* | Mature; last release v3.5.5 Nov 2025 | three-bvh-csg |
| B-rep features, STEP export | defer: replicad + OCCT | WASM, 10–25 MB | MIT + LGPL-2.1* | Active via forks; OCCT 8 transition | opencascade.js custom build |
| STEP import | occt-import-js 0.0.23 | WASM | LGPL-2.1 | Stable but low activity (Dec 2024) | full OCCT |
| STL/OBJ/GLB export | three.js exporters | TS | MIT* | Mature | — |
| 3MF export | small in-house writer or three-3mf-exporter | TS | MIT | Young | bambu-3mf 0.1.0 |
| GPU compute | defer; feature-detect WebGPU (macOS 26+) | WebGPU / WGSL | — | Shipped in Safari 26 | wgpu in Rust |

  (* = license from prior knowledge, not re-verified this session)

- Engineering-accuracy caveat: all game-oriented engines (Rapier, Jolt, PhysX) use iterative solvers with fixed steps tuned for stability over accuracy. For "does this mechanism work / which way does it move" they are fine. For quantitative loads, efficiencies or flight performance, Renaissance should run its own analytic or ODE models in the TS physics core (e.g. aerodynamics) and use the rigid-body engine for kinematics and collisions. Use smaller timesteps and multibody joints, and consider f64 Rust-side Rapier for offline validation.

### Gaps
- No independent head-to-head benchmark (speed, bundle size, accuracy) of Rapier vs Jolt WASM in 2026 was found.
- License strings for Rapier, Jolt, Manifold, replicad and three.js were not re-fetched this session (strong prior knowledge, but should be spot-checked on the GitHub repos).
