// International Standard Atmosphere (ISO 2533 / US Standard Atmosphere 1976), 0–86 km.
// Plus the basic flight quantities derived from it.

export interface AtmosphereState {
  /** geometric altitude, m */
  altitude: number;
  /** K */
  temperature: number;
  /** Pa */
  pressure: number;
  /** kg/m³ */
  density: number;
  /** m/s */
  speedOfSound: number;
  /** Pa·s */
  dynamicViscosity: number;
  /** m²/s */
  kinematicViscosity: number;
  /** m/s² */
  gravity: number;
  /** effective specific gas constant p/(ρT) — changes above ~86 km as the air's make-up changes */
  gasConstant: number;
  /** 'continuum' below the Kármán line (100 km); above it air is too thin to behave like a fluid */
  regime: 'continuum' | 'rarefied';
}

/** Kármán line: the conventional edge of space. */
export const KARMAN_LINE = 100_000;

// US Standard Atmosphere 1976, upper atmosphere (86–1000 km): z [km], T [K], p [Pa], ρ [kg/m³].
// Real values swing by an order of magnitude with solar activity — treat as an estimate.
const UPPER: [number, number, number, number][] = [
  [86, 186.87, 3.734e-1, 6.958e-6], [90, 186.87, 1.836e-1, 3.416e-6], [100, 195.08, 3.201e-2, 5.604e-7],
  [110, 240.0, 7.104e-3, 9.708e-8], [120, 360.0, 2.538e-3, 2.222e-8], [130, 469.27, 1.251e-3, 8.152e-9],
  [150, 634.39, 4.542e-4, 2.076e-9], [200, 854.56, 8.474e-5, 2.541e-10], [250, 941.33, 2.481e-5, 6.073e-11],
  [300, 976.01, 8.77e-6, 1.916e-11], [400, 995.83, 1.452e-6, 2.803e-12], [500, 999.24, 3.022e-7, 5.215e-13],
  [600, 999.85, 8.213e-8, 1.137e-13], [700, 999.97, 3.191e-8, 3.07e-14], [800, 999.99, 1.704e-8, 1.136e-14],
  [900, 1000, 1.087e-8, 5.759e-15], [1000, 1000, 7.514e-9, 3.561e-15],
];

function upperAtmosphere(z: number): { T: number; p: number; rho: number } {
  const km = z / 1000;
  let i = 0;
  while (i < UPPER.length - 2 && km > UPPER[i + 1][0]) i++;
  const [z0, T0, p0, r0] = UPPER[i];
  const [z1, T1, p1, r1] = UPPER[i + 1];
  const f = (km - z0) / (z1 - z0); // may exceed 1 above 1000 km: log-linear extrapolation
  const T = km >= UPPER.at(-1)![0] ? 1000 : T0 + (T1 - T0) * f;
  return { T, p: p0 * (p1 / p0) ** f, rho: r0 * (r1 / r0) ** f };
}

export const G0 = 9.80665;
export const R_AIR = 287.05287;
export const GAMMA = 1.4;
const EARTH_RADIUS = 6356766;

// Base geopotential heights (m), base temperatures (K), lapse rates (K/m)
const LAYERS = [
  { h: 0, T: 288.15, L: -0.0065 },
  { h: 11000, T: 216.65, L: 0 },
  { h: 20000, T: 216.65, L: 0.001 },
  { h: 32000, T: 228.65, L: 0.0028 },
  { h: 47000, T: 270.65, L: 0 },
  { h: 51000, T: 270.65, L: -0.0028 },
  { h: 71000, T: 214.65, L: -0.002 },
  { h: 84852, T: 186.946, L: 0 },
];

// Base pressures, computed once from sea-level conditions
const BASE_P: number[] = (() => {
  const p = [101325];
  for (let i = 1; i < LAYERS.length; i++) {
    const { h, T, L } = LAYERS[i - 1];
    const dh = LAYERS[i].h - h;
    p.push(
      L === 0
        ? p[i - 1] * Math.exp((-G0 * dh) / (R_AIR * T))
        : p[i - 1] * Math.pow(T / (T + L * dh), G0 / (R_AIR * L)),
    );
  }
  return p;
})();

export const geopotential = (z: number) => (EARTH_RADIUS * z) / (EARTH_RADIUS + z);

/**
 * @param altitude geometric altitude in metres (≥ −610 m; ISA to 86 km, US Std 1976 upper table to 1000 km)
 * @param deltaT offset from ISA temperature in K ("ISA+15" hot day = 15)
 */
export function atmosphere(altitude: number, deltaT = 0): AtmosphereState {
  const gravity = (zz: number) => G0 * (EARTH_RADIUS / (EARTH_RADIUS + zz)) ** 2;
  if (altitude > 86000) {
    const { T, p, rho } = upperAtmosphere(altitude);
    const mu = (1.458e-6 * T ** 1.5) / (T + 110.4);
    return {
      altitude, temperature: T, pressure: p, density: rho,
      speedOfSound: Math.sqrt(GAMMA * (p / (rho * T)) * T), dynamicViscosity: mu, kinematicViscosity: mu / rho,
      gravity: gravity(altitude), gasConstant: p / (rho * T), regime: altitude > KARMAN_LINE ? 'rarefied' : 'continuum',
    };
  }
  const z = Math.max(altitude, -610);
  const H = geopotential(z);
  let i = LAYERS.length - 1;
  while (i > 0 && H < LAYERS[i].h) i--;
  const { h, T: Tb, L } = LAYERS[i];
  const Tisa = Tb + L * (H - h);
  const pressure =
    L === 0
      ? BASE_P[i] * Math.exp((-G0 * (H - h)) / (R_AIR * Tb))
      : BASE_P[i] * Math.pow(Tb / Tisa, G0 / (R_AIR * L));
  const temperature = Tisa + deltaT;
  const density = pressure / (R_AIR * temperature);
  const mu = (1.458e-6 * temperature ** 1.5) / (temperature + 110.4);
  return {
    altitude: z,
    temperature,
    pressure,
    density,
    speedOfSound: Math.sqrt(GAMMA * R_AIR * temperature),
    dynamicViscosity: mu,
    kinematicViscosity: mu / density,
    gravity: gravity(z),
    gasConstant: R_AIR,
    regime: 'continuum',
  };
}

export interface FlightState {
  /** dynamic pressure ½ρv², Pa */
  dynamicPressure: number;
  mach: number;
  /** Reynolds number for the given reference length */
  reynolds: number;
}

/** @param refLength characteristic length in metres (e.g. wing chord) */
export function flightState(atm: AtmosphereState, airspeed: number, refLength: number): FlightState {
  return {
    dynamicPressure: 0.5 * atm.density * airspeed * airspeed,
    mach: airspeed / atm.speedOfSound,
    reynolds: (airspeed * refLength) / atm.kinematicViscosity,
  };
}
