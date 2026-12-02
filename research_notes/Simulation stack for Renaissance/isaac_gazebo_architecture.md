# Isaac Sim and Gazebo Sim as Reference Architectures for Renaissance

Research date: 2026-12-01. Version numbers below come from the official docs as fetched on that date. Unverified items are flagged.

## Isaac Sim: architecture, physics, features, platform and licensing

### Takeaway
Isaac Sim (6.x line; latest documented release notes are 6.2.0, docs last updated Oct 14 2026) is a USD-native Omniverse Kit application. It uses PhysX by default, with Newton (MuJoCo-Warp solver) as an optional backend. It runs only on Linux and Windows 11 with an RTX GPU, so it cannot run on macOS or Apple Silicon. The source is Apache 2.0 on GitHub, but it depends on proprietary Kit and other components. Borrow the ideas (USD-style schema composition, the physics/sensor taxonomy and importers), not the software.

### Cited Findings
**Versions and timeline**
- Isaac Sim 5.1.0 was released in October 2025. It added DGX Spark support, Kit 107.3.3 and a built-in Compatibility Checker. The GitHub releases page also lists a later 6.0.0 GA. — [Isaac Sim 5.1 release notes](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/overview/release_notes.html); [GitHub releases](https://github.com/isaac-sim/IsaacSim/releases)
- Isaac Sim 6.0 first shipped as an early developer release (a GTC 2026 build), then reached GA, then 6.0.1. Release notes exist for 6.1.0 and 6.2.0. — [6.0 GA forum post](https://forums.developer.nvidia.com/t/isaac-sim-6-0-general-availability/372621); [6.0 early dev release for GTC26](https://forums.developer.nvidia.com/t/announcement-isaac-sim-6-0-early-developer-release-for-gtc26/363709); [6.1.0 notes](https://docs.isaacsim.omniverse.nvidia.com/6.1.0/overview/release_notes.html); [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/6.2.0/overview/release_notes.html)
- The "latest" release notes page lists 6.2.0 as the newest version. 6.2.0 moves Kit SDK from 110.3.0 to 110.4.0 and omni.physx packages to 110.4.4. It also updates Newton to 1.6.1, MuJoCo/MuJoCo-Warp to 3.12.0 and Warp to 1.17.0. The page gives no release date. — [Latest release notes](https://docs.isaacsim.omniverse.nvidia.com/latest/overview/release_notes.html)
- The GitHub repo's default branch is `release/6.3`, which suggests 6.3 is in development. — [GitHub isaac-sim/IsaacSim](https://github.com/isaac-sim/IsaacSim)

**Architecture**
- Isaac Sim describes itself as "USD-native," with one scene representation from asset import through deployment. You can build custom Kit apps and extend the simulator. — [Isaac Sim docs index](https://docs.isaacsim.omniverse.nvidia.com/latest/index.html)
- The 6.2.0 importers and URDF exporter load from a separately built `isaacsim-asset` wheel. This shows the move toward modular, independently versioned packages. — [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/latest/overview/release_notes.html)
- Running it requires accepting Omniverse licensing terms on first run, internet access to NVIDIA extension servers (`ovextensionsprod.blob.core.windows.net`) and Python 3.12 for wheels. First launch can take several minutes and later launches about 10–30 s. — [GitHub README](https://github.com/isaac-sim/IsaacSim)

**Physics**
- Backends are PhysX (the default) and Newton. 6.0 added experimental Newton support with the Newton/MuJoCo-Warp solver, and the URDF/MJCF importers (v3.0) gained multi-engine and Newton schema support. In 6.0 GA, only Newton's MJWarp solver is supported. — [6.0 release notes](https://docs.isaacsim.omniverse.nvidia.com/6.0.0/overview/release_notes.html); [Search summary of 6.0 GA post](https://forums.developer.nvidia.com/t/isaac-sim-6-0-general-availability/372621)
- 6.2.0 lets you pick the backend with `ISAACSIM_PHYSICS_ENGINE=newton` in Docker Compose. 6.2.0 Newton work adds drive classes in the actuator API, inverse-dynamics gravity and Coriolis terms, and joint-friction getters and setters. — [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/6.2.0/overview/release_notes.html)
- The docs cover articulations (Articulation Controller), joints (Joint Inspector, joint tuning) and hydroelastic contact. — [Docs index](https://docs.isaacsim.omniverse.nvidia.com/latest/index.html)
- According to NVIDIA staff on a forum thread, deformables and cables are not supported in the Newton integration in 6.0.1. This is forum commentary, not official docs. — [Forum thread](https://forums.developer.nvidia.com/t/isaac-sim-6-0-1-newton-engine-cable-cosserat-rod-example-cable-twist-support-how-to-convert-physx-usd-to-newton/381163)
- USD physics schema building blocks (shared by PhysX and Omniverse):
  - `PhysicsArticulationRootAPI` marks a subtree for reduced-coordinate articulation.
  - `CollisionAPI` applies collision attributes to an Xformable prim.
  - `MassAPI` sets explicit mass, density and inertia.
  - `RevoluteJoint` has `body0`/`body1` relationships, local poses and an axis.
  - [UsdPhysics module](https://docs.omniverse.nvidia.com/kit/docs/pxr-usd-api/latest/pxr/UsdPhysics.html); [Omniverse articulations guide](https://docs.omniverse.nvidia.com/kit/docs/omni_physics/110.0/dev_guide/rigid_bodies_articulations/articulations.html)

**Sensors, synthetic data, importers, integration**
- RTX sensors: camera, lidar, radar and acoustic.
- Physics-based sensors: IMU, contact, effort, joint state, articulation joint and physics raycast.
- Replicator handles domain randomization, sensor capture and labeled dataset output. Cosmos Transfer adds photoreal augmentation.
- Importers: URDF, MJCF, Onshape CAD, CAD Converter and ShapeNet.
- ROS 2 support: bridge, MoveIt 2 and ros2_control. Python works both standalone and interactively.
- [Docs index](https://docs.isaacsim.omniverse.nvidia.com/latest/index.html)
- 6.2.0 adds zero-copy live sensor buffers via `get_sensor_reading_view()`. `get_sensor_reading()` now returns a snapshot. — [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/latest/overview/release_notes.html)

**Platform requirements**
- Supported OS:
  - x86_64: Ubuntu 22.04 (deprecated) and 24.04, and Windows 11.
  - aarch64: DGX OS 7 on DGX Spark only.
  - Containers: Linux only.
  - macOS is not mentioned.
  - [Requirements](https://docs.isaacsim.omniverse.nvidia.com/latest/installation/requirements.html)
- GPU and hardware:
  - Minimum GPU is a GeForce RTX 4080 with 16 GB; "Ideal" is an RTX PRO 6000 Blackwell with 48 GB.
  - GPUs without RT Cores (e.g., A100, H100) are not supported.
  - Minimum driver is 595.58.03 on Linux and 595.97 on Windows.
  - RAM: 32 GB minimum, 64 GB recommended.
  - [Requirements](https://docs.isaacsim.omniverse.nvidia.com/latest/installation/requirements.html)
- The GitHub README lists only Windows 11, Ubuntu 22.04/24.04 (x86_64) and Linux aarch64 (DGX). macOS does not appear. — [GitHub README](https://github.com/isaac-sim/IsaacSim)

**Licensing**
- The Isaac Sim source on GitHub is Apache 2.0.
- Building or running it needs additional components (Omniverse Kit SDK, assets and more) under the "NVIDIA Isaac Sim Additional Software and Materials License."
- Redistributing Isaac Sim with Kit to third parties requires an NVIDIA AI Enterprise license.
- [Licensing page](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/common/licenses-isaac-sim.html); [Additional license](https://docs.isaacsim.omniverse.nvidia.com/5.1.0/common/license-isaac-sim-additional.html); [License FAQ](https://docs.isaacsim.omniverse.nvidia.com/latest/common/license-faq.html)

### Inferences
- Isaac Sim cannot run natively on macOS or Apple Silicon. Every platform list omits macOS, and it requires NVIDIA RTX hardware and drivers. Integrating it with Renaissance would mean a remote Linux/Windows RTX machine with streaming (6.2 has a WebRTC streaming launcher for Newton). That is out of scope for a lightweight desktop app.
- Because the GitHub code is Apache 2.0, the open parts can be read for design ideas: the extension layout, the sensor API split between live views and snapshots, and the importer code. But Isaac Sim with Kit cannot be bundled or redistributed without NVIDIA licensing.
- Four ideas are worth copying:
  - **Applied-API composition:** a prim gains physics by adding `RigidBodyAPI`, `MassAPI` and `CollisionAPI`. This maps well onto optional facets in a JSON part record.
  - **Swappable physics backend:** PhysX/Newton chosen by an environment variable or config.
  - **Sensor taxonomy:** rendered sensors vs physics-query sensors.
  - **Explicit articulation root:** an assembly marked as a reduced-coordinate articulation rather than loose rigid bodies plus constraints.
- Isaac Sim is moving toward MuJoCo-Warp via Newton. That suggests MuJoCo-style generalized-coordinate articulations are becoming the shared standard, which supports looking at MuJoCo WASM for Renaissance's joints.

### Gaps
- Exact release dates for 6.0 GA, 6.1.0 and 6.2.0 were not on the pages fetched. The 6.0 GA forum post exists but was not opened.
- The PhysX SDK version (e.g., 5.x) inside 6.2.0 is not stated. Only omni.physx extension version 110.4.4 is given.
- The official status of deformable/soft bodies under PhysX in 6.x (as opposed to Newton) was not verified this session.
- The details of the Kit extension architecture (extension.toml, dependency graph, hot reload) were not covered on the pages fetched.
- Whether 6.3 has been released was not confirmed. Only the `release/6.3` branch was observed.

## Gazebo Sim: ECS, plugins, physics, environment models, transport, macOS, license

### Takeaway
Gazebo Sim uses an ECS architecture. Entities and components live in an Entity Component Manager (ECM). Behaviour comes from "systems," which are runtime-loaded plugins hooked into a fixed loop of Configure → PreUpdate → Update → PostUpdate. PostUpdate is read-only. The current LTS is Jetty (10th release, Sept 30 2025, EOL Sept 2030). The physics engine sits behind gz-physics' feature-based plugin API, with DART as default plus Bullet, Bullet-Featherstone and TPE. macOS is best-effort only (Homebrew bottles for Apple Silicon) and is being pared back. Gazebo's loop and environment systems (WindEffects, LiftDrag, Buoyancy, Thermal) are the closest analogue to Renaissance's aero and thermal features. They are also intentionally simple.

### Cited Findings
**Architecture (ECS, server/client, transport)**
- One run starts a backend server and a frontend GUI client.
- ECS:
  - **Entities:** models, links, lights, actors.
  - **Components:** pose, name, geometry and so on.
  - **Systems:** server plugins that read and modify components. They talk to each other by changing component data; for example, a system sets a force component and the Physics system applies it.
- The ECM handles queries and updates.
- [Gazebo architecture](https://gazebosim.org/docs/latest/architecture/)
- Plugins are runtime-loaded libraries; adding one needs no recompile.
  - Default server systems: Physics, User Commands, Scene Broadcaster.
  - Optional system: Sensors.
  - GUI plugins run on the client.
  - [Architecture](https://gazebosim.org/docs/latest/architecture/)
- Communication between server and client:
  - Scene Broadcaster periodically sends compact entity/component state from server to client.
  - User Commands carries client requests (insert, delete, move) to the server.
  - The client's ECM is read-only for client plugins.
  - GUI plugins use synchronous events, e.g., a Render event fires before each frame.
  - [Architecture](https://gazebosim.org/docs/latest/architecture/)
- Library split:
  - gz-transport (IPC) with gz-msgs (message types).
  - gz-physics, used only inside the Physics system.
  - gz-rendering, gz-gui, and the foundation libraries common, plugin, math and SDFormat.
  - [Architecture](https://gazebosim.org/docs/latest/architecture/)
- Jetty adds Zenoh as an alternative transport to ZeroMQ (`GZ_TRANSPORT_IMPLEMENTATION=zenoh`). — [Jetty announcement](https://discourse.openrobotics.org/t/gazebo-jetty-released/50349)

**Update loop and time**
- System interfaces (all read-write except PostUpdate):
  - `ISystemConfigure`: runs once at load.
  - `ISystemPreUpdate`: before physics; for control inputs.
  - `ISystemUpdate`: the physics step itself.
  - `ISystemPostUpdate`: **read-only**; for sensors, rendering and controllers that read results.
  - `ISystemReset`
  - [gz-sim 9.7 "Create system plugins"](https://gazebosim.org/api/sim/9/createsystemplugins.html)
- The recommended controller pattern reads state in PostUpdate and applies feedback in the next PreUpdate. — [Create system plugins](https://gazebosim.org/api/sim/9/createsystemplugins.html)
- `UpdateInfo.simTime` is the time reached after PreUpdate and Update finish. It does not advance while paused. `dt` is the sim time covered by one update. — [Create system plugins](https://gazebosim.org/api/sim/9/createsystemplugins.html)

**Pluggable physics (gz-physics 8.5.1 docs)**
- Available engines:
  - **DART** is the default.
  - **Bullet** (rigid-body API).
  - **Bullet-Featherstone** (multibody, Featherstone algorithms).
  - **TPE** (Trivial Physics Engine) is kinematic-only for large fleets and has no Joint entity.
  - MuJoCo is not listed.
  - [gz-physics plugins](https://gazebosim.org/api/physics/8/physicsplugin.html)
- Feature-based API:
  - **Entity:** a proxy holding an id and a reference count.
  - **FeaturePolicy:** 2D/3D and float/double; all engines use 3D double.
  - **Feature:** a single capability.
  - **FeatureList:** composable sets of Features. Callers request a FeatureList and get an engine only if that engine implements it.
  - [gz-physics plugins](https://gazebosim.org/api/physics/8/physicsplugin.html)

**Environment and aero/thermal models**
- `WindEffects` is a uniform world wind model. It approximates the force on each link from link mass and velocity relative to the wind, applied at the link frame origin. — [WindEffects API (v7)](https://gazebosim.org/api/sim/7/classgz_1_1sim_1_1systems_1_1WindEffects.html); [v9](https://gazebosim.org/api/sim/9/classgz_1_1sim_1_1systems_1_1WindEffects.html)
- `LiftDrag` computes lift and drag forces for aerodynamic robots. — [gz-sim systems namespace](https://gazebosim.org/api/sim/9/namespacegz_1_1sim_1_1systems.html)
- `Buoyancy` is attached to the world and applies buoyancy to every link with collision shapes. `AirPressure` is a sensor that reports pressure readings. — [gz-sim systems namespace](https://gazebosim.org/api/sim/9/namespacegz_1_1sim_1_1systems.html)
- Thermal setup:
  - A `Thermal` system assigns a model a uniform `<temperature>` in Kelvin, or a heat-signature texture for varying temperature. Models without one sit at ambient temperature.
  - A `ThermalSensor` camera has `min_temp`/`max_temp`/`resolution` in Kelvin.
  - Limitations: you cannot specify heat-source locations, and an occluded hot object does not show up at all.
  - [Thermal camera tutorial (gz-sensors 9)](https://gazebosim.org/api/sensors/9/thermalcameraigngazebo.html)

**Releases and platform**
- Jetty was announced Sept 30 2025 as an LTS with EOL Sept 2030. Only Ubuntu Noble amd64 is fully supported; arm, Windows and macOS are best-effort.
- Other Jetty changes:
  - Qt6 GUI.
  - Auto-inertia computed from mass (not just density).
  - Bzlmod/Bazel packaging.
  - Major version numbers dropped from package names.
- [Jetty announcement](https://discourse.openrobotics.org/t/gazebo-jetty-released/50349)
- macOS:
  - Homebrew bottles exist for Jetty on macOS Sequoia, Apple Silicon only. Other macOS versions build from source, which is slow.
  - conda-forge packages are available.
  - The Gazebo PMC is ending Harmonic/Fortress macOS support on 2027-01-10, when the Homebrew freeimage formula is disabled; Jetty's ogre1.9 support ends that day too.
  - The Rotary rolling release has no macOS binaries.
  - [macOS binary install](https://gazebosim.org/docs/latest/install_osx); [Early end of macOS support](https://discourse.openrobotics.org/t/early-end-of-support-of-gazebo-harmonic-fortress-on-macos/59605); [conda-forge Jetty](https://discourse.openrobotics.org/t/gazebo-jetty-conda-forge-packages-are-available/50596); [Rotary](https://gazebosim.org/docs/rotary/rotary/)

### Inferences
- Gazebo's loop is a clean template for Renaissance's TypeScript physics core:
  - a fixed `dt`;
  - phases ordered PreUpdate (apply loads: wind, thrust, thermal sources) → Update (integrate) → PostUpdate (read-only: sensors, plots, UI);
  - sim time that only advances while unpaused, kept apart from wall time.
- Read-only PostUpdate gives a natural boundary: the React/three.js UI only reads from a snapshot.
- Gazebo's aero and thermal models are crude:
  - WindEffects uses mass-proportional forces at the link origin.
  - Thermal is cosmetic, a uniform per-model temperature for a camera, with no heat conduction.
  - Renaissance's coefficient-based aero and real thermal solver would be more physically grounded. Gazebo's value is the *architecture*: each environment effect is a separate, toggleable world-attached system.
- The gz-physics FeatureList pattern maps onto TypeScript interfaces and capability flags. An engine adapter declares what it supports (joints, contacts, articulations), and the app enables features accordingly.
- The server/client split over IPC is overkill for a single-user app. One equivalent in Tauri is a Rust or Web Worker physics loop with a broadcast-snapshot channel to the UI.
- Native Gazebo on macOS is a shrinking target, so interop should go through files (SDF/URDF), not by embedding Gazebo.

### Gaps
- The Gazebo license was not fetched this session. Gazebo libraries are widely known to be Apache 2.0, but verify this on the gz-sim GitHub repo.
- The DART version in Jetty, and whether a MuJoCo gz-physics plugin exists or is planned, were not found.
- The exact WindEffects parameters (horizontal/vertical velocity coefficients, noise) and the LiftDrag model inputs (cla, cda, area, cp, alpha_stall) were not opened this session.
- The parallel execution of PostUpdate systems was not confirmed in the docs fetched.
- Gazebo has no atmosphere-model system (ISA altitude density). No source found one; this is an absence of evidence, not confirmed.

## Scene/asset description formats: OpenUSD vs SDFormat vs URDF vs MJCF

### Takeaway
All four formats describe links/bodies with inertials (mass, CoM pose, inertia tensor), joints, and separate collision and visual geometry. They differ in scope:
- **URDF:** a single kinematic tree.
- **SDFormat:** whole worlds, closed loops and sensors.
- **MJCF:** a MuJoCo-specific, generalized-coordinate model with rich defaults.
- **OpenUSD + UsdPhysics:** a composable scene graph where physics is an applied schema layered on geometry.

For Renaissance's JSON format, a UsdPhysics-like layout (part = geometry + optional physics facets; joint = body0/body1 + local frames + axis + limits; articulation root) with SDF-like naming is a good model. URDF export is the cheapest high-value interop target, then SDF, then USD.

### Cited Findings
- SDFormat spec version 1.12 is current (the default `version` attribute on `<sdf>`; the dropdown lists 1.4–1.12). — [sdformat.org spec](http://sdformat.org/spec)
- Jetty can compute inertia automatically from mass, not only density. This shows that SDF supports `auto` inertial computation from collision geometry. — [Jetty announcement](https://discourse.openrobotics.org/t/gazebo-jetty-released/50349)
- UsdPhysics represents physics as applied API schemas on geometry prims:
  - `MassAPI` (mass, density, inertia)
  - `CollisionAPI` on Xformables
  - `ArticulationRootAPI`
  - typed joints such as `RevoluteJoint` with `body0`/`body1`, local position and rotation per body, and an axis.
  - [UsdPhysics module](https://docs.omniverse.nvidia.com/kit/docs/pxr-usd-api/latest/pxr/UsdPhysics.html); [Omniverse articulations](https://docs.omniverse.nvidia.com/kit/docs/omni_physics/110.0/dev_guide/rigid_bodies_articulations/articulations.html)
- Isaac Sim imports URDF, MJCF and Onshape CAD into USD. 6.2.0 has a URDF *exporter* with UDIM texture export and joint-limit validation, and its MJCF importer tracks MuJoCo 3.12.0. — [Docs index](https://docs.isaacsim.omniverse.nvidia.com/latest/index.html); [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/latest/overview/release_notes.html)
- An `openusd` Rust crate exists on docs.rs (versions 0.4.0 and 0.5.0) with physics schema tokens. It is a possible Rust-side option for USD reading and writing. — [docs.rs openusd 0.5.0](https://docs.rs/crate/openusd/0.5.0/source/src/schemas/physics/tokens.rs)

### Inferences
These points come from background knowledge and were not re-verified against primary specs this session.
- **URDF** (XML, ROS):
  - `<link>` contains `<inertial>` (origin, mass, ixx–izz), `<visual>` and `<collision>`.
  - `<joint>` is revolute, continuous, prismatic, fixed, floating or planar, with parent, child, origin, axis and limit.
  - It is tree-only, has no world/environment, and has minimal materials (colour or texture only).
  - Verify against wiki.ros.org/urdf/XML.
- **SDFormat**:
  - Adds `<world>`, nested `<model>`, `<sensor>`, `<light>`, physics settings, surface friction, closed kinematic loops, plugins and frames semantics.
  - Has world-level `<wind>`, `<atmosphere>` and magnetic field elements, and a per-link `<enable_wind>`.
  - Verify these on sdformat.org/spec.
- **MJCF**:
  - Bodies are nested in a tree.
  - Joints are declared inside the child body (hinge, slide, ball, free).
  - `<geom>` elements serve as both collision and visual, unless split with contype/conaffinity or groups.
  - Has a `<default>` class inheritance system, plus actuators, tendons and sensors.
  - Inertia can be inferred from geoms.
- **OpenUSD**:
  - Layered composition (references, payloads, variants) and applied schemas.
  - UsdPhysics covers rigid bodies, collisions, mass, joints, articulations and materials (`PhysicsMaterialAPI` for friction and restitution).
  - UsdShade covers render materials.
  - It is the richest format but the heaviest to implement.
- Recommendations for the Renaissance JSON schema:
  1. Each part has `visualGeometry` and `collisionGeometry` (the collision shape is optional and defaults to a simplified or convex version of the visual mesh), plus an `inertial` block (mass, CoM pose, inertia tensor, `source: "computed" | "override"`).
  2. Keep engineering materials (density, E, thermal conductivity, specific heat, emissivity) separate from render materials, like USD's split between PhysicsMaterialAPI and UsdShade.
  3. Each joint has a type, `parent`/`child` (body0/body1), a joint frame in each body, an axis, limits, damping/friction and a drive.
  4. Store world/environment settings (gravity, atmosphere model, wind, altitude) at world level, as SDF does.
  5. Version the schema and apply defaults, as SDF's `version` attribute and MJCF `<default>` classes do.
- Interop value:
  - **URDF export** opens ROS, Isaac Sim (importer), Gazebo, MuJoCo (which can load URDF) and PyBullet. It is the broadest reach for the least effort.
  - **SDF export** adds world and environment data for Gazebo.
  - **USD export** is the path to Omniverse and Isaac. It is also interesting for visual interchange (macOS Quick Look/RealityKit use USDZ), but a full UsdPhysics writer is a larger job.
  - **MJCF export** suits users who want accurate articulated dynamics in MuJoCo.

### Gaps
- The SDFormat 1.12 `<link>` child-element list could not be fetched; the spec page renders client-side. Verify the exact elements (`<inertial auto="true">`, `<enable_wind>`, `<surface>`) at sdformat.org/spec?ver=1.12&elem=link.
- URDF and MJCF schema details were not fetched from primary sources this session.
- The OpenUSD version and UsdPhysics spec page on openusd.org were not fetched. Only NVIDIA-hosted API docs were used.
- The maturity of the `openusd` Rust crate (write support, USDZ) was not evaluated.

## Design patterns that translate to a single-user desktop engineering tool

### Takeaway
The patterns worth adopting:
- an ECS-like or component-facet data model;
- a fixed-timestep loop with ordered phases and read-only observers;
- sim time separate from wall time;
- separate collision and visual geometry;
- a capability-declaring physics adapter;
- world-attached environment "systems" (wind, atmosphere, thermal) that can be toggled;
- a sensor abstraction split between live views and snapshots.

The patterns to skip: multi-process transport, a GPU-bound renderer-driven architecture, and a full plugin marketplace.

### Cited Findings
- In Gazebo, systems communicate by changing component data, and the physics system consumes force components set by other systems. — [Gazebo architecture](https://gazebosim.org/docs/latest/architecture/)
- Gazebo's phase ordering with read/write rules: PreUpdate and Update are read-write; PostUpdate is read-only for sensors and rendering. — [Create system plugins](https://gazebosim.org/api/sim/9/createsystemplugins.html)
- Sim time is separate from wall time and frozen while paused, and `dt` is per-update sim time. — [Create system plugins](https://gazebosim.org/api/sim/9/createsystemplugins.html)
- Gazebo's capability negotiation via FeatureLists means each engine declares which features it implements. — [gz-physics plugins](https://gazebosim.org/api/physics/8/physicsplugin.html)
- Isaac Sim chooses its physics backend with configuration (`ISAACSIM_PHYSICS_ENGINE=newton`; PhysX default). — [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/6.2.0/overview/release_notes.html)
- Isaac Sim 6.2.0 sensors offer `get_sensor_reading_view()` (live, zero-copy) and `get_sensor_reading()` (snapshot). — [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/latest/overview/release_notes.html)
- Isaac Sim separates RTX-rendered sensors (camera, lidar, radar) from physics-based sensors (IMU, contact, effort, joint state, raycast). — [Docs index](https://docs.isaacsim.omniverse.nvidia.com/latest/index.html)
- Gazebo has a separate client ECM that is read-only for GUI plugins, fed by periodic state broadcasts. — [Gazebo architecture](https://gazebosim.org/docs/latest/architecture/)

### Inferences
- **Data model.** Full ECS (e.g., bitECS) is not needed for tens to hundreds of parts. What matters is the *component facet* idea: a Part entity optionally carries Geometry, Collision, Inertial, Material, ThermalState, AeroSurface and Sensor facets, and each solver queries only the facets it needs. This matches USD applied schemas and Gazebo components.
- **Loop.**
  - Use a fixed-step accumulator (e.g., 1–2 ms for rigid and joint dynamics; a larger or sub-cycled step for thermal, which has slower time constants), run in a Web Worker or Rust.
  - Phases:
    1. **PreStep:** environment loads such as ISA density at altitude, wind, aero forces, thermal sources.
    2. **Step:** integrate dynamics, then thermal.
    3. **PostStep:** read-only snapshot for sensors, plots and three.js.
  - three.js renders on requestAnimationFrame and interpolates between snapshots.
  - Run modes: real-time factor, as fast as possible (batch/sweeps) and paused/step.
- **Collision vs visual.** Use simplified convex or primitive collision shapes for interference checks and contacts, and high-poly meshes for rendering. Interference checks for engineering may need exact mesh-mesh tests, so keep a third, "exact" representation available.
- **Physics adapter.** Define a TypeScript `PhysicsBackend` interface with capability flags (articulations, contacts, soft bodies). The in-house TypeScript core can then be swapped for a MuJoCo WASM or Rapier backend later, as Gazebo and Isaac do.
- **Plugins.** A lightweight internal "system registry" (environment models and analysis modules registered with phase hooks) gives most of the benefit. Third-party plugin loading can wait.
- **Sensors.** Model virtual instruments (accelerometer, thermocouple, pitot/airspeed, load cell at a joint, pressure) as PostStep observers that write time series. This is equivalent to Gazebo's PostUpdate sensors and Isaac's physics-based sensors.
- **Determinism and reset.** Gazebo's Reset interface and Isaac's domain randomization suggest parameter sweeps and Monte-Carlo runs (randomizing mass, CoM and wind gusts) as a cheap, valuable feature for an engineering tool.

### Gaps
- No primary source discusses which of these patterns suit desktop CAD/CAE tools specifically. These inferences are the researcher's synthesis.
- The recommended step sizes are typical values from general practice, not sourced.

## MuJoCo as a third reference (joints and articulated bodies, WASM)

### Takeaway
MuJoCo ships official, DeepMind-maintained JavaScript/TypeScript bindings as the npm package `@mujoco/mujoco`. They are Emscripten/Embind WASM with TypeScript declarations, single-threaded by default with an optional multi-threaded build. The bindings are labelled work-in-progress. MuJoCo is now also a solver inside NVIDIA's Newton (used by Isaac Sim), which makes it a strong reference for, or optional backend behind, Renaissance's articulated-joint dynamics.

### Cited Findings
- `@mujoco/mujoco` is "the canonical JavaScript and TypeScript bindings," developed by Google DeepMind. It is ESM and ships the `.wasm`, JavaScript bindings and TypeScript declarations. — [wasm/README.md](https://raw.githubusercontent.com/google-deepmind/mujoco/main/wasm/README.md); [npm README v3.9.0 via jsDelivr](https://cdn.jsdelivr.net/npm/@mujoco/mujoco@3.9.0/README.md)
- API surface:
  - Exposes `MjModel`, `MjData`, `mj_step` and `mj_loadXML`, with named access such as `model.geom('name')`.
  - Some properties are live typed-array views (`data.qpos`); others are copies (`data.contact`).
  - WASM-heap objects must be freed manually with `.delete()`.
  - [wasm/README.md](https://raw.githubusercontent.com/google-deepmind/mujoco/main/wasm/README.md)
- Threading and build:
  - Single-threaded by default.
  - `@mujoco/mujoco/mt` uses Web Workers and SharedArrayBuffer and requires COOP/COEP cross-origin isolation headers.
  - Built with Emscripten 4.0.10 and Embind.
  - macOS is tested in CI and Windows is experimental.
  - Status is "work in progress"; core APIs such as `mj_step` and `mj_loadXML` are well tested.
  - [wasm/README.md](https://raw.githubusercontent.com/google-deepmind/mujoco/main/wasm/README.md)
- The MuJoCo repository has a 4.0.0 tag. — [MuJoCo 4.0.0 README](https://raw.githubusercontent.com/google-deepmind/mujoco/4.0.0/README.md)
- Isaac Sim 6.2.0 bundles MuJoCo/MuJoCo-Warp 3.12.0 through Newton 1.6.1. — [6.2.0 notes](https://docs.isaacsim.omniverse.nvidia.com/latest/overview/release_notes.html)
- Community alternatives: `zalo/mujoco_wasm` (the original inspiration) and the Rust crate `mujoco-rs`, which documents an Emscripten build. — [mujoco_wasm](https://github.com/zalo/mujoco_wasm); [mujoco-rs WebAssembly](https://mujoco-rs.readthedocs.io/en/latest/webassembly.html)

### Inferences
- Relevance to Renaissance:
  - MuJoCo's generalized (reduced) coordinates handle hinge/slider chains without constraint drift.
  - Its joint model (hinge, slide, ball, free; limits, damping, armature, frictionloss) is a good checklist for Renaissance's joint schema.
  - Its `mj_inverse` and Jacobian functions help compute joint loads.
- Practical options:
  - Write MJCF from the Renaissance JSON and run it in `@mujoco/mujoco` inside a worker or the Tauri webview as an optional "high-fidelity articulation" backend.
  - Or use MuJoCo only as a validation oracle for the TypeScript core.
  - In Tauri, the `mt` build needs COOP/COEP headers, which can be set through Tauri's custom protocol/headers config (unverified for Tauri specifically).
- MuJoCo has no built-in aerodynamics beyond simple fluid drag and no thermal model, so those stay in Renaissance's own modules.

### Gaps
- MuJoCo's license (believed to be Apache 2.0) was not confirmed from a primary source this session.
- The release date and changes of MuJoCo 4.0.0, and the current `@mujoco/mujoco` npm version as of Dec 2026, were not checked. The last README seen was 3.9.0.
- WASM performance figures (steps/s for typical models) were not found.
- MuJoCo's fluid/aero model (ellipsoid-based fluid forces) was not researched this session.
