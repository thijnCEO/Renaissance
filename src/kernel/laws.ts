// The law library. Each law is small, documented and individually switchable.
// Add a law here and the kernel wires it in wherever its inputs exist.

import type { Law, Reader } from './kernel';
import type { Part, Project } from '../core/model';
import type { Material } from '../core/materials';
import { partGeomProps } from '../core/massProperties';
import { hasFaces, modelAirLoad } from '../sim/airReadout';
import { atmosphere as isa, geopotential } from '../core/atmosphere';
import { worldTransform } from '../core/model';
import { m3, v3, type Mat3, type Vec3 } from '../core/math';
import { beamSection, isBeamLike, type LoadPath } from '../core/structure';

export interface Ctx {
  project: Project;
  part?: Part;
  material?: Material;
  /** connections and load path, computed once per kernel */
  path?: LoadPath;
}

type L = Law<Ctx>;
const num = (v: unknown) => v as number;
const T_REF = 293.15; // 20 °C, where material data is quoted

// ─── World: gravity ────────────────────────────────────────────────────────

const gravityInverseSquare: L = {
  id: 'gravity-inverse-square', name: 'Gravity weakens with height', domain: 'Gravity', scope: 'world',
  formula: 'g = g₀ · (R / (R + h))²',
  explain: 'Gravity falls off with the square of the distance from the planet’s centre. At airliner height it is about 0.3 % weaker than on the ground.',
  concept: 'gravity', confidence: 'exact', toggleable: true,
  produces: [{ key: 'g', label: 'Gravity', unit: 'm/s²' }],
  applies: (_, r) => num(r('world', 'Rbody')) > 0,
  run: (_, r) => {
    const R = num(r('world', 'Rbody'));
    return { g: num(r('world', 'g0')) * (R / (R + num(r('world', 'h')))) ** 2 };
  },
};
const gravityUniform: L = {
  id: 'gravity-uniform', name: 'Uniform gravity', domain: 'Gravity', scope: 'world',
  formula: 'g = g₀', explain: 'The same gravity everywhere — a good approximation near the ground.',
  concept: 'gravity', confidence: 'standard', toggleable: false,
  produces: [{ key: 'g', label: 'Gravity', unit: 'm/s²' }],
  run: (_, r) => ({ g: num(r('world', 'g0')) }),
};

// ─── World: atmosphere ─────────────────────────────────────────────────────

const AIR: L = {
  id: 'isa', name: 'International Standard Atmosphere', domain: 'Atmosphere', scope: 'world',
  formula: 'T = T₀ + L·h,  p = p₀ (T/T₀)^(−g₀/(L·R))  (to 86 km; tabulated above)',
  explain: 'The agreed “average day” on Earth: temperature drops about 6.5 °C per kilometre up to 11 km, and pressure falls because there is less air above you. Above 86 km it uses the 1976 standard’s upper-atmosphere table, which varies a lot with solar activity.',
  concept: 'atmosphere', confidence: 'standard', toggleable: false,
  produces: [{ key: 'T', label: 'Air temperature', unit: 'K' }, { key: 'p', label: 'Air pressure', unit: 'Pa' }, { key: 'Rgas', label: 'Gas constant', unit: 'J/(kg·K)' }, { key: 'gamma', label: 'Heat-capacity ratio', unit: '' }],
  applies: (_, r) => r('world', 'atmo') === 'isa',
  run: (_, r) => {
    const a = isa(num(r('world', 'h')), num(r('world', 'dT')));
    return { T: a.temperature, p: a.pressure, Rgas: a.gasConstant, gamma: 1.4 };
  },
};
const MARS: L = {
  id: 'mars-atmosphere', name: 'Mars atmosphere (NASA Glenn model)', domain: 'Atmosphere', scope: 'world',
  formula: 'T = −31 − 0.000998·h °C,  p = 0.699·e^(−0.00009·h) kPa',
  explain: 'Mars’ thin carbon-dioxide air: about 1 % of Earth’s pressure at the surface, and much colder.',
  concept: 'atmosphere', confidence: 'estimate', toggleable: false,
  produces: [{ key: 'T', label: 'Air temperature', unit: 'K' }, { key: 'p', label: 'Air pressure', unit: 'Pa' }, { key: 'Rgas', label: 'Gas constant', unit: 'J/(kg·K)' }, { key: 'gamma', label: 'Heat-capacity ratio', unit: '' }],
  applies: (_, r) => r('world', 'atmo') === 'mars',
  run: (_, r) => {
    const h = num(r('world', 'h'));
    const Tc = (h < 7000 ? -31 - 0.000998 * h : -23.4 - 0.00222 * h) + num(r('world', 'dT'));
    return { T: Tc + 273.15, p: 699 * Math.exp(-0.00009 * h), Rgas: 192.1, gamma: 1.29 };
  },
};
const LAB: L = {
  id: 'lab-air', name: 'Controlled lab air', domain: 'Atmosphere', scope: 'world',
  formula: 'T = T_lab,  p = p_lab', explain: 'A sealed test chamber: you set temperature and pressure directly, no altitude effects.',
  concept: 'atmosphere', confidence: 'exact', toggleable: false,
  produces: [{ key: 'T', label: 'Air temperature', unit: 'K' }, { key: 'p', label: 'Air pressure', unit: 'Pa' }, { key: 'Rgas', label: 'Gas constant', unit: 'J/(kg·K)' }, { key: 'gamma', label: 'Heat-capacity ratio', unit: '' }],
  applies: (_, r) => r('world', 'atmo') === 'lab',
  run: (_, r) => ({ T: num(r('world', 'labT')) + 273.15, p: num(r('world', 'labP')), Rgas: 287.05287, gamma: 1.4 }),
};
const VACUUM: L = {
  id: 'vacuum', name: 'Vacuum', domain: 'Atmosphere', scope: 'world',
  formula: 'p = 0,  ρ = 0', explain: 'No air at all — no lift, no drag, no cooling by air. Things only lose heat by radiating it away.',
  concept: 'atmosphere', confidence: 'exact', toggleable: false,
  produces: [{ key: 'T', label: 'Surroundings temperature', unit: 'K' }, { key: 'p', label: 'Air pressure', unit: 'Pa' }, { key: 'Rgas', label: 'Gas constant', unit: 'J/(kg·K)' }, { key: 'gamma', label: 'Heat-capacity ratio', unit: '' }],
  applies: (_, r) => r('world', 'atmo') === 'none',
  run: (_, r) => ({ T: num(r('world', 'labT')) + 273.15, p: 0, Rgas: 287.05287, gamma: 1.4 }),
};

/** Below the Kármán line air acts like a fluid; above it, sound, Mach and Reynolds lose their meaning. */
const continuum = (r: Reader) => num(r('world', 'p')) > 0 && !(r('world', 'atmo') === 'isa' && num(r('world', 'h')) > 100_000);

const orbit: L = {
  id: 'circular-orbit', name: 'Circular orbit speed', domain: 'Gravity', scope: 'world',
  formula: 'v = √(g · (R + h)),  T = 2π (R + h) / v',
  explain: 'To stay up without wings you must fly sideways so fast that you fall around the planet instead of into it. Astronauts float because they are falling together with their spacecraft — gravity is still almost full strength.',
  concept: 'orbit', confidence: 'exact', toggleable: false,
  produces: [{ key: 'vOrbit', label: 'Orbital speed', unit: 'm/s' }, { key: 'period', label: 'Time for one orbit', unit: 'min' }],
  applies: (_, r) => num(r('world', 'Rbody')) > 0 && num(r('world', 'g0')) > 0,
  run: (_, r) => {
    const rad = num(r('world', 'Rbody')) + num(r('world', 'h'));
    const v = Math.sqrt(num(r('world', 'g')) * rad);
    return { vOrbit: v, period: (2 * Math.PI * rad) / v / 60 };
  },
};
const weightFraction: L = {
  id: 'gravity-fraction', name: 'Gravity compared with the surface', domain: 'Gravity', scope: 'world',
  formula: 'g / g₀', explain: 'How strong gravity is here compared with standing on the ground.',
  concept: 'gravity', confidence: 'exact', toggleable: false,
  produces: [{ key: 'gFrac', label: 'Gravity vs surface', unit: '' }],
  applies: (_, r) => num(r('world', 'g0')) > 0,
  run: (_, r) => ({ gFrac: num(r('world', 'g')) / num(r('world', 'g0')) }),
};

const idealGas: L = {
  id: 'ideal-gas', name: 'Ideal gas law', domain: 'Atmosphere', scope: 'world',
  formula: 'ρ = p / (R·T)',
  explain: 'Air gets thinner when its pressure drops or when it warms up. Thinner air means less lift and less drag.',
  concept: 'air-density', confidence: 'exact', toggleable: false,
  produces: [{ key: 'rho', label: 'Air density', unit: 'kg/m³' }],
  run: (_, r) => ({ rho: num(r('world', 'p')) / (num(r('world', 'Rgas')) * num(r('world', 'T'))) }),
};
const speedOfSound: L = {
  id: 'speed-of-sound', name: 'Speed of sound', domain: 'Flow', scope: 'world',
  formula: 'a = √(γ·R·T)', explain: 'Sound travels faster in warmer gas. It sets the “sound barrier” for a given altitude.',
  concept: 'mach', confidence: 'exact', toggleable: false,
  produces: [{ key: 'a', label: 'Speed of sound', unit: 'm/s' }],
  applies: (_, r) => continuum(r),
  run: (_, r) => ({ a: Math.sqrt(num(r('world', 'gamma')) * num(r('world', 'Rgas')) * num(r('world', 'T'))) }),
};
const sutherland: L = {
  id: 'sutherland', name: 'Sutherland’s viscosity law', domain: 'Flow', scope: 'world',
  formula: 'μ = μ_ref · (T/T_ref)^1.5 · (T_ref + S)/(T + S)',
  explain: 'How “sticky” the gas is. Gases get more viscous as they heat up — the opposite of honey.',
  concept: 'reynolds', confidence: 'standard', toggleable: false,
  produces: [{ key: 'mu', label: 'Viscosity', unit: 'Pa·s' }],
  applies: (_, r) => continuum(r),
  run: (_, r) => {
    const T = num(r('world', 'T'));
    const co2 = r('world', 'atmo') === 'mars';
    const [mu0, T0, S] = co2 ? [1.37e-5, 273, 222] : [1.716e-5, 273.15, 110.4];
    return { mu: mu0 * (T / T0) ** 1.5 * ((T0 + S) / (T + S)) };
  },
};
const dynamicPressure: L = {
  id: 'dynamic-pressure', name: 'Dynamic pressure', domain: 'Flow', scope: 'world',
  formula: 'q = ½·ρ·v²', explain: 'The “push” of moving air. Every aerodynamic force — lift and drag — scales with it. Double the speed, four times the push.',
  concept: 'dynamic-pressure', confidence: 'exact', toggleable: false,
  produces: [{ key: 'q', label: 'Dynamic pressure', unit: 'Pa' }],
  run: (_, r) => ({ q: 0.5 * num(r('world', 'rho')) * num(r('world', 'v')) ** 2 }),
};
const machLaw: L = {
  id: 'mach', name: 'Mach number', domain: 'Flow', scope: 'world',
  formula: 'M = v / a', explain: 'Speed compared with the speed of sound. Below about 0.3, air behaves as if it can’t be squeezed.',
  concept: 'mach', confidence: 'exact', toggleable: false,
  produces: [{ key: 'mach', label: 'Mach number', unit: '' }],
  applies: (_, r) => continuum(r),
  run: (_, r) => ({ mach: num(r('world', 'v')) / num(r('world', 'a')) }),
};
const reynoldsLaw: L = {
  id: 'reynolds', name: 'Reynolds number', domain: 'Flow', scope: 'world',
  formula: 'Re = ρ·v·L / μ', explain: 'Momentum versus stickiness of the flow. Small, slow models (low Re) fly very differently from big fast aircraft (high Re).',
  concept: 'reynolds', confidence: 'exact', toggleable: false,
  produces: [{ key: 'Re', label: 'Reynolds number', unit: '' }],
  applies: (_, r) => continuum(r),
  run: (_, r) => ({ Re: (num(r('world', 'rho')) * num(r('world', 'v')) * num(r('world', 'L'))) / num(r('world', 'mu')) }),
};

// ─── Parts ─────────────────────────────────────────────────────────────────

const geometry: L = {
  id: 'geometry', name: 'Exact volume from shape', domain: 'Geometry', scope: 'part',
  formula: 'V = ∭ dV  (closed-form per shape)', explain: 'The amount of material in the part, integrated exactly from its shape — hollow walls, rounded edges and airfoil sections included, minus what holes and cuts take away, and measured on the final solid where pushes, pulls or changed sections reshaped it.',
  concept: 'volume', confidence: 'exact', toggleable: false,
  produces: [{ key: 'V0', label: 'Material volume (at 20 °C)', unit: 'm³' }],
  run: (c, r) => { r(c.part!.id, 'shape'); return { V0: partGeomProps(c.project, c.part!).volume }; },
};
const ambientEquilibrium: L = {
  id: 'ambient-equilibrium', name: 'Parts settle to the surrounding temperature', domain: 'Thermal', scope: 'part',
  formula: 'T_part = T_air', explain: 'Left alone long enough, a part ends up at the temperature of what surrounds it. (Heat sources like batteries come in the thermal module.)',
  concept: 'temperature', confidence: 'standard', toggleable: false,
  produces: [{ key: 'T', label: 'Part temperature', unit: 'K' }],
  run: (_, r) => ({ T: num(r('world', 'T')) }),
};
const thermalExpansion: L = {
  id: 'thermal-expansion', name: 'Thermal expansion', domain: 'Materials', scope: 'part',
  formula: 'L = L₀ · (1 + α·(T − 20 °C))', explain: 'Most materials grow a little when warm and shrink when cold. Aluminium grows about 2.4 mm per metre for every 100 °C.',
  concept: 'thermal-expansion', confidence: 'standard', toggleable: true,
  produces: [{ key: 'scale', label: 'Size change factor', unit: '' }],
  applies: (c) => c.material?.thermalExpansion != null,
  run: (c, r) => ({ scale: 1 + (num(r(c.part!.id, 'alpha')) * 1e-6) * (num(r(c.part!.id, 'T')) - T_REF) }),
};
const rigidSize: L = {
  id: 'rigid-size', name: 'Fixed dimensions', domain: 'Materials', scope: 'part',
  formula: 'L = L₀', explain: 'Ignores thermal expansion: the part keeps its drawn size at any temperature.',
  concept: 'thermal-expansion', confidence: 'standard', toggleable: false,
  produces: [{ key: 'scale', label: 'Size change factor', unit: '' }],
  run: () => ({ scale: 1 }),
};
const hotVolume: L = {
  id: 'hot-volume', name: 'Volume at temperature', domain: 'Geometry', scope: 'part',
  formula: 'V = V₀ · s³', explain: 'If every length grows by a factor s, the volume grows by s × s × s.',
  concept: 'thermal-expansion', confidence: 'exact', toggleable: false,
  produces: [{ key: 'V', label: 'Volume at temperature', unit: 'm³' }],
  run: (c, r) => ({ V: num(r(c.part!.id, 'V0')) * num(r(c.part!.id, 'scale')) ** 3 }),
};
const knownMass: L = {
  id: 'known-mass', name: 'Known mass (datasheet)', domain: 'Mass', scope: 'part',
  formula: 'm = m_datasheet', explain: 'For bought parts, the manufacturer’s mass beats any estimate from shape.',
  concept: 'mass', confidence: 'exact', toggleable: false,
  produces: [{ key: 'm', label: 'Mass', unit: 'kg' }],
  applies: (c) => c.part!.massOverride != null,
  run: (c, r) => ({ m: num(r(c.part!.id, 'mKnown')) }),
};
const massFromDensity: L = {
  id: 'mass-density', name: 'Mass = density × volume', domain: 'Mass', scope: 'part',
  formula: 'm = ρ₀ · V₀', explain: 'Density is how much mass is packed into each cubic metre. Multiply by how many cubic metres of material there are.',
  concept: 'density', confidence: 'exact', toggleable: false,
  produces: [{ key: 'm', label: 'Mass', unit: 'kg' }],
  run: (c, r) => ({ m: num(r(c.part!.id, 'rho0')) * num(r(c.part!.id, 'V0')) }),
};
const effectiveDensity: L = {
  id: 'effective-density', name: 'Density at temperature', domain: 'Materials', scope: 'part',
  formula: 'ρ = m / V', explain: 'Mass doesn’t change with temperature, but volume does — so warm parts are very slightly less dense.',
  concept: 'density', confidence: 'exact', toggleable: false,
  produces: [{ key: 'rho', label: 'Density at temperature', unit: 'kg/m³' }],
  run: (c, r) => ({ rho: num(r(c.part!.id, 'm')) / num(r(c.part!.id, 'V')) }),
};
const weightLaw: L = {
  id: 'weight', name: 'Weight', domain: 'Gravity', scope: 'part',
  formula: 'W = m · g', explain: 'Mass is how much stuff there is; weight is how hard gravity pulls on it. Same mass, less weight on the Moon.',
  concept: 'mass-vs-weight', confidence: 'exact', toggleable: false,
  produces: [{ key: 'W', label: 'Weight', unit: 'N' }],
  run: (c, r) => ({ W: num(r(c.part!.id, 'm')) * num(r('world', 'g')) }),
};

export type PhaseState = 'solid' | 'softening' | 'melted' | 'decomposing' | 'frozen' | 'liquid' | 'boiling' | 'runaway';

const phaseLaw: L = {
  id: 'phase', name: 'Material state from temperature', domain: 'Materials', scope: 'part',
  formula: 'state = f(T, T_soft, T_melt, …)',
  explain: 'Every material has temperatures where it changes: plastics go soft, metals melt, fluids freeze or boil, batteries can run away.',
  concept: 'phase', confidence: 'estimate', toggleable: true,
  produces: [{ key: 'state', label: 'State', unit: '' }, { key: 'margin', label: 'Margin to next change', unit: 'K' }, { key: 'next', label: 'Next change', unit: '' }],
  run: (c, r) => {
    const m = c.material;
    const Tc = num(r(c.part!.id, 'T')) - 273.15;
    if (!m) return { state: 'solid', margin: Infinity, next: '' };
    if (m.category === 'Fluid') {
      if (m.freezingC != null && Tc < m.freezingC) return { state: 'frozen', margin: m.freezingC - Tc, next: `melts at ${m.freezingC} °C` };
      if (m.boilingC != null && Tc >= m.boilingC) return { state: 'boiling', margin: 0, next: '' };
      const up = m.boilingC != null ? m.boilingC - Tc : Infinity;
      return { state: 'liquid', margin: up, next: m.boilingC != null ? `boils at ${m.boilingC} °C` : '' };
    }
    const steps: [number | null | undefined, PhaseState, string][] = [
      [m.softeningC, 'softening', 'softens'], [m.runawayC, 'runaway', 'thermal runaway'],
      [m.meltingC, 'melted', 'melts'], [m.decompositionC, 'decomposing', 'decomposes'],
    ];
    const valid = steps.filter((s): s is [number, PhaseState, string] => s[0] != null).sort((a, b) => a[0] - b[0]);
    let state: PhaseState = 'solid';
    for (const [t, st] of valid) if (Tc >= t) state = st;
    const upcoming = valid.find(([t]) => t > Tc);
    return { state, margin: upcoming ? upcoming[0] - Tc : Infinity, next: upcoming ? `${upcoming[2]} at ${upcoming[0]} °C` : '' };
  },
};

const stiffnessDerate: L = {
  id: 'stiffness-temperature', name: 'Stiffness and strength fade with heat', domain: 'Materials', scope: 'part',
  formula: 'E(T) = E₂₀ · k(T),  k → 0.1 at T_soft (polymers)',
  explain: 'Heat lets molecules slide: plastics and resins lose most of their stiffness near their softening point; metals fade slowly until they get hot.',
  concept: 'phase', confidence: 'estimate', toggleable: true,
  produces: [{ key: 'E', label: 'Stiffness (E) at temperature', unit: 'GPa' }, { key: 'strength', label: 'Strength at temperature', unit: 'MPa' }, { key: 'k', label: 'Retained fraction', unit: '' }],
  applies: (c) => !!c.material && c.material.category !== 'Fluid',
  run: (c, r) => {
    const m = c.material!;
    const Tc = num(r(c.part!.id, 'T')) - 273.15;
    let k = 1;
    const soft = m.softeningC ?? null;
    if (m.category === 'Metal' && m.meltingC != null) {
      // gentle linear fade from 20 °C, ~50 % at half the melting point (in K) — rule of thumb
      const half = 0.5 * (m.meltingC + 273.15) - 273.15;
      k = Tc <= 20 ? 1 : Math.max(0.02, 1 - 0.5 * ((Tc - 20) / Math.max(1, half - 20)));
    } else if (soft != null) {
      // polymers & resins: full stiffness until 40 °C below softening, ~10 % at softening
      k = Tc <= soft - 40 ? 1 : Tc >= soft ? Math.max(0.01, 0.1 - 0.004 * (Tc - soft)) : 1 - 0.9 * ((Tc - (soft - 40)) / 40);
    }
    if (m.meltingC != null && Tc >= m.meltingC) k = 0;
    const base = m.yieldStrength ?? m.tensileStrength ?? 0;
    return { E: m.youngsModulus * k, strength: base * k, k };
  },
};
const stiffnessNominal: L = {
  id: 'stiffness-nominal', name: 'Room-temperature properties', domain: 'Materials', scope: 'part',
  formula: 'E = E₂₀', explain: 'Uses the datasheet values measured at room temperature.',
  concept: 'phase', confidence: 'standard', toggleable: false,
  produces: [{ key: 'E', label: 'Stiffness (E) at temperature', unit: 'GPa' }, { key: 'strength', label: 'Strength at temperature', unit: 'MPa' }, { key: 'k', label: 'Retained fraction', unit: '' }],
  run: (c) => ({ E: c.material?.youngsModulus ?? 0, strength: c.material?.yieldStrength ?? c.material?.tensileStrength ?? 0, k: 1 }),
};

const massDistribution: L = {
  id: 'mass-distribution', name: 'Where the mass sits', domain: 'Mass', scope: 'part',
  formula: 'c = R·c_local + t,  J = R·J_c·Rᵀ', explain: 'Finds the part’s own balance point in the world and how its mass is spread around it.',
  concept: 'centre-of-mass', confidence: 'exact', toggleable: false,
  produces: [{ key: 'com', label: 'Centre of mass', unit: 'm' }, { key: 'J', label: 'Mass spread (second moment)', unit: 'kg·m²' }],
  run: (c, r) => {
    const part = c.part!;
    const g = partGeomProps(c.project, part);
    const m = num(r(part.id, 'm'));
    r(part.id, 'placement');
    if (g.volume <= 0) return { com: [0, 0, 0], J: m3.zero() };
    const rho = m / g.volume;
    const Jc = m3.scale(m3.sub(g.second, m3.scale(m3.outer(g.centroid, g.centroid), g.volume)), rho);
    const { R, t } = worldTransform(c.project.nodes, part.id);
    return { com: v3.add(m3.mulVec(R, g.centroid), v3.scale(t, 1e-3)), J: m3.rotateTensor(R, Jc) };
  },
};

// ─── Structure: connections, loads, strength ───────────────────────────────

const edgeOf = (c: Ctx) => c.path?.edge.get(c.part!.id);
const vec = (x: unknown) => x as Vec3;

const attachment: L = {
  id: 'attachment', name: 'Is it actually attached?', domain: 'Mass', scope: 'part',
  formula: 'attached ⇔ a chain of joints reaches the support',
  explain: 'Putting parts in the same group only organises them. A part is attached when real connections (glue, bolts, hinges…) link it — directly or through other parts — to the part that holds everything up.',
  concept: 'load-path', confidence: 'exact', toggleable: false,
  produces: [{ key: 'attached', label: 'Attached', unit: '' }, { key: 'hangsFrom', label: 'Hangs from', unit: '' }],
  run: (c, r) => {
    r(c.part!.id, 'connections');
    const e = edgeOf(c);
    const isSupport = [...(c.path?.support.values() ?? [])].includes(c.part!.id);
    return {
      attached: !c.path?.floating.has(c.part!.id),
      hangsFrom: isSupport ? 'it is the support' : e ? c.project.nodes[e.parent]?.name ?? '' : 'nothing',
    };
  },
};

const jointLoad: L = {
  id: 'joint-load', name: 'Load at the connection', domain: 'Gravity', scope: 'part',
  formula: 'F = Σ mᵢ·g·n (down),  M = Σ rᵢ × Fᵢ',
  explain: 'Everything hanging beyond this connection pulls on it. The force is their total weight (times the load factor); the moment — the twisting “lever” effect — grows with how far that weight sits from the connection.',
  concept: 'bending', confidence: 'exact', toggleable: false,
  produces: [
    { key: 'jF', label: 'Force at connection', unit: 'N' }, { key: 'jM', label: 'Moment at connection', unit: 'N·m' },
    { key: 'jFmag', label: 'Force at connection', unit: 'N' }, { key: 'jMmag', label: 'Bending moment at connection', unit: 'N·m' },
  ],
  applies: (c) => !!edgeOf(c),
  run: (c, r) => {
    const e = edgeOf(c)!;
    const g = num(r('world', 'g')) * num(r('world', 'n'));
    const at = v3.scale(e.point, 1e-3);
    let F: Vec3 = [0, 0, 0], M: Vec3 = [0, 0, 0];
    for (const q of c.path!.subtree.get(c.part!.id) ?? []) {
      const f: Vec3 = [0, -num(r(q, 'm')) * g, 0];
      const arm = v3.sub(vec(r(q, 'com')), at);
      F = v3.add(F, f);
      M = v3.add(M, [arm[1] * f[2] - arm[2] * f[1], arm[2] * f[0] - arm[0] * f[2], arm[0] * f[1] - arm[1] * f[0]]);
    }
    return { jF: F, jM: M, jFmag: v3.len(F), jMmag: v3.len(M) };
  },
};

const beamSectionLaw: L = {
  id: 'beam-section', name: 'Cross-section of a beam', domain: 'Geometry', scope: 'part',
  formula: 'A, I = ∬ y² dA, c = farthest fibre',
  explain: 'How resistant the part’s cross-section is to bending. Material far from the middle helps enormously — that’s why a tube is nearly as stiff as a solid rod at a fraction of the weight.',
  concept: 'bending', confidence: 'exact', toggleable: false,
  produces: [
    { key: 'A', label: 'Cross-section area', unit: 'm²' }, { key: 'I', label: 'Bending resistance (I, weakest way)', unit: 'm⁴' },
    { key: 'sec', label: 'Section data', unit: '' }, { key: 'L', label: 'Member length', unit: 'm' }, { key: 'secKind', label: 'Section type', unit: '' },
  ],
  applies: (c) => isBeamLike(beamSection(c.project, c.part!)),
  run: (c, r) => {
    r(c.part!.id, 'shape');
    const sec = beamSection(c.project, c.part!)!;
    return { A: sec.A, I: Math.min(sec.Iu, sec.Iv), L: sec.L, secKind: sec.kind, sec: [sec.Iu, sec.Iv, sec.cu, sec.cv, ...sec.axis, ...sec.u, ...sec.v] };
  },
};

const bendingStress: L = {
  id: 'bending-stress', name: 'Stress in the part', domain: 'Materials', scope: 'part',
  formula: 'σ = |F·axis| / A + M_u·c_u / I_u + M_v·c_v / I_v',
  explain: 'Stress is force per area inside the material. Bending stretches one side and squashes the other; the outer fibres feel it most. If stress passes the material’s strength, it bends for good or breaks.',
  concept: 'bending', confidence: 'standard', toggleable: false,
  produces: [{ key: 'sigma', label: 'Peak stress', unit: 'MPa' }],
  applies: (c, r) => !!edgeOf(c) && num(r(c.part!.id, 'A')) > 0,
  run: (c, r) => {
    const F = vec(r(c.part!.id, 'jF')), M = vec(r(c.part!.id, 'jM'));
    const [Iu, Iv, cu, cv, ...rest] = r(c.part!.id, 'sec') as number[];
    const axis = rest.slice(0, 3) as Vec3, u = rest.slice(3, 6) as Vec3, w = rest.slice(6, 9) as Vec3;
    const A = num(r(c.part!.id, 'A'));
    const sigma = Math.abs(v3.dot(F, axis)) / A + (Math.abs(v3.dot(M, u)) * cu) / Iu + (Math.abs(v3.dot(M, w)) * cv) / Iv;
    return { sigma: sigma / 1e6 };
  },
};

const safetyFactor: L = {
  id: 'safety-factor', name: 'Safety factor & max g', domain: 'Materials', scope: 'part',
  formula: 'SF = strength / σ,   max g = n · SF',
  explain: 'How many times stronger the part is than it needs to be right now. Below 1 it fails, 1–1.5 is marginal, 1.5–3 is OK, above 3 it is heavier than needed. (Aim for 2+ on 3D-printed parts — they are weaker between layers.) “Max g” is how many times gravity it could take before it bends for good, or snaps if brittle.',
  concept: 'safety-factor', confidence: 'standard', toggleable: false,
  produces: [{ key: 'sf', label: 'Safety factor', unit: '' }, { key: 'maxG', label: 'Max load before failure', unit: 'g' }, { key: 'verdict', label: 'Verdict', unit: '' }],
  applies: (c, r) => num(r(c.part!.id, 'sigma')) > 0 && num(r(c.part!.id, 'strength')) > 0,
  run: (c, r) => {
    const sf = num(r(c.part!.id, 'strength')) / num(r(c.part!.id, 'sigma'));
    const brittle = c.material?.yieldStrength == null;
    const verdict = sf < 1 ? (brittle ? 'fails — breaks' : 'fails — bends permanently') : sf < 1.5 ? 'marginal' : sf < 3 ? 'OK' : 'heavy — could be lighter';
    return { sf, maxG: num(r('world', 'n')) * sf, verdict };
  },
};

const deflection: L = {
  id: 'beam-deflection', name: 'How far it bends', domain: 'Materials', scope: 'part',
  formula: 'δ ≈ M·L² / (3·E·I)', explain: 'A beam held at one end sags at the other. Stiffer material (E) and a deeper section (I) sag less; longer members sag a lot more — with the square of the length.',
  concept: 'bending', confidence: 'estimate', toggleable: false,
  produces: [{ key: 'deflect', label: 'Tip deflection', unit: 'm' }],
  applies: (c, r) => num(r(c.part!.id, 'I')) > 0 && num(r(c.part!.id, 'E')) > 0,
  run: (c, r) => ({ deflect: (num(r(c.part!.id, 'jMmag')) * num(r(c.part!.id, 'L')) ** 2) / (3 * num(r(c.part!.id, 'E')) * 1e9 * num(r(c.part!.id, 'I'))) }),
};

// ─── Aerodynamics: the push of air on every face ───────────────────────────
// The same face forces Play uses (core/air.ts), worked out for the model held still in a wind of the set
// airspeed and angle. No part is a wing by name or shape: every face of every part counts, and lift, drag
// and balance are just how those pushes add up.

const flowing = (r: Reader) => continuum(r) && num(r('world', 'v')) > 0;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** Air relative to the model: arriving from the front (−X) and, at angle α, from below. */
const windAt = (v: number, aoaDeg: number): Vec3 => [v * Math.cos(rad(aoaDeg)), v * Math.sin(rad(aoaDeg)), 0];

const airOnFaces: L = {
  id: 'air-on-faces', name: 'Air pushing on every face', domain: 'Flow', scope: 'assembly',
  formula: 'F = Σ faces [ −n·p·A + ½ρU_t²·C_f·A ];  attached: p = ½ρ(V∞² − V²) (all faces coupled);  broken away: p = q·cos²θ',
  explain: 'Air pushes on every face of every part. Where the air stays attached, every face changes the air at every other face: air speeds up over a curved or tilted top (lower pressure there — Bernoulli), and air leaving a thin trailing edge has to leave smoothly (the Kutta condition), which is what makes a surface turn the air down and get lift. Where the air tears away (a blunt shape, a steep angle — stall), each face is pushed by the air hitting it. Air sliding along every face adds a little friction. Lift is the part of the total push at right angles to the air, drag the part along it. Nothing decides what is a wing: a thin edge facing downstream sheds air, a ball or cube has none, a drilled hole removes faces. Limits: the switch from attached to torn-away air is set by measured stall angles (12–18° at the trailing edge) until a boundary-layer model replaces it; thin flat sheets get ~25 % too little lift on coarse faces; separate bodies don’t shield each other yet.',
  concept: 'lift', confidence: 'estimate', toggleable: true,
  produces: [
    { key: 'lift', label: 'Lift', unit: 'N' }, { key: 'drag', label: 'Drag', unit: 'N' }, { key: 'side', label: 'Side force', unit: 'N' },
    { key: 'CdA', label: 'Drag area (C_d·A)', unit: 'm²' }, { key: 'LD', label: 'Lift-to-drag ratio', unit: '' },
    { key: 'pitchM', label: 'Nose-down moment about the centre of mass', unit: 'N·m' }, { key: 'power', label: 'Power to overcome drag', unit: 'W' },
  ],
  applies: (c, r) => flowing(r) && hasFaces(c.project),
  run: (c, r) => {
    const v = num(r('world', 'v')), rho = num(r('world', 'rho')), mu = num(r('world', 'mu')), aoa = num(r('world', 'aoa'));
    const cg = r('model', 'cg') as Vec3;
    partIds(c.project).forEach((id) => r(id, 'shape'));
    const u = windAt(v, aoa), uh = v3.scale(u, 1 / v);
    const l = modelAirLoad(c.project, { rho, mu }, u, cg);
    const drag = v3.dot(l.F, uh), lift = v3.dot(l.F, [-uh[1], uh[0], 0]), q = 0.5 * rho * v * v;
    return { lift, drag, side: l.F[2], CdA: drag / q, LD: drag > 0 ? lift / drag : 0, pitchM: l.M[2], power: drag * v };
  },
};

const pitchStability: L = {
  id: 'pitch-stability', name: 'Does the nose return into the wind?', domain: 'Flow', scope: 'assembly',
  formula: 'dM/dα  (moment about the centre of mass, α ± 1°)',
  explain: 'Tip the model’s nose up a little into the air. If the air’s push then turns the nose back down, the model is stable in pitch: it weathervanes into the wind like an arrow. That happens when the air pushes mostly behind the centre of mass. Moving heavy parts forward, or adding face area at the back, makes it more stable. Worked out from the same face forces as lift and drag (same limits).',
  concept: 'balance', confidence: 'estimate', toggleable: false,
  produces: [{ key: 'dMda', label: 'Nose-down moment per degree', unit: 'N·m/°' }, { key: 'stable', label: 'Pitch', unit: '' }],
  applies: (c, r) => flowing(r) && hasFaces(c.project) && !c.project.environment.world?.disabled?.includes('air-on-faces'),
  run: (c, r) => {
    const v = num(r('world', 'v')), rho = num(r('world', 'rho')), mu = num(r('world', 'mu')), aoa = num(r('world', 'aoa'));
    const cg = r('model', 'cg') as Vec3;
    const at = (a: number) => modelAirLoad(c.project, { rho, mu }, windAt(v, a), cg).M[2];
    const dMda = (at(aoa + 1) - at(aoa - 1)) / 2;
    return { dMda, stable: Math.abs(dMda) < 1e-9 ? 'neutral' : dMda > 0 ? 'stable — the nose returns into the wind' : 'unstable — the nose keeps rising' };
  },
};

const flightBalance: L = {
  id: 'lift-vs-weight', name: 'Does it fly?', domain: 'Flow', scope: 'assembly',
  formula: 'L / W,   v_needed = v·√(W / L)',
  explain: 'To fly level, lift must equal weight. Lift grows with the square of speed, so the speed that would make lift equal weight at this angle is today’s speed × √(weight ÷ lift).',
  concept: 'lift', confidence: 'estimate', toggleable: false,
  produces: [{ key: 'LW', label: 'Lift ÷ weight', unit: '' }, { key: 'vNeeded', label: 'Speed needed at this angle', unit: 'm/s' }],
  applies: (_, r) => flowing(r) && num(r('world', 'g')) > 0 && (() => { try { r('model', 'lift'); return true; } catch { return false; } })(),
  run: (_, r) => {
    const W = num(r('model', 'W')), L = num(r('model', 'lift')), v = num(r('world', 'v'));
    return { LW: L / W, vNeeded: L > 0 ? v * Math.sqrt(W / L) : Infinity };
  },
};

// ─── Assembly ──────────────────────────────────────────────────────────────

const partIds = (p: Project) => Object.values(p.nodes).filter((n) => n.type === 'part' && !Array.isArray(n.cutFrom)).map((n) => n.id);

const weakestLink: L = {
  id: 'weakest-link', name: 'Weakest link', domain: 'Materials', scope: 'assembly',
  formula: 'max g = min over parts (n · SF)', explain: 'A structure is only as strong as its weakest part. This is the part that gives way first, and the load at which it does.',
  concept: 'safety-factor', confidence: 'standard', toggleable: false,
  produces: [{ key: 'weakest', label: 'Weakest part', unit: '' }, { key: 'maxGAll', label: 'Whole model holds up to', unit: 'g' }],
  applies: (c) => (c.project.joints ?? []).length > 0,
  run: (c, r) => {
    let best = Infinity, who = '';
    for (const id of partIds(c.project)) {
      const g = (() => { try { return num(r(id, 'maxG')); } catch { return Infinity; } })();
      if (g < best) { best = g; who = c.project.nodes[id]?.name ?? id; }
    }
    return { weakest: who || 'nothing is loaded yet', maxGAll: best };
  },
};

const totalMass: L = {
  id: 'total-mass', name: 'Total mass', domain: 'Mass', scope: 'assembly',
  formula: 'M = Σ mᵢ', explain: 'Add up every part.', concept: 'mass', confidence: 'exact', toggleable: false,
  produces: [{ key: 'M', label: 'Total mass', unit: 'kg' }],
  run: (c, r) => ({ M: partIds(c.project).reduce((s, id) => s + num(r(id, 'm')), 0) }),
};
const centreOfMass: L = {
  id: 'centre-of-mass', name: 'Centre of mass', domain: 'Mass', scope: 'assembly',
  formula: 'c = Σ mᵢ·cᵢ / M', explain: 'The single point where the whole model balances — a mass-weighted average of every part’s own balance point.',
  concept: 'centre-of-mass', confidence: 'exact', toggleable: false,
  produces: [{ key: 'cg', label: 'Centre of mass', unit: 'm' }],
  run: (c, r) => {
    const M = num(r('model', 'M'));
    if (M <= 0) return { cg: [0, 0, 0] };
    let s: Vec3 = [0, 0, 0];
    for (const id of partIds(c.project)) s = v3.add(s, v3.scale(r(id, 'com') as Vec3, num(r(id, 'm')) / M));
    return { cg: s };
  },
};
const parallelAxis: L = {
  id: 'parallel-axis', name: 'Parallel-axis theorem', domain: 'Mass', scope: 'assembly',
  formula: 'I = Σ (J_c,i + mᵢ·dᵢ dᵢᵀ) → I = tr(J)·1 − J',
  explain: 'Mass far from the centre makes something much harder to spin — it counts with the square of the distance. That’s why heavy wingtips slow down a roll.',
  concept: 'inertia', confidence: 'exact', toggleable: false,
  produces: [{ key: 'I', label: 'Rotational inertia', unit: 'kg·m²' }],
  run: (c, r) => {
    const cg = r('model', 'cg') as Vec3;
    let J = m3.zero();
    for (const id of partIds(c.project)) {
      const d = v3.sub(r(id, 'com') as Vec3, cg);
      J = m3.add(J, m3.add(r(id, 'J') as Mat3, m3.scale(m3.outer(d, d), num(r(id, 'm')))));
    }
    return { I: m3.sub(m3.scale(m3.identity(), m3.trace(J)), J) };
  },
};
const totalWeight: L = {
  id: 'total-weight', name: 'Total weight', domain: 'Gravity', scope: 'assembly',
  formula: 'W = M · g', explain: 'How hard gravity pulls on the whole model — what the wings (or the landing gear) must hold up.',
  concept: 'mass-vs-weight', confidence: 'exact', toggleable: false,
  produces: [{ key: 'W', label: 'Weight', unit: 'N' }],
  run: (_, r) => ({ W: num(r('model', 'M')) * num(r('world', 'g')) }),
};
export const LAWS: L[] = [
  gravityInverseSquare, gravityUniform, orbit, weightFraction,
  AIR, MARS, LAB, VACUUM, idealGas, speedOfSound, sutherland, dynamicPressure, machLaw, reynoldsLaw,
  geometry, ambientEquilibrium, thermalExpansion, rigidSize, hotVolume, knownMass, massFromDensity, effectiveDensity, weightLaw,
  phaseLaw, stiffnessDerate, stiffnessNominal, massDistribution,
  attachment, jointLoad, beamSectionLaw, bendingStress, safetyFactor, deflection,
  totalMass, centreOfMass, parallelAxis, totalWeight, weakestLink,
  airOnFaces, pitchStability, flightBalance,
];

export type { Reader };
export { geopotential };
