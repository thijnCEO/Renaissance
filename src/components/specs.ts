// Datasheet numbers of real turning things. One entry per product, under its real name, with where the numbers come from.
// Everything in SI. Where suppliers of the same product disagree, `note` says so.

/** kilogram-force·centimetre, the unit on servo and gearmotor labels, in N·m */
const KGCM = 0.0980665;
const RPM = (2 * Math.PI) / 60;

export interface RotarySpec {
  name: string;
  /** what the numbers below are for */
  volts: number; minVolts: number; maxVolts: number;
  /** torque when held still, N·m, and current then, A */
  stall: number; stallA: number;
  /** speed with nothing on the shaft, rad/s, and current then, A */
  free: number; freeA: number;
  /** torque needed to turn the shaft with the power off, N·m */
  drag: number;
  /** servo: how far it turns, degrees each way from the middle */
  range?: number;
  /** its spinning rotor as felt at the output shaft (rotor inertia × gear ratio²), kg·m². Makers don't publish it: see ROTOR_NOTE. */
  rotor?: number;
  source: { label: string; url: string }[];
  note?: string;
}
export interface BearingSpec {
  name: string;
  /** friction coefficient of the rolling contact and the bore it is counted at, m: torque = ½ · mu · load · bore */
  mu: number; bore: number;
  /** torque of grease and seals with no load, N·m */
  idle: number;
  /** speed limit, rad/s; and the load it can carry standing still, N */
  maxSpeed: number; staticLoad: number;
  source: { label: string; url: string }[];
  note?: string;
}

/** Rotor inertia (estimates, said in the app): the motor inside spins (gear ratio) × faster than the output, so its rotor feels
 *  ratio² heavier there — for a 47:1 gearmotor far heavier than a small drum or horn on it. Rotor ≈ ½ m r² of a solid rotor of the
 *  motor's size (SG90 2 g Ø6 mm, MG996R 8 g Ø10 mm, micro metal 2.5 g Ø7 mm, 25D 20 g Ø16 mm) × ratio² (Pololu 100, 4.4, 47;
 *  servos ≈ motor speed / output speed: SG90 ≈ 130, MG996R ≈ 170). Added to the turning part about the shaft (exact while the
 *  housing is held; a gearmotor floating free turns its housing a little less than in life). Why it matters (session 10): without
 *  it a 47:1 gearmotor on an 8.5 g winch drum ran at 108 rpm instead of 188, and a servo with a 3 g horn on a pull-pull loop
 *  stopped 2.8° short — the engine can't push hard on a part that light against a stiff line. (Jolt's GearConstraint with a
 *  separate rotor body was tried: it holds the speed ratio but passes on only a fraction of the inertia.) */
export const ROTOR_NOTE = 'The spinning rotor inside, felt at the shaft, is estimated from the motor’s size and gear ratio (makers don’t publish it).';
export const ROTARY: Record<string, RotarySpec> = {
  sg90: {
    name: 'TowerPro SG90', volts: 4.8, minVolts: 4.8, maxVolts: 6, stall: 1.8 * KGCM, stallA: 0.65, free: ((60 * Math.PI) / 180) / 0.1, freeA: 0.1, drag: 0.012, range: 90, rotor: 1.5e-4,
    source: [{ label: 'TowerPro SG90 data sheet (copy, Univ. Hamburg)', url: 'https://tams.informatik.uni-hamburg.de/lehre/2023ss/vorlesung/es/doc/sg90.pdf' }, { label: 'Servo database (stall current)', url: 'https://servodatabase.com/servo/yahboom/sg90' }],
    note: 'Torque and speed at 4.8 V. Clones are sold with 1.2 to 1.8 kg·cm. Stall current and the force to turn it by hand are typical values, not from the data sheet.',
  },
  mg996r: {
    name: 'TowerPro MG996R', volts: 4.8, minVolts: 4.8, maxVolts: 7.2, stall: 9.4 * KGCM, stallA: 2.0, free: ((60 * Math.PI) / 180) / 0.17, freeA: 0.17, drag: 0.08, range: 60, rotor: 2.9e-3,
    source: [{ label: 'TowerPro MG996R data sheet (copy, Cornell)', url: 'https://people.ece.cornell.edu/land/courses/ece4760/FinalProjects/f2017/kmv48_rp625/kmv48_rp625/kmv48_rp625/MG996RTowerPro.pdf' }],
    note: '9.4 kg·cm at 4.8 V, 11 kg·cm at 6 V; stall current 2.5 A at 6 V, scaled to 4.8 V. Turns 60° each way by the data sheet (many samples do 90°).',
  },
  'pololu-1101': {
    name: 'Pololu 1101: 100:1 Micro Metal Gearmotor HP 6 V', volts: 6, minVolts: 3, maxVolts: 9, stall: 1.7 * KGCM, stallA: 1.6, free: 310 * RPM, freeA: 0.1, drag: 0.012, rotor: 1.5e-4,
    source: [{ label: 'Pololu 1101 specifications', url: 'https://www.pololu.com/product/1101/specs' }],
    note: 'Speed ± 20 %. Stall values are extrapolated by Pololu: really stalling it can break the gearbox. The drag with the power off is an estimate.',
  },
  'pololu-25d-4': {
    name: 'Pololu 4.4:1 Metal Gearmotor 25D HP 12 V', volts: 12, minVolts: 3, maxVolts: 16, stall: 1.7 * KGCM, stallA: 5, free: 2200 * RPM, freeA: 0.25, drag: 0.006, rotor: 1.2e-5,
    source: [{ label: 'Pololu 3201 specifications', url: 'https://www.pololu.com/product/3201/specs' }],
    note: 'Speed ± 20 %. Stall values are extrapolated by Pololu. The drag with the power off is an estimate.',
  },
  'pololu-25d-47': {
    name: 'Pololu 47:1 Metal Gearmotor 25D HP 12 V', volts: 12, minVolts: 3, maxVolts: 16, stall: 15 * KGCM, stallA: 5, free: 220 * RPM, freeA: 0.25, drag: 0.04, rotor: 1.4e-3,
    source: [{ label: 'Pololu 3205 specifications', url: 'https://www.pololu.com/product/3205/specs' }],
    note: 'Speed ± 20 %. Stall values are extrapolated by Pololu. The drag with the power off is an estimate.',
  },
};

export const BEARINGS: Record<string, BearingSpec> = {
  '608-2rs': {
    name: 'Ball bearing 608-2RS (skate bearing)', mu: 0.0015, bore: 0.008, idle: 0.0006, maxSpeed: 34000 * RPM, staticLoad: 1370,
    source: [{ label: 'SKF 608-2RSH at RS: 8 × 22 × 7 mm, C 3.45 kN, C₀ 1.37 kN', url: 'https://uk.rs-online.com/web/p/ball-bearings/4419953' }, { label: 'McMaster-Carr 608-2RS: 34 000 rpm', url: 'https://www.mcmaster.com/products/bearings/bearing-trade-number~608-2rs' }],
    note: 'Rolling friction 0.0015 is the usual value for deep-groove ball bearings; the seals’ and grease’s own drag (0.6 mN·m) is an estimate and falls as it runs in.',
  },
};

/** Torque a motor gives at speed w (rad/s, along the way it is driven), with `level` of its supply on it. The straight line
 *  between stall torque and no-load speed every small brushed motor follows; it brakes when it is turned faster than that. */
export const motorTorque = (s: RotarySpec, w: number, level: number, volts = s.volts) => { const v = volts / s.volts; return s.stall * (level * v - w / s.free); };
export const motorAmps = (s: RotarySpec, torque: number) => s.freeA + ((s.stallA - s.freeA) * Math.abs(torque)) / s.stall;
/** A servo drives at full power until it is this close to its target, then eases off, rad: so a load makes it sag by up to
 *  this much before it stalls. */
export const SERVO_EASE = (4 * Math.PI) / 180;

/** A MEMS rate gyro: the chip a drone's flight controller or a plane's stabiliser uses to feel turning. Inside, tiny masses
 *  vibrate; when the chip turns, the Coriolis effect pushes them sideways and that push is measured. What it reads is how fast
 *  the part it sits on is really turning, about each of its three axes, as the data sheet says it comes out: limited to its
 *  range, in steps of one count, delayed by its filter, with its noise on top. */
export interface GyroSpec {
  name: string;
  /** full-scale ranges, °/s, with counts per °/s for each */
  ranges: { fs: number; lsb: number }[];
  /** filter settings: bandwidth (Hz) and the delay the data sheet gives for it (ms) */
  filters: { hz: number; ms?: number }[];
  /** rate noise spectral density, °/s/√Hz; total noise in a bandwidth B is this × √B (how both data sheets work it out) */
  noise: number;
  /** chip to chip: zero-rate offset (°/s) and scale error (%) before calibration */
  zro: number; scaleTol: number;
  source: { label: string; url: string }[];
  note?: string;
}

export const GYROS: Record<string, GyroSpec> = {
  'mpu-6050': {
    name: 'InvenSense MPU-6050',
    ranges: [{ fs: 250, lsb: 131 }, { fs: 500, lsb: 65.5 }, { fs: 1000, lsb: 32.8 }, { fs: 2000, lsb: 16.4 }],
    filters: [{ hz: 256, ms: 0.98 }, { hz: 188, ms: 1.9 }, { hz: 98, ms: 2.8 }, { hz: 42, ms: 4.8 }, { hz: 20, ms: 8.3 }, { hz: 10, ms: 13.4 }, { hz: 5, ms: 18.6 }],
    noise: 0.005, zro: 20, scaleTol: 3,
    source: [
      { label: 'MPU-6000/6050 Product Specification PS-MPU-6000A-00 rev 3.1, §6.1 (copy at SparkFun)', url: 'https://cdn.sparkfun.com/datasheets/Components/General%20IC/PS-MPU-6000A.pdf' },
      { label: 'MPU-6000/6050 Register Map RM-MPU-6000A-00 rev 4.0, register 26 (filter table)', url: 'https://cdn.sparkfun.com/datasheets/Sensors/Accelerometers/RM-MPU-6000A.pdf' },
    ],
    note: 'Here it starts calibrated. A real one reads up to ±20 °/s with nothing turning and can be 3 % off in scale until calibrated (every flight controller does this when it powers up, standing still). Not modelled: its 0.1 °/s per g from being shaken, and temperature drift.',
  },
  'icm-42688-p': {
    name: 'TDK InvenSense ICM-42688-P',
    ranges: [{ fs: 15.625, lsb: 2097.2 }, { fs: 31.25, lsb: 1048.6 }, { fs: 62.5, lsb: 524.3 }, { fs: 125, lsb: 262 }, { fs: 250, lsb: 131 }, { fs: 500, lsb: 65.5 }, { fs: 1000, lsb: 32.8 }, { fs: 2000, lsb: 16.4 }],
    filters: [{ hz: 500 }, { hz: 250 }, { hz: 100 }, { hz: 42 }, { hz: 5 }],
    noise: 0.0028, zro: 0.5, scaleTol: 0.5,
    source: [{ label: 'ICM-42688-P data sheet DS-000347 rev 1.2, Table 1 (copy at chipdip.ru)', url: 'https://static.chipdip.ru/lib/617/DOC014617647.pdf' }, { label: 'TDK product page', url: 'https://invensense.tdk.com/products/motion-tracking/6-axis/icm-42688-p/' }],
    note: 'Here it starts calibrated; a real one is within ±0.5 °/s and 0.5 % of scale out of the box. Its filter can be set anywhere from 5 to 3979 Hz; the steps offered here are a choice of ours, and the data sheet gives no delay for them, so the delay comes from the filter shape alone. Not modelled: temperature drift.',
  },
};

/** settings of a gyro chip: its range and filter, the nearest the data sheet offers to what was asked */
export function gyroSettings(s: GyroSpec, range?: number, filter?: number) {
  const r = s.ranges.reduce((a, b) => (Math.abs(b.fs - (range ?? 2000)) < Math.abs(a.fs - (range ?? 2000)) ? b : a));
  const f = s.filters.reduce((a, b) => (Math.abs(b.hz - (filter ?? 98)) < Math.abs(a.hz - (filter ?? 98)) ? b : a));
  return { fs: r.fs, lsb: r.lsb, hz: f.hz, ms: f.ms };
}

// ─── Lines: thread, cord, rope, wire ──────────────────────────────────────────────────────────────────────────────
/** A line's data sheet. It pulls, never pushes; it stretches by F·L/EA; it snaps at its breaking load. */
export interface LineSpec {
  name: string;
  /** outside diameter, m; weight per metre, kg/m */
  diameter: number; kgPerM: number;
  /** breaking load, N (the maker's minimum or rated figure) */
  breaking: number;
  /** stretch stiffness EA, N: force that would stretch it by its own length (stretch = F · L / EA) */
  EA: number;
  /** friction of the line sliding over a smooth hard surface (a post, a fixed drum, a hole's edge) */
  mu: { static: number; kinetic: number };
  source: { label: string; url: string }[];
  note: string;
}
export const LINES: Record<string, LineSpec> = {
  'dyneema-2': {
    name: 'Dyneema SK78 braid, 2 mm (LIROS D-Pro)', diameter: 0.002, kgPerM: 0.0018, breaking: 4100,
    // 0.30 % stretch at 10 % of the breaking load → EA = 0.1 × 4100 N / 0.003
    EA: 137000, mu: { static: 0.12, kinetic: 0.08 },
    source: [
      { label: 'LIROS D-Pro 2 mm: 410 daN, 12-plait SK78, heat-set', url: 'https://www.liros.com/catalog/en/d-pro-en-carton-2mm-10x30m-p3376/' },
      { label: 'Binks Marine (same line): 410 kg, 1.8 g/m, working stretch < 1 %', url: 'https://binksmarine.com.au/products/hrl-2' },
      { label: 'Gleistein FlyOne 2 mm SK78: 0.30 % stretch at 10 % of breaking load', url: 'https://gleistein.com/en/applications/stringing/single-product/flyone/' },
    ],
    note: 'Stretch stiffness is from Gleistein’s 2 mm SK78 line (LIROS gives only “< 1 %”) and is taken as straight: real braid is a little softer at first. Sellers write 410 daN and 410 kg for the same line; 410 daN (4.1 kN) is used. Friction on smooth metal is an estimate for polyethylene fibre (slippery). A knot or splice roughly halves the breaking load: not modelled yet.',
  },
  'paracord-550': {
    name: 'Paracord 550 (Type III, nylon)', diameter: 0.004, kgPerM: 0.011, breaking: 2450,
    // at least 30 % stretch at break → EA ≈ 2450 N / 0.30 (as a straight line)
    EA: 8200, mu: { static: 0.3, kinetic: 0.25 },
    source: [{ label: 'Wikipedia, Parachute cord: Type III ≥ 550 lbf (2.4 kN), every type ≥ 30 % stretch (MIL-C-5040H)', url: 'https://en.wikipedia.org/wiki/Parachute_cord' }],
    note: 'Nylon stretches more at first and stiffens as it is pulled; a straight line from the spec’s 30 % at break is used, so small loads stretch it less than in life. Most cord sold as 550 is commercial grade and may break lower. Diameter (≈ 4 mm) and weight (≈ 11 g/m) are typical, not from the spec. Friction is an estimate for nylon on smooth metal.',
  },
  'steel-7x7-1': {
    name: 'Stainless wire rope 7×7, 1 mm (AISI 316)', diameter: 0.001, kgPerM: 0.0038, breaking: 560,
    EA: 40000, mu: { static: 0.4, kinetic: 0.3 },
    source: [
      { label: 'S3i 7×7 data: 1 mm, minimum breaking load 0.56 kN', url: 'https://www.s3i.co.uk/image/s3i/stainless-steel-wire-rope-7x7-data.pdf' },
      { label: 'GS Products 1 mm 7×7 AISI 316: 62 kg, 0.38 kg per 100 m', url: 'https://gsproducts.co.uk/1mm-7x7-stainless-steel-wire-rope-cable' },
    ],
    note: 'Sellers give 57–62 kg; the lowest (0.56 kN) is used. Stretch stiffness is an estimate: about 0.4 mm² of steel in a 1 mm 7×7 rope at a rope modulus of ≈ 100 GPa. Friction is steel on steel, slightly lower than dry metal blocks.',
  },
};

// ─── Coil springs ────────────────────────────────────────────────────────────────────────────────────────────────────
const INCH = 0.0254, LBF = 4.4482216;
/** Spring wire: shear modulus G (Pa), density (kg/m³), and its strength: Sut = A / d^m (d in mm, MPa), as in Shigley. */
export interface SpringWire { name: string; /** Young's modulus, Pa (bending: torsion springs) */ E: number; G: number; rho: number; A: number; m: number; source: string }
export const SPRING_WIRE: Record<string, SpringWire> = {
  'music-wire': { name: 'Music wire (ASTM A228)', E: 196.5e9, G: 81.7e9, rho: 7850, A: 2211, m: 0.145, source: 'Shigley’s Mechanical Engineering Design, 10th ed., tables 10-4 and 10-5' },
  'ss-302': { name: 'Stainless 302 (ASTM A313)', E: 193e9, G: 69.0e9, rho: 7920, A: 1867, m: 0.146, source: 'Shigley’s Mechanical Engineering Design, 10th ed., tables 10-4 and 10-5' },
};
/** A compression coil spring's build: wire and outside diameter, total coils, free length (all m), ends. */
export interface CoilSpec { wire: string; d: number; OD: number; total: number; free: number; ends: 'closed-ground' | 'closed' }
/** Active coils (closed ends: one dead coil each end), mean diameter, rate k = G d⁴ / (8 D³ n) (N/m), solid length (m) and
 *  the force that would make the wire take a set (τ = K_B 8 F D / π d³ reaching 45 % of its tensile strength). Shigley ch. 10. */
export function coil(s: CoilSpec) {
  const w = SPRING_WIRE[s.wire], D = s.OD - s.d, n = Math.max(0.5, s.total - 2), C = D / s.d;
  const k = (w.G * s.d ** 4) / (8 * D ** 3 * n);
  const solid = s.ends === 'closed-ground' ? s.d * s.total : s.d * (s.total + 1);
  const Sut = (w.A / (s.d * 1000) ** w.m) * 1e6, KB = (4 * C + 2) / (4 * C - 3);
  const setForce = (0.45 * Sut * Math.PI * s.d ** 3) / (KB * 8 * D);
  const mass = w.rho * (Math.PI * s.d * s.d / 4) * Math.PI * D * s.total;
  return { D, n, k, solid, setForce, mass, C };
}
/** Real springs from a maker's catalogue (the rate listed there is the test: tests compare it with the formula above). */
export const SPRINGS: Record<string, CoilSpec & { name: string; rate: number; source: { label: string; url: string }[] }> = {
  'century-71491': { name: 'Century Spring 71491CS', wire: 'music-wire', d: 0.042 * INCH, OD: 0.48 * INCH, total: 4.5, free: 0.63 * INCH, ends: 'closed-ground', rate: (22 * LBF) / INCH, source: [{ label: 'M&W Components: 71491CS, OD 0.48 in, wire 0.042 in, 4.5 coils, free 0.63 in, 22 lb/in, solid 0.19 in', url: 'https://mwcomponents.com/shop/71491cs' }] },
  'century-1503': { name: 'Century Spring 1503CS', wire: 'music-wire', d: 0.035 * INCH, OD: 0.219 * INCH, total: 8.75, free: 0.81 * INCH, ends: 'closed', rate: (51 * LBF) / INCH, source: [{ label: 'Century Spring 1503CS data sheet (DigiKey): OD 0.219 in, wire 0.035 in, 8.75 coils, free 0.81 in, rate 51', url: 'https://mm.digikey.com/Volume0/opasdata/d220001/medias/docus/4832/1503CS.pdf' }] },
};

/** A torsion spring's build: wire, outside diameter, body coils (m). */
export interface TorsionCoilSpec { wire: string; d: number; OD: number; coils: number }
/** Rate k = d⁴ E / (64 D N) (N·m per radian: the wire bends, it doesn't twist), and the twisting moment that would bend the
 *  wire past what it springs back from (σ = K_i 32 M / π d³ reaching 78 % of its tensile strength). Shigley ch. 10.7. The legs'
 *  own bending is left out (straight legs add a little give). */
export function torsionCoil(s: TorsionCoilSpec) {
  const w = SPRING_WIRE[s.wire], D = s.OD - s.d, C = D / s.d;
  const k = (s.d ** 4 * w.E) / (64 * D * s.coils);
  const Sut = (w.A / (s.d * 1000) ** w.m) * 1e6, Ki = (4 * C * C - C - 1) / (4 * C * (C - 1));
  const setMoment = (0.78 * Sut * Math.PI * s.d ** 3) / (Ki * 32);
  const mass = w.rho * (Math.PI * s.d * s.d / 4) * Math.PI * D * s.coils;
  return { D, k, setMoment, mass, C };
}
const INLB = 0.112984829;
/** Real torsion springs (legs at 90° when free) from a maker's catalogue; the listed rate (N·m/rad) is the test. */
export const TORSION_SPRINGS: Record<string, TorsionCoilSpec & { name: string; rate: number; legs: number; source: { label: string; url: string }[] }> = {
  'century-to5080r': { name: 'Century Spring TO-5080R', wire: 'music-wire', d: 0.045 * INCH, OD: 0.357 * INCH, coils: 4.25, legs: 1.3 * INCH, rate: (0.0239 * INLB * 180) / Math.PI, source: [{ label: 'M&W Components TO-5080R: wire 0.045 in, OD 0.357 in, 4.25 coils, legs 1.3 in, 0.0239 in·lb/°', url: 'https://www.mwcomponents.com/shop/to-5080rcs' }] },
  'century-to5031r': { name: 'Century Spring TO-5031R', wire: 'music-wire', d: 0.021 * INCH, OD: 0.2 * INCH, coils: 3.25, legs: 0.75 * INCH, rate: (0.0028 * INLB * 180) / Math.PI, source: [{ label: 'M&W Components TO-5031R: wire 0.021 in, OD 0.2 in, 3.25 coils, legs 0.75 in, 0.0028 in·lb/°, 79° max', url: 'https://www.mwcomponents.com/shop/to-5031rcs' }] },
};
