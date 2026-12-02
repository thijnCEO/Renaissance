// Where is the centre of gravity relative to the wing? The single most
// useful stability number for a first-time aircraft designer.

import type { Vec3 } from './math';
import { m3, v3 } from './math';
import type { Project } from './model';
import { worldTransform } from './model';
import { thinSection } from './shapes';

export interface WingBalance {
  /** CG position along the mean chord, 0 = leading edge, 1 = trailing edge */
  cgFraction: number;
  /** area-weighted mean chord, m */
  meanChord: number;
  /** total planform area, m² */
  area: number;
  verdict: 'nose-heavy' | 'good' | 'tail-heavy';
}

/** Rule-of-thumb stable CG band for a conventional aircraft: 25–35 % of mean chord. */
export const CG_RANGE: [number, number] = [0.25, 0.35];

export function wingBalance(project: Project, com: Vec3): WingBalance | null {
  let area = 0, frac = 0, chordSum = 0;
  for (const n of Object.values(project.nodes)) {
    const ts = n.type === 'part' ? thinSection(n.shape) : null;
    if (!ts || n.type !== 'part') continue;
    const { chord, length: span } = ts;
    const { R, t } = worldTransform(project.nodes, n.id);
    const toWorld = (x: number): Vec3 => v3.scale(v3.add(m3.mulVec(R, [x, 0, 0]), t), 1e-3);
    // front and back edges of its outline (local X)
    const le = toWorld(ts.front);
    const te = toWorld(ts.back);
    const c = chord / 1000;
    const dir = v3.scale(v3.sub(te, le), 1 / c);
    const f = v3.dot(v3.sub(com, le), dir) / c;
    const a = c * (span / 1000);
    area += a;
    frac += f * a;
    chordSum += c * a;
  }
  if (area === 0) return null;
  const cgFraction = frac / area;
  return {
    cgFraction,
    meanChord: chordSum / area,
    area,
    verdict: cgFraction < CG_RANGE[0] ? 'nose-heavy' : cgFraction > CG_RANGE[1] ? 'tail-heavy' : 'good',
  };
}
