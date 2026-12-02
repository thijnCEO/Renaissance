# Aerodynamics simulation methods for an interactive desktop "virtual wind tunnel" (Renaissance)

Research date: 2026-12-01. Scope: methods, accuracy limits, compute cost, implementation complexity, licenses/versions, and portable open-source references for a Tauri + React + three.js + TypeScript (optional Rust / WebGPU) app. Items in "Inferences" are engineering reasoning or general domain knowledge that I could not tie to a fetched source in this session; treat them as such.

## 2D airfoil analysis: XFOIL, its GPL implications, and alternatives (NeuralFoil, AeroSandbox)

### Takeaway
XFOIL (GPL, v6.996 dated 1 Jan 2026) is still the reference low-speed airfoil tool, but its GPL license and Fortran codebase make direct porting into a non-GPL app problematic; NeuralFoil (MIT) reproduces XFOIL-class results in about 1–6 ms per case with about 1–4% CL/CD error vs XFOIL and never fails to converge, making it the most practical engine for Renaissance's 2D tier (it would need porting from Python/NumPy to TS/Rust, which is feasible because it's a small MLP). Both inherit XFOIL's known biases against real wind-tunnel data: lift slightly over-predicted, drag under-predicted, and weak near CLmax/separation.

### Cited Findings
- XFOIL latest listed version is **6.996**, listed 1 Jan 2026; released under the **GNU General Public License** (GPL version not stated on the page); scope is "subsonic isolated airfoils"; supports viscous or inviscid analysis with forced or free transition and transitional separation bubbles; design via full-inverse (complex mapping) and mixed-inverse (panel-based) methods; build requires Fortran 77 + C compilers. — [XFOIL home (MIT, Drela)](https://web.mit.edu/drela/Public/web/xfoil/)
- NASA airfoil-table study: XFOIL is accurate within the linear angle-of-attack range and below M 0.4, but "tends to overpredict lift and underpredict drag" unless compressible. — [Kallstrom 2022, NASA NTRS](https://ntrs.nasa.gov/api/citations/20220000003/downloads/1538_Kallstrom_011822.pdf)
- NASA/CSU wind-tunnel comparison (2025): for NACA 0012, XFOIL captured lift and drag *trends* but gave slightly lower section drag than the RANS code UNS2D and missed the drag rise at negative α; low-Re convergence problems forced changed Re/M in simulations. — [Sahragard-Monfared 2025, NASA NTRS](https://ntrs.nasa.gov/api/citations/20250000680/downloads/1773_Sahragard_Final_011725.pdf)
- A thesis attributes XFOIL drag under-prediction to under-predicted boundary-layer momentum and displacement thickness, and proposes corrections. — [NWU repository thesis](https://repository.nwu.ac.za/bitstreams/d3f3200f-387f-4e29-b5eb-c88e22e4410a/download)
- Anecdotal (low rigor): a UCI student team comparing XFOIL with a small wind tunnel saw 40–170% errors. Most likely due to test quality; shows how messy low-Re comparisons get. — [UCI poster](https://projects.eng.uci.edu/sites/default/files/2D%20Airfoil%20Validation%20Poster.pptx%20%281%29.pdf)
- **NeuralFoil** license: **MIT**. Runs in pure Python + NumPy (trained in PyTorch, inference in NumPy). Requires Python 3.10+ and AeroSandbox 4.2.4+. — [NeuralFoil GitHub](https://github.com/peterdsharpe/NeuralFoil)
- NeuralFoil mean absolute error vs XFOIL on held-out test set (CL / ln(CD) ≈ relative CD error / CM / x_tr): xxsmall 0.040 / 0.078 / 0.007 / 0.044 at 1.2 ms; medium 0.020 / 0.039 / 0.003 / 0.020 at 1.3 ms; xlarge 0.013 / 0.024 / 0.002 / 0.010 at 1.4 ms; xxxlarge 0.012 / 0.020 / 0.002 / 0.007 at 6.1 ms. XFOIL itself takes 73 ms per run and 42 min for 100k runs, vs 0.87–12 s for NeuralFoil. — [NeuralFoil GitHub](https://github.com/peterdsharpe/NeuralFoil)
- NeuralFoil outputs include CL, CD, CM, Top_Xtr, Bot_Xtr, and `analysis_confidence`, plus boundary-layer data (θ, H, u_e/V∞) and pressure distributions; N_crit and forced trips can be set. The AeroSandbox wrapper (`asb.Airfoil.get_aero_from_neuralfoil()`) extends it to "any Reynolds number" and a "truly 360 degree" α range (post-stall), useful for propeller roots/wind turbines. — [NeuralFoil GitHub](https://github.com/peterdsharpe/NeuralFoil)
- Paper: Sharpe & Hansman, "NeuralFoil: An Airfoil Aerodynamics Analysis Tool Using Physics-Informed Machine Learning," arXiv:2503.16323 (2025). The abstract says mean relative drag error is 0.37% on simple cases and up to 2.0% on a test set with post-stall/transitional cases. Speedups are 8×–1000× vs XFOIL at equal accuracy. Bounded cost "without non-convergence issues". Symmetries are built into the architecture, extrapolation to known limit cases is guaranteed, and outputs are C∞-continuous and autodiff-compatible. It also adds a new surrogate uncertainty-quantification approach. — [arXiv abstract](https://arxiv.org/abs/2503.16323)
- **AeroSandbox** license: **MIT**. It contains a VLM (tutorial and glider example), uses NeuralFoil, and interfaces with external AVL, XFLR5, XFoil, ASWING, MSES. "Design problems with tens of thousands of decision variables solve in seconds on a laptop." The README states no version number. — [AeroSandbox GitHub](https://github.com/peterdsharpe/AeroSandbox)
- No JavaScript/TypeScript/Rust port of NeuralFoil turned up in search. — [search result, none found](https://github.com/peterdsharpe/NeuralFoil)

### Inferences
- **GPL implications (not legal advice):** Translating XFOIL's Fortran to TS/Rust creates a derivative work. That would force Renaissance (or at least the distributed binary containing it) under GPL. Two common lower-risk routes: (a) ship an unmodified XFOIL binary as a separate process the app talks to over stdin/files. Many people treat this as "mere aggregation", but the boundary is debated. GPL source-offer obligations still apply to the XFOIL binary. (b) Write a clean-room implementation from the published method papers: Drela 1989, "XFOIL: An Analysis and Design System for Low Reynolds Number Airfoils"; Drela & Giles 1987 ISES integral boundary layer and e^N transition. That avoids copying code. The same reasoning applies to AVL and XFLR5 (both GPL).
- From general knowledge, XFOIL's method is a linear-vorticity panel method (about 160–200 panels), coupled to a two-equation integral boundary layer with lag-dissipation turbulence closure and an envelope e^N transition model. The viscous/inviscid system is solved simultaneously by a global Newton method, with wake displacement effects included. This is several thousand lines of numerically delicate code, so reimplementing it is a multi-month expert project. Convergence failures near stall are common, and a UI must handle them gracefully.
- **NeuralFoil port feasibility:** inference is a small fully connected network applied to the airfoil's CST/Kulfan parameters plus α, Re, N_crit, and trip locations. From memory: about 8 upper + 8 lower CST weights, LE weight, and TE thickness. Check against the source. Porting means: (1) export the MIT-licensed weights (shipped as .npz) to JSON/binary; (2) reimplement feature engineering and symmetry handling exactly as in the Python source; (3) fit CST weights to arbitrary user coordinates with a least-squares solve; (4) write golden tests against Python outputs. Estimated cost in TS is well under 1 ms per evaluation, so a full α sweep (about 100 points) is effectively instant. The 360° post-stall blending lives in AeroSandbox (MIT) and is worth porting too.
- An honest UI should show NeuralFoil's `analysis_confidence` and grey out or flag points where it is low (typically post-stall and very low Re).
- Simple fallback for NACA 4-digit wings when no ML model is loaded: thin-airfoil theory (CLα = 2π/rad, α_L0 from camber) plus an empirical CLmax and a flat-plate post-stall model (CL ≈ 2 sinα cosα, CD ≈ 2 sin²α). Accurate only in the linear range.

### Gaps
- XFOIL's exact GPL version (v2 vs v3) is not stated on its page.
- I didn't find a quantitative source for XFOIL CLmax error vs wind tunnel (generally regarded as over-predicting CLmax at low Re). The Penn State DTIC report (https://apps.dtic.mil/sti/pdfs/ADA532502.pdf) may contain it, but I didn't read it.
- NeuralFoil's exact current version and training Re/α bounds for the standalone package weren't stated.
- I did not verify NeuralFoil's validity for very low Re (< 10⁴, small drones/insects) or for thick/unusual sections.

## 3D lifting surfaces: VLM (AVL, XFLR5, OpenVSP/VSPAERO, AeroSandbox VLM, PyVLM) and lifting-line theory

### Takeaway
VLM is the right "interactive engineering" core for Renaissance. It is cheap (a dense solve on a few hundred to a few thousand panels runs in milliseconds to tens of ms) and gives good lift slope, span load, induced drag, neutral point/static margin, and stability/control derivatives for attached, low-speed flow. It is inviscid and linear, so it can't predict stall, separated flow, or bluff-body drag; viscous drag and CLmax must come from 2D section data (strip theory/NeuralFoil) or empirical buildup. AVL and XFLR5 are GPL (reference only, or external process). AeroSandbox's VLM (MIT) is the most permissively licensed portable reference.

### Cited Findings
- **AVL 3.52**, released 3 Sep 2025, GPL. Lifting surfaces use an extended vortex-lattice model with horseshoe vortices, and fuselages/nacelles a slender-body model (source + doublet lines). Outputs: forces/moments in body or stability axes, Trefftz-plane induced drag, stability derivatives (angles, rates, control deflections), trim solving (α, β, p, q, r, controls, CL/moment constraints, banked/looping flight with mass file), and eigenmode analysis with system matrices. Assumptions: rigid aircraft, quasi-steady aero, Prandtl-Glauert subsonic compressibility only. — [AVL home (MIT, Drela/Youngren)](https://web.mit.edu/drela/Public/web/avl/)
- **XFLR5**: v6.62 is stated to be the last version before the project formally closes, and users are pointed to its successor **flow5** (handles asymmetric configurations). — [SourceForge XFLR5 activity](https://sourceforge.net/p/xflr5/activity)
- XFLR5's documented limitations: VLM/panel methods assume inviscid flow. Viscous drag is obtained by interpolating 2D (XFOIL) polar data from the local lift, with no boundary-layer/inviscid interaction loop. It uses flat quad panels, uniform-strength singularities, incomplete body-wing interaction modelling, and a flat wake. — [XFLR5 limitations doc via SourceForge/Scribd](https://www.scribd.com/document/494796986/Part-IV-Limitations); XFLR5 follows GPL principles like XFOIL — [XFLR5 guidelines (Unibo thesis appendix)](https://amslaurea.unibo.it/id/eprint/29062/3/ALLEGATO_1-TESI-GIACOMO-_PIERINI-Guidelines_XFLR5.pdf)
- XFLR5 v6.33 fixed a VLM downwash error that had been twice the correct value, a reminder that even established tools carry bugs. — [XFLR5 6.33 changelog](https://mac.softpedia.com/progChangelog/XFLR5-Changelog-76783.html)
- **OpenVSP 3.45.0** (19 Jul 2025): a major VSPAERO rewrite. Components are modeled "thick or thin" instead of separate VLM/panel modes, on a polygonal (NGon) mesh. It adds a hand-coded adjoint (a solution plus 12 adjoints costs about 6 flow solutions) and an implicit stall model where "Stall is now an implicit part of the solution". Users are advised to revalidate earlier studies. — [OpenVSP blog 3.45.0](https://openvsp.org/blogs/?p=763)
- OpenVSP license: NASA Open Source Agreement (NOSA) v1.3. — [Wikipedia OpenVSP](https://en.wikipedia.org/wiki/OpenVSP); [CASRAI guide](https://casrai.org/guides/openvsp). VSPAERO's core is inviscid VLM/panel — [CASRAI guide](https://casrai.org/guides/openvsp) — with empirical viscous corrections for lifting surfaces fit to NACA 0012 data — [NASA paper (Sheridan & Pham 2021)](https://ntrs.nasa.gov/api/citations/20210017397/downloads/SheridanPham2021%200805.pdf)
- Validation evidence for VLM accuracy:
  - A VLM Trefftz-plane induced-drag result needed a calibration ("Trefftz") factor of about 1.2, roughly 20% error, to match wind-tunnel data. This is a secondary citation inside the ASU paper. — [AIAA 2020-0276 (ASU)](https://labs.engineering.asu.edu/aircraft-design/wp-content/uploads/sites/115/2023/03/AIAA2020-0276.pdf)
  - In a propeller-wing MSc thesis, VLM total drag was only right in order of magnitude, while induced drag was accurate. — [TU Delft repository](https://repository.tudelft.nl/file/File_294462ac-bfc9-4829-9082-6c6f11ccf341)
  - Low-order tools like VLM "lack the ability to predict non-linearities" seen in wind-tunnel tests of a Flying-V model. — [TU Delft repository](https://repository.tudelft.nl/file/File_04d78642-9bf2-4a83-9f51-3b1803078505)
  - AVL is useful for induced-drag *trends* vs geometry and Oswald-factor comparisons. — [HAW Hamburg (Scholz group) thesis](https://www.fzt.haw-hamburg.de/pers/Scholz/arbeiten/TextBudziak.pdf)
  - A viscous-corrected approach improved maximum-lift prediction by about 30% over the original XFLR5 in an airborne-wind-energy wing study. — [search summary of TU Delft/UCT theses](https://open.uct.ac.za/bitstreams/513b25d1-2bdb-4083-8d4c-10e63430582f/download)
- AeroSandbox (MIT) includes a VLM. — [AeroSandbox GitHub](https://github.com/peterdsharpe/AeroSandbox)

### Inferences
- **What VLM predicts well** (attached flow, moderate α, M < ~0.6 with Prandtl-Glauert): CLα of finite wings, spanwise loading, Oswald efficiency/induced drag trends, downwash at the tail, CMα and therefore the **neutral point and static margin** (NP is where dCm/dα = 0; SM = (x_NP − x_CG)/MAC), and control derivatives (Cl_δa, Cm_δe, Cn_δr). It also gives damping derivatives when run with rotation rates. This is the core data for a "will it fly stably?" check.
- **What VLM cannot do:** CLmax and stall (needs section-data coupling, e.g. nonlinear lifting line / strip theory with NeuralFoil polars, or VSPAERO's new implicit stall model); profile/skin-friction drag; separated flow; bluff bodies (fuselages, rocket bodies at high α, drones' boxy frames); thickness effects (thin-surface VLM). It also misses propeller slipstream effects (unless modeled as an actuator disk), ground effect (unless mirrored), and supersonic/transonic flow.
- **Lifting-line theory** (Prandtl, plus Weissinger / nonlinear "Anderson" iteration with 2D polars) is cheaper and, combined with NeuralFoil section data, gives a reasonable *estimate* of wing CLmax and post-stall trend for straight, moderate-aspect-ratio wings. It is poor for low aspect ratio (AR < ~4), high sweep, and delta wings, where VLM is better.
- **Compute cost (inference):** VLM builds an N×N influence matrix (Biot-Savart of horseshoe/ring vortices) and solves it with LU. N = 500 → about 0.25 M entries, solving in a few ms. N = 2,000 → 4 M entries, about 100–300 ms in JS (dense LU is O(N³/3) ≈ 2.7 GFLOP) but far faster in Rust/WASM SIMD or with Accelerate/LAPACK via Tauri's Rust side. Reusing one LU factorization across many α/β runs (only the RHS changes) makes polar sweeps and stability derivatives nearly free. That gives real-time updates while the user drags a part, at roughly 200–800 panels.
- **Implementation complexity:** a ring-vortex VLM with Trefftz-plane drag and stability derivatives by finite differences is about 1–2k lines of TS/Rust. Robustness issues to handle: panels intersecting at wing-fuselage junctions, vortex-core singularities (use a finite core/cutoff radius), wake alignment, and symmetric/asymmetric configurations.
- **Porting references by license:** AeroSandbox VLM (MIT) can be ported freely. AVL, XFLR5, and flow5 are GPL (learn from the algorithms, don't copy code). VSPAERO is NOSA 1.3, which is OSI-approved but not GPL-compatible and has its own redistribution/modification terms; review before copying code. PyVLM was not researched (see Gaps).

### Gaps
- No single authoritative percent-error figure for VLM CLα/CDi vs wind tunnel was found. Accuracy is case-dependent; typical folklore is a few percent on CLα for clean wings, but that is not sourced here.
- PyVLM's license and status were not researched.
- Current OpenVSP version after 3.45.0 (late 2026) was not confirmed. The Wikipedia figure (3.41.2, Dec 2024) is stale.
- flow5's license was not verified.
- AeroSandbox's exact current version and its lifting-line/AeroBuildup modules aren't listed in the README; see the CHANGELOG.

## Drag build-up for bodies/fuselages (component buildup, form factors, skin friction vs Re, parasite drag)

### Takeaway
The standard conceptual-design approach is CD0 = (1/S_ref) Σ Cf·FF·Q·S_wet + misc/excrescence drag, with flat-plate skin friction from local Reynolds number (laminar/turbulent), component form factors, and interference factors. It is instant to compute and typically adequate for cruise parasite drag of streamlined aircraft. It's unsuitable for bluff shapes (drone frames, blunt rocket bases) without empirical base/pressure-drag terms. OpenVSP's Parasite Drag tool is an open, NOSA-licensed reference implementation.

### Cited Findings
- Component buildup: sum component parasite drags, then add an interference factor of roughly **4–12%** of the sum (rough guide). — [Course drag analysis notes](https://webpage-a360a5.gitlab.io/pdf/11-DragAnalysis.pdf)
- The DATCOM-based approach underlies textbook methods (Roskam VI, Raymer 1992). — [Course notes (TKU)](https://mail.tku.edu.tw/095980/drag.pdf)
- The Virginia Tech FRICTION tool uses standard flat-plate skin-friction formulas plus form factors for each component's parasite drag. — [FRICTION doc](https://www.scribd.com/document/422248552/FRICTION)
- **OpenVSP Parasite Drag tool:** multiple laminar/turbulent skin-friction equations; separate form-factor equation sets for Body-type and Wing-type components (or a manual value); per-component interference factor Q. Excrescence can be added as drag counts, CD, % of geometric CD, a one-off % margin, or a fixed D/q. Atmospheres are US Standard 1976 or USAF 1966, or the user sets any two of p/ρ/T, or Re and Mach directly. Characteristic length comes from geometry, not orientation. — [NASA OpenVSP Parasite Drag Tool](https://www.nasa.gov/reference/openvsp-parasite-drag-tool)
- Lockheed "Delta Method" report covers turbulent flat-plate skin friction vs Re (curve family behind common fits). — [DTIC ADA064134](https://apps.dtic.mil/sti/pdfs/ADA064134.pdf)
- Low-Re drag notes (relevant for small drones/models). — [Notre Dame Low Re Drag](https://www.nd.edu/~ame40462/Low_Re_Drag.pdf)

### Inferences
- From standard textbook knowledge (Raymer, *Aircraft Design: A Conceptual Approach*), **not verified against the text in this session**:
  - Turbulent Cf = 0.455 / [(log10 Re)^2.58 (1 + 0.144 M²)^0.65]; laminar Cf = 1.328/√Re.
  - Wing FF = [1 + (0.6/(x/c)_m)(t/c) + 100(t/c)^4]·[1.34 M^0.18 (cos Λ_m)^0.28].
  - Fuselage FF = 1 + 60/f³ + f/400, where f = l/d.
  - Nacelle FF = 1 + 0.35/f.
  - Q ≈ 1.0–1.5 depending on junction (high-wing ≈ 1.0, nacelle close to fuselage ≈ 1.3–1.5).
  - Add upsweep, base, landing-gear, and leakage/protuberance terms (often +5–15%).

  Verify constants against the textbook or OpenVSP source before shipping.
- Reynolds number per component: Re = ρVL/μ with Sutherland's viscosity law and ISA density. A user changing altitude/speed should see Cf and CD0 update live. This doubles as a great teaching visualization ("why drag coefficient drops as you go faster").
- For rockets, the analogous open reference is OpenRocket (GPL, Barrowman-method stability + component drag including base drag). It belongs in a rocket-specific tier; not researched here.
- Implementation cost: trivial (hundreds of lines). It runs in microseconds, so it belongs in the "instant" tier. Show it as a stacked bar (skin friction by component, form/pressure, interference, misc, induced from VLM).

### Gaps
- Raymer's exact equations and constants weren't confirmed from a primary source in this session.
- No validation figures (e.g. ±X% CD0 vs flight test) were found for buildup methods.
- Bluff-body/drone-frame drag coefficients (Hoerner, *Fluid-Dynamic Drag*) weren't researched; Hoerner is copyrighted, so tabulated data would need to be paraphrased or re-derived.

## Full CFD options: GPU Lattice Boltzmann (WebGPU), SU2, OpenFOAM — local feasibility on Apple Silicon and run times

### Takeaway
GPU LBM is the only "full-field" method that can plausibly run at interactive rates on a Mac. FluidX3D benchmarks show about 400–4,600 MLUPs/s FP32 on M1–M3-class GPUs. At affordable resolutions, though, LBM can't resolve boundary layers at real aircraft Reynolds numbers, so its force numbers should be labeled qualitative or low-Re only, and its value is flow visualization and bluff-body intuition. SU2 (LGPL-2.1, v8.x) and OpenFOAM (GPL, native via community app or Multipass VM) are viable as optional, offline "external CFD" backends taking minutes to hours. FluidX3D is non-commercial-only and can't be embedded in a commercial product.

### Cited Findings
- **FluidX3D** (OpenCL LBM): "Free for non-commercial use". Apple support is "limited support also for macOS".
  - Velocity sets D2Q9/D3Q15/D3Q19/D3Q27; SRT/BGK and TRT collision; Smagorinsky-Lilly LES for high-Re stability.
  - Memory: 93 bytes/cell at FP32/FP32 and 55 bytes/cell at FP32/FP16, vs about 344 bytes/cell for a traditional FP64 D3Q19. That is about 19 M cells per GB vs about 3 M for FP64 LBM.
  - Real-time rasterized/raytraced visualization: velocity fields, streamlines, Q-criterion isosurfaces.
  - It computes forces on solid boundaries and includes Stokes-drag validation and an Ahmed-body drag example. — [FluidX3D GitHub](https://github.com/ProjectPhysX/FluidX3D)
- FluidX3D Apple Silicon throughput (MLUPs/s, FP32/FP32 | FP32/FP16S): M1 (8 CU) 384 | 758; M1 Pro 1,204 | 2,329; M1 Max 2,369 | 4,496; M2 Pro 1,195 | 2,374; M2 Max 2,405 | 4,641; M1 Ultra 4,519 | 8,418; M2 Ultra 4,629 | 8,769; M3 Ultra 4,438 | 8,174; M5 (10 CU) 800 | 1,596. — [FluidX3D GitHub](https://github.com/ProjectPhysX/FluidX3D)
- No public WebGPU *LBM* wind-tunnel project was found in this session.
  - Existing WebGPU fluid demos use Stam's stable-fluids method, e.g. indiana-dev/WebGPU-Fluid-Simulation and isjackwild/stable-fluids-in-webgpu. — [indiana-dev](https://github.com/indiana-dev/WebGPU-Fluid-Simulation); [isjackwild](https://github.com/isjackwild/stable-fluids-in-webgpu)
  - Browser LBM exists on WebGL2/WASM: AeroDyn 2D (D2Q9 NACA 0012 interactive wind tunnel), Wartets "Turbulence-sim" (WASM + WebGL2 LBM), and rafaelanderka/lattice-boltzmann-simulator (WebGL2, advection-diffusion). — [AeroDyn 2D](https://thekayrasari.github.io/projects/cfd/); [Turbulence-sim PDF](https://wartets.github.io/Wartets/lib/assets/Turbulence-sim.pdf); [rafaelanderka](https://github.com/rafaelanderka/lattice-boltzmann-simulator)
- Autodesk's JAX-LBM (KBC collision) ran a DrivAer car wind tunnel at about 317 M voxels and a NACA airfoil at about 100 M voxels. That is far beyond interactive budgets and shows what accurate LBM aerodynamics needs. — [Autodesk Research blog](https://www.research.autodesk.com/blog/accelerating-scientific-computing-with-jax-lbm)
- A 2023 ACM TOG paper describes a multi-GPU LBM "virtual wind tunnel" for high-Re turbulent flow with automatic multiresolution grids. — [catalog record](https://katalog.lib.cas.cz/KNAV/EdsRecord/edb,167304007)
- LBM accuracy on airfoils:
  - A 3D LBM-LES was validated against wind-tunnel data at Re = 191,000, α = 2–8°. Earlier LBM validations were at Re ≤ 12,000 (several α) and ≤ 42,000 (single α). — [arXiv 2302.04951](https://arxiv.org/abs/2302.04951v1)
  - At Re = 1000 on NACA 0012, force-calculation methods (momentum exchange vs volumetric) agree at low α but diverge at higher α due to poorly resolved boundaries at low grid resolution. — [arXiv 2210.10377](https://arxiv.org/pdf/2210.10377)
  - A volumetric boundary treatment gets CL and CD within 5% with only 16 cells per chord at Re = 100, but shows Cp discontinuities at cell borders (stair-step artifacts). — [arXiv 2509.05035](https://arxiv.org/pdf/2509.05035)
- **SU2**: LGPL-2.1 (official download page). v8 line ("Harrier" v8.0.0); Wikipedia lists 8.5.0 (27 Apr 2026) as stable, which is a secondary source. — [SU2 download](https://su2code.github.io/download); [Wikipedia SU2](https://en.wikipedia.org/wiki/SU2_code); [v8.5.0 notes](https://newreleases.io/project/github/su2code/SU2/release/v8.5.0)
- **OpenFOAM**: the Foundation's official macOS route is Ubuntu arm64 packages inside Canonical Multipass. A July 2026 page describes OpenFOAM 14 the same way. A community native Mac app (gerlero/openfoam-app) offers Apple Silicon builds (macOS 14+) and announced ESI v2606. ESI v2412 compiled natively on Apple Silicon with WM_LABEL_SIZE=32. — [openfoam.org macOS](https://openfoam.org/download/macos); [openfoam.org v12 macOS](https://openfoam.org/download/12-macos/); [gerlero/openfoam-app](https://awesome.ecosyste.ms/projects/github.com%2Fgerlero%2Fopenfoam-app); [CFD Online thread](https://www.cfd-online.com/Forums/openfoam-installation/253538-installing-openfoam-macos-apple-silicon-2.html)

### Inferences
- **LBM resolution vs Reynolds (core honesty issue):** lattice Re = u·L/ν with u ≈ 0.05–0.1 (lattice Mach limit) and ν ≳ 0.0005–0.005 for BGK stability. With L = 64–128 cells per chord, resolved Re comes out around 10³–10⁴. Real model aircraft (Re ~ 10⁵), drones' props, and full-size aircraft (10⁶–10⁷) need LES/wall models and many more cells. Drag in particular will be wrong (often by large factors) at interactive resolutions. Present LBM forces as "low-Re visualization estimate" unless grid-convergence is demonstrated.
- **Interactive budget estimate (derived from FluidX3D numbers):**
  - 3D on an M1 Pro-class GPU: a 256×128×128 D3Q19 grid (4.2 M cells, about 230–390 MB) at about 1,200 MLUPs/s → about 285 steps/s. One flow-through of 256 cells at u = 0.1 takes about 2,560 steps, about 9 s. Statistically steady forces need several flow-throughs, so 30–60 s per 3D case. Visualization looks "live" after a few seconds.
  - 2D D2Q9 at 1024×512 (0.5 M cells) runs thousands of steps/s, which is truly real-time and good for an airfoil smoke-tunnel view.
  - WebGPU in Tauri's WKWebView will likely be slower than native OpenCL/Metal. Mitigations: run the LBM in Rust via wgpu (Metal backend) instead of the webview, or use WebGPU's optional `shader-f16` feature for FP16 storage. Not benchmarked.
- **Implementation complexity:** a basic D3Q19 BGK/TRT LBM in WGSL (stream + collide, halfway bounce-back on a voxelized mesh, momentum-exchange force) is about 500–1,500 lines. Hard parts: voxelizing user meshes on GPU, curved/interpolated boundaries (Bouzidi), LES stability, sponge/outflow boundaries, force noise filtering, and memory limits. Prefer the esoteric-pull or AA-pattern in-place streaming to halve memory. Note that FluidX3D's Esoteric-Pull is published as a paper and can be learned from, but its code is non-commercial-only.
- **SU2/OpenFOAM as optional backend:**
  - Both need a body-fitted or snappyHexMesh-type mesh. Meshing is the hard, failure-prone part for arbitrary user geometry: snappyHexMesh for OpenFOAM, or gmsh (GPL) for SU2.
  - Typical run times (general CFD experience, unverified): 2D RANS airfoil on 50–200k cells takes about 1–5 min on an M-series CPU. 3D steady RANS on a small UAV with 2–10 M cells takes about 0.5–4 h on 8–12 cores (memory roughly 1–2 GB per M cells). Not interactive; run as background jobs with progress.
  - Licensing: SU2 (LGPL-2.1) and OpenFOAM (GPL) should run as separate executables. Shipping or auto-downloading them carries source-offer obligations.
  - SU2 is easier to bundle (single C++ binary, compressible/incompressible RANS, adjoint). OpenFOAM's Apple Silicon story relies on Multipass VMs or a community app.
- Accuracy expectations for RANS (general knowledge, unverified here): good for attached-flow CL and reasonable CD (often within about 5–10% for well-meshed cases), still unreliable for CLmax and massive separation. Transition modeling matters at low Re.

### Gaps
- No WebGPU LBM performance benchmarks or open-source WebGPU LBM codebase were found. The closest code is WebGL2/WASM; a targeted GitHub search ("webgpu lbm", "wgsl lattice boltzmann") is a next step.
- No official Apple Silicon SU2 binaries were confirmed (source builds are presumably possible).
- No concrete measured SU2/OpenFOAM run times on Apple Silicon were found.
- FluidX3D's full license text (truncated in fetch) wasn't read. Treat it as non-commercial-only.

## Flow visualization techniques for interactive use

### Takeaway
For VLM/panel tiers, flow fields can be computed analytically anywhere via Biot-Savart induced velocities, which gives smooth streamlines, smoke particles, tip-vortex visualization, downwash, and Cp coloring at negligible cost. For LBM, the velocity grid directly drives advected particles, streamlines, and Q-criterion surfaces in real time. Pressure coloring should be labeled with the method that produced it.

### Cited Findings
- FluidX3D shows the LBM-native options running real-time on GPUs: velocity-field slices, streamlines, Q-criterion isosurfaces, and flag wireframe, rasterized or raytraced. — [FluidX3D GitHub](https://github.com/ProjectPhysX/FluidX3D)
- NeuralFoil provides pressure distributions and boundary-layer quantities (θ, H, u_e/V∞) and transition locations for 2D section Cp plots and transition markers. — [NeuralFoil GitHub](https://github.com/peterdsharpe/NeuralFoil)
- XFLR5's VLM uses a flat wake, a reminder that VLM wake visualizations are idealized rather than physical rollup unless a free-wake model is used. — [XFLR5 limitations](https://www.scribd.com/document/494796986/Part-IV-Limitations)
- WebGPU stable-fluids demos (smoke/dye advection) exist as rendering references. — [indiana-dev/WebGPU-Fluid-Simulation](https://github.com/indiana-dev/WebGPU-Fluid-Simulation)

### Inferences
- **VLM streamlines:** velocity at point P = V∞ + Σ (Biot-Savart of each vortex segment). With 1,000 ring panels (4,000 segments) and 10,000 particles, that is 4×10⁷ segment evaluations per step, trivial in a WebGPU compute shader and feasible in a Rust worker. Seed particles upstream on a rake (as in a smoke tunnel), integrate with RK2/RK4, and render as three.js line or instanced trails. Use a vortex-core cutoff to avoid singular velocities near the wake sheet.
- **Pressure coloring on 3D surfaces:** VLM gives ΔCp across the lifting surface (lifting pressure), not upper/lower Cp. A panel method or strip-mapped NeuralFoil Cp gives upper/lower distributions. Label clearly ("lifting pressure (VLM)" vs "surface pressure (2D section estimate)").
- **Separation/stall indication:** VLM can't show separation directly. Use section data: where local CL exceeds the section CLmax from NeuralFoil, or where NeuralFoil indicates a separated region, paint the surface (tuft-style indicators) and grey out the vortex-induced streamlines there, with an explicit "stall estimated from 2D data" tag.
- **LBM viz:** advect particles through the velocity texture (trilinear sampling), show a vorticity/Q-criterion isosurface (marching cubes on GPU), and use a 2D slice heat map of |u| or p = ρ·c_s². All of these are cheap relative to the solver.
- **Educational overlays:** force arrows (lift, drag, weight, thrust) scaled live, CG/NP markers with static-margin bar, and an "accuracy badge" per tier.

### Gaps
- No sources on user studies of which visualizations help non-experts were researched.
- No benchmarks of three.js particle counts in a Tauri WKWebView were found.

## Flight performance and trajectory basics (3-DOF/6-DOF, power/thrust required, climb, glide) and JSBSim

### Takeaway
A point-mass 3-DOF model driven by the aero polars from the lower tiers (CL(α), CD(CL) including CD0 + induced) plus an ISA atmosphere and a thrust/power model answers most "what if" questions: required power vs speed, max climb rate, glide ratio, range/endurance, and "climb 100 m over 1 km". A 6-DOF model (JSBSim-style) adds stability and handling but needs the full derivative set (VLM provides most of it). JSBSim is LGPL-2.1 (v1.3.3) with an XML data format worth emulating.

### Cited Findings
- **JSBSim**: core library and Python module are LGPL-2.1. MATLAB interface is BSD and Unreal reference app is MIT. Latest linked release **1.3.3**.
  - Nonlinear 6-DoF. Flight control, aerodynamics, propulsion, and landing gear are configured through XML files with XSD schemas (JSBSim.xsd).
  - Earth model with rotation (Coriolis/centrifugal) and WGS84. Atmosphere: ISA 1976.
  - Bindings: C++ (`FGFDMExec`), Python (3.10–3.15 wheels), MATLAB/Simulink S-function, Unreal plugin. WASM not mentioned. — [JSBSim GitHub](https://github.com/JSBSim-Team/jsbsim)
- AVL can produce trim states, eigenmodes, and the dynamic system matrices from VLM aero, i.e. the bridge from VLM to flight dynamics. — [AVL home](https://web.mit.edu/drela/Public/web/avl/)
- OpenVSP offers US Standard Atmosphere 1976 and USAF 1966 models. — [NASA OpenVSP Parasite Drag Tool](https://www.nasa.gov/reference/openvsp-parasite-drag-tool)
- AeroSandbox is oriented toward mission/trajectory optimization (MIT). — [AeroSandbox GitHub](https://github.com/peterdsharpe/AeroSandbox)

### Inferences
- **Core equations** (standard flight mechanics; no fetched source):
  - Steady level flight: L = W → CL = 2W/(ρV²S).
  - Drag: D = ½ρV²S(CD0 + k·CL²) with k = 1/(π·e·AR), or directly from the VLM + NeuralFoil polar.
  - Power required: P_req = D·V. Thrust/power available comes from the motor/prop or engine model, which needs prop efficiency η_p(J) (prop data could come from a blade-element model using NeuralFoil sections).
  - Rate of climb: ROC = (P_avail − P_req)/W. Climb gradient sinγ = (T − D)/W.
  - Best glide: L/D_max = 1/(2√(CD0·k)) at CL = √(CD0/k).
  - Min sink is at CL = √(3·CD0/k).
  - Electric endurance and range: battery energy / P_req, with efficiencies.
- **Worked example for "climbs 100 m over 1 km":** gradient 0.1 → γ ≈ 5.7°, sinγ ≈ 0.0995. Extra power needed ≈ W·V·sinγ. For a 1.5 kg drone at 15 m/s: 1.5·9.81·15·0.0995 ≈ 22 W on top of level-flight power. The UI should present the answer in exactly this form ("you need +22 W; your motor has X W spare → yes/no; time ≈ 67 s, energy ≈ Y Wh").
- **Altitude effects:** ISA density ρ(h) (troposphere: T = 288.15 − 0.0065h, p = 101325·(T/288.15)^5.2559) changes required speed (V ∝ 1/√ρ), Reynolds number (feeds back into skin friction and NeuralFoil polars), and engine/prop thrust. Implementing ISA 1976 to 86 km is about 100 lines.
- **Model hierarchy:**
  - 3-DOF point-mass (longitudinal: x, h, V, γ, mass) for performance and trajectories. It's cheap, robust, and easy to explain.
  - Linearized 6-DOF modes (short period, phugoid, dutch roll, spiral, roll subsidence) from VLM derivatives plus inertia from the parts' mass model, giving "stability" answers.
  - Full nonlinear 6-DOF (quaternions, RK4 at 100–1000 Hz) for interactive flying, with aero from lookup tables generated by sweeping the VLM/NeuralFoil tiers over α, β, controls. This mirrors JSBSim's table-driven approach.
  - Rockets need variable mass, thrust curves, and Barrowman-style stability. OpenRocket (GPL) is the reference; not researched here.
- **JSBSim usage options:**
  - (a) Emulate its XML aero format (coefficient functions/tables) for import/export interoperability without code linkage.
  - (b) Call it as a separate process or dynamically linked library. LGPL-2.1 permits dynamic linking from proprietary code if users can replace the library; static linking or a WASM bundle is trickier.
  - (c) Re-implement a simpler 6-DOF in TS/Rust using JSBSim as a validation reference.

### Gaps
- JSBSim 1.3.3's release date wasn't shown, and whether a WASM/emscripten build exists wasn't confirmed.
- Propeller performance modeling (blade element momentum, open tools like QPROP (GPL) / XROTOR) wasn't researched but is essential for drones and props.
- AeroSandbox's dynamics module details (point-mass and rigid-body classes) weren't confirmed from the README.

## Recommendation: tiered architecture and what each tier should display

### Takeaway
Build four tiers sharing one geometry model and one atmosphere/units core. Each tier states its validity envelope and confidence on screen.

| Tier | Methods | Latency | Display |
|---|---|---|---|
| 0 "Instant" | Component drag buildup + ISA + thin-airfoil/lifting-line + NeuralFoil sections + 3-DOF performance | < 50 ms, every edit | Live numbers |
| 1 "Engineering" | VLM (ported from MIT AeroSandbox concepts / clean-room) + NeuralFoil strip coupling for viscous drag and stall estimate + stability derivatives + linear modes | 10–500 ms | Live or on release of drag |
| 2 "Visual CFD" | GPU LBM via Rust/wgpu or WebGPU | Seconds to a minute | Qualitative/low-Re flow field and bluff-body intuition |
| 3 "External CFD" | SU2 or OpenFOAM as optional, separately installed, background jobs | Minutes to hours | Highest fidelity, explicitly the reference |

### Cited Findings
- Speed and accuracy anchors for the tiers:
  - NeuralFoil: about 1–6 ms per case with about 1–4% error vs XFOIL. — [NeuralFoil GitHub](https://github.com/peterdsharpe/NeuralFoil)
  - XFOIL is accurate in the linear range but over-predicts lift and under-predicts drag. — [Kallstrom 2022](https://ntrs.nasa.gov/api/citations/20220000003/downloads/1538_Kallstrom_011822.pdf)
  - VLM lacks nonlinear/stall prediction. — [TU Delft](https://repository.tudelft.nl/file/File_04d78642-9bf2-4a83-9f51-3b1803078505)
  - VLM induced-drag calibration factors around 1.2 have been needed. — [AIAA 2020-0276](https://labs.engineering.asu.edu/aircraft-design/wp-content/uploads/sites/115/2023/03/AIAA2020-0276.pdf)
  - LBM GPU throughput on Apple M-series is 384–4,629 MLUPs/s FP32. — [FluidX3D](https://github.com/ProjectPhysX/FluidX3D)
  - SU2 is LGPL-2.1. — [SU2 download](https://su2code.github.io/download)
  - OpenFOAM on Mac runs via Multipass or a community native app. — [openfoam.org macOS](https://openfoam.org/download/macos); [gerlero/openfoam-app](https://awesome.ecosyste.ms/projects/github.com%2Fgerlero%2Fopenfoam-app)
- License map:
  - MIT: NeuralFoil and AeroSandbox — free to port. — [NeuralFoil](https://github.com/peterdsharpe/NeuralFoil); [AeroSandbox](https://github.com/peterdsharpe/AeroSandbox)
  - GPL: XFOIL, AVL, XFLR5 — reference/external process only. — [XFOIL](https://web.mit.edu/drela/Public/web/xfoil/); [AVL](https://web.mit.edu/drela/Public/web/avl/)
  - NOSA 1.3: OpenVSP — [Wikipedia](https://en.wikipedia.org/wiki/OpenVSP)
  - LGPL-2.1: JSBSim, SU2 — [JSBSim](https://github.com/JSBSim-Team/jsbsim); [SU2](https://su2code.github.io/download)
  - Non-commercial: FluidX3D — [FluidX3D](https://github.com/ProjectPhysX/FluidX3D)

### Inferences
- **Tier 0, Instant:**
  - Show: CD0 breakdown bar (skin friction per part, form, interference, misc), CL needed for level flight at the chosen altitude/speed, stall speed (from CLmax estimate), L/D, power/thrust required vs speed curve with available power overlaid, max ROC, best-glide speed, and the "what-if climb" answer.
  - Badge: "Estimate: handbook methods, typically ±20–30% on drag" (the percentage is a judgment, not sourced; calibrate against Tier 3/known aircraft during development).
- **Tier 1, Engineering (the default "wind tunnel" view):**
  - Show: CL/CD/CM vs α polars, spanwise lift distribution with section CLmax overlay (stall onset location), induced vs profile drag, neutral point and static margin bar with "stable/unstable" plain-language verdict, control effectiveness, dynamic modes as friendly descriptions ("gentle phugoid, 30 s period").
  - Streamlines and tip vortices from Biot-Savart, and a lifting-pressure colormap.
  - Badge: "Valid for attached flow below ~stall, low speed (M < 0.5). Stall is estimated from 2D section data."
  - Show NeuralFoil `analysis_confidence`, and hatch regions past CLmax.
- **Tier 2, Visual CFD (LBM):**
  - Show: animated smoke/particles, vorticity isosurfaces, velocity/pressure slices, separation and wake behind bluff bodies, and force *trends* with a running-average plot and convergence indicator.
  - Badge: "Simulated at effective Re ≈ N (your real Re is M). Forces are qualitative." Display grid resolution and cells-per-chord. Offer 2D airfoil LBM mode (real-time) and 3D mode (tens of seconds).
  - Implement in Rust + wgpu (Metal) for performance and to stay outside the webview, or WGSL in-webview if a pure-web build is a goal.
- **Tier 3, External CFD:**
  - Export STL/mesh plus case files; run SU2 (preferred: single binary, LGPL, RANS + transition options) or OpenFOAM (Multipass/community app) as a user-installed tool. Stream residuals, then import forces and surface Cp.
  - Badge: "RANS CFD: reference quality for attached flow; check mesh convergence."
  - Also allow importing measured/wind-tunnel data to overlay.
- **Cross-tier honesty mechanisms:** each result card shows which tier produced it, the validity envelope (Re range, α range, Mach), and a confidence indicator. When the operating point leaves the envelope (e.g. α beyond stall in Tier 1, Re < 10⁴ for NeuralFoil, Mach > 0.5), show a warning and suggest the next tier. Keep a regression suite: NACA 0012/2412/4412 2D polars vs published data and XFOIL, a rectangular AR-8 wing vs theory/VLM references, and a known RC aircraft (or Cessna 172 via JSBSim data) for performance.
- **Build order:** (1) ISA + units + drag buildup + 3-DOF performance; (2) NeuralFoil port with golden tests; (3) VLM + stability + Biot-Savart viz; (4) VLM–NeuralFoil coupling (strip theory / nonlinear lifting line) for stall; (5) 2D LBM; (6) 3D LBM; (7) SU2 export/run. Tiers 0–1 deliver most user value. Tier 2 is mostly for "wow" and intuition. Tier 3 is for power users.

### Gaps
- No quantitative cross-tier validation for a single reference aircraft was found. Renaissance would need to generate its own (e.g. compare tiers on a public wind-tunnel dataset such as NASA's Cessna 210 / OpenVSP validation models mentioned in the [OpenVSP forum](https://groups.google.com/g/openvsp/c/gadrLmEAZ78)).
- Accuracy percentages quoted in badges are judgments to be calibrated, not sourced figures.
- WebGPU-in-WKWebView performance for LBM within Tauri is unbenchmarked.
