// Derived, memoized engineering data. Recomputed whenever the project changes —
// so every edit (by hand or by AI) instantly updates mass, CoM and inertia.
//
// Worked out ONCE per project state and shared by everything that shows it. Before session 7 every row of
// the part list, every field and every panel worked out the whole model for itself: with 129 parts one
// rename took 1 s.

import { useEffect, useMemo, useState } from 'react';
import { useStore, materialLookup, allMaterials } from './store';
import { computeAllParts, totalMassProps, type MassProps } from '../core/massProperties';
import { atmosphere, flightState } from '../core/atmosphere';
import type { Project } from '../core/model';
import { flowLength } from '../sim/airFaces';
import { useAirReadout } from '../sim/airReadout';
import { buildKernel } from '../kernel/world';

/** Remember a result per project state (a project is never changed in place: every edit makes a new one). */
function perProject<T>(make: (p: Project) => T): (p: Project) => T {
  const cache = new WeakMap<Project, T>();
  return (p) => {
    let v = cache.get(p);
    if (v === undefined) { v = make(p); cache.set(p, v); }
    return v;
  };
}

export const materialsOf = perProject((p) => ({ list: allMaterials(p), get: materialLookup(p) }));
export const massOf = perProject((p): { parts: Record<string, MassProps>; total: MassProps } => {
  const parts = computeAllParts(p, materialsOf(p).get);
  return { parts, total: totalMassProps(p, parts) };
});
/** The kernel of a project state: every quantity and its Why?, each worked out when first asked for. */
export const kernelOf = perProject((p) => buildKernel(p));

export const useMaterials = () => materialsOf(useStore((s) => s.project));
export const useMass = () => massOf(useStore((s) => s.project));
export function useKernel() {
  useAirReadout((s) => s.version);   // the air's numbers arrive a moment later, from the background
  return kernelOf(useStore((s) => s.project));
}

/** The project once it has been still for a moment. For answers that take real work and don't matter while
 *  something is being dragged (what touches what): they follow when you pause. */
export function useSettledProject(ms = 140): Project {
  const project = useStore((s) => s.project);
  const [settled, setSettled] = useState(project);
  useEffect(() => {
    if (project === settled) return;
    const t = setTimeout(() => setSettled(project), ms);
    return () => clearTimeout(t);
  }, [project, settled, ms]);
  return settled;
}

/** Length the air travels along the model (its size in X), for the Reynolds number. */
export const referenceLength = (p: Project): number => flowLength(p);

export function useFlight() {
  const project = useStore((s) => s.project);
  return useMemo(() => {
    const env = project.environment;
    const atm = atmosphere(env.altitude, env.temperatureOffset);
    const ref = referenceLength(project);
    return { env, atm, ref, flight: flightState(atm, env.airspeed, ref) };
  }, [project]);
}
