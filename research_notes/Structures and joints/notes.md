# Structures, joints and fasteners for Renaissance (structure check + weak-point overlay)

Research date: 2026-12-01. Scope: the equations, material and fastener data, and presentation conventions needed to add (1) joints between parts, (2) a "structure check" that gives force, moment, stress, safety factor, deflection and max g for every joint and strut, and (3) a stress/weak-point overlay for non-experts building drones, gliders and rockets, often 3D-printed.

Conventions:
- **[S]** marks a value read from a source fetched in this session (link given).
- **[STD]** marks a textbook formula or standard value I know but did not fetch a source for in this session. These are low risk, but a test should confirm them.
- **[UNVERIFIED]** marks a rule of thumb or engineering judgement. Treat it as a default to tune, not as data.
- SI units throughout (N, m, Pa). 1 MPa = 1 N/mm². g = 9.80665 m/s².

---

## 1. Beam theory essentials

### Takeaway
For v1, almost every strut, arm, spar and boom can be checked as a **cantilever sticking out of its parent part**. It carries the inertia load (n·g·mass) of everything hanging beyond it. Peak bending stress is σ = M·c/I = M/Z at the root. Slender rods and tubes usually fail by **excessive deflection or buckling** before they reach their strength. The app must therefore check deflection and Euler buckling, not only stress.

### 1.1 Cantilever formulas [STD]
Length L, modulus E, second moment of area I. x is measured from the fixed root.

| Load case | Root shear V | Root moment M_max | Tip deflection δ | Tip rotation θ |
|---|---|---|---|---|
| Tip point load P | P | P·L | P·L³ / (3EI) | P·L² / (2EI) |
| Uniform load w (N/m), e.g. self-weight w = ρ·A·g·n | w·L | w·L² / 2 | w·L⁴ / (8EI) | w·L³ / (6EI) |
| Tip moment M₀ | 0 | M₀ | M₀·L² / (2EI) | M₀·L / (EI) |
| General: masses mᵢ at distances xᵢ (load factor n) | n·g·Σmᵢ | n·g·Σmᵢ·xᵢ = n·g·m_sub·x_cg,sub | superpose: Σ Pᵢ·xᵢ²(3L−xᵢ)/(6EI) | |

- The last row is the important one for the app. The root moment is **n·g × (subtree mass) × (horizontal lever arm from the joint to the subtree's centre of mass)**. Renaissance already computes mass and CoM, so it gets this for free.
- Superposition applies (linear elastic, small deflection). The formulas are trustworthy only while δ/L is below about 0.1 [STD]. Above that, flag "too floppy, results approximate" (see the worked example).

### 1.2 Stress in the member [STD]
- Bending: σ_b = M·c / I = M / Z, where c is the distance from the neutral axis to the outer fibre and Z = I/c is the elastic section modulus.
- Axial: σ_a = N / A (tension +, compression −).
- **Combined axial + bending:** σ_max = N/A + M/Z (same sign on the tension side). For biaxial bending of a round or tubular section, use M = √(M_y² + M_z²). For a rectangle use σ = N/A + M_y/Z_y + M_z/Z_z (corner).
- Transverse shear (usually small in long members): solid rectangle τ_max = 1.5·V/A; solid circle τ_max = (4/3)·V/A; thin tube τ_max ≈ 2·V/A.
- Torsion: τ = T·c / J. For circles J = 2I. For a thin-walled closed section J = 4·A_m²·t / perimeter (Bredt). For open sections (I-beam, flat bar) J ≈ Σ b·t³/3, which is tiny, so open sections are poor in torsion.
- Combine into **von Mises**: σ_vm = √(σ² + 3τ²). Compare with yield (metals) or with tensile strength in the loaded direction (printed plastics, §5).
- Ductile metals in bending do not collapse at first yield. The plastic moment is M_p = σ_y·Z_p. Shape factor Z_p/Z is 1.70 for a solid circle, 1.5 for a rectangle and about 1.27 for a thin tube [STD]. Use Z for "bends permanently" (first yield) and Z_p for "collapses/breaks" (conservative: use σ_u with Z).

### 1.3 Section properties [STD]
Bending is about the horizontal axis. h is the depth in the bending direction.

| Section | Area A | I (bending) | c | Z = I/c | J (torsion) |
|---|---|---|---|---|---|
| Solid rod, radius r (d = 2r) | πr² | πr⁴/4 = πd⁴/64 | r | πr³/4 | πr⁴/2 |
| Round tube, Rₒ, Rᵢ | π(Rₒ²−Rᵢ²) | π(Rₒ⁴−Rᵢ⁴)/4 | Rₒ | I/Rₒ | 2I |
| Rectangular bar b (width) × h (depth) | b·h | b·h³/12 | h/2 | b·h²/6 | ≈ β·b·h³, β = 1/3 − 0.21(h/b)(1 − (h/b)⁴/12), b ≥ h |
| Rectangular tube B×H outer, wall t | B·H − (B−2t)(H−2t) | [B·H³ − (B−2t)(H−2t)³]/12 | H/2 | 2I/H | ≈ 2t·(B−t)²(H−t)² / (B+H−2t) (Bredt) |
| I-beam: flange width b, total height h, flange t_f, web t_w | 2b·t_f + (h−2t_f)·t_w | [b·h³ − (b−t_w)(h−2t_f)³]/12 | h/2 | 2I/h | ≈ (2b·t_f³ + (h−2t_f)·t_w³)/3 |

- Radius of gyration r_g = √(I/A) is needed for buckling.
- **Implementation:** compute these per primitive. Boxes become rectangular bars or tubes when shelled. Rods/tubes are direct. For arbitrary meshes (v3) compute numerically by slicing.
- Design insight to show users: I grows with depth³ (rectangles) or radius⁴ (circles). Doubling the diameter of a tube with the same wall roughly doubles mass but makes it about 8× stiffer and about 4× stronger.

### 1.4 Euler buckling of compression struts [STD]
- P_cr = π²·E·I_min / (K·L)². K is the effective-length factor. Use I_min, the weaker axis.

| End condition | Theoretical K | Recommended design K (AISC-style, accounts for imperfect fixity) |
|---|---|---|
| Pinned–pinned | 1.0 | 1.0 |
| Fixed–fixed | 0.5 | 0.65 |
| Fixed–pinned | 0.7 | 0.8 |
| Fixed–free (flagpole, e.g. rocket fin root, landing leg) | 2.0 | 2.1 |
| Fixed–fixed but sway allowed | 1.0 | 1.2 |

- Recommended-K values are [STD] from memory of the AISC table; verify. For v1 default, treat glued, bolted or press-fit ends as **pinned (K = 1)** unless the user declares otherwise. A bolted hobby joint is rarely truly fixed.
- **Short columns** (yield before buckling): slenderness λ = K·L/r_g. If λ < λ_c = √(2π²E/σ_y), use Johnson's parabola σ_cr = σ_y − (σ_y² / (4π²E))·λ². Otherwise use Euler σ_cr = π²E/λ² [STD].
- **Beam-column** (compression + bending): bending is amplified by 1/(1 − P/P_cr). Use M_eff = M / (1 − P/P_cr) in §1.2 [STD]. This matters for rocket airframes under thrust plus side load.
- Example (computed): the 6 mm Ø 6061-T6 rod below (I = 63.6 mm⁴), pinned–pinned. L = 0.3 m gives P_cr = 481 N (≈ 49 kg). L = 1.0 m gives P_cr = 43 N (≈ 4.4 kg). Buckling scales as 1/L².

### 1.5 Worked example: 10 kg on the end of a 1 m horizontal 6061-T6 rod, r = 3 mm (6 mm Ø)
Material 6061-T6 (typical values): E ≈ 68.9 GPa (69 GPa), σ_y = 276 MPa, σ_u = 310 MPa, ρ = 2700 kg/m³ [S: [MatWeb/ASM sheet copy (U Idaho)](https://www.webpages.uidaho.edu/Mindworks/Machine_Shop/Materials_Information/6061%20T6%20Aluminum.pdf); [MakeItFrom 6061-T6](https://www.makeitfrom.com/material-properties/6061-T6-Aluminum); [Wikipedia 6061](https://en.wikipedia.org/wiki/6061_aluminium_alloy)]. These are **typical** values. Spec minimums are lower: σ_y ≥ 240 MPa and σ_u ≥ 290 MPa per Wikipedia. Use minimums for design checks.

Section: A = π·3² = 28.27 mm²; I = π·3⁴/4 = 63.62 mm⁴; c = 3 mm; Z = 21.21 mm³ (Z_p = 4r³/3 = 36.0 mm³).

| Quantity | Formula | Result |
|---|---|---|
| Tip load | P = m·g = 10 × 9.807 | 98.07 N |
| Root moment from tip load | P·L | 98.07 N·m |
| Rod self-weight | ρ·A·L = 2700 × 28.27e-6 × 1 | 0.0763 kg → w = 0.749 N/m |
| Root moment from self-weight | w·L²/2 | 0.374 N·m |
| Bending stress (tip + self-weight) | (98.07 + 0.37) / 21.21e-9 | **4 642 MPa** (self-weight alone 17.7 MPa) |
| Safety factor vs yield | 276 / 4642 | **0.059**: it bends permanently |
| Safety factor vs ultimate | 310 / 4642 | 0.067 |
| Max g before permanent bend | n_y = σ_y / σ(1 g) | **0.059 g**: it cannot even hold the mass at 1 g |
| Max tip mass at 1 g before yield | (σ_y·Z − M_selfweight) / (g·L) | **0.56 kg** |
| Max tip mass before plastic collapse | (σ_y·Z_p − M_sw) / (g·L) | ≈ 0.98 kg |
| Linear tip deflection, 10 kg | P·L³/(3EI) = 98.07 / (3 × 68.9e9 × 63.6e-12) | 7.46 m: **meaningless** (δ ≫ L, the rod has yielded). Report "fails", not a number. |
| Self-weight sag alone | w·L⁴/(8EI) | 21 mm |
| Tip deflection just at yield (0.56 kg) | P·L³/(3EI) + sag | ≈ 438 mm (44 % of L: elastic, but outside small-deflection theory) |

Lessons for the UI:
1. σ_y·L²/(3E·c) gives deflection-at-yield ≈ 0.44 m. Slender metal rods become "floppy" long before they break, so stiffness is often the real limit.
2. Hung **vertically** (pure tension), the same rod carries 10 kg at only 3.5 MPa, SF ≈ 80. Orientation of the load relative to the member is everything. That is the intuition the overlay should teach.
3. Fix suggestions (computed, same 1 m length, 10 kg, 1 g, 6061-T6 typical):

| Replacement | Mass | Z | σ | SF_yield | Tip δ |
|---|---|---|---|---|---|
| Tube 20 × 2 mm | 305 g | 464 mm³ | 215 MPa | 1.29 | 104 mm |
| Tube 25 × 1.5 mm | 299 g | 614 mm³ | 162 MPa | 1.70 | 63 mm |
| Tube 25 × 2 mm | 390 g | 770 mm³ | 130 MPa | 2.13 | 50 mm |
| Tube 30 × 1.5 mm | 363 g | 912 mm³ | 110 MPa | 2.52 | 35 mm |

The app could offer a "suggest a section" button that solves Z ≥ SF_target·M/σ_allow and δ ≤ δ_allow for the stock sizes in the parts library.

---

## 2. Thin-walled structures intuition (wings, fuselages, rocket tubes)

### Takeaway
A wing is a cantilever beam sticking out of the fuselage. **Bending moment is largest at the root** and drops to zero at the tip. The load is carried mainly by the top and bottom "caps" of the spar or box, as far apart as possible. Thin skins fail by **buckling** (wrinkling) long before the material is overstressed. That is why ribs and stringers exist: they cut big panels into small ones.

### Cited Findings
- Lift is roughly parabolic along the span, highest at the root. Vertical shear and bending moment are both **maximum at the wing root**. Spar caps carry bending: in positive g the upper cap is in compression and the lower cap in tension. The web carries vertical shear. Ribs keep the airfoil shape and support the skin against buckling. Stringers support the skin against buckling and carry axial bending load. The skin carries shear. Place ribs so each skin bay has an aspect ratio near 1. Limit load × 1.5 = ultimate. At ultimate, the structure must hold 3 s. — [AeroToolbox, Intro to Wing Structural Design](https://aerotoolbox.com/wing-structural-design/)
- Plate buckling: σ_cr = k·π²E / [12(1−ν²)] · (t/b)², where b is the loaded panel width (spacing between supports). k = 4.0 for compression with all edges simply supported. For shear, k ≈ 5.35 + 4(b/a)² (5.35 for a long panel, about 9.35 for a square one). — [LibreTexts, Compression buckling of thin plates](https://eng.libretexts.org/Under_Construction/Aerospace_Structures_(Johnson)/11%3A_Buckling_of_columns_and_plates/11.01%3A_Compression_buckling_of_thin_rectangular_plates); [MIT 2.080 Lecture 11](https://ocw.mit.edu/courses/2-080j-structural-mechanics-fall-2013/345c462fe40421ea0f795bd35d2e4af1_MIT2_080JF13_Lecture11.pdf)
- RC builders report that in-flight or hard-landing wing failures usually happen at a stress concentration or a glue joint, not mid-spar (forum, low rigour). — [GrabCAD RC spar discussion](https://grabcad.com/groups/rc-plane-design-and-build/discussions/how-do-we-determine-the-wing-spar-sizing)

### Plain-language model for users
- **"A wing is a diving board."** The fuselage holds the root, lift pushes up along the whole length, and the board bends most where it is clamped. Root bending moment for a wing of span b on an aircraft of weight W at load factor n [STD]:
  - Elliptic lift: M_root = n·W·b / (3π) ≈ n·W·b / 9.4
  - Uniform lift (conservative): M_root = n·W·b / 8
  - Subtract inertia relief from the wing's own mass: n·g·m_halfwing × (its CoM distance from root).
  - Example (computed): a 2 kg glider with 1.5 m span gives M_root ≈ 3.1 N·m at 1 g, 12.5 N·m at 4 g and 18.7 N·m at 6 g (elliptic).
- **"Spar caps = the top and bottom of an I-beam."** In a pull-up, the top of the wing is squeezed and the bottom is stretched. Material in the middle does little for bending. Moving material outward to the skins/caps (a deeper wing) is what makes it strong. Bending strength of a box grows roughly with depth² and stiffness with depth³ (§1.3). The **thickness** (depth) of the airfoil matters far more than the chord.
- **"Thin skins wrinkle like a soda can."** A large flat or gently curved thin panel under compression wrinkles at a stress set by (t/b)², not by the material's strength. Computed with the formula above (k = 4, PLA E = 2.68 GPa, ν = 0.35):

| PLA skin thickness t | Unsupported width b | Buckling stress σ_cr | vs PLA tensile ≈ 39 MPa |
|---|---|---|---|
| 0.8 mm | 50 mm | 2.6 MPa | buckles at ~7 % of strength |
| 1.2 mm | 50 mm | 5.8 MPa | 15 % |
| 0.8 mm | 25 mm | 10.3 MPa | 26 % |
| 0.8 mm | 15 mm | 28.6 MPa | 73 % |

  Halving the panel width quadruples the buckling stress. **Ribs and stringers exist to make b small**, so the thin skin can work almost up to its material strength.
- **Fuselages and rocket body tubes** behave the same way, as cylinders in compression and bending. Classical thin-cylinder buckling is σ_cr ≈ 0.6·E·t/R. Real shells buckle at roughly 20–40 % of that because of imperfections (NASA SP-8007 knockdown). [STD/UNVERIFIED, from memory; verify against NASA SP-8007 before using]. Recommend an app default knockdown of 0.3.

### Correcting the misconception "a hollow wing is weakest at its widest area"
- Width (chord) is not what governs. Failure happens where **stress = M / Z** (or the skin-buckling ratio) is highest:
  1. **Bending moment** is largest at the root. On most wings the root is also the widest chord, which is why people confuse the two. A wing with a straight constant chord still fails at the root.
  2. **Section depth** matters most. A wide but thin section is weak. A local thinning (a hollow region, thin airfoil near the tip, servo pocket) can be the weak spot even though M is lower there.
  3. **Big unsupported skin panels** wrinkle first on the compression side (top surface in positive g, bottom when inverted or on a hard landing). The widest *unsupported bay* is a weak spot because of buckling, not because the wing is wide.
  4. **Discontinuities** cause most real failures: the end of a spar joiner, a step in skin thickness, bolt holes, servo cut-outs and glue lines. The stress jumps there (§5.4).
- Suggested app copy: *"Wings bend like a diving board: the strain is highest where the wing meets the body, not where it is widest. Hollow wings usually fail by the top skin wrinkling. Add ribs or a spar to stop that."*

---

## 3. Load factors (g-loads)

### Takeaway
Use **limit load** = the largest g the vehicle should see in normal use. It must not permanently deform. Use **ultimate load = 1.5 × limit**; it must not break. All inertia and gravity stresses scale linearly with n, so "max g" is simply σ_allow / σ(1 g) for each member.

### Cited Findings
- 14 CFR 25.303: "a factor of safety of 1.5 must be applied to the prescribed limit load" unless otherwise specified. — [eCFR via Cornell LII 25.303](https://www.law.cornell.edu/cfr/text/14/25.303)
- 14 CFR 23.337 (2011 edition) gives the positive limit manoeuvring load factor:
  - Normal category: n ≥ 2.1 + 24 000/(W+10 000), with W in lb, and need not exceed 3.8.
  - Utility: 4.4.
  - Acrobatic: 6.0.
  - Negative limit: 0.4 × positive (normal/utility) or 0.5 × positive (acrobatic).
  - Source: [govinfo CFR 23.337](https://www.govinfo.gov/content/pkg/CFR-2011-title14-vol1/pdf/CFR-2011-title14-vol1-sec23-337.pdf). The current Part 23 is performance-based, but these numbers remain the common reference.
- Limit = max expected in service with no permanent deformation. Ultimate = 1.5 × limit, held 3 s. A 60° banked turn is 2 g. — [AeroToolbox](https://aerotoolbox.com/wing-structural-design/)
- Drone impact estimate: a 1 kg quad decelerating 5 m/s in 0.05 s sees 100 N on an arm (≈ 10 g). SF ≥ 2 is treated as the industry norm. — [Foldable quadrotor collision paper, arXiv 2105.12273](https://arxiv.org/pdf/2105.12273)
- A sub-250 g FPV frame study gave SF ≈ 5.3 at max thrust but ≈ 1.35 in a 5 m/s crash, so **crash is the governing case** for small drones. — [MDPI Drones 9/11/789](https://www.mdpi.com/2504-446X/9/11/789)
- Rockets: thrust-to-weight T/W converts directly to boost acceleration: a = (T/W − 1) g, for example T/W = 6 gives 5 g. The Tripoli code says T/W "typically should be at least 5:1" (RSO may allow 3:1), and 10:1 is suggested in wind (forum). — [RocketryForum T/W thread](https://www.rocketryforum.com/threads/problems-with-the-5-1-thrust-to-weight-ratio-rule.130769/page-2); [NASA GRC model rocket performance](https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/model-rocket-engine-performance/)
- Water rockets often exceed 200 g for under 0.1 s. — [NASA GRC](https://www.grc.nasa.gov/WWW/K-12/VirtualAero/BottleRocket/airplane/rktalo.html)
- NASA's Mars helicopter study used a 26 g quasi-static launch load for arms (upper-bound reference). — [NASA TM Kaweesa 2025](https://rotorcraft.arc.nasa.gov/Publications/files/Kaweesa_TM20250000605.pdf)

### Recommended default load cases for the app

| Vehicle / case | Limit n (default) | Ultimate (×1.5) | Notes |
|---|---|---|---|
| Sitting on the bench / carrying | 1 g (show "×2 handling") | — | Sanity check that it holds itself up |
| RC trainer / sport plane, flight | 4 g [UNVERIFIED] | 6 g | Roughly between full-size normal (3.8) and utility (4.4) |
| RC aerobatic / 3D plane | 6–8 g [UNVERIFIED] | 9–12 g | Full-size acrobatic is 6.0, and models pull harder |
| Glider, hand-launch / discus / winch | 6–10 g [UNVERIFIED] | 9–15 g | Winch and DLG launches load wing roots heavily |
| Negative g (inverted, gust) | −0.4 to −0.5 × positive [S, CFR 23.337] | | Top skin goes into tension and bottom into compression |
| Multirotor, max thrust | n = T_max / W (per motor arm: T_motor) | ×1.5 | Read from the motor/prop data the app already has |
| Multirotor, hard landing / crash | n ≈ 1 + h/d (drop height h, stopping distance d) | ×1.5 | 0.3 m drop stopping in 3 mm gives ~100 g, stopping in 10 mm (soft feet) ~31 g (computed). Shows users why soft landing gear matters. |
| Rocket boost | n = T_peak/W − 1 (axial), from motor thrust curve | ×1.5 | Peak thrust, not average. Check buckling of the body tube and fin-can glue. |
| Rocket recovery (ejection, shock-cord snatch) | 10–30 g [UNVERIFIED] | | Short spikes. Mainly loads the shock-cord anchor and nose cone joint. |
| Rocket / glider landing | n ≈ 1 + v²/(2·g·d) | | v = descent rate, d = crush/flex distance |

Impact formula [STD]: decelerating from v to 0 over distance d gives an average n = v²/(2gd). A drop from height h has v² = 2gh, so n = h/d, plus 1 for gravity.

### How to present "max g"
- With only gravity/inertia loads, every stress scales with n. Compute once at 1 g, then n_bend = σ_y/σ₁, n_break = σ_u/σ₁ and n_buckle = P_cr/P₁ (axial members). Take the **minimum over all members, joints and failure modes**, and name the governing one ("weakest link").
- When non-scaling loads exist (thrust, bolt preload, aerodynamic loads set by speed), solve n from σ(n) = σ_const + n·σ₁. That is still linear in v1.
- Wording template: *"Your wing spar will **bend permanently above 7.2 g** and **break above 8.1 g**. You picked 'Sport plane' (needs 4 g, or 6 g with the 1.5 safety margin). ✅ OK, 1.35× more margin than required. Weakest point: spar root joint (glue)."*
- Show a horizontal gauge from 0 to max: the user's target g, the ×1.5 ultimate line, and markers for bend and break.

---

## 4. Fastener and joint data

### 4.1 Metric screws: tensile stress area and loads
Stress area formula: A_s = (π/4)·((d₂ + d₃)/2)², with d₂ = d − 0.6495P and d₃ = d − 1.2269P [STD, ISO 898-1]. Loads below are computed = A_s × stress. The M3–M6 class 8.8 proof and ultimate values match the published table [S: [Engineering Toolbox, metric bolt proof loads](https://www.engineeringtoolbox.com/metric-bolts-minimum-ultimate-tensile-proof-loads-d_2026.html): M3 2 920/4 020 N, M4 5 100/7 020 N, M5 8 230/11 350 N, M6 11 600/16 100 N].

Stresses used:
- **Class 8.8, d ≤ 16 mm:** proof 580 MPa, R_m 800 MPa [S: matches the Engineering Toolbox table; the 600/830 values on the [ETB grades page](https://www.engineeringtoolbox.com/steel-bolts-metric-grades-d_1428.html) apply above M16].
- **12.9:** proof 970 MPa, R_m 1220 MPa [S: ETB grades page]. 12.9 is common for hobby socket-head cap screws.
- **A2-70 / A4-70:** R_p0.2 450 MPa, R_m 700 MPa. A4-80 is 600/800. — [Fastenal ISO 3506-1 table](https://www.fastenal.com/content/feds/pdf/2016/01/Mechanical%20Properties%20Metric%20Fasteners%20Jan%202016.pdf); [Bossard ISO 3506](https://www.bossard.com/au-en/assembly-technology-expert/technical-information-and-tools/technical-resources/stainless-steel-fasteners/iso-designated-steel-groups)
- **Nylon PA66 screws:** no manufacturer breaking loads found. McMaster lists "Not Rated" for M3 and 7 100 psi (49 MPa) material tensile for an M4 [S: [McMaster 94879A116](https://www.mcmaster.com/94879A116)]. Loads below use **~60 MPa [UNVERIFIED]**, and nylon loses strength with moisture. Treat nylon screws as **sacrificial "break-away" fasteners**, a deliberate weak link that protects the airframe in a crash.

| Thread (coarse pitch) | A_s mm² | 8.8 proof / ult (kN) | 12.9 proof / ult (kN) | A2-70 yield / ult (kN) | Nylon PA66 est. ult (N) |
|---|---|---|---|---|---|
| M2 × 0.4 | 2.07 | 1.20 / 1.66 | 2.01 / 2.53 | 0.93 / 1.45 | ~120 |
| M2.5 × 0.45 | 3.39 | 1.97 / 2.71 | 3.29 / 4.14 | 1.53 / 2.37 | ~200 |
| M3 × 0.5 | 5.03 | 2.92 / 4.02 | 4.88 / 6.14 | 2.26 / 3.52 | ~300 |
| M4 × 0.7 | 8.78 | 5.09 / 7.02 | 8.52 / 10.71 | 3.95 / 6.15 | ~530 |
| M5 × 0.8 | 14.2 | 8.23 / 11.35 | 13.76 / 17.30 | 6.38 / 9.93 | ~850 |
| M6 × 1.0 | 20.1 | 11.67 / 16.10 | 19.52 / 24.55 | 9.06 / 14.09 | ~1 200 |

- **Shear capacity of a screw** ≈ 0.6 × R_m × A_s through the threads [STD/UNVERIFIED; Eurocode EN 1993-1-8 uses α_v = 0.6 for 8.8 and 0.5 for 10.9/12.9, from memory].
- **In 3D-printed parts, the steel screw is almost never the weak link.** The plastic around it fails first (pull-out, bearing, cracking). Check the plastic, not the bolt.
- Bolt-group loads [STD]:
  - Per-bolt tension F_i = N/n_b + M·y_i/Σy_j².
  - Per-bolt shear = V/n_b, plus torsion T·r_i/Σr_j².
  - Bearing in the plate: σ_br = F/(d·t). Keep it below about the material's compressive strength / SF.
  - Edge distance ≥ 2d [UNVERIFIED for prints; standard for metal].

### 4.2 Hole sizes for 3D printing
| Thread | ISO 273 clearance fine / medium / coarse (mm) [STD, from memory; verify] | Suggested CAD clearance hole, FDM vertical hole [UNVERIFIED] | Tap drill (cut thread) [STD] | Screw directly into plastic, modelled hole [UNVERIFIED] |
|---|---|---|---|---|
| M2 | 2.2 / 2.4 / 2.6 | 2.4 | 1.6 | 1.7–1.8 |
| M2.5 | 2.7 / 2.9 / 3.1 | 2.9 | 2.05 | 2.2 |
| M3 | 3.2 / 3.4 / 3.6 | 3.4–3.5 | 2.5 | 2.6–2.8 |
| M4 | 4.3 / 4.5 / 4.8 | 4.5 | 3.3 | 3.5–3.6 |
| M5 | 5.3 / 5.5 / 5.8 | 5.5–5.6 | 4.2 | 4.4–4.5 |
| M6 | 6.4 / 6.6 / 7.0 | 6.6–6.7 | 5.0 | 5.3–5.4 |

- Vertical FDM holes print undersized. CNC Kitchen measured printed holes ≈ 0.25 mm smaller than CAD [S: [CNC Kitchen, insert datasheets](https://www.cnckitchen.com/blog/are-our-heat-set-insert-datasheets-wrong)]. Hubs: "print it undersized and then drill" for critical holes [S: [Hubs FDM design](https://www.hubs.com/knowledge-base/how-design-parts-fdm-3d-printing/)]. Add 0.13–0.25 mm to holes for sliding fits [S: [UMich/Hubs-derived sheet](https://deepblue.lib.umich.edu/data/downloads/8s45qb25h?locale=fr)].
- Direct-screwed M3 in PETG reached a pull-out of 118 kg, about the same as an insert, but torque-out was only 1 Nm, so it wears out on reassembly [S: CNC Kitchen, below].

### 4.3 Heat-set threaded inserts
Cited data:
- **M3 in PLA (PolySonic PLA, 2026 test):** pull-out ≈ **1 400 N** average with small holes. Strength declines slowly as the hole grows, then drops sharply. An as-printed **4.2 mm CAD hole** keeps about 90 % of max (nominal 4.0 mm; knurl OD 4.6 mm). For smaller inserts, add 0.2–0.3 mm to the nominal hole. The test used many walls and solid infill so the print didn't fail first. — [CNC Kitchen, "Are our heat-set insert datasheets wrong?"](https://www.cnckitchen.com/blog/are-our-heat-set-insert-datasheets-wrong)
- **M3 in PETG** (4 perimeters, 100 % infill):

  | Method | Pull-out | Torque-out |
  |---|---|---|
  | Heat-set insert | 119 kg | **3 Nm** |
  | Direct screw | 118 kg | 1 Nm |
  | Helicoil | 120 kg | 1 Nm |
  | Side-pocket nut | 86 kg | ~2 Nm |
  | Bottom-pocket (captive) nut | 166 kg | ~2 Nm |

  1 Nm on M3 already gives > 1 500 N preload. — [CNC Kitchen, Helicoils vs inserts vs nuts](https://www.cnckitchen.com/blog/helicoils-threaded-insets-and-embedded-nuts-in-3d-prints-strength-amp-strength-assessment)
- **Installation:** iron at print temperature +10–20 °C (≈ 225 °C PLA, 245 °C PETG, 265 °C ABS). Blind holes ≈ 1 mm deeper than the insert. Respect minimum wall thickness. — [CNC Kitchen tips](https://cnckitchen.com/blog/tipps-amp-tricks-fr-gewindeeinstze-im-3d-druck-3awey)
- **MJF PA12, brass inserts:** pull-out 477 N (M2 short) up to > 1 800 N (M5/M6). — [Sculpteo](https://www.sculpteo.com/en/3d-learning-hub/design-guidelines/pull-out-resistance-of-threaded-inserts-testing-and-results/)
- Thin walls and oversized holes "reduce pull-out strength substantially" (secondary summary). — [Jawstec](https://www.jawstec.com/?p=76921)
- McMaster lists minimum material thickness 4.2–4.6 mm for M3 inserts (different insert families). — [McMaster heat-set inserts](https://www.mcmaster.com/heat-set-inserts)

Default table for the app (CNC Kitchen/Ruthex-style "standard" inserts):

| Size | Insert length | Nominal hole Ø | CAD hole Ø (FDM, as printed) | Min wall around insert [UNVERIFIED] | Pull-out, PLA/PETG [mostly UNVERIFIED] | Torque-out [UNVERIFIED except M3] |
|---|---|---|---|---|---|---|
| M2 | 4.0 | 3.2 | 3.4–3.5 | 1.5 mm | ~500 N (scaled) | ~0.8 Nm |
| M2.5 | 5.7 | 3.6 | 3.8–3.9 | 1.6 mm | ~900 N (scaled) | ~1.5 Nm |
| M3 | 5.7 [S, McMaster 5.7 mm installed] | 4.0 [S] | **4.2** [S] | 1.6–2 mm | **1 170–1 400 N** [S] | **3 Nm** [S, PETG] |
| M4 | 8.1 | 5.6 | 5.8 | 2–2.5 mm | ~2 300 N (scaled) | ~5 Nm |
| M5 | 9.5 | 6.4 | 6.6 | 2.5 mm | ~3 000 N (scaled) | ~8 Nm |
| M6 | 12.7 | 8.0 | 8.2 | 3 mm | ~4 500 N (scaled) | ~12 Nm |

- Hole Ø for M2/M4/M5/M6 match a press-in insert table (M2 3.1–3.2, M3 3.9–4.0, M4 5.5–5.6, M5 6.3–6.4, M6 7.9–8.0) [S, low-confidence Scribd copy](https://www.scribd.com/doc/275949988/Dodge-Thread-Inserts). Lengths other than M3 are [UNVERIFIED]; confirm against the Ruthex/CNC Kitchen datasheet.
- "Scaled" pull-out ∝ insert OD × length (shear-out cylinder) from the M3 value [UNVERIFIED].
- **Model pull-out as shear-out of a plastic cylinder** [STD; CNC Kitchen found von Mises/Tresca shear estimates rank correctly]: F ≈ τ_plastic × π·D_insert·L_insert, with τ ≈ 0.5–0.58 × tensile strength. Check: PLA τ ≈ 22 MPa × π × 4.6 × 5.7 ≈ 1 800 N, in the same range as the measured 1 400 N. Apply the Z-direction strength (§5) when the pull is along the layer stacking direction.

### 4.4 Adhesive shear strengths
**Plastics (moulded, not 3D-printed), block shear**, from the [Henkel/Loctite Design Guide for Bonding Plastics, Vol. 5](https://dm.henkel-dam.com/is/content/henkel/Design-Guide-Bonding-Plastics). Values are MPa, unfilled resin. "SF" means the substrate broke before the bond.

| Adhesive (type) | ABS | Polycarbonate | Nylon 6 | PET (polyester) |
|---|---|---|---|---|
| Loctite 401 (CA, surface insensitive) | > 24.1 (SF) | 26.6 | 31.0 | > 22 (SF) |
| Loctite 414 (CA, general purpose) | > 24.1 (SF) | 11.0 | 28.3 | > 15.2 (SF) |
| Loctite 380 (CA, rubber-toughened) | 6.6 | 5.2 | 16.9 | 3.1 |
| E-00CL (fast 5-min-style epoxy) | 3.1 | ~6.2 | ~2.8 | ~2.1 |
| E-30CL (clear epoxy) | 12.4 | 18.3 | 5.5 | 1.4 |
| E-20HP (high-strength epoxy) | 18.3 | 8.3 | 4.1 | 1.7 |
| E-90FL (flexible epoxy) | 24.2 | ~7.9 | ~4.1 | ~3.1 |
| U-05FL (polyurethane) | 4.1 | 5.9 | 4.8 | 3.5 |

- Values marked "~" come from a multi-column PDF table whose columns did not extract cleanly. Spot-check before shipping.
- The guide notes uncured CA can **stress-crack ABS and PC**. ABS is incompatible with anaerobic adhesives.
- No PLA or PETG data were found in the guide. PETG ≈ the PET column (poor for epoxy) [UNVERIFIED].

**Aluminium:**
- Epoxy overlap shear on as-received aluminium ≈ 1 000 psi (**6.9 MPa**), rising to ≈ 5 500 psi (**38 MPa**) with chemical etch. Surface prep dominates. — [3M "Tough Stuff" white paper](https://multimedia.3m.com/mws/media/646994O/3ms-tough-stuff-white-paper.pdf&fn=Tough-Stuff-White-Paper_R6.pdf)
- 3M DP420: 24.8–29.5 MPa on etched aluminium (ASTM D1002, 25 × 13 mm overlap). About 2 500 psi (17 MPa) with MEK/abrade/MEK prep. — [3M DP420 TDS](https://multimedia.3m.com/mws/media/1235389O/dp420-technical-data-sheet.pdf&fn=DP420.pdf)
- CA up to ~1 000 psi (6.9 MPa) overlap shear in general (selection-guide figure). — [3M Scotch-Weld selection guide](https://multimedia.3m.com/mws/media/2493104O/3M%20Scotch-Weld%20SA%20Selection%20Guide%20Brochure.pdf)

**3D-printed PLA:** only informal tests found.
- CA and epoxy are the strongest common options, and sanding helps a lot. — [Core Electronics](https://core-electronics.com.au/guides/best-glue-for-pla-3d-printed-ukulele/); [Hackaday](https://hackaday.com/2019/12/28/stronger-3d-prints-glue-or-carbon-fiber)
- **App default allowables [UNVERIFIED engineering judgement]:**
  - Glued printed joints: epoxy **4 MPa**, CA **3 MPa**, PU **2 MPa**, hot glue **0.5 MPa**, then ÷ SF.
  - Cap the joint at the substrate's interlayer (Z) strength × bond area. A glued printed joint usually fails by layers peeling off the surface, not in the glue.
- **Joint design rules [STD]:**
  - τ_avg = V / A_overlap. Real peak shear at the overlap ends is 2–3× the average, so long overlaps give diminishing returns.
  - Design so glue sees **shear, never peel or cleavage**: sleeve, tongue-and-groove or scarf rather than butt joints.
  - Bond-line ≈ 0.1–0.2 mm for epoxy [UNVERIFIED].

### 4.5 Press-fits and snap-fits
**Press-fit interference for FDM:**
- About 0–0.05 mm on Bambu printers, about 0.2 mm per side on Ultimaker S7. Depends on material, orientation and wall. Print a test coupon. — [UAL CCI fabrication wiki](https://wiki.cci.arts.ac.uk/books/digital-fabrication-lab/page/design-the-clearance-and-tolerance-yC5)
- General starting clearances: ~0.15 mm tight, ~0.3 mm loose. — [U Louisville FFF cheat sheet](https://louisville.edu/amist/amist-print-farm/design-rules-for-fff-3d-printing-cheat-sheet)

**Press-fit holding force [STD, Lamé]:**
- F_axial = μ·p·π·d·L, with diametral interference δ.
- p = δ / { d·[ (1/E_o)((D_o² + d²)/(D_o² − d²) + ν_o) + (1/E_i)((d² + d_i²)/(d² − d_i²) − ν_i) ] }.
- μ ≈ 0.2–0.4 for plastics [UNVERIFIED].
- Plastics **creep and relax**: the app should show press-fits as "location only, add glue or a screw for load" unless the user overrides.

**Cantilever snap-fit [STD]:**
- Max strain ε = 1.5·t·y / L² (constant section; t thickness, y deflection, L arm length). Tapering the arm to half thickness at the tip roughly halves the strain.
- Allowable strain for one-time assembly [UNVERIFIED; no snap-fit guide found this session]: PLA ~1.5–2 %, PETG ~3 %, ABS ~2.5–3 %, nylon ~4 %, PP ~6 %. Use about 60 % of that for repeated use.
- Bambu PLA Basic elongation at break is 12.2 % XY and 7.5 % Z [S, TDS below].
- Print snap arms **flat**, so they bend within the layers and never across them.

### 4.6 Hinges and sliders for FDM
**Living hinges:**
- Thickness 0.4–0.6 mm, at least 2 layers (≈ 2× print resolution, ~0.5 mm).
- Material: PP best, PETG and nylon workable, PLA fails early.
- Orientation: extrusion lines must run *across* the fold, and the hinge must not sit on a layer boundary. Sources differ on flat vs Z-axis orientation, so offer both.
- Sources: [Hubs living hinges](https://www.hubs.com/knowledge-base/how-design-living-hinges-3d-printing/); [MatterHackers](https://www.matterhackers.com/news/living-hinge:--design-guidelines-and-material-selection); [Core77, print in Z](https://core77.com/posts/101647/A-Helpful-Tip-for-Designing-3D-Printed-Living-Hinges-Print-Them-in-the-Z-Axis)
- App: model a living hinge as a rotational release (zero moment about the axis) with a cycle-life warning, never as a load-bearing structural joint.

**Pin hinges:**
- Pins under 5 mm Ø print weakly. Fillet the pin base, or use an off-the-shelf metal pin in a drilled hole [S: [Hubs FDM](https://www.hubs.com/knowledge-base/how-design-parts-fdm-3d-printing/)].
- Checks [STD]:
  - Pin shear τ = F / (n_shear·πd²/4) (double shear n = 2).
  - Pin bending M = F·g_gap/2 for a clevis.
  - Bearing σ_br = F/(d·t_lug).
  - Lug tear-out τ = F / (2·t·e), with edge distance e.
- Print-in-place clearance 0.3–0.5 mm [UNVERIFIED]. A hinge releases moment about its axis, which matters in the solver (§7).

**Sliders / rails:** clearance 0.2–0.4 mm [UNVERIFIED]. They release translation along the slide axis and carry everything else as bearing contact.

---

## 5. 3D-printed part strength

### Takeaway
A printed part is a stack of glued layers. It is strongest along the extrusion lines (XY), and **weakest pulling layers apart (Z)**. Its strength lives mostly in the **perimeters/walls**. Sharp corners and holes concentrate stress, and FDM layer lines are notches themselves. App defaults: use datasheet Z-strength when available, otherwise **Z = 0.5 × XY**. Ignore sparse infill for strength. Require SF ≥ 2 for printed plastics.

### 5.1 Anisotropy data
| Material (source) | Tensile XY (MPa) | Tensile Z (MPa) | Z/XY | Modulus XY / Z |
|---|---|---|---|---|
| Bambu PLA Basic, 100 % infill [S: [Bambu PLA Basic TDS](https://cdn.shopify.com/s/files/1/0380/5149/files/Bambu_PLA_Basic_Technical_Data_Sheet.pdf)] | 39 ± 2 | 35 ± 3 | 0.90 | 2 680 / 2 160 MPa. Bending strength 76 / 68 MPa. HDT 54–57 °C |
| Prusament PLA [S: [Prusament PLA sheet via MatterHackers](https://www.matterhackers.com/r/xFvGl8)] | yield 51 ± 3 (horizontal), 59 ± 2 (vertical XZ) | Z not given | — | — |
| Prusament PETG [S: search summary of [Prusa PETG tech sheet](https://cdn.shopify.com/s/files/1/1745/6181/files/PETG_TechSheet_ENG.pdf); PDF text garbled, so partly UNVERIFIED] | 47 (x) / 50 (y) | 30 | 0.64 | ~1.5 GPa |
| Bambu PETG HF [S: search summary of Bambu TDS] | 34 ± 4 | 23 ± 4 | 0.68 | — |
| ABS (literature) [S: [ETS Montréal / review](https://espace2.etsmtl.ca/32374/1/83%20-%20Weibull%20analysis%20of%20the%20effect%20of%20d.pdf)] | — | −47.8 % vs XY | ~0.52 | — |
| General FFF review [S: [NSF PAR](https://par.nsf.gov/servlets/purl/10651139)] | — | 40–50 % lower | 0.5–0.6 | — |
| Bambu PA6-CF (forum, modulus only) [S, low confidence] | — | — | ~0.5 (modulus) | 4 430 / 2 170 MPa |

- Higher nozzle temperature and thinner layers improve interlayer bonding. Staggered ("brick") layers gave +25 % for PETG [S: same review].
- **Default knockdowns [UNVERIFIED]:**
  - Z/XY = 0.5 when there is no TDS Z value; nylon and CF-filled 0.4–0.5.
  - Overall "as-printed vs datasheet" = 0.8 for hobby printers.
  - **PLA softens at ~55 °C** (HDT 54 °C [S, Bambu]). Warn for cars, sun and near motors/ESCs.
  - Creep: warn when sustained stress > ~25 % of strength.

### 5.2 Infill and perimeters
- CNC Kitchen tests (secondary report): **more perimeters raise strength more than more infill**. 100 % infill gives the highest absolute strength, but strength-to-weight favours fewer infill and more walls. Doubling extrusion width at 2 perimeters beat 4 normal perimeters (39 vs 33 kg hook). — [3DPrinting.com summary](https://3dprinting.com/how-to/how-to-get-stronger-fdm-3d-prints/); [CNC Kitchen extrusion width](https://cnckitchen.com/blog/the-effect-of-extrusion-width-on-strength-and-quality-of-3d-prints?format=amp)
- **App model [STD reasoning]:**
  - Treat a printed member as a **shell** of wall thickness t_w = n_perimeters × line width (plus top/bottom layers), around a core of effective modulus E_core ≈ E × infill fraction for grid/gyroid along the load [UNVERIFIED; Gibson–Ashby bending-dominated foams scale ∝ ρ²].
  - For strength, ignore infill below ~30 % (conservative).
  - Since bending is carried by the outer fibres (§1.3), a 4-wall part is often 70–90 % as strong in bending as a solid one at far less mass [UNVERIFIED].

### 5.3 Design rules
| Rule | Value | Source |
|---|---|---|
| Minimum wall (reliable) | ≥ 1.5 mm printable, ≥ 2 mm for strength; Core77 says 1 mm min, 2 mm protrusions, 3 mm pins; Stratasys ≈ 4 × layer height | [UMich/Hubs sheet](https://deepblue.lib.umich.edu/data/downloads/8s45qb25h?locale=fr); [Core77](https://www.core77.com/posts/74401/Design-Rules-for-3D-Printing); [Stratasys FDM guide](https://www.stratasys.com/siteassets/sdm/content---website-storage/design-guides/dg_sdm_fdm_0725a.pdf) |
| Overhang without support | ≤ 45° | [Hubs](https://www.hubs.com/knowledge-base/how-design-parts-fdm-3d-printing/) |
| Bridges | < 5 mm sag-free | Hubs |
| Pins | ≥ 5 mm Ø or a metal pin; fillet the base | Hubs |
| Fillets | Radius ≈ wall thickness at inside corners and at load-path changes | [Core Electronics](https://core-electronics.com.au/guides/designing-fdm-printed-parts-for-manufacture/) |
| Orientation | Layer lines **parallel** to the main tensile/bending stress. Never load a thin feature in Z tension. Horizontal holes give stronger joints, vertical holes give rounder holes. | [UW-Madison ME design lab](https://medesignlab.me.wisc.edu/?p=160); Core Electronics |
| Layer interfaces | Layer valleys are built-in notches: "a crack will want to form" | Hubs |

App orientation advice (implementable): for each member, compute the principal stress direction at the root. If the angle between it and the build Z-axis is under ~45° and σ > 0.3 × σ_Z, suggest "rotate this part so it lies flat".

### 5.4 Stress concentration factors [STD, Peterson's charts from memory; verify]
| Feature | K_t (approx.) |
|---|---|
| Small round hole in a wide plate, tension | 3.0 (on gross stress) |
| Hole in a finite-width strip, d/W = 0.3, net-section basis | ≈ 2.3 |
| Hole in a plate under bending | ≈ 1.8–2.0 |
| Shoulder fillet r/d = 0.1, tension / bending | ≈ 1.7 / 1.5 |
| Shoulder fillet r/d = 0.02 (nearly sharp) | ≈ 2.5–3 |
| Sharp inside corner (r → 0) | theoretically ∞. Use ≥ 3 and tell the user to add a fillet. |

- Apply K_t fully for brittle-ish printed plastics and glue lines. For ductile metals under static load K_t matters less (local yielding redistributes), but it fully matters for fatigue (vibrating drone arms).
- Measured FDM K_t differs from theory: perimeters reinforce hole edges and lower K_t. — [ERAU FDM stress concentration](https://commons.erau.edu/pr-discovery-day/2024/presentations/50)

---

## 6. How beginner-friendly tools present results

### Cited Findings
- **Autodesk Fusion:**
  - Safety factor is the default first result.
  - Below 1.0 means failure is expected (permanent deformation or breakage). Exactly 1.0 means imminent failure.
  - Designers typically aim for a minimum of 1.5–6 depending on application.
  - Three views: Traffic Light (default), Below Target and Above Target.
  - Source: [Fusion help, Safety factor result](https://help.autodesk.com/cloudhelp/ENU/Fusion-Simulate/files/GUID-8D0B2980-6B54-4006-A89E-53C0C2E202B4.htm)
- **Fusion Traffic Light defaults:**
  - **Red < 2.0** "may bend or break". **Green 2.0–4.0** "an acceptable design". **Blue > 4.0** "appears to be over-engineered".
  - Thresholds are slider-adjustable. Legend segment lengths show the share of the model in each band.
  - Source: [Fusion help, "Is my design strong enough?"](https://help.autodesk.com/cloudhelp/ENU/Fusion-Simulate/files/SIM-SF-TRAFFIC-LIGHT-CPT.htm)
- **Fusion legend:** the continuous safety-factor legend defaults to 0–15, with an extra "Min" tick at the actual minimum. Setting the min to 1 makes marginal areas red. — [Fusion results tools](https://www.autodesk.com/certification/learn/course/fusion360-simulation-applications-for-static-stress-analysis-professional/W2TZxQi5gihEssk3isY3V)
- **SolidWorks Factor of Safety plot:** regions below the chosen FoS (1 by default) are **red**, safe regions **blue**. — [SolidWorks help, Factor of Safety](https://help.solidworks.com/2012/english/SolidWorks/cworks/idh_protection_all_criteria.htm)
- **Onshape Simulation:** stress/displacement plots with a draggable colour legend. Users asked for a min-FoS readout and admin-set colour bands (forum). — [Onshape forum](https://forum.onshape.com/discussion/comment/83850); [min/max thread](https://forum.onshape.com/discussion/23964/how-to-find-determine-simulation-min-max-values)
- **SkyCiv Beam:**
  - Reactions, shear force diagram, bending moment diagram, deflection and stress, plus hand-calculation export.
  - Its capacity calculators report a **utility ratio** (demand/capacity, e.g. 50 %).
  - Deflection limits used in building practice: L/360 floors, L/240 roofs, L/180 cantilevers.
  - Sources: [SkyCiv free beam calculator](https://skyciv.com/free-beam-calculator/); [SkyCiv I-beam capacity calculator](https://skyciv.com/quick-calculators/i-beam-load-capacity-calculator/); [beam deflection explainer](https://dev.to/shahzaib_ac0f255bcd57da46/beam-deflection-calculator-know-if-your-beam-will-sag-4416)
- **SimScale:** no SimScale-specific safety-factor documentation found this session. [GAP]

### Recommendation for Renaissance
- **Primary metric: safety factor at the user's chosen g-level** (and the equivalent max g). Show it as discrete bands with words, not only colours:

| SF band (vs yield, metals; vs strength, prints) | Colour | Label | Plain-language text |
|---|---|---|---|
| < 1.0 | Red | **Fails** | "Will bend permanently or break at this g." |
| 1.0 – 1.5 | Orange | **Marginal** | "Holds, but no safety margin. A hard landing could break it." |
| 1.5 – 3 | Green | **OK** | "Strong enough with a healthy margin." |
| > 3 (> 4 for metals) | Blue | **Heavy** | "Stronger than needed. You could make it lighter." |

- For printed plastics, **shift the bands up by ~1.33×** (OK starts at 2.0), matching Fusion's red < 2 default, because of the knockdowns. Make thresholds per-material properties, not UI constants.
- Use a separate **utilisation** number (= 1/SF, shown as a % bar) in lists. Beginners read "87 % used" more easily than "SF 1.15".
- **Overlay:**
  - Colour each part and joint by its band.
  - Pulse or outline the single **weakest link** and auto-focus the camera on it.
  - For continuous stress (v2/v3), use a perceptual sequential map (viridis-like), with the band thresholds as tick marks.
  - Add icons/labels so red/green is never the only cue (colour-blind users).
- **Deflection view:**
  - Show the deformed shape with an explicit exaggeration factor ("shape exaggerated 20×").
  - Toggle "true scale".
  - Warn when δ_tip/L > 5 % [UNVERIFIED for aero; prevents flutter/control issues] and mark "results approximate" when > 10 %.
- **Per-item inspector card:** load (N), moment (N·m), stress (MPa), material limit, SF, max g (bend/break), deflection, governing failure mode ("bending at root", "buckling", "insert pull-out", "glue shear", "layer separation"), and one concrete fix suggestion.

---

## 7. Recommendation: progressive implementation path

### v1: joint-tree cantilever checks (pure TS, instant, no matrix solve)
**Model:**
- The assembly is a **tree** of parts connected by joints, rooted at the **load-reaction part** chosen by the load case:

  | Load case | Root part |
  |---|---|
  | "Held/landing" | Landing gear or user-picked support |
  | "Flight manoeuvre" | Wing/lift parts; v1 approximation: fuselage at wing root |
  | "Rocket boost" | Motor mount |
  | "Hover/max thrust" | Each motor reacts its own thrust |
- Loads come only from n·g × mass (inertia relief). Plus, optionally, point forces: thrust at motors, lift at the wing, applied at an aerodynamic centre the app already knows.

**Per joint j (edge parent → child), using the existing mass properties:**
1. Subtree mass m_s and CoM r_s.
2. Force F = m_s·n·**g_vec** (+ any applied forces in the subtree).
3. Moment M = (r_s − r_j) × F (+ Σ (r_k − r_j) × F_k).
4. Resolve into the joint/member local frame: axial N, shears V_y and V_z, torsion T, bending M_y and M_z.
5. Releases: a hinge zeroes the moment about its axis (if non-zero, the tree is a mechanism, so warn "this hinge can't hold this load; it will swing"). A slider zeroes force along its axis.

**Member checks** (each strut/rod/box/tube as a beam from its parent joint): σ = N/A + √(M_y² + M_z²)/Z (round) or N/A + M_y/Z_y + M_z/Z_z, then τ, σ_vm, SF and n_bend/n_break; Euler buckling if N < 0. Evaluate at the joint end (max M) and at any section change.

**Joint checks by type:**

| Joint | Check |
|---|---|
| Bolted | Bolt-group tension/shear (§4.1). Bolt vs proof load. Plastic bearing F/(d·t). Insert pull-out or thread shear-out (§4.3). Use Z-strength when pulling along layers. |
| Glued | Area-average shear + moment converted to peel, warning when peel dominates. Allowable = min(adhesive, substrate interlayer). |
| Press-fit | Friction capacity μ·p·A (with a creep warning). |
| Hinge | Pin shear, bearing, lug tear-out. |
| Slider | Bearing pressure. |

**Deflection:**
- Chain cantilever results. Each member's tip deflection/rotation (§1.1) plus parent rotation × lever gives the tip position of the whole chain.
- This is approximate, but enough for "floppy" warnings and an exaggerated deformed-shape preview.

**Data needed:**
- Material: E, ν (or G), ρ, σ_y, σ_u. For prints: σ_XY, σ_Z, E_XY, E_Z, HDT, elongation.
- Section from primitive geometry.
- Fastener table (§4.1), insert table (§4.3), adhesive table (§4.4), joint geometry (bolt pattern, bond area, pin Ø, lug thickness).
- Load-case presets (§3).

**Pitfalls:**
- Closed loops: trusses, twin booms, braced wings and quad frames with a ring are not trees. v1 must either cut a loop (conservative: assume one path carries all load) or flag "needs v2".
- Choosing the root changes the answers, so expose it as a visible "supported here" pin icon.
- Units.
- Don't report deflection numbers when δ/L > 0.1 or SF < 1 (they are meaningless; see §1.5).
- Thin-walled parts in v1 must also run the plate/shell buckling check (§2), otherwise hollow wings look falsely strong.

### v2: 3D frame FEM (direct stiffness method, still pure TS)
**Elements:** 2-node 3D Euler–Bernoulli beams, 6 DOF per node (u, v, w, θx, θy, θz), 12×12 local stiffness [STD]:
- Axial: EA/L.
- Torsion: GJ/L.
- Bending (each plane): 12EI/L³, 6EI/L², 4EI/L, 2EI/L.
- Transform with K_global = Tᵀ·k·T, where T is a block-diagonal of four 3×3 direction-cosine matrices (needs a reference vector for the section's roll orientation).
- Timoshenko variant (adds shear deformation via Φ = 12EI/(κGAL²)) matters for short deep members.

**Assembly and solve:**
- Assemble sparse K and solve K·u = f.
- Dense Cholesky is fine up to ~2 000 DOF (≈ 330 nodes). Beyond that use sparse skyline/Cholesky; there is no dominant TS FE library, so expect a few hundred lines. Consider Rust→WASM (`nalgebra`/`faer`) if the core grows.
- Recover end forces f_local = k·T·u_e, then stresses as in v1.

**Joints:**
- Rigid (shared node).
- Hinge/slider: DOF releases via static condensation or duplicate nodes with constraint equations.
- Semi-rigid: rotational springs for bolted plastic joints. Their stiffness is unknown, so expose it as "rigid / pinned" bounds and report both.

**Free-flying vehicles (no ground):** use **inertia relief**.
- Apply n·g·m at nodes (lumped mass from existing mass properties) plus balancing lift/thrust.
- Constrain 6 DOF with a statically determinate 3-2-1 support at the reference node. Check that reaction forces ≈ 0 to validate the balance.

**Extras that become cheap:**
- **Linear buckling**: generalized eigenproblem (K + λ·K_G)·φ = 0 gives λ_min = buckling load factor, directly "max g before buckling".
- **Modal**: K·φ = ω²·M·φ gives natural frequencies. Use it to check arm frequencies against motor RPM for drone vibration, and later for flutter.
- Subdivide each member into 4–8 elements for distributed mass and accurate deflected shape.

**Pitfalls:**
- Singular K from mechanisms (hinges, unconstrained rotation about a strut axis). Detect with a pivot tolerance and tell the user which part "can spin freely".
- Large-deflection cases need geometric nonlinearity (corotational). Flag rather than solve in v2.
- Beams can't see local skin buckling or stress concentrations. Keep the v1 local checks as post-processing on top of FEM forces.
- Verify against closed-form cases (cantilever, simply supported, Euler column) in unit tests. Tolerance < 0.5 %.

### v3: shell/solid FEM via external tools
**Solver:** CalculiX `ccx` (GPL-2).
- Abaqus-style `.inp` input.
- Shell S8R/S4 elements for skins/spars, C3D10 tets for solids.
- `*STATIC`, `*BUCKLE` for skin/shell buckling, `*FREQUENCY`, nonlinear geometry, contact for bolted joints.
- Ship the unmodified binary as a separate process communicating by files. Treat it as GPL "aggregation", and get legal review (same reasoning as XFOIL in `Simulation stack for Renaissance/aerodynamics.md`).

**Mesher:** Gmsh (GPL-2+) or Netgen (LGPL-2.1).

**Alternatives:** Code_Aster (GPL, heavy), Elmer (GPL), FEniCSx (LGPL, Python).

**Material model:** FDM parts are *transversely isotropic* (E_XY, E_Z, G, ν) with infill homogenisation, or shells with wall thickness + core.

**Pitfalls:**
- **Stress singularities:** at sharp re-entrant corners and point loads, the stress → ∞ under mesh refinement. Report fillet-region or averaged stresses and warn "sharp corner: add a fillet", never the raw peak.
- Mesh-quality checks.
- Solve time: seconds to minutes, so run it async with progress.
- Contact and preload make bolted joints nonlinear.
- Validate against v2 on frame-like geometry.

### Data model checklist (all versions)
- `Material { E, nu, rho, sigmaY, sigmaU, elongation, isPrinted, sigmaXY?, sigmaZ?, EXY?, EZ?, HDT?, sources[] }`
- `Section { A, Iy, Iz, J, Zy, Zz, Zp?, rgMin, wallThickness? }`, derived from primitives.
- `Joint { type: bonded|bolted|insert|pressfit|hinge|slider|rigid, frame, releases[6], fasteners?: {size, class, count, pattern[]}, bondArea?, adhesive?, pinDia?, lugThickness?, interference? }`
- `LoadCase { name, nVector, rootPartId, appliedForces[], limitFactor, ultimateFactor=1.5 }`
- `Result { forces{N,Vy,Vz,T,My,Mz}, sigmaVM, SF_yield, SF_ult, nBend, nBreak, nBuckle?, deflection, mode, fixHint }`
- Store `sources[]` and an `unverified` flag on every table value, so the UI can show "estimated" badges.

---

## Summary: key numbers and decisions

- **Formulas:**
  - Root moment = n·g·m_subtree × lever arm to the subtree CoM.
  - σ = N/A + M/Z.
  - δ_tip = PL³/3EI (point) and wL⁴/8EI (self-weight).
  - P_cr = π²EI/(KL)² (default K = 1).
  - Skin buckling σ_cr = 4π²E/(12(1−ν²))·(t/b)².
- **Worked example (6 mm 6061-T6 rod, 1 m, 10 kg):**
  - σ ≈ 4.6 GPa, SF ≈ 0.06. It can only carry ~0.56 kg before yielding and sags ~0.44 m doing so.
  - A 25 × 1.5 mm tube (299 g) carries the 10 kg at SF 1.7 with 63 mm deflection.
- **Wings:** max moment at the root, M_root ≈ n·W·b/9.4 (elliptic) to n·W·b/8 (conservative). Hollow printed skins buckle at a small fraction of material strength: 0.8 mm PLA over a 50 mm bay buckles at ~2.6 MPa vs 39 MPa strength. Ribs and stringers fix that. "Weakest at widest" is wrong: the weak spot is max M/Z, buckling-prone bays or discontinuities.
- **Load factors:**
  - Ultimate = 1.5 × limit (FAR 25.303). Full-size limits are 3.8 / 4.4 / 6.0 g (normal/utility/acrobatic), negative 0.4–0.5×.
  - App defaults: sport RC 4 g, aerobatic 6–8 g, drones T/W plus a crash case n = 1 + h/d, rockets n = T_peak/W − 1 with T/W ≥ 5.
  - Max g = σ_allow / σ(1 g), taking the minimum over all members and modes.
- **Fasteners:**
  - M3 stress area 5.03 mm². 8.8 proof/ult 2.92/4.02 kN, 12.9 4.88/6.14 kN, A2-70 2.26/3.52 kN.
  - In prints the plastic fails first. M3 insert pull-out ≈ 1.2–1.4 kN and torque-out 3 Nm. M3 insert CAD hole 4.2 mm.
- **Adhesives:**
  - CA on ABS/PC/nylon 11–31 MPa (often the substrate breaks). Epoxy 3–24 MPa depending on grade and plastic. PET/PETG is poor.
  - Epoxy on aluminium 7 MPa unprepared to 25–38 MPa etched.
  - App default for glued prints: 3–4 MPa, capped by layer adhesion.
- **Printed plastics:** Z strength 0.64–0.9 × XY on datasheets, 0.5 in literature, so default 0.5. Count perimeters, ignore sparse infill, use K_t ≈ 3 at holes and sharp corners, require SF ≥ 2, and warn above ~55 °C for PLA.
- **Presentation:** SF bands < 1 red "Fails", 1–1.5 orange "Marginal", 1.5–3 green "OK", > 3 blue "Heavy" (prints: shift to 2). Fusion's defaults are red < 2, green 2–4, blue > 4. Show utilisation %, max-g gauges and a highlighted weakest link, with words and icons, not colour alone.
- **Roadmap:** v1 tree cantilever checks using existing mass/CoM (days of work, instant). v2 12-DOF frame FEM with inertia relief, linear buckling and modes (weeks, pure TS or WASM). v3 CalculiX shells/solids as an external GPL process (legal review, mesh and singularity handling).

## Gaps
- No primary CNC Kitchen data for PETG/ABS insert pull-out at sizes other than M3. Insert lengths for M2/M2.5/M4–M6 are not verified against a Ruthex datasheet.
- No manufacturer breaking loads for nylon screws.
- No snap-fit allowable strains for PLA/PETG.
- No adhesive data on printed PLA/PETG beyond informal tests.
- Recommended effective-length factors, ISO 273 clearance holes, Peterson K_t values and the cylinder-buckling knockdown are from memory. Verify them before shipping.
- Rocket peak-g and recovery-shock ranges and RC-specific design load factors are unverified rules of thumb. No RC design standard was found.
- SimScale presentation conventions were not found.
