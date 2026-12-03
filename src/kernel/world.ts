// Builds a kernel for a project: entities, user inputs and the active laws.
// Also defines the world presets for the controlled environment.

import { Kernel, type InputSeed, type Scope } from './kernel';
import { LAWS, type Ctx } from './laws';
import type { Project } from '../core/model';
import { allMaterials } from '../app/store';
import { loadPath } from '../core/structure';
import { partGeomProps } from '../core/massProperties';
import { isCut } from '../core/cuts';
import { flowLength } from '../sim/airFaces';

export type WorldPreset = 'earth' | 'mars' | 'moon' | 'orbit' | 'lab';
export type AtmosphereKind = 'isa' | 'mars' | 'lab' | 'none';

export interface WorldSettings {
  preset: WorldPreset;
  /** surface gravity, m/s² */
  g0: number;
  /** planet radius, m (0 = no curvature effect) */
  bodyRadius: number;
  atmosphere: AtmosphereKind;
  /** lab / vacuum surroundings temperature, °C */
  labT: number;
  /** lab pressure, Pa */
  labP: number;
  /** ids of laws switched off */
  disabled: string[];
}

export const PRESETS: Record<WorldPreset, { label: string; blurb: string; settings: Omit<WorldSettings, 'disabled' | 'preset'> }> = {
  earth: { label: 'Earth', blurb: 'Standard atmosphere, real gravity.', settings: { g0: 9.80665, bodyRadius: 6356766, atmosphere: 'isa', labT: 20, labP: 101325 } },
  mars: { label: 'Mars', blurb: 'Thin, cold CO₂ air and 38 % gravity.', settings: { g0: 3.721, bodyRadius: 3389500, atmosphere: 'mars', labT: -60, labP: 699 } },
  moon: { label: 'Moon', blurb: 'No air, one-sixth gravity.', settings: { g0: 1.62, bodyRadius: 1737400, atmosphere: 'none', labT: 20, labP: 0 } },
  orbit: { label: 'Orbit', blurb: 'Weightless and airless.', settings: { g0: 0, bodyRadius: 0, atmosphere: 'none', labT: 20, labP: 0 } },
  lab: { label: 'Lab', blurb: 'A test chamber: you set temperature, pressure and gravity.', settings: { g0: 9.80665, bodyRadius: 0, atmosphere: 'lab', labT: 20, labP: 101325 } },
};

export const defaultWorld = (): WorldSettings => ({ preset: 'earth', disabled: [], ...PRESETS.earth.settings });

/** Older projects have no world block; fill it in. */
export const worldOf = (p: Project): WorldSettings => {
  const w = { ...defaultWorld(), ...(p.environment.world ?? {}) };
  // session 4: the thin-surface lift and per-part drag laws became one law, air on every face
  if (w.disabled.some((d) => d === 'wing-lift' || d === 'part-drag')) w.disabled = [...new Set(w.disabled.map((d) => (d === 'wing-lift' || d === 'part-drag' ? 'air-on-faces' : d)))];
  return w;
};


export function buildKernel(project: Project): Kernel<Ctx> {
  const world = worldOf(project);
  const env = project.environment;
  const lookup = new Map(allMaterials(project).map((m) => [m.id, m]));
  const entities = new Map<string, { scope: Scope; ctx: Ctx }>();
  const inputs = new Map<string, InputSeed>();
  const seed = (entity: string, key: string, label: string, unit: string, value: InputSeed['value']) => inputs.set(`${entity}.${key}`, { label, unit, value });

  entities.set('world', { scope: 'world', ctx: { project } });
  entities.set('model', { scope: 'assembly', ctx: { project } });
  seed('world', 'h', 'Altitude', 'm', env.altitude);
  seed('world', 'dT', 'Day temperature offset', 'K', env.temperatureOffset);
  seed('world', 'v', 'Airspeed', 'm/s', env.airspeed);
  seed('world', 'g0', 'Surface gravity', 'm/s²', world.g0);
  seed('world', 'Rbody', 'Planet radius', 'm', world.bodyRadius);
  seed('world', 'atmo', 'Atmosphere model', '', world.atmosphere);
  seed('world', 'labT', world.atmosphere === 'none' ? 'Surroundings temperature' : 'Chamber temperature', '°C', world.labT);
  seed('world', 'labP', 'Chamber pressure', 'Pa', world.labP);
  seed('world', 'L', 'Length the air travels along the model (its size in X)', 'm', flowLength(project));
  seed('world', 'n', 'Load factor', 'g', env.loadFactor ?? 1);
  seed('world', 'aoa', 'Angle of attack', '°', env.angleOfAttack ?? 4);

  // connections & load path (support = marked part, else the heaviest part of each body)
  const quickMass = (id: string) => {
    const n = project.nodes[id];
    if (n?.type !== 'part') return 0;
    return n.massOverride ?? partGeomProps(project, n).volume * (lookup.get(n.materialId)?.density ?? 0);
  };
  const path = loadPath(project, quickMass);
  entities.set('world', { scope: 'world', ctx: { project, path } });
  entities.set('model', { scope: 'assembly', ctx: { project, path } });

  for (const n of Object.values(project.nodes)) {
    if (n.type !== 'part' || isCut(n)) continue; // cuts are empty space, not parts with physics
    const material = lookup.get(n.materialId);
    entities.set(n.id, { scope: 'part', ctx: { project, part: n, material, path } });
    const js = (project.joints ?? []).filter((j) => j.a === n.id || j.b === n.id);
    seed(n.id, 'connections', 'Connections', '', js.length
      ? js.map((j) => `${j.kind} to ${project.nodes[j.a === n.id ? j.b : j.a]?.name ?? '?'}`).join(', ')
      : 'none');
    seed(n.id, 'shape', 'Shape', '', `${n.shape.kind}${n.shell.hollow ? `, hollow ${n.shell.wall} mm wall` : ''}`);
    seed(n.id, 'placement', 'Position & rotation', '', `${n.position.join(', ')} mm · ${n.rotation.join(', ')}°`);
    seed(n.id, 'rho0', `Density of ${material?.name ?? 'material'}`, 'kg/m³', material?.density ?? 0);
    seed(n.id, 'alpha', 'Thermal expansion coefficient', 'µm/(m·K)', material?.thermalExpansion ?? 0);
    if (n.massOverride != null) seed(n.id, 'mKnown', 'Datasheet mass', 'kg', n.massOverride);
  }

  return new Kernel<Ctx>({ entities, inputs, laws: LAWS, disabled: new Set(world.disabled) });
}
