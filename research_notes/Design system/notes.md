# Design system: raw research notes

Collected 2026-12-01 for `docs/design-system.md`. These are working notes, kept loose. Each item is tagged
**[verified]** (I read the primary or near-primary source), **[secondary]** (search summary or third-party
write-up), or **[unverified]** (my own knowledge or inference, not checked against a source this session).

---

## 0. Current state of the repo (read only, not edited)

- `src/styles.css`: cool Apple-grey dark theme (`--bg #18181a`, accent `#0a84ff`), system fonts, and a blue to purple
  gradient on the assistant button. The brief wants this replaced.
- `src/viewport/Viewport.tsx`: drei `OrbitControls`, `TransformControls`, `GizmoHelper` + `GizmoViewport` (axis colours
  `#ff453a/#30d158/#0a84ff`), drei `Grid` (infinite), `Edges threshold={30}` on the selection, and RoomEnvironment PMREM.
  The CoM marker is already a checkered octant sphere, which is the 3D form of the engineering CG symbol. Keep it.
- Another agent is working in parallel: `src/viewport/ArmillaryGizmo.tsx`, `OrientationArmillary.tsx`,
  `Dimensions.tsx`, `theme3d.ts` (axis `#d9694f/#9bb86f/#5b9bd5`, highlight `#f2d39b`, ink `#e8dcc6`, brass `#c9a46a`),
  `src/ui/AttitudeIndicator.tsx`, `src/viewport/attitude.ts`. That work points in the same direction as this spec.
  The spec's token values should replace the ad-hoc ones in `theme3d.ts`.
- `attitude.ts` convention: world +X = nose, +Y = up, +Z = right wing (X x Y = Z). Heading = atan2(f.z, f.x), pitch =
  asin(f.y), roll = atan2(-r.y, u.y). This matches my derivation in section 4.
- Tauri: `titleBarStyle: "Overlay"`, `hiddenTitle`, traffic lights at (18, 26). CSP `font-src 'self' data:`, so
  bundled @fontsource files are fine.
- Installed: `maath`, `camera-controls` (via drei). `@react-three/postprocessing` is not installed yet.

---

## 1. Leonardo's notebooks: visual language

- **Materials** [verified, Royal Collection Trust "Leonardo's materials" PDF]:
  - Pen and **iron-gall ink**, made from iron salts and tannic acid from oak galls. It started black and "over the centuries
    has mellowed to a warm chestnut colour". So the "Leonardo brown" we see today is aged ink, not the original intent.
  - **Red and black natural chalks** from the early 1490s, which soon replaced metalpoint. He often drew on toned or coloured
    grounds to narrow the tonal range. Around 1510 he layered black, red and sometimes white chalk with ink or wash on a red ground.
  - **Metalpoint** (silverpoint) leaves a fine grey line that cannot be erased. It was used for early drawings from life.
  - **Paper**: rag paper of hemp or linen, usually white, occasionally blue. Paper, not parchment. "Parchment tone"
    is shorthand for aged rag paper, which is warm ivory to buff.
- **Codex Atlanticus** [secondary, Wikipedia]: the largest Leonardo collection, 1,119 leaves in 12 volumes (Biblioteca
  Ambrosiana, Milan). Mostly pen and ink, with some red chalk (for example, Sforza monument studies).
- **Flight** [secondary]: Codex on the Flight of Birds, c.1505–06, Royal Library of Turin, about 18 folios. Paris
  Manuscript B holds the best-known flying-machine and ornithopter designs (late 1480s). The Smithsonian's ornithopter
  model is based on Ms B f.74. The designs were derived from bird anatomy and observation.
- **Hatching** [verified-ish, Getty blog]: his hatching slopes from **upper left to lower right**, the stroke of a left-handed
  hand. This is used as an attribution clue. After about 1500 his tonal modelling makes it less obvious.
  → Design hook: our procedural hatch runs at 45° from top-left to bottom-right (`\`). It is a quiet nod that only
  an expert would notice.
- **Mirror writing** [secondary, Artnet and Getty]: notes are mostly written right to left. The usual explanation is a left-handed
  writer avoiding smudges. A 2019 Uffizi study of *Landscape 8P* suggests he was ambidextrous. → Do **not** mirror any UI
  text. That would hurt usability and is pure kitsch. At most, use one mirrored word in the About screen as an easter egg.
- **Annotation style** [unverified, from looking at facsimiles over time]: small cursive notes packed around the drawings,
  often right next to the part they describe. Drawings float on the page with no frames. Construction lines, circles and
  radiating lines stay visible. The sheet holds many studies with lots of empty space between them. Light comes from the
  upper left. → UI translation: annotations sit beside their geometry with a leader line. No boxes. Construction geometry
  (grid, extension lines, CoM plumb line) stays faintly visible instead of being hidden.
- **Armillary sphere** [secondary, Britannica, Oxford History of Science Museum, Royal Museums Greenwich, Museo Galileo]: a skeletal globe of
  rings (equator, tropics, ecliptic, colures, meridian, horizon). The rings are **graduated in degrees** and the meridian ring is
  graduated. Oxford's History of Science Museum calls it "an emblematic instrument of Renaissance astronomy". → Rotation gizmo = three
  great-circle rings, each a narrow band with degree graduations between two rails, like an engraved brass band.

### Translating "Renaissance engineering drawing" without kitsch (synthesis)
- Borrow the **logic** of the drawings: construction lines, proportion, annotation by leader line, hatching for tone,
  one warm chalk colour for emphasis. Do not borrow the **props**: no torn paper, wax seals, quill cursors, scroll
  shapes, faux-aged stains, or blackletter type.
- Colour comes from the **pigments**: red chalk/sanguine, iron-gall ink, verdigris, lapis/ultramarine, and gilt/ochre
  from instruments. Use them as a disciplined palette, not as textures.
- The texture budget is close to zero: at most a static 2–3% paper grain in the light theme only.
- For contrast, the RCT schools PDF itself uses torn-paper boxes and red banners, which is fine for a museum handout
  but is exactly the treatment a pro tool should avoid.

## 2. Defense / AI / pro-tool aesthetics

- **Anduril / Lattice** [secondary, unofficial]: no official public design spec found. A community "Anduril design system" skill
  (skills.sh) reconstructs pure black backgrounds, a single lime accent (#DFF140) only for primary calls to action, Helvetica-style sans at weight 400,
  no shadows, gradients or glows, and one accent per view. A job post describes Lattice as a "realtime, 3D command and control
  center". The useful pattern is **one accent per view, weight 400 headers, no decorative glow**.
- **Palantir Blueprint** [verified, @blueprintjs/colors source]: dark greys #111418, #1C2127, #252A31, #2F343C, #383E47,
  #404854. These are cool blue-greys about 6–9 luminance steps apart. Intents are blue (primary), green (success),
  orange (warning) and red (danger), designed to meet WCAG. The lesson is a fine-stepped surface ladder and intent colours
  that keep the same meaning across themes.
- **Linear 2024 and later refreshes** [verified, linear.app/now]: themes built in **LCH** from three inputs (base, accent,
  contrast). The latest refresh moved from cool blue-grey to **warmer, less saturated grey**. Warmth stopped short of
  "muddy". The sidebar is a few notches dimmer than content, separators are fewer and softer, and there are fewer and smaller
  icons. Principles: *"Don't compete for attention you haven't earned"* and "Structure should be felt not seen".
  → Very relevant. A warm graphite base, a dimmed chrome, and structure through spacing.
- **SpaceX Dragon** [secondary]: the UI is rendered in Chromium (HTML/JS), with a "minimum crew interaction" goal and
  primary navigation at the bottom for gloved reach. Visual specifics are unverified. The well-known look is a dark
  background with blue and white type, but I did not verify that.
- **Plasticity** [secondary, CG Channel and Digital Production]: the 2025.1 UI refresh brought "modern, streamlined UI" and
  context-sensitive widgets and pop-ups. 2026.1 added **typed precise values on gizmos** and **hidden-line display**.
  → Gizmo drags accept typed numbers. Hidden edges are drawn dashed.
- **Teenage Engineering** [secondary]: a colour-coded interface where display graphics match the four coloured encoders,
  plus a monochrome or grey base, playful but strict. → Colour carries meaning. X/Y/Z colours appear everywhere an axis
  appears: gizmo, numeric fields, grid axes, ADI labels.
- Common traits, synthesised: dark graphite, a single accent, monospace telemetry with tabular numbers, 0.5–1 px hairlines,
  reticle and corner-bracket motifs used sparingly, high information density with low noise, and no gratuitous glows.

## 3. Gizmos and orientation widgets

- **Blender** [secondary, design task T54661 via search summary, page 403]: the rotation widget design aimed to connect the
  angle readout visually to the rotation delta, and shows snap ticks while Ctrl is held. On hover, the rotate ring highlights.
  Proposals: keep both axes visible when using a plane handle, and avoid clutter by hiding unused handles during a drag.
  Blender fades out axes that point at the viewer. [unverified detail, from memory]
- **Screen-constant size** [secondary, gizmo crates]: scale = distance-based so the gizmo keeps the same pixel size. Picking uses
  cursor distance to segments or rings in screen space.
- **Snapping complaints** [secondary, Onshape and Shapr3D forums]: users hate default coarse snapping (5°, or "a rather large
  step angle") that prevents small rotations, and want a modifier to toggle it and typed values.
  → Free by default, soft magnet at 15° multiples, Shift for hard 5° steps, and type a number to set exactly.
- **Fusion ViewCube** [verified, Autodesk help]: faces give orthographic views, edges and corners give 2- and 3-face views, a Home icon,
  and a right-click menu with projection (ortho, persp, persp with ortho faces) and "set current view as Home".
- **drei** [verified, drei docs]: `PivotControls` props include scale (1), lineWidth (2.5), fixed (false, true gives
  screen-space size), annotations (false), axisColors, hoveredColor, depthTest, disableAxes, disableSliders,
  disableRotations, disableScaling, and renderOrder 500. `GizmoHelper` takes alignment, margin, and custom children via `useGizmoContext`.
  `Edges` threshold is in degrees (default 15) and is line-based. `Outlines` is an inverted hull with a `screenspace` flag.

## 4. Attitude symbology and axes

- **Bank scale** [verified, Garmin G1000 ADI help, Cirrus manual via search]: a white inverted triangle marks 0. **Major ticks at 30° and
  60°, minor ticks at 10°, 20° and 45°** each side. Some instruments add 90°. Pilot guides say "dot-shaped" 45° marks are
  common on analog gauges [secondary].
- **Pitch scale** [verified, Garmin]: major ticks labelled every 10° up to 90°, medium labelled ticks every 5°, minor ticks every 2.5°.
- **HUD pitch ladder** [secondary, patents US5337048, US6567014]: bars parallel to the horizon in 5° steps. The ladder rotates by
  minus the bank angle. Bars have **end ticks pointing toward the horizon**. Solid bars for climb and dashed bars for dive
  appear in a patent's claims and are widely used (F-16 style), but I did not find this as a universal rule. MIL-STD-1787 text was not
  accessible (DoD ASSIST). The FAA presentation confirms the standard treats pitch, bank, altitude and airspeed as critical primary flight
  reference data. Treat exact 1787 geometry as **[unverified]**.
- **Sky pointer** [secondary, Sandel SA4550 via search]: a pointer that moves with roll and always points up. Garmin offers
  "sky" and "fixed" roll-pointer styles.
- **Body axes** [verified, Wikipedia and PX4 docs]: aerospace FRD. x forward, y right wing, z down, right-handed. Positive roll =
  right wing down, positive pitch = nose up, positive yaw = nose right.
- **Mapping to app world** (+X nose, +Y up, +Z right wing) [derived, matches `attitude.ts`]:
  - body x_b = +X_w, y_b = +Z_w, z_b = −Y_w (check: X x Z = −Y ✓ right-handed).
  - Roll φ = rotation about +X_w. Pitch θ = rotation about +Z_w (nose +X toward +Y = up ✓). Yaw ψ = rotation about −Y_w.
  - three.js: `new Euler().setFromQuaternion(q, 'YZX')` gives roll = e.x, pitch = e.z, yaw = −e.y (intrinsic yaw→pitch→roll = 3-2-1).
    [derived; Euler 'YZX' gives matrix Ry·Rz·Rx. Unit-test it against `attitudeFromMatrix`.]

## 5. Fonts (all checked on the npm registry and jsDelivr metadata, v5.3.0) [verified]

| package | family name in CSS | axes / weights | licence |
|---|---|---|---|
| `@fontsource-variable/cormorant-garamond` | 'Cormorant Garamond Variable' | wght 300–700, ital | OFL-1.1 |
| `@fontsource/cormorant-sc` | 'Cormorant SC' | static 300–700, normal only | OFL-1.1 |
| `@fontsource-variable/eb-garamond` | 'EB Garamond Variable' | wght 400–800, ital | OFL-1.1 |
| `@fontsource-variable/fraunces` | 'Fraunces Variable' | opsz 9–144, wght 100–900, SOFT 0–100, WONK 0–1, ital; files full.css, opsz.css, soft.css, wonk.css | OFL-1.1 |
| `@fontsource-variable/inter` | 'Inter Variable' | opsz 14–32, wght 100–900, ital; files opsz.css, wght.css | OFL-1.1 |
| `@fontsource-variable/ibm-plex-sans` | – | – | OFL-1.1 |
| `@fontsource-variable/geist` | – | – | OFL-1.1 |
| `@fontsource-variable/geist-mono` | 'Geist Mono Variable' | wght 100–900, ital | OFL-1.1 |
| `@fontsource-variable/jetbrains-mono` | 'JetBrains Mono Variable' | wght 100–800, ital | OFL-1.1 |
| `@fontsource/ibm-plex-mono` | 'IBM Plex Mono' | static 100–700, ital | OFL-1.1 |
| `@fontsource-variable/cormorant-sc` | — | **does not exist (404)** | — |

- Berkeley Mono is commercial. Excluded.
- Whether Cormorant Garamond keeps the `smcp` small-caps feature in the Google Fonts build is **[unverified]**. Google ships
  separate "Cormorant SC", which suggests not. Use `@fontsource/cormorant-sc` for true small caps.
- Inter OpenType features (`tnum`, `case`, `zero`, `ss01`, `cv11`): `tnum`/`case`/`zero` are widely documented. The exact
  ss/cv mappings are **[unverified]** this session, so check them in Inter's feature list before relying on them.

## 6. Rendering

- **N8AO** [verified, GitHub README]: intensity default 5 (2 gives soft AO). Quality modes: Performance (8 AO samples, 4 denoise
  samples), Low (16/4), Medium (16/8, the default), High (64/8), Ultra (64/16). **halfRes gives a 2–4x speedup**. Set the mode once
  (changes recompile shaders). Transparent objects render twice. Recommends Performance on iGPUs. Available as
  `<N8AO>` in @react-three/postprocessing.
- **Outline effect** [verified, react-postprocessing docs]: `edgeStrength` 1, `visibleEdgeColor` 0xffffff, `hiddenEdgeColor`
  0x22090a, `xRay` true, `resolutionScale` 0.5, `kernelSize` VERY_SMALL, `blur` false, `multisampling` 0, `pulseSpeed` 0,
  `blendFunction` SCREEN (use ALPHA for dark outlines). **Requires `<EffectComposer autoClear={false}>`**. A forum report
  (Sept 2025) mentions an infinite re-render with `<Select>` [secondary].
- **Edges** [secondary, three.js forum "LDraw-like edges"]: EdgesGeometry has a crease threshold but misses silhouettes of
  curved surfaces. "Conditional lines" (LDraw technique) give view-dependent silhouettes, and gkjohnson's demos combine
  hard and conditional edges. Fat lines (LineSegments2 + LineMaterial) are needed for widths above 1 px.
- **WebGPU** [secondary]: Safari 26 ships WebGPU by default on macOS Tahoe 26+. WKWebView gets it when it is enabled by default (Apple
  forum). A Safari 26.2 canvas-flicker bug was reported. The app targets macOS 13+, so **stay on WebGL2**.
- Apple Silicon or WKWebView frame-time numbers for N8AO or Outline: **none found. Measure them.**

## 7. Motion

- **Apple springs** [verified, WWDC23 "Animate with springs"]: duration and bounce. mass = 1, stiffness = (2π/duration)².
  Damping = (1 − bounce)·4π/duration for bounce ≥ 0, and 4π/(duration·(1 + bounce)) for bounce < 0. The fetched transcript was garbled
  for damping. I reconstructed it from the critical-damping identity c = 2√(km) = 4π/d at bounce 0. **[derived]**.
  Guidance: bounce 0 for general use, 0.15 slightly brisk, 0.3 noticeably bouncy, above 0.4 exaggerated.
- **Motion (framer-motion successor)** [verified, motion.dev]: `type:"spring", visualDuration (s), bounce` (default 0.25 bounce).
  `visualDuration` overrides `duration`.
- **Material 3 easing** [secondary]: standard cubic-bezier(0.2, 0, 0, 1), emphasized decelerate (0.05, 0.7, 0.1, 1),
  emphasized accelerate (0.3, 0, 0.8, 0.15). Not read on m3.material.io directly.
- **Reduced motion** [verified, W3C]: WCAG 2.3.3 (AAA) Animation from Interactions. Technique C39 uses the CSS
  `prefers-reduced-motion` media query, and SCR40 uses `matchMedia` in JS. Essential motion is exempt.

## 8. Colour checks (script: `palette_check.py` in this folder)

- WCAG contrast ratios and Machado-2009 CVD simulation, OKLab distance.
- First-draft Codex axes (#C23F2B, #557F1F, #2D5FBF) collapsed under **deuteranopia (dE 1.8 X↔Y)**. The fix is to separate
  lightness: X light coral, Y dark olive-ink. Final Codex axes: deutan dE 16.4, protan 6.1 (weak, so mitigate with labels
  and shapes). Final Atelier axes: deutan 16.2, protan 27.5, tritan 20.5.
- On light paper, red vs green cannot be fully separated for both protan and deutan at ≥3:1 contrast. Redundant coding
  (letters, fixed order X/Y/Z, shape) is mandatory anyway.
- Danger is pushed toward rose (#FF4F7B dark, #B01E4A light) so that it differs from the earthy sanguine brand red (dE 16 in dark).
  It is always paired with a hatch pattern or glyph.

## 9. Ideas parked
- Native vibrancy via Tauri `windowEffects` or the `window-vibrancy` crate (Sidebar material). Needs a transparent window and
  `macOSPrivateApi: true` [secondary]. Liquid Glass variants need macOS 26. Optional, and only for sidebars.
- Trackpad haptics on snap (NSHapticFeedbackManager) would need a Tauri command. Nice to have.
- WebGPU + TSL later for hatching and edges at lower cost.
