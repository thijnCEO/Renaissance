# Thermal estimation methods for Renaissance (aircraft, drones, electronics enclosures)

Note on sourcing: items under "Cited Findings" were checked against a fetched page or search result in this session. Items under "Inferences" that give standard textbook formulas or values (Incropera/Cengel-level material) are marked **[textbook, not re-verified]**. They are widely used, but the report writer should treat them as unverified in this session's sourcing.

## 1. Lumped-capacitance / RC network modelling (Biot validity, auto-building from an assembly, steady + transient solve, nonlinear radiation)

### Takeaway
Model every part, or every part segment, as a node with heat capacity C = m·cp. Connect nodes with conductances G (W/K) for conduction, contact, convection, and linearized radiation. Solve steady state as a sparse linear system G·T = Q, repeating Picard/Newton passes for the radiation and h(T) nonlinearity. Solve transients with implicit (backward) Euler. This is the same node-and-conductor method spacecraft thermal tools use, and it runs fast enough for interactive TypeScript. Lumping is valid per node when Bi = h·Lc/k < 0.1. When Bi is larger, split the part into more nodes.

### Cited Findings
- No single fetched source in this session laid out the full RC-network method. The method itself is standard (see Inferences). The pieces that were checked are the conductor types used in industry solvers. CalculiX models convective boundary flux as q = h(T − T0) via `*FILM` and radiative flux via `*RADIATE` with a surface emissivity and an ambient temperature. — [CalculiX ccx 2.7 manual (MIT mirror)](https://web.mit.edu/calculix_v2.7/CalculiX/ccx_2.7/doc/ccx/node132.html); [FreeCAD FEM CalculiX wiki](https://wiki.freecad.org/FEM_CalculiX)
- In CalculiX, `*HEAT TRANSFER` starts a thermal-only step, and leaving out `STEADY STATE` makes the step transient. This is the same steady/transient split the app needs. — [CalculiX manual](https://web.mit.edu/calculix_v2.7/CalculiX/ccx_2.7/doc/ccx/node132.html)

### Inferences
- **Biot criterion [textbook, not re-verified]:** Bi = h·Lc/k_solid, with Lc = V/A_s. Treat a node as isothermal if Bi < 0.1. Typical numbers:
  - A 2 mm aluminium plate (k ≈ 150 W/m·K) with h = 50 W/m²K gives Bi ≈ 7×10⁻⁴, so lumping is fine.
  - A 2 mm PLA wall (k ≈ 0.13) gives Bi ≈ 0.4 for the same h, which fails. A thin plastic or foam wall is still usually fine as a single **through-wall resistance** R = t/(k·A) between an inner and an outer surface node.
  - A Li-ion cell is anisotropic, with radial k only 0.2–8 W/m·K (see §5). Through-cell gradients of several K can occur at high C-rates. Consider a core node plus a surface node per cell or pack.
- **Node types the auto-builder should create** (proposed design):
  1. One **solid node** per part. For a hollow shell, use an *inner-surface* node and an *outer-surface* node joined by G_wall = k·A/t. The capacitance can be split 50/50 between them, or put on one node if Bi_wall < 0.1.
  2. One **air node** per enclosed cavity. Detect it as a closed shell containing parts. C_air = ρ_air·V·cp, which is tiny, so treat it as quasi-steady or keep it in the matrix since implicit Euler handles stiffness.
  3. One **ambient boundary node** with fixed T (ISA static or recovery temperature, see §2), one **sky/space radiation sink** node, and optionally a **ground** node.
  4. **Heat sources** Q_i(t) attached to their component nodes (battery, motor, ESC, engine).
- **Conductor (edge) types:**
  - Conduction through a solid bar or plate: G = k·A/L.
  - Contact between touching parts: G = h_c·A_contact (§5).
  - Convection from a surface to a fluid node: G = h·A_s (h from §2 correlations).
  - Radiation: G_rad = ε_eff·σ·A·F·(T_i² + T_j²)(T_i + T_j), which is the linearized form re-evaluated every iteration. An alternative is to keep σεAF(T_i⁴ − T_j⁴) and use Newton with Jacobian 4σεAF·T³.
  - In-cavity radiation between two large parallel or enclosing surfaces: ε_eff = 1/(1/ε₁ + A₁/A₂·(1/ε₂ − 1)) **[textbook, not re-verified]**.
- **Steady state:** assemble the symmetric sparse matrix K (each G_ij is added to K_ii and K_jj and subtracted from K_ij). Move fixed-T boundary nodes to the RHS. Solve K·T = Q. For under ~10³ nodes, dense LU or Cholesky in TypeScript is fine. For larger models, conjugate gradient with a Jacobi preconditioner. Iterate (Picard) on G_rad(T) and h(T) until max|ΔT| < 0.01 K, typically 5–20 iterations. Use relaxation of 0.5–0.7 if it oscillates.
- **Transient:** implicit Euler: (C/Δt + K(Tⁿ⁺¹))·Tⁿ⁺¹ = C/Δt·Tⁿ + Q(tⁿ⁺¹) + boundary terms. Do 1–3 Picard passes per step with the radiation and h coefficients lagged.
  - Implicit Euler is unconditionally stable, so Δt = 1–10 s works for a 20 min flight (120–1200 steps), interactive in the browser.
  - The explicit-Euler stability limit is Δt < min(C_i/ΣG_ij). Air and thin-foil nodes make that limit tiny, which is why implicit is preferred.
  - Crank–Nicolson is more accurate but can ring on stiff air nodes.
- **Time-to-limit:** while stepping, record the first t where T_i ≥ T_max,i. Interpolate linearly between steps.
- **Mass-weighted sanity check:** the steady-state energy balance, sum of Q in = sum of heat to ambient, should close to under 0.1%. This is a useful built-in check.

### Gaps
- I did not fetch a NASA or ESA source on how SINDA/FLUINT or ESATAN-TMS build networks. Their documentation is commercial or restricted. The method described above is standard, but no specific citation from this session backs it.
- No published guidance was found on automatic cavity detection from CAD/mesh assemblies. This is a design problem for Renaissance.

## 2. Convection correlations and air properties vs altitude

### Takeaway
Use h = Nu·k_air/L with:
- flat-plate laminar or turbulent correlations for skins in airflow,
- Churchill–Bernstein for cylinders (motors, booms, cells) in cross-flow,
- Churchill–Chu for natural convection on vertical surfaces, plus the horizontal-plate set,
- a simple enclosure correlation, or a floor of h ≈ 2–5 W/m²K, for internal cavity air.

Evaluate air properties at the film temperature T_f = (T_s + T_∞)/2 and the local pressure. Altitude lowers density, which lowers Re (forced) and Ra ∝ ρ² (natural), and so lowers h.

### Cited Findings
- **Churchill–Bernstein (cylinder in cross-flow), average Nu_D:**
  Nu = 0.3 + 0.62·Re^½·Pr^⅓ / [1 + (0.4/Pr)^⅔]^¼ · [1 + (Re/282000)^⅝]^⅘
  - Valid for Re·Pr ≥ 0.2.
  - About ±20% accuracy.
  - Properties at film temperature.
  — [Wikipedia: Churchill–Bernstein equation](https://en.wikipedia.org/wiki/Churchill%E2%80%93Bernstein_equation)
- The open-source Python `ht` library notes that Churchill–Bernstein may underestimate heat transfer in some cases. — [ht conv_external docs](https://ht.readthedocs.io/en/latest/_modules/ht/conv_external.html)
- **Flat plate, laminar, isothermal:** local Nu_x = 0.332·Re_x^½·Pr^⅓, average Nu_L = 0.664·Re_L^½·Pr^⅓ (Pr > 0.6). — [Wikipedia: Nusselt number](https://en.wikipedia.org/wiki/Nusselt_number)
- **Natural convection, vertical plate (Churchill–Chu):**
  - Full range: Nu_L = {0.825 + 0.387·Ra^⅙ / [1 + (0.492/Pr)^(9/16)]^(8/27)}² for Ra < 10¹².
  - Laminar: Nu_L = 0.68 + 0.67·Ra^¼ / [1 + (0.492/Pr)^(9/16)]^(4/9) for 10⁻¹ < Ra < 10⁹.
  — [Wikipedia: Nusselt number](https://en.wikipedia.org/wiki/Nusselt_number)
- **Horizontal plates** (characteristic length L = A_s/P):
  - Hot surface facing up (or cold facing down): Nu = 0.54·Ra^¼ for 10⁴–10⁷, and 0.15·Ra^⅓ for 10⁷–10¹¹.
  - Hot surface facing down (or cold facing up): Nu = 0.27·Ra^¼ for 10⁵–10¹⁰.
  — [Wikipedia: Nusselt number](https://en.wikipedia.org/wiki/Nusselt_number)
- **Sphere, forced (Faeth form):** Nu_D = 2 + 0.555·Re^½·Pr^⅓·[1 + 1.232/(Re·Pr^(4/3))]^½ for Re_D < 1800. — [Wikipedia: Nusselt number](https://en.wikipedia.org/wiki/Nusselt_number)
- **Internal ducts (cooling channels):**
  - Dittus–Boelter: Nu = 0.023·Re^0.8·Pr^n (n = 0.4 heating, 0.3 cooling), for 0.6 ≤ Pr ≤ 160, Re ≳ 10⁴, L/D ≳ 10.
  - Gnielinski: Nu = (f/8)(Re − 1000)Pr / [1 + 12.7(f/8)^½(Pr^⅔ − 1)], with f = (0.79·ln Re − 1.64)⁻², for 3000 ≤ Re ≤ 5×10⁶ and 0.5 ≤ Pr ≤ 2000.
  — [Wikipedia: Nusselt number](https://en.wikipedia.org/wiki/Nusselt_number)
- **Air viscosity, Sutherland's law:** μ = 1.458×10⁻⁶·T^1.5/(T + 110.4) kg/(m·s), with T in K. — [CFD-Online wiki: Sutherland's law](https://ftp.cfd-online.com/Wiki/Sutherland_law); [Cambridge aerothermal notes](https://www-mdp.eng.cam.ac.uk/web/library/enginfo/aerothermal_dvd_only/aero/fprops/propsoffluids/node5.html)
- Sutherland's law has errors above 10% below about 110 K and agrees reasonably with other models from about 110 to 1000 K. That range covers everything in the atmosphere. — [arXiv 2408.02933 appendix](https://arxiv.org/pdf/2408.02933)
- **Air thermal conductivity:** a practical shortcut is k = μ·cp/Pr with Pr ≈ 0.72 for air, which assumes constant Pr. — [CFD-Online forum](https://cfd-online.com/Forums/main/2824-equations-viscosity-thermal-conductivity.html); a Sutherland-type form for k is given in [COMSOL CFD docs](https://doc.comsol.com/6.4/doc/com.comsol.help.cfd/cfd_ug_fluidflow_high_mach.08.46.html)

### Inferences
- **Turbulent and mixed flat plate [textbook, not re-verified; Incropera]:**
  - Average mixed (laminar to turbulent, Re_x,c = 5×10⁵): Nu_L = (0.037·Re_L^0.8 − 871)·Pr^⅓ for 0.6 < Pr < 60 and 5×10⁵ < Re_L ≤ 10⁸.
  - Fully turbulent from the leading edge: Nu_L = 0.037·Re_L^0.8·Pr^⅓.
  - Local turbulent: Nu_x = 0.0296·Re_x^0.8·Pr^⅓.
  - Recommended default for airframe skins: assume turbulent from the leading edge (conservative-high h). Engine and propeller wash and surface roughness trip the boundary layer early.
- **Horizontal cylinder, natural convection (Churchill–Chu) [textbook, not re-verified]:** Nu_D = {0.60 + 0.387·Ra_D^⅙ / [1 + (0.559/Pr)^(9/16)]^(8/27)}² for Ra_D ≤ 10¹².
- **Sphere, natural convection (Churchill) [textbook]:** Nu_D = 2 + 0.589·Ra^¼ / [1 + (0.469/Pr)^(9/16)]^(4/9) for Ra ≤ 10¹¹ and Pr ≥ 0.7.
- **Enclosed cavity air [textbook, not re-verified]:**
  - Rectangular cavity heated from the side: use Catton/Berkovsky–Polevikov, Nu_L = 0.22·(Pr/(0.2 + Pr)·Ra)^0.28·(H/L)^(−¼) (2 < H/L < 10, Ra < 10¹⁰), or the simpler 0.18 form for 1 < H/L < 2.
  - Cavity heated from below: Nu ≈ 0.069·Ra^⅓·Pr^0.074 (Globe–Dropkin, 3×10⁵ < Ra < 7×10⁹).
  - Below Ra ≈ 1708 (horizontal) or ~10³ (vertical) the air is conduction-only, Nu = 1, i.e. k_air/gap.
  - For a drone fuselage with small, cluttered gaps, a pragmatic default is h_internal = 2–5 W/m²K per wetted surface into a single air node. Add a forced-flow option (fan or ram air) with h from flat-plate or duct correlations.
- **Rayleigh and Grashof [textbook]:** Ra = g·β·ΔT·L³/(ν·α), with β = 1/T_f (ideal gas), ν = μ/ρ, α = k/(ρ·cp). Because ρ = p/(R·T), Ra ∝ p² at fixed T. At 10 km (p ≈ 26.5 kPa, about 0.26 of sea level), Ra drops to about 7% of the sea-level value and natural-convection h drops by about (0.07)^¼ ≈ 0.51 in the laminar regime. Forced-convection h scales with Re^0.5–0.8, i.e. (ρ·V)^0.5–0.8.
- **ISA [standard atmosphere; values standard, not re-fetched here]:**
  - Troposphere (h < 11 km): T = 288.15 − 0.0065·h, p = 101325·(T/288.15)^5.2559.
  - Lower stratosphere (11–20 km): T = 216.65 K, p = 22632·exp(−(h − 11000)/6341.6).
  - Air properties: cp ≈ 1005 J/kg·K, R = 287.05 J/kg·K, Pr ≈ 0.71–0.72, k(300 K) ≈ 0.026 W/m·K.
- **Adiabatic wall / recovery temperature:** in flight the effective ambient for convection is T_aw = T_∞·(1 + r·(γ − 1)/2·M²), with recovery factor r ≈ Pr^½ ≈ 0.85 (laminar) or Pr^⅓ ≈ 0.89 (turbulent) **[textbook]**. This matters only above roughly M 0.3. At 50 m/s it adds ~1 K. At M 0.8 it adds ~25 K.
- **Low-speed floor:** for hover or near-zero airspeed, use h = max(h_forced, h_natural), or combine them as h = (h_f³ + h_n³)^⅓ (Churchill mixed-convection blending **[textbook]**). Drone propwash over motors and arms: use the propeller induced velocity, v_i = sqrt(T/(2ρA_disk)), as the airspeed for the motor cylinder correlation. This is a reasonable engineering proxy, not validated here.
- **Typical h magnitudes for UI sanity checks [textbook]:** free air convection 2–25 W/m²K; forced air 25–250 W/m²K.

### Gaps
- No primary turbulent flat-plate or enclosure correlation was fetched in this session. The textbook forms above should be spot-checked against Incropera Ch. 7 and 9.
- No source was found on convection inside drone or UAV fuselages, or on motor-in-propwash h specifically. Empirical drone motor thermal papers would be needed.

## 3. Radiation: emissivity, view factors, solar heating at altitude

### Takeaway
Store two optical properties per surface finish: IR emissivity ε and solar absorptivity α_s. Solar load = α_s·S·A_projected·cos θ, with S ≈ 1361 W/m² above the atmosphere. Cap at roughly 1000–1100 W/m² near the ground on a clear day. Radiation exchange to the environment is ε·σ·A·(T⁴ − T_sky⁴). Use view factor F = 1 for convex external surfaces. Use the enclosure formula for internal cavities.

### Cited Findings
- **Total solar irradiance:** 1360.8 ± 0.5 W/m² at 1 AU, measured by SORCE/TIM at the 2008 solar minimum. This is lower than the older 1365.4 ± 1.3 W/m² value because of calibration, not a change in the Sun. — [Kopp & Lean 2011 via NASA ESPO](https://espo.nasa.gov/node/30086); [Greg Kopp TSI page](https://spot.colorado.edu/~koppg/TSI/); [Nature Climate Change](https://www.nature.com/articles/nclimate1039)
  - Note: one search summary called 1361 a "pre-2011 benchmark". That is wrong. 1361 W/m² is the rounded Kopp & Lean value and is what current literature uses ([ar5iv 1306.2770](https://ar5iv.arxiv.org/html/1306.2770) cites ~1361 W/m² for the present-day Sun).
- **Emissivity, solar absorptivity:**
  - Anodized aluminium: ε ≈ 0.77, α_s ≈ 0.14. Coloured or black anodize: ε ≈ 0.82–0.87.
  - Highly polished aluminium: ε ≈ 0.039–0.057, α_s ≈ 0.10–0.40.
  - White paint: ε ≈ 0.9 (coatings 0.82–0.92), α_s ≈ 0.25–0.40. White ZnO-type paint: α_s 0.12–0.18.
  - Black paint: ε ≈ 0.80 (enamel) to 0.93 (silicone), black matte α_s ≈ 0.95.
  - Unoxidized carbon: ε ≈ 0.81.
  — [Engineering Toolbox emissivity](https://www.engineeringtoolbox.com/amp/emissivity-coefficients-d_447.html); [Engineering Toolbox absorptivity](https://engineeringtoolbox.com/amp/radiation-surface-absorptivity-d_1805.html); [Design1st emissivity table](https://www.design1st.com/Design-Resource-Library/engineering_data/ThermalEmissivityValues.pdf)
- Sources disagree. Anodized aluminium ε spans about 0.77–0.87 and white paint α_s spans 0.12–0.40. White paint is a strong IR emitter while reflecting visible light. — same sources as above; [Wikipedia: Greybody](https://wikipedia.com/wiki/Greybody)
- The authoritative compilation of spacecraft finishes is Gilmore, *Spacecraft Thermal Control Handbook*, Vol. I, Ch. 4 "Thermal surface finishes". It is a commercial reference and was not fetched. — [GlobalSpec listing](https://www.globalspec.com/reference/26422/203279/chapter-4-thermal-surface-finishes)

### Inferences
- **Suggested default optical table** (combining the cited values with common practice; CFRP value uncited):

  | Finish | ε (IR) | α_s |
  |---|---|---|
  | Bare / machined aluminium | 0.05–0.10 (use 0.09) | 0.2–0.4 |
  | Clear anodized aluminium | 0.77 | 0.14–0.35 |
  | Black anodized aluminium | 0.85 | 0.65–0.88 *(uncited)* |
  | White paint | 0.90 | 0.25 |
  | Black paint | 0.90 | 0.95 |
  | CFRP (bare or clear-coat) | 0.85 *(uncited; carbon ≈ 0.81 cited)* | 0.9 |
  | Painted or gelcoat GFRP | 0.9 | per paint colour |
  | Plastics PLA/ABS/PETG | 0.9 *(uncited, typical of polymers)* | colour-dependent, 0.3 (white) to 0.9 (black) |
  | Wood | 0.9 | 0.6 |

  Flag every uncited value in the app as "typical".
- **Solar at altitude:** the direct beam at the surface with the sun overhead, clear sky, is typically ~1000 W/m² **[common value, not fetched]**. It rises toward 1361 W/m² with altitude as air mass falls. A simple engineering model is S(h) ≈ 1361·0.7^(AM^0.678) (Meinel air-mass model, **[not fetched]**) with AM corrected for pressure, AM·p/p₀.
- Solar load on a body: Q = α_s·S·A_proj, where A_proj is the silhouette area normal to the sun vector. three.js can compute A_proj by rendering an orthographic silhouette from the sun direction and counting pixels, or by summing max(0, n·s)·A over outward faces of a convex hull. Add albedo (~0.3·S from below, **[not fetched]**) as an option.
- **Sky temperature for radiative cooling:** in flight a simple choice is T_sky ≈ T_ambient. That is conservative, since it means no net sky cooling. An advanced option is T_sky ≈ 0.0552·T_amb^1.5 (Swinbank clear-sky, **[not fetched]**). Night-time radiative cooling below ambient is a second-order effect for powered drones.
- **View factors:** for external surfaces of a convex vehicle, F = 1 to the environment. For components inside a cavity, model radiation to the cavity wall node with the two-surface enclosure ε_eff (§1). Full Monte-Carlo or hemicube view factors are a later option. three.js raycasting could compute them.

### Gaps
- No primary measured ε or α_s for CFRP, GFRP, 3D-print plastics, or wood was found in this session.
- MLI effective emittance values could not be pinned down. See §5.

## 4. Heat sources: Li-ion batteries, BLDC motors, ESCs, combustion engines

### Takeaway
- **Battery:** Q = I²·R_int + I·T·(dU/dT), the Bernardi simplification. The reversible term is small at drone C-rates and can be an advanced option.
- **Motor:** Q = I²·R_winding(T) + iron/no-load loss (≈ V·I₀ as a first approximation), or simply P_elec·(1 − η_motor).
- **ESC:** Q = P_in·(1 − η_ESC).
- **Combustion engine:** about one third of fuel energy goes to shaft power. The rest is split roughly equally between exhaust and coolant/cylinder heat.

### Cited Findings
- **Bernardi model:** heat generation has an irreversible term (ohmic plus overpotential losses) and a reversible entropic term proportional to the entropic coefficient ∂U_OC/∂T. That coefficient relates to entropy change via dU/dT = ΔS/(nF). The model needs only terminal voltage, current, and OCV. — [Giammichele et al. 2024 (UnivPM)](https://iris.univpm.it/bitstream/11566/328234/3/Giammichele_Evaluation-influence-lithium-ion-battery_Post-print_2024.pdf); [arXiv 2111.01776](https://pdf.arxiv.org/pdf/2111.01776); [IIETA cylindrical cell paper](https://www.iieta.org/journals/ti-ijes/paper/10.18280/ti-ijes.652-412)
- Some studies argue the entropic term can noticeably affect heat generation and should not be treated as constant over SoC. — [Giammichele et al. 2024](https://iris.univpm.it/bitstream/11566/328234/3/Giammichele_Evaluation-influence-lithium-ion-battery_Post-print_2024.pdf); [J. Electrochem. Soc. calorimetry](https://doi.org/10.1149/1945-7111/aba96b)
- **Cell specific heat:**
  - Literature range: 800–1100 J/kg·K.
  - Generic at 30–40 °C, 50% SoC: NCA 830, NMC 1040, LFP 1130 J/kg·K.
  - Sony US-18650 NCA: 825/835/848 J/kg·K at 0/50/100% SoC.
  - Large-format LFP: 900–1100 J/kg·K.
  - cp rises with temperature.
  — [Battery Design: specific heat of Li-ion cells](https://www.batterydesign.net/specific-heat-capacity-of-lithium-ion-cells/) (citing Maleki et al. 1999 JES; Murashko et al. 2020 IJHMT)
- Another measurement: 0.96 ± 0.02 J/g·K at 2.75 V OCV and 1.04 ± 0.02 J/g·K at 3.75 V. — [OSTI: Thermal properties of Li-ion battery and components](https://www.osti.gov/biblio/345380)
- **Cell thermal conductivity** (active layers): in-plane 15–160 W/m·K, through-plane 0.2–8 W/m·K. — [Battery Design](https://www.batterydesign.net/specific-heat-capacity-of-lithium-ion-cells/)
- **BLDC losses:**
  - Copper loss = I²·R_w. Winding resistance rises about 0.4%/°C (copper α ≈ 0.004/°C), so losses grow as the motor heats.
  - Iron loss (eddy plus hysteresis) can be roughly estimated as V·I₀ (no-load current).
  - Smaller motors have a larger copper-loss share.
  - Copper loss dominates at high torque. Iron loss dominates at high speed.
  — [Dronetrest: brushless motor theory](https://www.dronetrest.com/t/basic-theory-of-the-workings-of-a-motor/564); [Rohm TechWeb](https://techweb.rohm.com/product/motor/motor-library/comics/19787/); [Oriental Motor blog](https://blog.orientalmotor.com/technical-manual-series-technologies-used-with-brushless-motors-part-ii)
- **Combustion engine heat balance:**
  - Brake power is about one third of fuel energy. An SAE 1963 heavy-duty paper gives 33% brake power, with the remaining 67% going to jacket water, exhaust, and radiation.
  - Lecture notes: brake ~20–30%, coolant ~30%, exhaust ~30–35%.
  - Another reference: shaft 25–40%, coolant 10–30%.
  - Higher load shifts the split toward exhaust.
  — [SAE 630331](https://saemobilus.sae.org/papers/heat-balance-cooling-heavy-duty-engines-630331); [FAMU-FSU engine heat transfer notes](https://web1.eng.famu.fsu.edu/~shih/propulsion/lecture%20notes/Engine%20Heat%20Transfer.pdf); [IUST IJAE paper](https://isc11.iust.ac.ir/ijae/article-1-443-en.pdf)

### Inferences
- **Battery implementation:**
  - Q_cell = I²·R_dc(T, SoC) + I·T·dU/dT. Sign convention: I > 0 on discharge, and dU/dT is often −0.1 to +0.1 mV/K, **[not fetched]**.
  - Default: drop the entropic term, or add a constant 0.05·I²R margin.
  - Use R_pack = R_cell·N_series/N_parallel, plus interconnect and wiring resistance.
  - Pack heat over a flight: E_loss ≈ ∫I²R dt. Adiabatic temperature rise ΔT ≈ E_loss/(m·cp), a useful "worst case, no cooling" headline number.
- **Typical cell DC internal resistance [not found in sources this session; common datasheet ranges, flag uncertain]:**
  - Power 18650/21700 cells: ~10–25 mΩ.
  - Energy 18650: ~30–60 mΩ.
  - LiPo RC pouch cells: ~2–10 mΩ per cell for 1–5 Ah high-C packs. Hobby-charger-measured values vary widely.
  - R roughly doubles from 25 °C to 0 °C and rises at low SoC.
  - Let users enter R from the datasheet, or estimate it from the "C-rating": R ≈ ΔV_sag/(C·Ah), e.g. a 0.3 V sag at the rated current.
- **Motor implementation:**
  - Q_motor = I²·R_phase-equiv·(1 + 0.00393·(T_w − 20)) + P_iron.
  - P_iron ≈ V·I₀·(rpm/rpm_I₀-test)^~1.5 **[speed scaling not sourced]**, using I₀ and Rm from the motor datasheet (hobby motors list Kv, Rm, I₀).
  - Simple mode: Q = P_shaft·(1/η − 1), with η_motor ≈ 0.80–0.90 for good drone BLDC motors at cruise **[not sourced]**.
  - Model the stator/winding node, coupled to the can/rotor node, coupled to propwash convection. The 20 min transient matters because winding enamel limits are typically Class H 180 °C and neodymium magnets lose strength above ~80–150 °C depending on grade **[not sourced]**.
- **ESC [not sourced]:** η ≈ 0.93–0.98 at mid to high throttle. Losses are MOSFET conduction (I²·R_ds(on)·(#FETs conducting)) plus switching loss. Default Q_ESC = 0.05·P_in.
- **Combustion engines (small 2-stroke or 4-stroke UAV engines):** default split of 30% shaft, 35% exhaust (leaves the system, except radiation from the muffler), 35% to cylinder and head, rejected by fin convection. For air-cooled engines, the "coolant" share goes to the fins. Q_fins ≈ (P_shaft/η_th)·0.3–0.35, with η_th ≈ 0.15–0.25 for small 2-strokes **[η_th not sourced]**.
- **Avionics:** Q = P_elec (all electrical power to electronics ends up as heat, except radiated RF). This is standard and safe.

### Gaps
- No source found in this session for measured R_int of specific 18650/21700/LiPo cells, ESC efficiency curves, or small UAV engine thermal efficiency. These would need datasheets (e.g. Molicel, Samsung, T-Motor, Hobbywing) or dedicated papers.
- dU/dT magnitudes by chemistry were not quantified.

## 5. Thermal contact resistance; insulation (aerogel, foam, MLI)

### Takeaway
Contact conductance h_c varies by orders of magnitude with clamping pressure, flatness, interface filler, and air vs vacuum. Expose it as a preset:
- bare bolted metal in vacuum: ~10²–10³ W/m²K
- bare metal in air: ~10³–10⁴
- greased or TIM: ~10³–10⁵
- bonded (epoxy): ≈ k_adhesive/t_bondline

Insulation:
- aerogel blankets: 0.010–0.020 W/m·K at room temperature
- foams: ~0.03–0.04 (EPS/XPS)
- MLI: only excellent in vacuum; ~50% worse than standard performance at ambient pressure.

### Cited Findings
- **NASA satellite-interface test data** (7075 Al bolted joint):
  - Bare metal: ~9.16×10⁻² W/in²·°C ≈ 1.42×10⁻² W/cm²·°C ≈ **~140 W/m²K**.
  - That is ~25% of the same joint with silicone grease, implying ~560 W/m²K with grease.
  - The OCR of exponents was garbled, so this needs verification.
  — [NTRS 19710026870](https://ntrs.nasa.gov/api/citations/19710026870/downloads/19710026870.pdf)
- For 6061-T6 bolted joints, conductance depends strongly on bolt torque. The Fontenot–Whitehurst (NASA 1968) method predicts bolted-joint conductance analytically. — [NTRS 19680024042](https://ntrs.nasa.gov/api/citations/19680024042/downloads/19680024042.pdf); [NTRS 19660024118](https://ntrs.nasa.gov/api/citations/19660024118/downloads/19660024118.pdf)
- An unsourced industry blog quotes 3,300–20,000 W/m²K for aluminium joints in vacuum. Low reliability. — [industrialmonitordirect blog](https://industrialmonitordirect.com/blogs/knowledgebase/cubesat-contact-heat-resistance-estimation-for-vacuum-conditions)
- **Aerogel blanket:** 10–20 mW/m·K at 23 ± 5 °C. Under 40 mW/m·K at 300 °C. — [US patent 12186721](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/12186721); [US patent 9399864](https://image-ppubs.uspto.gov/dirsearch-public/print/downloadPdf/9399864)
- **MLI:** standard MLI is about 50% worse at ambient pressure and soft vacuum, but 2–3 orders of magnitude better at high vacuum. — [ORNL: MLI and aerogel configurations](https://ornl.gov/publication/analysis-and-testing-multilayer-and-aerogel-insulation-configurations)
- **MLI effective emittance ε\*:**
  - Varies widely, mainly because of workmanship.
  - Depends on layer count, compression, and temperature.
  - One measured blanket (Space Station fluid lines) gave ε\* = 0.056–0.080 over 47 to −43 °C.
  — [TFAWS23 paper (JPL)](https://tfaws.nasa.gov/wp-content/uploads/TFAWS23-PT-2-Paper.pdf); [SAE 932228](https://saemobilus.sae.org/papers/effective-emittance-measurements-multi-layer-insulation-concepts-space-station-freedom-external-lines-932228); [NTRS 20190030285](https://ntrs.nasa.gov/api/citations/20190030285/downloads/20190030285.pdf)
- NASA tests found aerogel layers perform best placed in the middle of a blanket system. Effective-k tables for commercial aerogel blankets appear in Fesmire's NASA report. — [NTRS 20180006600](https://ntrs.nasa.gov/api/citations/20180006600/downloads/20180006600.pdf)

### Inferences
- **Suggested contact presets** (h_c, W/m²K); the "bare in air" and TIM values are **[textbook ranges, not re-verified]**:

  | Interface | h_c |
  |---|---|
  | Loose or touching, plastic on plastic | 100–300 |
  | Bolted Al–Al, bare, in air | 2,000–5,000 |
  | Bolted Al–Al, bare, vacuum | 140 (NASA) – 1,000 |
  | With thermal grease or pad | 5,000–50,000 (pad: k_pad/t, k ≈ 1–6 W/m·K, t ≈ 0.5–1 mm gives 1,000–12,000) |
  | Epoxy bond (k ≈ 0.2 W/m·K, 0.1 mm) | ~2,000 |
  | Double-sided foam tape (k ≈ 0.1, 1 mm) | ~100 |
  | Velcro / hook-and-loop | ~20–50 *(guess; flag)* |

  Battery-on-velcro is very common in drones and is effectively an insulator.
- **Insulation defaults** (k, W/m·K): aerogel blanket 0.015; EPS 0.033–0.038; XPS 0.029–0.035; PU foam 0.022–0.028; still air gap k_air (0.026) if gap < ~5 mm (below the convection onset); cork 0.04; neoprene 0.05 **[foams not re-verified this session]**.
- **MLI in the atmosphere:** do not use ε\*. Model it as a low-ε surface (ε ≈ 0.03–0.05 for an aluminized outer film, **[not sourced]**) plus k_eff ≈ 0.02–0.04 W/m·K through-thickness at 1 atm. At high-altitude balloon or stratospheric pressures, use ε\* ≈ 0.01–0.06 with a "workmanship uncertainty" flag.

### Gaps
- No fetched primary source gives h_c for bare metal joints in air, thermal pads, or adhesive bonds. Mikic/Yovanovich correlations, h_c = 1.25·k_s·(m/σ)·(P/H)^0.95, could be added if surface roughness inputs are wanted, but were not verified here.
- EPS/XPS conductivity values were not re-fetched this session.

## 6. Material thermal properties table (cp, k, ε) for common engineering materials

### Takeaway
The app already stores k, ρ, CTE, and T_max. It needs cp and ε added. Below is a default table. The cp values for polymers and composites are only partly sourced, so flag them as "typical ±10–20%".

### Cited Findings
- Nylon 6: cp ≈ 1700 J/kg·K. Nylon 6,6: ≈ 1670 J/kg·K. — [Professional Plastics thermal properties](https://www.professionalplastics.com/professionalplastics/content/downloads/ThermalPropertiesofPlasticMaterials.pdf)
- At 0 °C: cured epoxy cp 1110, Nylon 6 1310, PET 1030 J/kg·K. — [Engineering Toolbox: polymers specific heat](https://engineeringtoolbox.com/amp/specific-heat-polymers-d_1862.html)
  - Note the conflict with Professional Plastics on Nylon 6: 1310 at 0 °C vs ~1700. The difference is likely temperature or moisture.
- Epoxy CFRP cp ≈ 900 J/kg·K. Low reliability; the table row was garbled. — [Open Source Ecology material properties](https://wiki.opensourceecology.org/wiki/Material_properties)
- NIST gives temperature-dependent polyamide cp, but only for 4–300 K. — [NIST cryogenics: Polyamide](https://trc.nist.gov/cryogenics/materials/Polyamide%20(Nylon)/PolyamideNylon_rev.htm)
- Use manufacturer datasheets or DSC for design-critical filament values. Fillers change ABS and PETG heat capacity. — [UT Austin SFF paper](https://utw10945.utweb.utexas.edu/sites/default/files/2022/Influence%20of%20the%20Different%20Matrix%20Materials%20on%20the.pdf); [OSTI filament thermal properties](https://www.osti.gov/biblio/22608489)

### Inferences
- **Proposed default table.** Values marked † are textbook or handbook typicals not re-verified this session. ε is for a typical as-delivered surface.

  | Material | cp (J/kg·K) | k (W/m·K) | ε typical | Notes |
  |---|---|---|---|---|
  | Al 6061-T6 | 896† | 167† | 0.09 bare / 0.77 anodized | T_max ~150–200 °C for strength retention† |
  | Al 7075-T6 | 960† | 130† | same | |
  | Steel (carbon) | 486† | 50† | 0.3–0.8 (oxidized)† | |
  | Stainless 304 | 500† | 16† | 0.3–0.6† | |
  | Ti-6Al-4V | 526† | 6.7† | 0.3–0.6† | |
  | CFRP (epoxy, quasi-iso) | 900 (low-rel. cite) – 1100† | in-plane ~3–7, through-thickness ~0.6–0.8† | 0.85 | epoxy Tg ~120–180 °C† |
  | GFRP (E-glass/epoxy) | 900–1100† | 0.3–0.4† | 0.9 | |
  | Epoxy (cured) | 1110 (cited) | 0.2† | 0.9 | |
  | PLA | ~1200–1800† (rises with T; Tg ~55–60 °C) | 0.13† | 0.9 | soft above ~55 °C, critical for drones in sun |
  | PETG | ~1100–1200† (PET 1030 cited) | 0.2† | 0.9 | Tg ~80 °C |
  | ABS | ~1300–1500† | 0.17† | 0.9 | Tg ~105 °C |
  | Nylon (PA6/PA66) | 1310–1700 (cited) | 0.25† | 0.9 | |
  | Balsa | ~1500–2900† | 0.04–0.06† | 0.9 | very uncertain |
  | Spruce | ~1700–2000† | 0.10–0.14† | 0.9 | |
  | EPS foam | ~1300† | 0.033–0.038† | 0.9 | |
  | XPS foam | ~1300–1500† | 0.029–0.035† | 0.9 | |
  | Li-ion cell (bulk) | 830–1130 (cited) | through-plane 0.2–8, in-plane 15–160 (cited) | 0.9 (wrapped) | |
  | Air (300 K, 1 atm) | 1005† | 0.026† | — | |

- For 3D-printed parts, effective k drops with infill: roughly k_eff ≈ k_solid·infill_fraction in the print plane **[heuristic, not sourced]**. Air gaps between perimeters cut through-layer k further.

### Gaps
- No single verified source covers cp for PLA, PETG, ABS, balsa, spruce, or the foams. The table relies on unverified handbook typicals for those. A follow-up fetch of the Engineering Toolbox specific-heat-of-solids and woods pages, MatWeb, or the CES/Ansys Granta open data is recommended before shipping.

## 7. Open-source tools for validation and higher fidelity (Elmer, CalculiX, OpenFOAM, FEniCS)

### Takeaway
- **CalculiX (GPL v2)** is the easiest export target for solid conduction with h and ε boundaries. Its Abaqus-like text deck has `*HEAT TRANSFER`, `*FILM`, `*RADIATE`, and `*CFLUX`/`*DFLUX`.
- **Elmer (GPL/LGPL)** has a good HeatSolver, including view-factor radiation. Its macOS installation is fragile, so Docker is preferable.
- **OpenFOAM** `chtMultiRegionFoam` (transient) and `chtMultiRegionSimpleFoam` (steady) do true conjugate air plus solid. They are much heavier and best run in Docker.
- **FEniCS** suits custom research solvers more than it suits export.

### Cited Findings
- **Elmer:**
  - Licence badges: GPL v2 and LGPL v2.1, with a separate licence policy document.
  - Platforms: Windows installers, Ubuntu PPA, WSL, VirtualBox VM, and Docker.
  - macOS: only a compilation guide.
  - Includes heat-transfer models.
  — [ElmerCSC/elmerfem GitHub](https://github.com/ElmerCSC/elmerfem)
- Elmer's macOS Homebrew tap has had repeated build failures (2016–2018 issues). Building from source is recommended over Homebrew. A 2022 forum report shows a clang compile error on macOS 12.6. — [homebrew-elmerfem issue 1](https://www.github.com/ElmerCSC/homebrew-elmerfem/issues/1); [Elmer forum](https://elmerfem.org/forum/viewtopic.php?p=29543)
- **CalculiX:**
  - Licensed under GPL v2.
  - Wikipedia lists Linux and Windows as platforms.
  - Thermal steps use `*HEAT TRANSFER` (transient unless `STEADY STATE`), `*FILM` (q = h(T − T0)), and `*RADIATE` (emissivity plus ambient temperature).
  - FreeCAD FEM uses CalculiX as its solver and exposes these as constraints.
  — [FreeCAD FEM CalculiX](https://wiki.freecad.org/FEM_CalculiX); [FreeCAD heat-flux constraint](https://wiki.freecad.org/FEM_ConstraintHeatflux/en); [Wikipedia: CalculiX](https://www.Wikipedia.org/wiki/Calculix); [CalculiX manual](https://web.mit.edu/calculix_v2.7/CalculiX/ccx_2.7/doc/ccx/node132.html)
- **OpenFOAM:**
  - `chtMultiRegionFoam` is the transient conjugate heat transfer solver. `chtMultiRegionSimpleFoam` is the steady-state version.
  - Cases use one mesh/region per solid and fluid with coupled interface boundary conditions.
  - The `planeWall2D` tutorial is a minimal 1D validation case.
  — [Debian manpage chtMultiRegionFoam](https://dyn.manpages.debian.org/experimental/openfoam/chtMultiRegionFoam.1); [OpenFOAM wiki planeWall2D](https://openfoamwiki.net/index.php/Getting_started_with_chtMultiRegionSimpleFoam_-_planeWall2D); [KIT CHT tutorial 2026](https://indico.kit.edu/event/5627/attachments/10227/17669/x_chipHX_CHT_tutorial-2026.pdf)

### Inferences
- **Export strategy:** mesh the assembly with Gmsh, either via a bundled WASM/CLI build or the Gmsh Python API (Gmsh is GPL, **[not verified]**).
  - CalculiX: write a `.inp` with `*NODE`, `*ELEMENT` (C3D4/C3D10), `*MATERIAL` (`*CONDUCTIVITY`, `*SPECIFIC HEAT`, `*DENSITY`), `*HEAT TRANSFER`, `*DFLUX`/`*BODY FLUX` for heat sources, `*FILM` with h values taken from Renaissance's correlations, and `*RADIATE`.
  - Elmer: write a `.sif` plus mesh via ElmerGrid from Gmsh `.msh`.
  - OpenFOAM: write a case directory with `snappyHexMesh`/`splitMeshRegions` dictionaries.
- Because Elmer, CalculiX, Gmsh, and OpenFOAM are GPL, **bundling** them inside a proprietary app raises copyleft questions. Calling them as separate executables, or exporting files for the user to run, is the usual arm's-length approach **[legal interpretation; confirm with counsel]**.
- **macOS feasibility:**
  - CalculiX `ccx` compiles on macOS with gfortran and is available via Homebrew/MacPorts and FreeCAD's macOS bundle. Not verified this session.
  - Elmer is fragile natively; use Docker.
  - OpenFOAM runs on macOS via Docker images. Native builds are unofficial.
  - FEniCSx installs via conda-forge on macOS arm64 **[not verified]**.
- **Validation plan for the TS RC solver:**
  1. Analytic checks: lumped exponential decay T(t) = T∞ + (T0 − T∞)·e^(−t/τ) with τ = mcp/(hA); 1D slab conduction; radiation-only cooling.
  2. Compare a box enclosure with a battery against CalculiX using the same h.
  3. Compare against OpenFOAM CHT to validate the h correlations themselves.

### Gaps
- No source was checked this session on current (2025–2026) macOS arm64 installation status for CalculiX, OpenFOAM, or FEniCSx, or on the Elmer component licence split.
- No existing open-source "lumped thermal network" library in JS/TS was searched for. Python's `ht` library (MIT licence, **[not verified]**) contains most correlations and could serve as a reference test oracle — [ht docs](https://ht.readthedocs.io/en/latest/_modules/ht/conv_external.html).

## 8. Presenting thermal results to non-experts

### Takeaway
Show each part's peak temperature against its own limit as a traffic light, along with the margin in °C and the time-to-limit during the mission. Add a heat-flow (Sankey) diagram showing where the watts go, and a heat-map colouring of the 3D model. Label every result as an estimate with an uncertainty band driven by the h and contact-conductance assumptions.

### Cited Findings
- No sources were fetched on thermal-results UX for non-experts. The only related sourced item: FreeCAD FEM (CalculiX front-end) exposes boundary conditions as simple "heat flux"/"film" constraints with emissivity and ambient temperature, which is a plausible non-expert vocabulary. — [FreeCAD FEM ConstraintHeatflux](https://wiki.freecad.org/FEM_ConstraintHeatflux/en)

### Inferences
- **Traffic light per part** using margin M = T_max,part − T_peak:
  - Green: M > 20 K, or below 80% of the limit in °C above ambient.
  - Amber: 0 < M ≤ 20 K.
  - Red: M ≤ 0.

  Use the part-specific T_max already in the database. Recommended battery limits: discharge 60 °C, charge 45 °C. PLA: 50 °C. Magnets: 80 °C for N-grade. These are common guidance values **[not sourced]**.
- **Time-to-limit:** "Battery reaches 60 °C after 14 min 20 s of the 20 min flight". Show a mission-time slider that colours the three.js model by temperature (blue→red, with a fixed scale and a limit isotherm).
- **Sensitivity / uncertainty:** re-run with h ×0.7 and ×1.3 and contact h_c ×0.5 and ×2, then show a band ("58–71 °C"). Convection correlations are about ±20–25% (Churchill–Bernstein ±20% cited above), and contact conductance is uncertain by an order of magnitude, so a single number overstates confidence.
- **Heat-flow diagram:** a Sankey from sources (battery I²R, motors, ESCs, avionics, solar) to sinks (convection to air, radiation, stored as temperature rise). Plain-language labels: "carried away by airflow", "radiated", "soaking into parts".
- **"What-if" suggestions:** generated from the largest resistance in the dominant heat path. For example: "Battery is insulated by Velcro + foam; adding a 1 mm aluminium plate to the frame lowers peak by ~X °C". This needs a per-edge sensitivity, dT_node/dG_edge, which is cheap to get from the linear steady-state solve via an adjoint.
- **Plain-language explanations:** short tooltips such as "Biot < 0.1 → part treated as one temperature".
- **Steady state vs flight:** show both. Steady state answers "will it ever overheat if run forever". The transient answers "will it overheat in this mission". Small drones often never reach steady state in 20 min because battery thermal time constants are 10–60 min **[estimate: τ = m·cp/(hA); for a 500 g pack, cp 1000, h 20, A 0.02 m² → τ ≈ 1250 s ≈ 21 min]**.

### Gaps
- No published UX studies on thermal results for non-expert engineering users were found or searched. These recommendations are design inferences.
