// Preset material library. Values are typical room-temperature handbook figures
// (e.g. MatWeb / ASM / manufacturer datasheets). Real stock varies by temper,
// supplier and orientation — treat them as engineering starting points.
// Composites and woods are quasi-isotropic / along-grain approximations.

export type MaterialCategory =
  | 'Metal'
  | 'Composite'
  | 'Polymer'
  | 'Wood'
  | 'Foam'
  | 'Ceramic & Glass'
  | 'Fluid'
  | 'Energy storage';

export interface Material {
  id: string;
  name: string;
  category: MaterialCategory;
  /** kg/m³ */
  density: number;
  /** Young's modulus, GPa */
  youngsModulus: number;
  /** Yield strength, MPa (null for brittle materials or fluids) */
  yieldStrength: number | null;
  /** Ultimate tensile strength, MPa */
  tensileStrength: number | null;
  poissonsRatio: number | null;
  /** W/(m·K) */
  thermalConductivity: number | null;
  /** Coefficient of thermal expansion, µm/(m·K) */
  thermalExpansion: number | null;
  /** Approx. max continuous service temperature, °C */
  maxServiceTemp: number | null;
  /** Display color for the viewport */
  color: string;
  metalness: number;
  roughness: number;
  notes?: string;
  custom?: boolean;
  /** J/(kg·K) */
  specificHeat?: number | null;
  /** thermal emissivity 0–1 (surface finish dependent) */
  emissivity?: number | null;
  /** coefficient of restitution against a hard surface, 0–1 (bounciness) */
  restitution?: number | null;
  /** sliding friction coefficient */
  friction?: number | null;
  /** temperatures (°C) where the material's behaviour changes */
  softeningC?: number | null;   // glass transition / heat-deflection: loses stiffness
  meltingC?: number | null;     // melts (metals: solidus)
  decompositionC?: number | null; // chars / burns / resin breaks down
  freezingC?: number | null;    // fluids: freezes below
  boilingC?: number | null;     // fluids: boils above
  runawayC?: number | null;     // batteries: thermal runaway onset
}

type M = Omit<Material, 'metalness' | 'roughness'> & Partial<Pick<Material, 'metalness' | 'roughness'>>;

const metal = (m: Omit<M, 'category'>): Material => ({ metalness: 0.85, roughness: 0.35, category: 'Metal', ...m });
const nonMetal = (m: M): Material => ({ metalness: 0.0, roughness: 0.6, ...m });

export const PRESET_MATERIALS: Material[] = [
  // ── Metals ────────────────────────────────────────────────────────────────
  metal({ id: 'al-6061-t6', name: 'Aluminium 6061-T6', density: 2700, youngsModulus: 68.9, yieldStrength: 276, tensileStrength: 310, poissonsRatio: 0.33, thermalConductivity: 167, thermalExpansion: 23.6, maxServiceTemp: 150, color: '#c9ced6', notes: 'General-purpose structural aluminium; weldable, easy to machine.' }),
  metal({ id: 'al-7075-t6', name: 'Aluminium 7075-T6', density: 2810, youngsModulus: 71.7, yieldStrength: 503, tensileStrength: 572, poissonsRatio: 0.33, thermalConductivity: 130, thermalExpansion: 23.6, maxServiceTemp: 120, color: '#bfc5cf', notes: 'High-strength aerospace alloy; poor weldability.' }),
  metal({ id: 'al-2024-t3', name: 'Aluminium 2024-T3', density: 2780, youngsModulus: 73.1, yieldStrength: 345, tensileStrength: 483, poissonsRatio: 0.33, thermalConductivity: 121, thermalExpansion: 23.2, maxServiceTemp: 120, color: '#c4c9d1', notes: 'Classic fuselage skin alloy; good fatigue resistance.' }),
  metal({ id: 'steel-1018', name: 'Steel AISI 1018', density: 7870, youngsModulus: 205, yieldStrength: 370, tensileStrength: 440, poissonsRatio: 0.29, thermalConductivity: 51.9, thermalExpansion: 12.0, maxServiceTemp: 400, color: '#8a9099', roughness: 0.45 }),
  metal({ id: 'steel-4130', name: 'Steel 4130 Chromoly', density: 7850, youngsModulus: 205, yieldStrength: 460, tensileStrength: 670, poissonsRatio: 0.29, thermalConductivity: 42.7, thermalExpansion: 12.2, maxServiceTemp: 400, color: '#7f868f', notes: 'Normalized. Common for welded airframe tubing.' }),
  metal({ id: 'ss-304', name: 'Stainless Steel 304', density: 8000, youngsModulus: 193, yieldStrength: 215, tensileStrength: 505, poissonsRatio: 0.29, thermalConductivity: 16.2, thermalExpansion: 17.3, maxServiceTemp: 870, color: '#a9afb7' }),
  metal({ id: 'ss-17-4ph', name: 'Stainless 17-4 PH (H1025)', density: 7800, youngsModulus: 196, yieldStrength: 1000, tensileStrength: 1070, poissonsRatio: 0.27, thermalConductivity: 18.4, thermalExpansion: 10.8, maxServiceTemp: 315, color: '#9ea4ac' }),
  metal({ id: 'ti-6al-4v', name: 'Titanium Ti-6Al-4V', density: 4430, youngsModulus: 113.8, yieldStrength: 880, tensileStrength: 950, poissonsRatio: 0.342, thermalConductivity: 6.7, thermalExpansion: 8.6, maxServiceTemp: 400, color: '#9a9488', notes: 'Grade 5. Best strength-to-weight of common metals.' }),
  metal({ id: 'inconel-718', name: 'Inconel 718', density: 8190, youngsModulus: 200, yieldStrength: 1034, tensileStrength: 1241, poissonsRatio: 0.29, thermalConductivity: 11.4, thermalExpansion: 13.0, maxServiceTemp: 700, color: '#8d8a82', notes: 'Nickel superalloy for hot sections and rocket engines.' }),
  metal({ id: 'mg-az31b', name: 'Magnesium AZ31B', density: 1770, youngsModulus: 45, yieldStrength: 200, tensileStrength: 260, poissonsRatio: 0.35, thermalConductivity: 96, thermalExpansion: 26, maxServiceTemp: 120, color: '#d2d4d0' }),
  metal({ id: 'cu-c110', name: 'Copper C110', density: 8890, youngsModulus: 115, yieldStrength: 69, tensileStrength: 220, poissonsRatio: 0.31, thermalConductivity: 388, thermalExpansion: 17, maxServiceTemp: 200, color: '#c27a4a' }),
  metal({ id: 'brass-c360', name: 'Brass C360', density: 8500, youngsModulus: 97, yieldStrength: 310, tensileStrength: 385, poissonsRatio: 0.31, thermalConductivity: 115, thermalExpansion: 20.5, maxServiceTemp: 200, color: '#c9a64a' }),
  metal({ id: 'tungsten', name: 'Tungsten', density: 19300, youngsModulus: 411, yieldStrength: 750, tensileStrength: 980, poissonsRatio: 0.28, thermalConductivity: 173, thermalExpansion: 4.5, maxServiceTemp: 1500, color: '#6e7076', notes: 'Ballast / counterweights.' }),

  // ── Composites ───────────────────────────────────────────────────────────
  nonMetal({ id: 'cfrp-qi', name: 'Carbon Fiber / Epoxy (quasi-iso)', category: 'Composite', density: 1600, youngsModulus: 50, yieldStrength: null, tensileStrength: 600, poissonsRatio: 0.3, thermalConductivity: 5, thermalExpansion: 2, maxServiceTemp: 120, color: '#26282c', roughness: 0.35, notes: 'Quasi-isotropic layup [0/±45/90]. Brittle — design to ultimate.' }),
  nonMetal({ id: 'cfrp-ud', name: 'Carbon Fiber / Epoxy (unidirectional)', category: 'Composite', density: 1550, youngsModulus: 135, yieldStrength: null, tensileStrength: 1500, poissonsRatio: 0.3, thermalConductivity: 7, thermalExpansion: -0.3, maxServiceTemp: 120, color: '#1f2125', roughness: 0.3, notes: 'Values along the fiber direction only.' }),
  nonMetal({ id: 'gfrp', name: 'Fiberglass (E-glass / Epoxy)', category: 'Composite', density: 1900, youngsModulus: 25, yieldStrength: null, tensileStrength: 350, poissonsRatio: 0.28, thermalConductivity: 0.35, thermalExpansion: 12, maxServiceTemp: 120, color: '#d8dcc8', roughness: 0.4 }),
  nonMetal({ id: 'aramid', name: 'Aramid (Kevlar 49) / Epoxy', category: 'Composite', density: 1380, youngsModulus: 30, yieldStrength: null, tensileStrength: 500, poissonsRatio: 0.34, thermalConductivity: 0.3, thermalExpansion: -2, maxServiceTemp: 120, color: '#d6b84a' }),

  // ── Polymers (incl. common 3D printing filaments) ────────────────────────
  nonMetal({ id: 'pla', name: 'PLA', category: 'Polymer', density: 1240, youngsModulus: 3.5, yieldStrength: 60, tensileStrength: 65, poissonsRatio: 0.36, thermalConductivity: 0.13, thermalExpansion: 68, maxServiceTemp: 50, color: '#e6e8ec', notes: 'Solid (100% infill) values. Printed parts are weaker across layers.' }),
  nonMetal({ id: 'lw-pla', name: 'LW-PLA (foamed, printed)', category: 'Polymer', density: 550, youngsModulus: 1.0, yieldStrength: 18, tensileStrength: 19, poissonsRatio: 0.36, thermalConductivity: 0.06, thermalExpansion: 68, maxServiceTemp: 50, color: '#eceae2', notes: 'Foaming PLA as printed for RC planes. Density: colorFabb spec 0.40–0.48 g/cm³ at full foaming; CNC Kitchen measured ~44 % of PLA (0.55) in practice — used here. Stiffness and strength are estimates (foams lose them roughly as density^1.5), not from a data sheet.' }),
  nonMetal({ id: 'petg', name: 'PETG', category: 'Polymer', density: 1270, youngsModulus: 2.1, yieldStrength: 50, tensileStrength: 53, poissonsRatio: 0.38, thermalConductivity: 0.2, thermalExpansion: 60, maxServiceTemp: 70, color: '#9fd3e8' }),
  nonMetal({ id: 'abs', name: 'ABS', category: 'Polymer', density: 1050, youngsModulus: 2.3, yieldStrength: 40, tensileStrength: 44, poissonsRatio: 0.35, thermalConductivity: 0.17, thermalExpansion: 90, maxServiceTemp: 85, color: '#f0eee6' }),
  nonMetal({ id: 'pa66', name: 'Nylon PA66', category: 'Polymer', density: 1140, youngsModulus: 3.0, yieldStrength: 82, tensileStrength: 85, poissonsRatio: 0.39, thermalConductivity: 0.25, thermalExpansion: 80, maxServiceTemp: 100, color: '#efe9da' }),
  nonMetal({ id: 'pc', name: 'Polycarbonate', category: 'Polymer', density: 1200, youngsModulus: 2.4, yieldStrength: 62, tensileStrength: 68, poissonsRatio: 0.37, thermalConductivity: 0.2, thermalExpansion: 65, maxServiceTemp: 115, color: '#dfe7ee' }),
  nonMetal({ id: 'peek', name: 'PEEK', category: 'Polymer', density: 1300, youngsModulus: 3.6, yieldStrength: 100, tensileStrength: 100, poissonsRatio: 0.4, thermalConductivity: 0.25, thermalExpansion: 47, maxServiceTemp: 250, color: '#c9b48c' }),
  nonMetal({ id: 'pmma', name: 'Acrylic (PMMA)', category: 'Polymer', density: 1180, youngsModulus: 3.2, yieldStrength: null, tensileStrength: 70, poissonsRatio: 0.37, thermalConductivity: 0.19, thermalExpansion: 70, maxServiceTemp: 80, color: '#cfe6f2', roughness: 0.1 }),
  nonMetal({ id: 'pom', name: 'Acetal (POM / Delrin)', category: 'Polymer', density: 1410, youngsModulus: 2.9, yieldStrength: 65, tensileStrength: 70, poissonsRatio: 0.35, thermalConductivity: 0.31, thermalExpansion: 110, maxServiceTemp: 90, color: '#f4f4f0' }),
  nonMetal({ id: 'tpu-95a', name: 'TPU 95A', category: 'Polymer', density: 1210, youngsModulus: 0.026, yieldStrength: null, tensileStrength: 35, poissonsRatio: 0.48, thermalConductivity: 0.2, thermalExpansion: 150, maxServiceTemp: 80, color: '#3a3f47', notes: 'Flexible elastomer.' }),
  nonMetal({ id: 'silicone', name: 'Silicone Rubber', category: 'Polymer', density: 1100, youngsModulus: 0.005, yieldStrength: null, tensileStrength: 8, poissonsRatio: 0.49, thermalConductivity: 0.2, thermalExpansion: 250, maxServiceTemp: 200, color: '#b9312e' }),

  // ── Woods (along grain, ~12% moisture) ────────────────────────────────────
  nonMetal({ id: 'balsa', name: 'Balsa (medium)', category: 'Wood', density: 160, youngsModulus: 3.4, yieldStrength: null, tensileStrength: 14, poissonsRatio: 0.3, thermalConductivity: 0.05, thermalExpansion: 4, maxServiceTemp: 100, color: '#e8d4a6', roughness: 0.85, notes: 'Model aircraft classic. Density varies 100–250 kg/m³.' }),
  nonMetal({ id: 'spruce', name: 'Sitka Spruce', category: 'Wood', density: 450, youngsModulus: 11, yieldStrength: null, tensileStrength: 75, poissonsRatio: 0.37, thermalConductivity: 0.12, thermalExpansion: 4, maxServiceTemp: 100, color: '#e3c58f', roughness: 0.8, notes: 'Traditional aircraft spar wood.' }),
  nonMetal({ id: 'basswood', name: 'Basswood', category: 'Wood', density: 420, youngsModulus: 10, yieldStrength: null, tensileStrength: 60, poissonsRatio: 0.36, thermalConductivity: 0.12, thermalExpansion: 4, maxServiceTemp: 100, color: '#eedcb3', roughness: 0.8 }),
  nonMetal({ id: 'birch-ply', name: 'Birch Plywood (aircraft)', category: 'Wood', density: 680, youngsModulus: 12, yieldStrength: null, tensileStrength: 60, poissonsRatio: 0.3, thermalConductivity: 0.15, thermalExpansion: 6, maxServiceTemp: 100, color: '#d9b77e', roughness: 0.8 }),

  // ── Foams & cores ────────────────────────────────────────────────────────
  nonMetal({ id: 'eps', name: 'EPS Foam', category: 'Foam', density: 25, youngsModulus: 0.005, yieldStrength: null, tensileStrength: 0.3, poissonsRatio: 0.1, thermalConductivity: 0.035, thermalExpansion: 70, maxServiceTemp: 80, color: '#f6f6f2', roughness: 0.95 }),
  nonMetal({ id: 'xps', name: 'XPS / Depron Foam', category: 'Foam', density: 35, youngsModulus: 0.015, yieldStrength: null, tensileStrength: 0.5, poissonsRatio: 0.1, thermalConductivity: 0.03, thermalExpansion: 70, maxServiceTemp: 75, color: '#e9f0f6', roughness: 0.9 }),
  nonMetal({ id: 'epo', name: 'EPO / EPP Foam', category: 'Foam', density: 30, youngsModulus: 0.008, yieldStrength: null, tensileStrength: 0.4, poissonsRatio: 0.1, thermalConductivity: 0.035, thermalExpansion: 100, maxServiceTemp: 80, color: '#eef0e8', roughness: 0.95 }),
  nonMetal({ id: 'pmi-51', name: 'PMI Foam Core (51 kg/m³)', category: 'Foam', density: 52, youngsModulus: 0.07, yieldStrength: null, tensileStrength: 1.9, poissonsRatio: 0.3, thermalConductivity: 0.03, thermalExpansion: 35, maxServiceTemp: 130, color: '#f0e6c8', roughness: 0.9, notes: 'Structural sandwich core.' }),

  // ── Ceramics & glass ─────────────────────────────────────────────────────
  nonMetal({ id: 'glass', name: 'Soda-lime Glass', category: 'Ceramic & Glass', density: 2500, youngsModulus: 70, yieldStrength: null, tensileStrength: 40, poissonsRatio: 0.22, thermalConductivity: 1.0, thermalExpansion: 9, maxServiceTemp: 450, color: '#bfe0dc', roughness: 0.05 }),
  nonMetal({ id: 'alumina', name: 'Alumina (Al₂O₃ 99%)', category: 'Ceramic & Glass', density: 3900, youngsModulus: 370, yieldStrength: null, tensileStrength: 300, poissonsRatio: 0.22, thermalConductivity: 30, thermalExpansion: 8.1, maxServiceTemp: 1600, color: '#f2efe6', roughness: 0.4 }),

  // ── Fluids & propellants (for tanks: model the tank contents as a part) ──
  nonMetal({ id: 'water', name: 'Water (20 °C)', category: 'Fluid', density: 998, youngsModulus: 2.2, yieldStrength: null, tensileStrength: null, poissonsRatio: null, thermalConductivity: 0.6, thermalExpansion: 207, maxServiceTemp: 100, color: '#3b82c4', roughness: 0.1 }),
  nonMetal({ id: 'jet-a', name: 'Jet-A / Kerosene', category: 'Fluid', density: 804, youngsModulus: 1.3, yieldStrength: null, tensileStrength: null, poissonsRatio: null, thermalConductivity: 0.12, thermalExpansion: 990, maxServiceTemp: 38, color: '#d9c27a', roughness: 0.1, notes: 'Flash point ~38 °C.' }),
  nonMetal({ id: 'lox', name: 'Liquid Oxygen', category: 'Fluid', density: 1141, youngsModulus: 0.9, yieldStrength: null, tensileStrength: null, poissonsRatio: null, thermalConductivity: 0.15, thermalExpansion: null, maxServiceTemp: -183, color: '#9cc8f0', roughness: 0.1 }),
  nonMetal({ id: 'lh2', name: 'Liquid Hydrogen', category: 'Fluid', density: 71, youngsModulus: 0.05, yieldStrength: null, tensileStrength: null, poissonsRatio: null, thermalConductivity: 0.1, thermalExpansion: null, maxServiceTemp: -253, color: '#d7ecfb', roughness: 0.1 }),

  // ── Energy storage (effective bulk density of whole cells) ───────────────
  nonMetal({ id: 'li-ion-cell', name: 'Li-ion Cell (bulk, 18650-type)', category: 'Energy storage', density: 2800, youngsModulus: 5, yieldStrength: null, tensileStrength: null, poissonsRatio: null, thermalConductivity: 3, thermalExpansion: null, maxServiceTemp: 60, color: '#3d6fd6', roughness: 0.5, notes: 'Effective density of a whole cylindrical cell. Prefer a mass override with the real pack mass.' }),
  nonMetal({ id: 'lipo-pack', name: 'LiPo Pack (bulk)', category: 'Energy storage', density: 2100, youngsModulus: 1, yieldStrength: null, tensileStrength: null, poissonsRatio: null, thermalConductivity: 1, thermalExpansion: null, maxServiceTemp: 60, color: '#2b3a55', roughness: 0.6, notes: 'Effective density incl. wrap and tabs. Prefer a mass override.' }),
];

// Thermal, contact and phase-change data (typical handbook values, °C).
// cp J/kg·K, ε emissivity, e restitution, μ friction. Treat as estimates.
type Extra = Pick<Material, 'specificHeat' | 'emissivity' | 'restitution' | 'friction' | 'softeningC' | 'meltingC' | 'decompositionC' | 'freezingC' | 'boilingC' | 'runawayC'>;
const EXTRA: Record<string, Extra> = {
  'al-6061-t6': { specificHeat: 896, emissivity: 0.09, restitution: 0.5, friction: 0.6, softeningC: 200, meltingC: 582 },
  'al-7075-t6': { specificHeat: 960, emissivity: 0.09, restitution: 0.5, friction: 0.6, softeningC: 175, meltingC: 477 },
  'al-2024-t3': { specificHeat: 875, emissivity: 0.09, restitution: 0.5, friction: 0.6, softeningC: 175, meltingC: 502 },
  'steel-1018': { specificHeat: 486, emissivity: 0.3, restitution: 0.6, friction: 0.6, softeningC: 425, meltingC: 1420 },
  'steel-4130': { specificHeat: 477, emissivity: 0.3, restitution: 0.6, friction: 0.6, softeningC: 425, meltingC: 1432 },
  'ss-304': { specificHeat: 500, emissivity: 0.3, restitution: 0.6, friction: 0.55, softeningC: 600, meltingC: 1400 },
  'ss-17-4ph': { specificHeat: 460, emissivity: 0.3, restitution: 0.6, friction: 0.55, softeningC: 480, meltingC: 1404 },
  'ti-6al-4v': { specificHeat: 526, emissivity: 0.3, restitution: 0.55, friction: 0.4, softeningC: 425, meltingC: 1604 },
  'inconel-718': { specificHeat: 435, emissivity: 0.3, restitution: 0.55, friction: 0.5, softeningC: 700, meltingC: 1260 },
  'mg-az31b': { specificHeat: 1000, emissivity: 0.12, restitution: 0.45, friction: 0.5, softeningC: 150, meltingC: 566, decompositionC: 600 },
  'cu-c110': { specificHeat: 385, emissivity: 0.05, restitution: 0.4, friction: 0.5, softeningC: 200, meltingC: 1065 },
  'brass-c360': { specificHeat: 380, emissivity: 0.1, restitution: 0.45, friction: 0.5, softeningC: 250, meltingC: 885 },
  'tungsten': { specificHeat: 134, emissivity: 0.1, restitution: 0.5, friction: 0.5, softeningC: 1300, meltingC: 3422 },
  'cfrp-qi': { specificHeat: 900, emissivity: 0.85, restitution: 0.35, friction: 0.35, softeningC: 120, decompositionC: 350 },
  'cfrp-ud': { specificHeat: 900, emissivity: 0.85, restitution: 0.35, friction: 0.35, softeningC: 120, decompositionC: 350 },
  'gfrp': { specificHeat: 1000, emissivity: 0.9, restitution: 0.35, friction: 0.4, softeningC: 120, decompositionC: 350 },
  'aramid': { specificHeat: 1100, emissivity: 0.9, restitution: 0.3, friction: 0.4, softeningC: 120, decompositionC: 400 },
  'pla': { specificHeat: 1800, emissivity: 0.92, restitution: 0.4, friction: 0.45, softeningC: 55, meltingC: 160, decompositionC: 250 },
  'lw-pla': { specificHeat: 1800, emissivity: 0.92, restitution: 0.3, friction: 0.45, softeningC: 55, meltingC: 160, decompositionC: 250 },
  'petg': { specificHeat: 1200, emissivity: 0.9, restitution: 0.45, friction: 0.45, softeningC: 75, meltingC: 230, decompositionC: 350 },
  'abs': { specificHeat: 1400, emissivity: 0.9, restitution: 0.45, friction: 0.5, softeningC: 95, meltingC: 220, decompositionC: 350 },
  'pa66': { specificHeat: 1670, emissivity: 0.9, restitution: 0.45, friction: 0.35, softeningC: 70, meltingC: 260, decompositionC: 350 },
  'pc': { specificHeat: 1200, emissivity: 0.9, restitution: 0.5, friction: 0.4, softeningC: 140, meltingC: 260, decompositionC: 400 },
  'peek': { specificHeat: 1340, emissivity: 0.9, restitution: 0.5, friction: 0.35, softeningC: 143, meltingC: 343, decompositionC: 550 },
  'pmma': { specificHeat: 1470, emissivity: 0.9, restitution: 0.4, friction: 0.5, softeningC: 95, meltingC: 160, decompositionC: 300 },
  'pom': { specificHeat: 1460, emissivity: 0.9, restitution: 0.45, friction: 0.25, softeningC: 110, meltingC: 175, decompositionC: 230 },
  'tpu-95a': { specificHeat: 1800, emissivity: 0.9, restitution: 0.7, friction: 0.8, softeningC: 80, meltingC: 200, decompositionC: 300 },
  'silicone': { specificHeat: 1300, emissivity: 0.9, restitution: 0.75, friction: 0.9, softeningC: 200, decompositionC: 350 },
  'balsa': { specificHeat: 1700, emissivity: 0.9, restitution: 0.3, friction: 0.5, softeningC: 150, decompositionC: 280 },
  'spruce': { specificHeat: 1700, emissivity: 0.9, restitution: 0.4, friction: 0.5, softeningC: 150, decompositionC: 280 },
  'basswood': { specificHeat: 1700, emissivity: 0.9, restitution: 0.4, friction: 0.5, softeningC: 150, decompositionC: 280 },
  'birch-ply': { specificHeat: 1600, emissivity: 0.9, restitution: 0.4, friction: 0.5, softeningC: 150, decompositionC: 280 },
  'eps': { specificHeat: 1300, emissivity: 0.9, restitution: 0.3, friction: 0.6, softeningC: 80, meltingC: 160, decompositionC: 250 },
  'xps': { specificHeat: 1300, emissivity: 0.9, restitution: 0.3, friction: 0.6, softeningC: 75, meltingC: 160, decompositionC: 250 },
  'epo': { specificHeat: 1300, emissivity: 0.9, restitution: 0.55, friction: 0.6, softeningC: 80, meltingC: 160, decompositionC: 250 },
  'pmi-51': { specificHeat: 1300, emissivity: 0.9, restitution: 0.3, friction: 0.6, softeningC: 180, decompositionC: 300 },
  'glass': { specificHeat: 840, emissivity: 0.92, restitution: 0.6, friction: 0.5, softeningC: 550, meltingC: 1000 },
  'alumina': { specificHeat: 880, emissivity: 0.4, restitution: 0.6, friction: 0.5, softeningC: 1500, meltingC: 2072 },
  'water': { specificHeat: 4182, emissivity: 0.96, restitution: 0, friction: 0, freezingC: 0, boilingC: 100 },
  'jet-a': { specificHeat: 2010, emissivity: 0.9, restitution: 0, friction: 0, freezingC: -47, boilingC: 176 },
  'lox': { specificHeat: 1700, emissivity: 0.9, restitution: 0, friction: 0, freezingC: -219, boilingC: -183 },
  'lh2': { specificHeat: 9700, emissivity: 0.9, restitution: 0, friction: 0, freezingC: -259, boilingC: -253 },
  'li-ion-cell': { specificHeat: 1000, emissivity: 0.85, restitution: 0.3, friction: 0.5, softeningC: 60, runawayC: 150 },
  'lipo-pack': { specificHeat: 1000, emissivity: 0.9, restitution: 0.2, friction: 0.6, softeningC: 60, runawayC: 130 },
};
for (const m of PRESET_MATERIALS) Object.assign(m, EXTRA[m.id] ?? {});

export const MATERIAL_CATEGORIES: MaterialCategory[] = [
  'Metal', 'Composite', 'Polymer', 'Wood', 'Foam', 'Ceramic & Glass', 'Fluid', 'Energy storage',
];

/** Specific stiffness E/ρ in MN·m/kg — a key aerospace figure of merit. */
export const specificStiffness = (m: Material) => (m.youngsModulus * 1e3) / m.density;
/** Specific strength σ/ρ in kN·m/kg. */
export const specificStrength = (m: Material) =>
  m.tensileStrength == null ? null : (m.tensileStrength * 1e3) / m.density;
