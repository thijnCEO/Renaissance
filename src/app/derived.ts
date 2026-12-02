// Derived, memoized engineering data. Recomputed whenever the project changes —
// so every edit (by hand or by AI) instantly updates mass, CoM and inertia.

import { useMemo } from 'react';
import { useStore, materialLookup, allMaterials } from './store';
import { computeAllParts, totalMassProps, type MassProps } from '../core/massProperties';
import { atmosphere, flightState } from '../core/atmosphere';
import type { Project } from '../core/model';
import { thinSection } from '../core/shapes';

export function useMaterials() {
  const project = useStore((s) => s.project);
  return useMemo(() => ({ list: allMaterials(project), get: materialLookup(project) }), [project]);
}

export function useMass(): { parts: Record<string, MassProps>; total: MassProps } {
  const project = useStore((s) => s.project);
  return useMemo(() => {
    const parts = computeAllParts(project, materialLookup(project));
    return { parts, total: totalMassProps(project, parts) };
  }, [project]);
}

/** Reference chord for Reynolds number: the longest thin surface's chord, else the longest part. */
export function referenceLength(p: Project): number {
  let chord = 0;
  for (const n of Object.values(p.nodes)) if (n.type === 'part') { const ts = thinSection(n.shape); if (ts) chord = Math.max(chord, ts.chord); }
  return (chord || 1000) / 1000;
}

export function useFlight() {
  const project = useStore((s) => s.project);
  return useMemo(() => {
    const env = project.environment;
    const atm = atmosphere(env.altitude, env.temperatureOffset);
    const ref = referenceLength(project);
    return { env, atm, ref, flight: flightState(atm, env.airspeed, ref) };
  }, [project]);
}

import { buildKernel } from '../kernel/world';
/** The kernel for the current project — rebuilt (cheaply, lazily evaluated) on every change. */
export function useKernel() {
  const project = useStore((s) => s.project);
  return useMemo(() => buildKernel(project), [project]);
}
