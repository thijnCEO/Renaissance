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

export const ROTARY: Record<string, RotarySpec> = {
  sg90: {
    name: 'TowerPro SG90', volts: 4.8, minVolts: 4.8, maxVolts: 6, stall: 1.8 * KGCM, stallA: 0.65, free: ((60 * Math.PI) / 180) / 0.1, freeA: 0.1, drag: 0.012, range: 90,
    source: [{ label: 'TowerPro SG90 data sheet (copy, Univ. Hamburg)', url: 'https://tams.informatik.uni-hamburg.de/lehre/2023ss/vorlesung/es/doc/sg90.pdf' }, { label: 'Servo database (stall current)', url: 'https://servodatabase.com/servo/yahboom/sg90' }],
    note: 'Torque and speed at 4.8 V. Clones are sold with 1.2 to 1.8 kg·cm. Stall current and the force to turn it by hand are typical values, not from the data sheet.',
  },
  mg996r: {
    name: 'TowerPro MG996R', volts: 4.8, minVolts: 4.8, maxVolts: 7.2, stall: 9.4 * KGCM, stallA: 2.0, free: ((60 * Math.PI) / 180) / 0.17, freeA: 0.17, drag: 0.08, range: 60,
    source: [{ label: 'TowerPro MG996R data sheet (copy, Cornell)', url: 'https://people.ece.cornell.edu/land/courses/ece4760/FinalProjects/f2017/kmv48_rp625/kmv48_rp625/kmv48_rp625/MG996RTowerPro.pdf' }],
    note: '9.4 kg·cm at 4.8 V, 11 kg·cm at 6 V; stall current 2.5 A at 6 V, scaled to 4.8 V. Turns 60° each way by the data sheet (many samples do 90°).',
  },
  'pololu-1101': {
    name: 'Pololu 1101: 100:1 Micro Metal Gearmotor HP 6 V', volts: 6, minVolts: 3, maxVolts: 9, stall: 1.7 * KGCM, stallA: 1.6, free: 310 * RPM, freeA: 0.1, drag: 0.012,
    source: [{ label: 'Pololu 1101 specifications', url: 'https://www.pololu.com/product/1101/specs' }],
    note: 'Speed ± 20 %. Stall values are extrapolated by Pololu: really stalling it can break the gearbox. The drag with the power off is an estimate.',
  },
  'pololu-25d-4': {
    name: 'Pololu 4.4:1 Metal Gearmotor 25D HP 12 V', volts: 12, minVolts: 3, maxVolts: 16, stall: 1.7 * KGCM, stallA: 5, free: 2200 * RPM, freeA: 0.25, drag: 0.006,
    source: [{ label: 'Pololu 3201 specifications', url: 'https://www.pololu.com/product/3201/specs' }],
    note: 'Speed ± 20 %. Stall values are extrapolated by Pololu. The drag with the power off is an estimate.',
  },
  'pololu-25d-47': {
    name: 'Pololu 47:1 Metal Gearmotor 25D HP 12 V', volts: 12, minVolts: 3, maxVolts: 16, stall: 15 * KGCM, stallA: 5, free: 220 * RPM, freeA: 0.25, drag: 0.04,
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
