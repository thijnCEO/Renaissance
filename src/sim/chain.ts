// A line with a loose end (owner #136): lying coiled on the floor, hanging from one point, draped over a peg, grabbed by its
// end. Then its own weight and its own shape matter, so it is a chain: short links (LINK_M) between small beads that carry
// the line's real weight (g/m) and touch parts and the floor like any part. A tied end is not a bead: it is the point on the
// part it is tied to.
//
// Each link is the same spring as a whole line (it only pulls; stiffness EA / its own length), worked out implicitly, as in
// sim/lines.ts. The links are solved all together, exactly (one link pulls its two neighbours, so the sums form a band of
// three: solved directly, not by repeated passes). Why: a 2 g line holding a 20 kg weight is 10 000 times lighter than its
// load; passes over the links one by one would need thousands of passes to carry that weight (the line would stretch like
// rubber or shake), solved together it carries it in one go.

import * as THREE from 'three';
import type { SimLine } from './simScene';
import type { Vec3 } from '../core/math';
import { LINES, type LineSpec } from '../components/specs';
import { DAMPING_RATIO, type LineBody, type LineReading } from './lines';

/** Length of one link, m. Why 20 mm: short enough to drape over a 5 mm peg and lie in a coil of 50 mm across, few enough
 *  links (50 per metre) for Play to stay quick. */
export const LINK_M = 0.02;
/** Most links in one line: a longer line gets longer links (a 3 m line: 47 mm links). */
export const MAX_LINKS = 64;
/** How fast a rope's wiggles die, s: its fibres rub on each other wherever it bends, so a kink travelling along a dropped
 *  rope is gone in about a second (estimate; a real rope varies with its braid). Only bending is slowed: a straight rope
 *  swinging as a whole, or falling, is not (the damping pushes on three beads +1, −2, +1: no push on the whole). */
export const BEND_DAMP_S = 0.2;
/** Bead radius: the line's own radius, at least 1 mm. Each bead is a short rod (capsule) along the line, reaching past its
 *  neighbours' middles, so the line touches parts all along its length: a thin peg can't slip between two beads. */
export const beadRadius = (s: LineSpec) => Math.max(s.diameter / 2, 0.001);

/** One point of the chain: on a part (a tied end; p in the part's own frame) or a bead (its own body; p = 0). */
export interface ChainNode { body: string; p: THREE.Vector3; bead: boolean }

/** How many links, and where the nodes start (world, m): spread evenly along the laid-out path. */
export function layOut(l: SimLine, at: (end: 0 | 1) => THREE.Vector3): { n: number; pts: THREE.Vector3[] } {
  const n = Math.max(2, Math.min(MAX_LINKS, Math.ceil(l.length / LINK_M)));
  const path = l.lay?.length ? l.lay.map((v) => new THREE.Vector3(...v)) : [];
  if (l.ends[0].body) path.unshift(at(0)); else if (!path.length) path.push(new THREE.Vector3(...l.ends[0].p));
  if (l.ends[1].body) path.push(at(1)); else if (path.length < 2) path.push(new THREE.Vector3(...l.ends[1].p));
  const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + path[i].distanceTo(path[i - 1]));
  const total = cum[cum.length - 1];
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const s = (total * i) / n; let k = 1; while (k < path.length - 1 && cum[k] < s) k++;
    const f = cum[k] > cum[k - 1] ? (s - cum[k - 1]) / (cum[k] - cum[k - 1]) : 0;
    pts.push(path[k - 1].clone().lerp(path[k], Math.min(1, Math.max(0, f))));
  }
  return { n, pts };
}

interface Link { rest: number; lam: number; tension: number; broken: boolean }

export class ChainRun {
  readonly spec: LineSpec;
  readonly links: Link[];
  broken = false;
  brokeAt = 0;
  private P: THREE.Vector3[] = [];
  constructor(readonly l: SimLine, readonly nodes: ChainNode[]) {
    this.spec = LINES[l.spec];
    const n = nodes.length - 1;
    this.links = Array.from({ length: n }, () => ({ rest: l.length / n, lam: 0, tension: 0, broken: false }));
  }
  /** Mass of one bead, kg: the line's weight shared over its beads (a tied end carries half a link more on its part). */
  beadMass() { return (this.spec.kgPerM * this.l.length) / Math.max(1, this.nodes.filter((x) => x.bead).length); }
  bodies(): string[] { return [...new Set(this.nodes.map((x) => x.body))]; }

  /** This step's pulls, all links together; changes the speeds in B and adds the impulses to `out` (N·s, N·m·s). */
  solve(B: (id: string) => LineBody, h: number, out: Map<string, { P: THREE.Vector3; L: THREE.Vector3 }>) {
    const N = this.nodes, n = this.links.length, EA = this.spec.EA;
    const bod = N.map((x) => B(x.body));
    const arm = N.map((x, i) => x.p.clone().applyQuaternion(bod[i].q));
    const P = N.map((_, i) => arm[i].clone().add(bod[i].x));
    const V = N.map((_, i) => bod[i].w.clone().cross(arm[i]).add(bod[i].v));
    this.P = P;
    const u: THREE.Vector3[] = [], C: number[] = [];
    for (let i = 0; i < n; i++) { const d = P[i + 1].clone().sub(P[i]), len = d.length(); u.push(len > 1e-12 ? d.divideScalar(len) : new THREE.Vector3(0, -1, 0)); C.push(len - this.links[i].rest); }
    // a·W·b at node i: how a push along b there moves the node along a (its mass, and its turning about its part's centre)
    const wn = (i: number, a: THREE.Vector3, b: THREE.Vector3) => { const o = bod[i]; if (!o.invM) return 0; const ra = arm[i].clone().cross(a), rb = arm[i].clone().cross(b); return o.invM * a.dot(b) + ra.dot(rb.applyMatrix3(o.invI)); };
    const diag: number[] = [], off: number[] = [], rhs: number[] = [], gam: number[] = [];
    for (let i = 0; i < n; i++) {
      diag.push(wn(i, u[i], u[i]) + wn(i + 1, u[i], u[i]));
      off.push(i < n - 1 ? -wn(i + 1, u[i], u[i + 1]) : 0);
      const rate = u[i].dot(V[i + 1].clone().sub(V[i]));
      const k = EA / this.links[i].rest, c = diag[i] > 0 ? 2 * DAMPING_RATIO * Math.sqrt(k / diag[i]) : 0;
      // taut: the implicit spring-damper (as sim/lines.ts); slack: free until the gap closes this step
      if (C[i] >= 0) { const g = 1 / (h * (c + h * k)), beta = (h * k) / (c + h * k); gam.push(g); rhs.push((beta * C[i]) / h + rate); }
      else { gam.push(0); rhs.push(C[i] / h + rate); }
    }
    // a line never pushes: the link that would push hardest is let go and the rest solved again; a let-go link that would then
    // be pulled apart past its length is taken back. One at a time: letting go of a slack link and its neighbour together
    // (they push on each other) would let the neighbour stretch unchecked.
    const on = this.links.map((x, i) => !x.broken && diag[i] > 0 && (C[i] >= 0 || rhs[i] > 0));
    let lam = new Array<number>(n).fill(0);
    for (let pass = 0; pass < 4 * n + 4; pass++) {
      lam = band(n, (i) => (on[i] ? diag[i] + gam[i] : 1), (i) => (on[i] && on[i + 1] ? off[i] : 0), (i) => (on[i] ? rhs[i] : 0));
      let worst = -1, w = 0;
      for (let i = 0; i < n; i++) if (on[i] && lam[i] < w) { w = lam[i]; worst = i; }
      if (worst >= 0) { on[worst] = false; continue; }
      // would a let-go link be pulled past its length by its neighbours' pulls?
      let need = -1, v = 1e-12;
      for (let i = 0; i < n; i++) {
        if (on[i] || this.links[i].broken || !(diag[i] > 0)) continue;
        const r = rhs[i] - (i ? off[i - 1] * lam[i - 1] : 0) - (i < n - 1 ? off[i] * lam[i + 1] : 0);
        if (r > v) { v = r; need = i; }
      }
      if (need < 0) break;
      on[need] = true;
    }
    for (let i = 0; i < n; i++) {
      const L = this.links[i];
      L.lam = on[i] ? Math.max(0, lam[i]) : 0;
      L.tension = L.lam / h;
      if (!L.lam) continue;
      // the link pulls node i toward node i+1 and node i+1 back
      push(N[i].body, bod[i], arm[i], u[i].clone().multiplyScalar(L.lam), out);
      push(N[i + 1].body, bod[i + 1], arm[i + 1], u[i].clone().multiplyScalar(-L.lam), out);
    }
    this.bend(bod, u, h, out);
  }
  /** Internal friction of the rope where it bends (BEND_DAMP_S): each bead's sideways speed against its two neighbours' is
   *  slowed; whole-rope moves are not. */
  private bend(bod: LineBody[], u: THREE.Vector3[], h: number, out: Map<string, { P: THREE.Vector3; L: THREE.Vector3 }>) {
    const N = this.nodes, f = 1 - Math.exp(-h / BEND_DAMP_S);
    for (let i = 1; i < N.length - 1; i++) {
      if (!N[i - 1].bead || !N[i].bead || !N[i + 1].bead || this.links[i - 1].broken || this.links[i].broken) continue;
      const a = bod[i - 1], b = bod[i], c = bod[i + 1];
      const t = u[i - 1].clone().add(u[i]); if (t.lengthSq() < 1e-12) continue; t.normalize();
      const s = a.v.clone().addScaledVector(b.v, -2).add(c.v); s.addScaledVector(t, -t.dot(s));
      const J = s.multiplyScalar(-f / (a.invM + 4 * b.invM + c.invM));
      push(N[i - 1].body, a, new THREE.Vector3(), J, out); push(N[i].body, b, new THREE.Vector3(), J.clone().multiplyScalar(-2), out); push(N[i + 1].body, c, new THREE.Vector3(), J, out);
    }
  }
  /** Which way each bead lies along the line (its capsule's axis, Y in its own frame), from where the nodes are now. */
  aims(): { body: string; q: THREE.Quaternion }[] {
    const P = this.P, Y = new THREE.Vector3(0, 1, 0), out: { body: string; q: THREE.Quaternion }[] = [];
    this.nodes.forEach((x, i) => {
      if (!x.bead || !P[i]) return;
      const t = P[Math.min(P.length - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]);
      if (t.lengthSq() < 1e-12) return;
      out.push({ body: x.body, q: new THREE.Quaternion().setFromUnitVectors(Y, t.normalize()) });
    });
    return out;
  }
  /** After the step: a link pulled past the line's breaking load parts there. */
  settle() {
    for (const L of this.links) if (!L.broken && L.tension > this.spec.breaking) { L.broken = true; this.broken = true; this.brokeAt = Math.max(this.brokeAt, L.tension); }
  }
  /** Where the line lies now (world, m) — refreshed by `place` after the engine's step. */
  place(B: (id: string) => LineBody) { this.P = this.nodes.map((x) => { const b = B(x.body); return x.p.clone().applyQuaternion(b.q).add(b.x); }); }

  reading(): LineReading {
    const mm = (v: THREE.Vector3) => [v.x * 1000, v.y * 1000, v.z * 1000] as Vec3;
    let len = 0, rest = 0;
    for (let i = 0; i < this.links.length; i++) { rest += this.links[i].rest; if (this.P[i + 1]) len += this.P[i + 1].distanceTo(this.P[i]); }
    const T = this.links.map((x) => (x.broken ? 0 : x.tension));
    // a parted line is drawn in its pieces: a gap where the link broke
    const path: Vec3[] = [], gaps: number[] = [];
    this.P.forEach((p, i) => { if (i && this.links[i - 1].broken) gaps.push(path.length); path.push(mm(p)); });
    return { id: this.l.id, name: this.l.name, tension: Math.max(0, ...T), sections: [T[0] ?? 0, T[T.length - 1] ?? 0], broken: this.broken, brokeAt: this.brokeAt, path, slack: T.every((t) => t === 0), length: rest * 1000, stretch: Math.max(0, len - rest) * 1000, wound: 0, loose: true, ...(gaps.length ? { gaps } : {}) };
  }
}

function push(id: string, b: LineBody, arm: THREE.Vector3, J: THREE.Vector3, out: Map<string, { P: THREE.Vector3; L: THREE.Vector3 }>) {
  if (!b.invM) return;
  const L = arm.clone().cross(J);
  b.v.addScaledVector(J, b.invM); b.w.add(L.clone().applyMatrix3(b.invI));
  let o = out.get(id); if (!o) out.set(id, (o = { P: new THREE.Vector3(), L: new THREE.Vector3() }));
  o.P.add(J); o.L.add(L);
}

/** Solve a symmetric band-of-three system (d on the diagonal, e between row i and i+1) for x: the Thomas algorithm. */
export function band(n: number, d: (i: number) => number, e: (i: number) => number, r: (i: number) => number): number[] {
  const c: number[] = new Array(n), y: number[] = new Array(n), x: number[] = new Array(n);
  let m = d(0); c[0] = e(0) / m; y[0] = r(0) / m;
  for (let i = 1; i < n; i++) { const ei = e(i - 1); m = d(i) - ei * c[i - 1]; c[i] = e(i) / m; y[i] = (r(i) - ei * y[i - 1]) / m; }
  x[n - 1] = y[n - 1];
  for (let i = n - 2; i >= 0; i--) x[i] = y[i] - c[i] * x[i + 1];
  return x;
}
