// Builds watertight three.js meshes (in mm) from part shapes.
// Hollow parts get a real inner surface so section views and
// interference checks see the cavity.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MeshBVH } from 'three-mesh-bvh';
import type { Shape, Shell } from '../core/shapes';
import { profileSection, sidesOf, insetRadius } from '../core/shapes';
import { bands, outline } from '../core/turned';
import { cavity, outerSlabs, place, slabMesh } from '../core/stacked';
import type { Project, Part } from '../core/model';
import { cutResult, cutMesh } from '../core/cuts';

const SEG = 72;
const CREASE = (35 * Math.PI) / 180;

function lathe(profile: [number, number][], segments = SEG, short = false): THREE.BufferGeometry {
  const clamped = profile.map(([r, y]) => [Math.max(r, 0), y] as [number, number]);
  const pts = (short ? shortStrips(clamped, segments) : clamped).map(([r, y]) => new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, segments);
  const creased = toCreasedNormals(g, CREASE);
  g.dispose();
  return creased;
}

/**
 * Long straight stretches of a turned outline cut into pieces about as long as a strip is wide. The surface is exactly
 * the same (a flat strip cut into flat pieces), but every triangle is short. A tube's wall drawn as 72 strips the
 * whole length of the tube (17 mm wide, 300 mm long) made the boxes of its search tree overlap nearly everything, so
 * "do these two surfaces cross?" checked almost every triangle against every other: 5–8 ms for two plain tubes, many
 * times per mouse move while dragging (owner #165: "even slow with the inlet cone").
 * Only for turned parts for now: plain cylinders also feed the air engine's panels (more triangles there changed the
 * turbine's answers and the panel simplifier's test), so widening this is a step for both tracks together.
 */
function shortStrips(profile: [number, number][], segments: number): [number, number][] {
  const out: [number, number][] = [profile[0]];
  for (let i = 1; i < profile.length; i++) {
    const [r0, y0] = profile[i - 1], [r1, y1] = profile[i];
    const width = Math.max(1, (2 * Math.PI * Math.max(r0, r1)) / segments), long = Math.hypot(r1 - r0, y1 - y0);
    const n = Math.min(64, Math.max(1, Math.floor(long / (2 * width))));
    for (let k = 1; k < n; k++) out.push([r0 + ((r1 - r0) * k) / n, y0 + ((y1 - y0) * k) / n]);
    out.push(profile[i]);
  }
  return out;
}

function flipped(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const f = g.index ? g.toNonIndexed() : g.clone();
  const pos = f.attributes.position.array as Float32Array;
  for (let i = 0; i < pos.length; i += 9) {
    for (let k = 0; k < 3; k++) {
      const a = i + 3 + k, b = i + 6 + k;
      [pos[a], pos[b]] = [pos[b], pos[a]];
    }
  }
  f.deleteAttribute('normal');
  f.deleteAttribute('uv');
  f.computeVertexNormals();
  return f;
}

function box(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  r = Math.max(0, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
  const g = r > 0.01 ? new RoundedBoxGeometry(w, h, d, 6, r) : new THREE.BoxGeometry(w, h, d);
  const n = g.toNonIndexed();
  n.deleteAttribute('uv');
  g.dispose();
  return n;
}

function combine(outer: THREE.BufferGeometry, inner: THREE.BufferGeometry) {
  const a = outer.index ? outer.toNonIndexed() : outer;
  const b = flipped(inner);
  for (const g of [a, b]) for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  return mergeGeometries([a, b]) ?? a;
}

export function buildGeometry(shape: Shape, shell: Shell): THREE.BufferGeometry {
  const t = shell.hollow ? Math.max(0, shell.wall) : 0;
  let g: THREE.BufferGeometry;
  switch (shape.kind) {
    case 'box': {
      const { width: w, height: h, depth: d, fillet: r } = shape;
      g = box(w, h, d, r);
      if (t > 0 && w > 2 * t && h > 2 * t && d > 2 * t) g = combine(g, box(w - 2 * t, h - 2 * t, d - 2 * t, Math.max(0, r - t)));
      break;
    }
    case 'cylinder':
    case 'cone': {
      const h = shape.length;
      const r0 = shape.kind === 'cylinder' ? shape.radius : shape.radiusBottom;
      const r1 = shape.kind === 'cylinder' ? shape.radius : shape.radiusTop;
      const n = sidesOf(shape.sides);
      const segs = n || SEG;
      const y0 = -h / 2, y1 = h / 2;
      if (t <= 0) {
        g = lathe([[0, y0], [r0, y0], [r1, y1], [0, y1]], segs);
      } else {
        const slope = (r1 - r0) / h;
        const rin = (y: number) => Math.max(0, insetRadius(r0 + slope * (y - y0), t, n));
        if (shell.openEnds) {
          g = lathe([[rin(y0), y0], [r0, y0], [r1, y1], [rin(y1), y1], [rin(y0), y0]], segs);
        } else {
          const iy0 = y0 + t, iy1 = y1 - t;
          g = lathe([[0, y0], [r0, y0], [r1, y1], [0, y1], [0, iy1], [rin(iy1), iy1], [rin(iy0), iy0], [0, iy0]], segs);
        }
      }
      break;
    }
    case 'stacked': {
      const soup = (chain: Parameters<typeof slabMesh>[0]) => { const m = slabMesh(chain), p = new Float32Array(m.length); for (let i = 0; i < m.length; i += 3) p.set(place(shape.axis, m[i], m[i + 1], m[i + 2]), i); const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(p, 3)); q.computeVertexNormals(); return q; };
      g = soup(outerSlabs(shape));
      for (const c of cavity(shape, shell)) g = combine(g, soup(c));
      break;
    }
    case 'turned': {
      const n = sidesOf(shape.sides);
      g = lathe(outline(bands(shape, shell, (r, w) => insetRadius(r, w, n))), n || SEG, true);
      break;
    }
    case 'torus': {
      const R = shape.radius, r = Math.min(shape.tube, shape.radius);
      const make = (rr: number) => { const tg = new THREE.TorusGeometry(R, rr, 32, 96); tg.rotateX(Math.PI / 2); tg.deleteAttribute('uv'); return tg; };
      g = make(r);
      if (t > 0 && r > t) g = combine(g, make(r - t));
      break;
    }
    case 'capsule': {
      const r = shape.radius, L = Math.max(shape.length, 2 * r);
      const make = (rr: number, ll: number) => { const cg = new THREE.CapsuleGeometry(rr, Math.max(0, ll - 2 * rr), 16, 64); cg.deleteAttribute('uv'); return cg; };
      g = make(r, L);
      if (t > 0 && r > t) g = combine(g, make(r - t, L - 2 * t));
      break;
    }
    case 'sphere': {
      const R = shape.radius;
      const arc = (r: number, n = 48, reverse = false): [number, number][] => {
        const out: [number, number][] = [];
        for (let i = 0; i <= n; i++) {
          const phi = (i / n) * Math.PI;
          out.push([r * Math.sin(phi), -r * Math.cos(phi)]);
        }
        return reverse ? out.reverse() : out;
      };
      g = t > 0 && R > t ? lathe([...arc(R), ...arc(R - t, 48, true)]) : lathe(arc(R));
      break;
    }
    case 'profile': {
      const pts = profileSection(shape).map(([x, y]) => new THREE.Vector2(x, y));
      const s = new THREE.Shape(pts);
      const e = new THREE.ExtrudeGeometry(s, { depth: shape.length, bevelEnabled: false, curveSegments: 1 });
      e.translate(0, 0, -shape.length / 2);
      g = toCreasedNormals(e, CREASE);
      e.dispose();
      break;
    }
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  // Acceleration structure for picking + interference checks.
  (g as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree = new MeshBVH(g);
  return g;
}

// Simple geometry cache keyed by the shape definition.
const cache = new Map<string, THREE.BufferGeometry>();
export function getGeometry(shape: Shape, shell: Shell): THREE.BufferGeometry {
  const key = JSON.stringify([shape, shell.hollow ? shell : null]);
  let g = cache.get(key);
  if (!g) {
    g = buildGeometry(shape, shell);
    cache.set(key, g);
    if (cache.size > 400) {
      const first = cache.keys().next().value!;
      cache.get(first)?.dispose();
      cache.delete(first);
    }
  }
  return g;
}

// ─── Parts with holes / grooves (cuts) ─────────────────────────────────────

const cutCache = new Map<string, THREE.BufferGeometry>();

/**
 * The geometry of a part as it really is: its shape minus whatever cuts remove from it
 * (holes, grooves — core/cuts.ts). Parts without cuts get the plain shape mesh. Local frame, mm.
 */
export function partGeometry(project: Project, part: Part): THREE.BufferGeometry {
  const r = cutResult(project, part);
  if (!r) return getGeometry(part.shape, part.shell);
  let g = cutCache.get(r.key);
  if (!g) {
    const { positions, indices } = cutMesh(r);
    const indexed = new THREE.BufferGeometry();
    indexed.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    indexed.setIndex(new THREE.BufferAttribute(indices, 1));
    g = toCreasedNormals(indexed, CREASE);
    indexed.dispose();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    (g as THREE.BufferGeometry & { boundsTree?: MeshBVH }).boundsTree = new MeshBVH(g);
    cutCache.set(r.key, g);
    if (cutCache.size > 200) {
      const first = cutCache.keys().next().value!;
      cutCache.get(first)?.dispose();
      cutCache.delete(first);
    }
  }
  return g;
}
