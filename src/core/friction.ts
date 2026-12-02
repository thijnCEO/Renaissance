// Friction belongs to a PAIR of surfaces and their condition, not to one material.
// Steel on aluminium grips at μ ≈ 0.6 dry and ≈ 0.15 oiled; PTFE on steel at ≈ 0.05; rubber on
// concrete at ≈ 1. There are two numbers: static μ (how hard you must push before it starts sliding)
// and kinetic μ (the drag while it slides — usually lower; that's why a stuck drawer jerks loose).
//
// Values are typical handbook figures for clean surfaces at room temperature (sources per entry). Real
// friction varies ±20–30 % with finish, wear, humidity and contamination — every value is an estimate.
// Owner prompt #44.

import type { Material, MaterialCategory } from './materials';

/** How a surface is prepared. Applies to a whole part (later: per face). */
export type SurfaceCondition = 'dry' | 'lubricated' | 'ptfe';
export const SURFACE_LABEL: Record<SurfaceCondition, string> = { dry: 'Dry', lubricated: 'Oiled or greased', ptfe: 'PTFE-coated (Teflon)' };

interface Mu { static: number; kinetic: number }
interface PairRow { a: string; b: string; dry: Mu; lubricated?: Mu; source: string }

const ETB = 'Engineering ToolBox, “Friction and friction coefficients”';
const MARKS = "Marks' Standard Handbook for Mechanical Engineers, table 3.2.1";
const PRINT = 'published pin-on-disc tests of FDM prints (wide spread, rough estimate)';

/** Material ids, or groups: '#steel' (all steels), '#al' (aluminium alloys), '#rubber', '#floor' (the Play floor). */
const GROUPS: Record<string, string[]> = {
  '#steel': ['steel-1018', 'steel-4130', 'ss-304', 'ss-17-4ph', 'inconel-718', 'tungsten'],
  '#al': ['al-6061-t6', 'al-7075-t6', 'al-2024-t3', 'mg-az31b'],
  '#rubber': ['silicone', 'tpu-95a'],
  '#wood': ['balsa', 'spruce', 'basswood', 'birch-ply'],
  '#cfrp': ['cfrp-qi', 'cfrp-ud', 'gfrp', 'aramid'],
};

const TABLE: PairRow[] = [
  { a: '#steel', b: '#steel', dry: { static: 0.74, kinetic: 0.57 }, lubricated: { static: 0.16, kinetic: 0.1 }, source: `${ETB}; ${MARKS}` },
  { a: '#steel', b: '#al', dry: { static: 0.61, kinetic: 0.47 }, lubricated: { static: 0.16, kinetic: 0.1 }, source: ETB },
  { a: '#al', b: '#al', dry: { static: 1.05, kinetic: 1.0 }, lubricated: { static: 0.3, kinetic: 0.2 }, source: `${ETB} (clean aluminium galls: it grips itself hard)` },
  { a: '#steel', b: 'brass-c360', dry: { static: 0.51, kinetic: 0.44 }, lubricated: { static: 0.19, kinetic: 0.1 }, source: ETB },
  { a: '#steel', b: 'cu-c110', dry: { static: 0.53, kinetic: 0.36 }, lubricated: { static: 0.18, kinetic: 0.1 }, source: ETB },
  { a: '#steel', b: 'ti-6al-4v', dry: { static: 0.5, kinetic: 0.4 }, lubricated: { static: 0.2, kinetic: 0.12 }, source: ETB },
  { a: '#steel', b: 'pa66', dry: { static: 0.4, kinetic: 0.35 }, lubricated: { static: 0.12, kinetic: 0.1 }, source: ETB },
  { a: '#steel', b: 'pom', dry: { static: 0.25, kinetic: 0.2 }, lubricated: { static: 0.1, kinetic: 0.08 }, source: `${ETB} (acetal: a classic bearing plastic)` },
  { a: '#steel', b: 'peek', dry: { static: 0.35, kinetic: 0.3 }, lubricated: { static: 0.1, kinetic: 0.08 }, source: 'manufacturer data (Victrex), typical' },
  { a: '#al', b: 'pom', dry: { static: 0.25, kinetic: 0.2 }, lubricated: { static: 0.1, kinetic: 0.08 }, source: ETB },
  { a: 'pla', b: 'pla', dry: { static: 0.4, kinetic: 0.33 }, source: PRINT },
  { a: 'pla', b: 'petg', dry: { static: 0.38, kinetic: 0.3 }, source: PRINT },
  { a: 'petg', b: 'petg', dry: { static: 0.4, kinetic: 0.33 }, source: PRINT },
  { a: 'pla', b: '#steel', dry: { static: 0.35, kinetic: 0.28 }, lubricated: { static: 0.12, kinetic: 0.1 }, source: PRINT },
  { a: '#wood', b: '#wood', dry: { static: 0.4, kinetic: 0.3 }, source: ETB },
  { a: '#wood', b: '#steel', dry: { static: 0.4, kinetic: 0.3 }, source: ETB },
  { a: '#wood', b: '#al', dry: { static: 0.4, kinetic: 0.3 }, source: ETB },
  { a: '#cfrp', b: '#al', dry: { static: 0.4, kinetic: 0.3 }, source: 'published composite–metal tests (estimate)' },
  { a: 'glass', b: 'glass', dry: { static: 0.9, kinetic: 0.4 }, source: ETB },
  { a: '#rubber', b: '#floor', dry: { static: 1.0, kinetic: 0.8 }, lubricated: { static: 0.3, kinetic: 0.25 }, source: `${ETB} (rubber on concrete)` },
  { a: '#steel', b: '#floor', dry: { static: 0.6, kinetic: 0.45 }, source: `${ETB} (metal on concrete)` },
  { a: '#al', b: '#floor', dry: { static: 0.6, kinetic: 0.45 }, source: `${ETB} (metal on concrete)` },
  { a: '#wood', b: '#floor', dry: { static: 0.62, kinetic: 0.5 }, source: `${ETB} (wood on concrete)` },
];

/** Category fallbacks when no exact pair is known (ordered: first match wins). */
const CATEGORY: { a: MaterialCategory | 'Rubber'; b: MaterialCategory | 'Rubber'; dry: Mu; lubricated: Mu }[] = [
  { a: 'Metal', b: 'Metal', dry: { static: 0.6, kinetic: 0.45 }, lubricated: { static: 0.16, kinetic: 0.1 } },
  { a: 'Metal', b: 'Polymer', dry: { static: 0.35, kinetic: 0.3 }, lubricated: { static: 0.12, kinetic: 0.1 } },
  { a: 'Polymer', b: 'Polymer', dry: { static: 0.4, kinetic: 0.33 }, lubricated: { static: 0.12, kinetic: 0.1 } },
];

/** The Play floor: a firm, slightly rough floor (think sealed concrete). */
export const FLOOR_ID = '#floor';

export interface PairFriction {
  /** μ to start sliding */
  static: number;
  /** μ while sliding */
  kinetic: number;
  /** plain-language explanation + where the numbers come from */
  why: string;
  /** where the numbers come from, short */
  source: string;
  /** true when no measured pair was found and the value is derived */
  derived: boolean;
}

const ids = (key: string) => GROUPS[key] ?? [key];
const matches = (key: string, id: string) => ids(key).includes(id);

/**
 * Friction between two surfaces. `a`/`b` are materials (or undefined for the floor), each with its
 * surface condition. Lookup: exact pair → material category → the average of the two materials' own
 * single μ (shown as "derived").
 */
export function pairFriction(a: Material | undefined, b: Material | undefined, condA: SurfaceCondition = 'dry', condB: SurfaceCondition = 'dry'): PairFriction {
  const idA = a?.id ?? FLOOR_ID, idB = b?.id ?? FLOOR_ID;
  const nameA = a?.name ?? 'the floor', nameB = b?.name ?? 'the floor';
  const lub = condA === 'lubricated' || condB === 'lubricated';
  const ptfe = condA === 'ptfe' || condB === 'ptfe';
  const cond = ptfe ? 'one side PTFE-coated' : lub ? 'lubricated' : 'dry';
  const say = (mu: Mu, source: string, derived: boolean, how: string): PairFriction => ({
    static: mu.static, kinetic: mu.kinetic, source, derived,
    why: `${nameA} on ${nameB}, ${cond}: it starts to slide once the sideways push exceeds ${mu.static.toFixed(2)} × the force pressing the surfaces together, and while sliding it drags with ${mu.kinetic.toFixed(2)} × that force. ${how} Source: ${source}. Real surfaces vary by about ±25 % with finish, wear and dirt.`,
  });
  // PTFE (Teflon) on almost anything: about 0.04–0.05, barely affected by oil
  if (ptfe) return say({ static: 0.05, kinetic: 0.04 }, ETB, false, 'PTFE is about the slipperiest solid there is, so the coating decides.');
  const row = TABLE.find((r) => (matches(r.a, idA) && matches(r.b, idB)) || (matches(r.a, idB) && matches(r.b, idA)));
  if (row) {
    if (!lub) return say(row.dry, row.source, false, 'Measured for this pair of materials.');
    if (row.lubricated) return say(row.lubricated, row.source, false, 'A film of oil or grease keeps the surfaces apart, so they slide far more easily.');
  }
  const cat = (m: Material | undefined) => (m && GROUPS['#rubber'].includes(m.id) ? 'Rubber' : m?.category);
  const ca = cat(a), cb = cat(b);
  const crow = CATEGORY.find((r) => (r.a === ca && r.b === cb) || (r.a === cb && r.b === ca));
  if (crow) return say(lub ? crow.lubricated : crow.dry, `typical values for ${String(ca).toLowerCase()} on ${String(cb).toLowerCase()}`, true, 'No measurement for this exact pair, so typical values for these kinds of material are used.');
  // last resort: the two materials' own single μ, averaged
  const fa = a ? a.friction ?? 0.5 : 0.8, fb = b ? b.friction ?? 0.5 : 0.8;
  const avg = (fa + fb) / 2;
  const mu = lub ? { static: Math.min(avg, 0.15), kinetic: Math.min(avg, 0.15) * 0.7 } : { static: avg, kinetic: avg * 0.8 };
  return say(mu, 'each material’s own friction value, averaged', true, 'No data for this pair or these kinds of material, so it is a rough estimate.');
}
