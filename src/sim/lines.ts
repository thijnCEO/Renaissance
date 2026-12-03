// Lines (thread, cord, rope, wire) in Play: a line pulls, never pushes; it stretches by F·L/EA; it goes round round parts
// (pulleys, drums, posts), grips them or slides over them as friction allows (capstan law T₂ ≤ T₁·e^(μθ)); it snaps at its
// breaking load. Nothing is told what a pulley "is": a round part that turns freely turns because the line grips it; a fixed
// one makes the line slide once one side pulls e^(μθ) times harder than the other.
//
// How: the line is split at every wrap into sections. Each section is a spring that only pulls (stiffness EA / its own
// unstretched length) between the points where it leaves one part and meets the next. Its pull is worked out implicitly
// (the step's own end speeds, with the masses and turning inertias of every body it touches), so a very stiff line on a very
// light part stays calm at any step size — the same "soft constraint" maths engines use for their own joints. The pull goes
// to the engine as a push at each point, before the engine's step. The line's own weight is left out of the motion (2 m of
// 2 mm Dyneema weighs 3.6 g); a slack line is drawn hanging as a real chain of its length would (catenary).

import * as THREE from 'three';
import type { SimLine } from './simScene';
import type { Vec3 } from '../core/math';
import { LINES, type LineSpec } from '../components/specs';

/** A body as the line sees it this step (m, kg, world). invI turns an angular impulse into a change of turning speed. */
export interface LineBody { x: THREE.Vector3; q: THREE.Quaternion; v: THREE.Vector3; w: THREE.Vector3; invM: number; invI: THREE.Matrix3 }

/** How lightly a line's own stretching dies away: damping ratio against the bodies it pulls. Dyneema and steel ring a long
 *  time; 2 % keeps a plucked line ringing for many swings, as in life, without being a number anyone sees. */
export const DAMPING_RATIO = 0.02;
/** Passes over all sections per step: sections sharing a body (a pulley between two sections) settle together. */
const PASSES = 6;
/** Below this speed of line over a part's surface it counts as gripping (as for contacts: runtime SLIP_SPEED_MM_S). */
const SLIP_SPEED = 0.01;

interface Section { s: number; /** tension impulse this step, N·s */ lam: number; tension: number; len: number }
interface Wrap { body: string; c: THREE.Vector3; axis: THREE.Vector3; r: number; side: 1 | -1; tin: THREE.Vector3; tout: THREE.Vector3; theta: number; /** the line's material at the wrap's middle, in the body's own frame (for grip) */ mid: THREE.Vector3 | null; /** sliding toward section i+1 (+1) or i (−1), or gripping (0) */ slide: number; /** world centre and axis this step (for drawing) */ C?: THREE.Vector3; n?: THREE.Vector3 }

export interface LineReading { id: string; name: string; tension: number; /** each section's tension, N, from end a to end b */ sections: number[]; broken: boolean; brokeAt: number; /** path for drawing: world mm, straight pieces and arcs as points */ path: Vec3[]; slack: boolean; length: number; stretch: number; /** line wound onto a drum since the start, mm */ wound: number; /** a line with a loose end, run as a chain (sim/chain.ts) */ loose?: boolean; /** a parted chain: path indices where a new piece starts */ gaps?: number[] }

export class LineRun {
  readonly spec: LineSpec;
  readonly sec: Section[];
  readonly wraps: Wrap[];
  broken = false;
  brokeAt = 0;
  private ends: { body: string; p: THREE.Vector3 }[];
  /** end b wound on a turning round part (a winch drum): where the line meets it, and that point on the drum (own frame) */
  readonly drum: { body: string; c: THREE.Vector3; axis: THREE.Vector3; r: number; side: 1 | -1; tin: THREE.Vector3; mark: THREE.Vector3 | null } | null;
  /** line wound onto the drum since the start, m (negative: paid out) */
  wound = 0;
  private pts: { a: THREE.Vector3; b: THREE.Vector3; ba: string; bb: string }[] = [];
  constructor(readonly l: SimLine) {
    this.spec = LINES[l.spec];
    this.ends = l.ends.map((e) => ({ body: e.body, p: new THREE.Vector3(...e.p) }));
    this.wraps = l.wraps.map((w) => ({ body: w.body, c: new THREE.Vector3(...w.c), axis: new THREE.Vector3(...w.axis).normalize(), r: w.r, side: w.side, tin: new THREE.Vector3(), tout: new THREE.Vector3(), theta: 0, mid: null, slide: 0 }));
    this.sec = Array.from({ length: this.wraps.length + 1 }, () => ({ s: 0, lam: 0, tension: 0, len: 0 }));
    const d = l.drum;
    this.drum = d ? { body: d.body, c: new THREE.Vector3(...d.c), axis: new THREE.Vector3(...d.axis).normalize(), r: d.r, side: d.side, tin: new THREE.Vector3(), mark: null } : null;
    if (d) this.ends[1] = { body: d.body, p: new THREE.Vector3(...d.c) };
  }
  bodies(): string[] { return [...new Set([...this.ends.map((e) => e.body), ...this.wraps.map((w) => w.body)])]; }

  /** World positions of the path: tangent points round every wrap (iterated: each depends on its neighbours). */
  geometry(B: (id: string) => LineBody) {
    const A = this.endWorld(0, B), Z = this.endWorld(1, B);
    const W = this.wraps.map((w) => { const b = B(w.body); return { C: w.c.clone().applyQuaternion(b.q).add(b.x), n: w.axis.clone().applyQuaternion(b.q) }; });
    this.wraps.forEach((w, i) => { w.tin.copy(W[i].C); w.tout.copy(W[i].C); });
    // wound on a drum: the line ends where it first touches the drum
    const D = this.drum && (() => { const b = B(this.drum!.body); return { C: this.drum!.c.clone().applyQuaternion(b.q).add(b.x), n: this.drum!.axis.clone().applyQuaternion(b.q) }; })();
    for (let it = 0; it < 4; it++) {
      if (D && this.drum) { Z.copy(tangent(this.wraps.length ? this.wraps[this.wraps.length - 1].tout : A, D.C, D.n, this.drum.r, this.drum.side, true)); this.drum.tin.copy(Z); }
      this.wraps.forEach((w, i) => {
        const prev = i ? this.wraps[i - 1].tout : A, next = i < this.wraps.length - 1 ? this.wraps[i + 1].tin : Z;
        w.tin.copy(tangent(prev, W[i].C, W[i].n, w.r, w.side, true));
        w.tout.copy(tangent(next, W[i].C, W[i].n, w.r, w.side, false));
      });
    }
    if (D && this.drum) { Z.copy(tangent(this.wraps.length ? this.wraps[this.wraps.length - 1].tout : A, D.C, D.n, this.drum.r, this.drum.side, true)); this.drum.tin.copy(Z); }
    this.wraps.forEach((w, i) => { w.theta = arc(w.tin, w.tout, W[i].C, W[i].n, w.side); w.C = W[i].C; w.n = W[i].n; });
    // sections: span plus half of each wrap's arc at its ends
    this.pts = [];
    for (let k = 0; k <= this.wraps.length; k++) {
      const a = k ? this.wraps[k - 1].tout : A, b = k < this.wraps.length ? this.wraps[k].tin : Z;
      this.pts.push({ a: a.clone(), b: b.clone(), ba: k ? this.wraps[k - 1].body : this.ends[0].body, bb: k < this.wraps.length ? this.wraps[k].body : this.ends[1].body });
      const half = (w?: Wrap) => (w ? (w.r * w.theta) / 2 : 0);
      this.sec[k].len = a.distanceTo(b) + half(this.wraps[k - 1]) + half(this.wraps[k]);
    }
    return W;
  }
  private endWorld(i: number, B: (id: string) => LineBody) { const e = this.ends[i], b = B(e.body); return e.p.clone().applyQuaternion(b.q).add(b.x); }

  /** First step: share the rest length out over the sections in proportion to their path lengths. */
  start(B: (id: string) => LineBody) {
    this.geometry(B);
    const L = this.sec.reduce((a, s) => a + s.len, 0);
    for (const s of this.sec) s.s = (this.l.length * s.len) / Math.max(L, 1e-9);
    this.markMids(B);
  }
  /** Where each wrap's middle is on its part now, so the next step can tell how much line the part's turning carried across. */
  private markMids(B: (id: string) => LineBody) {
    if (this.drum) { const b = B(this.drum.body); this.drum.mark = this.drum.tin.clone().sub(b.x).applyQuaternion(b.q.clone().invert()); }
    this.wraps.forEach((w) => {
      const b = B(w.body), C = w.c.clone().applyQuaternion(b.q).add(b.x), n = w.axis.clone().applyQuaternion(b.q);
      const u = w.tin.clone().sub(C); u.sub(n.clone().multiplyScalar(n.dot(u))).normalize();
      const m = u.applyAxisAngle(n, (w.side * w.theta) / 2).multiplyScalar(w.r).add(C);
      w.mid = m.sub(b.x).applyQuaternion(b.q.clone().invert());
    });
  }

  /** Grip and slip at each wrap: line carried round by the part's turning moves from one section to the next; where one
   *  side then pulls harder than e^(μ_static·θ) times the other, it slides until the ratio is e^(μ_kinetic·θ). */
  shareOut(B: (id: string) => LineBody) {
    const EA = this.spec.EA;
    // a drum turning the way the line goes round it winds line on (the last stretch gets shorter); the other way pays it out
    const dr = this.drum;
    if (dr?.mark) {
      const b = B(dr.body), C = dr.c.clone().applyQuaternion(b.q).add(b.x), n = dr.axis.clone().applyQuaternion(b.q);
      const was = dr.mark.clone().applyQuaternion(b.q).add(b.x).sub(C), now = dr.tin.clone().sub(C);
      was.addScaledVector(n, -n.dot(was)).normalize(); now.addScaledVector(n, -n.dot(now)).normalize();
      const d = Math.atan2(now.clone().cross(was).dot(n), now.dot(was)) * dr.side, last = this.sec[this.sec.length - 1];
      const take = Math.min(d * dr.r, last.s - 1e-3);
      last.s -= take; this.wound += take;
    }
    this.wraps.forEach((w, i) => {
      const b = B(w.body), C = w.c.clone().applyQuaternion(b.q).add(b.x), n = w.axis.clone().applyQuaternion(b.q);
      if (w.mid) {
        // where last step's middle has gone with the part, against where the middle is now: angle in the wrap's sense
        const was = w.mid.clone().applyQuaternion(b.q).add(b.x).sub(C), u = w.tin.clone().sub(C);
        was.sub(n.clone().multiplyScalar(n.dot(was))); u.sub(n.clone().multiplyScalar(n.dot(u)));
        const now = u.normalize().applyAxisAngle(n, (w.side * w.theta) / 2);
        was.normalize();
        const d = Math.atan2(now.clone().cross(was).dot(n), now.dot(was)) * w.side;
        this.sec[i].s -= d * w.r; this.sec[i + 1].s += d * w.r;
      }
      const a = this.sec[i], c = this.sec[i + 1];
      const ea = a.len - a.s, ec = c.len - c.s, ka = EA / a.s, kc = EA / c.s;
      const Ta = Math.max(0, ka * ea), Tc = Math.max(0, kc * ec);
      const grip = Math.exp(this.spec.mu.static * w.theta), slide = Math.exp(this.spec.mu.kinetic * w.theta);
      // hi pulls harder than grip allows: move line from lo to hi until hi = slide × lo
      const move = (hi: Section, eh: number, kh: number, lo: Section, el: number, kl: number) => {
        let d = (kh * eh - slide * kl * el) / (kh + slide * kl);
        if (el + d < 0) d = eh;
        d = Math.max(0, Math.min(d, lo.s - 1e-4));
        hi.s += d; lo.s -= d;
      };
      // while it slides, line keeps moving until the ratio is the sliding one
      const limA = w.slide < 0 ? slide : grip, limC = w.slide > 0 ? slide : grip;
      if (Ta > limA * Tc + 1e-9) move(a, ea, ka, c, ec, kc);
      else if (Tc > limC * Ta + 1e-9) move(c, ec, kc, a, ea, ka);
    });
  }

  /** Sections joined by sliding wraps pull as one, their tensions keeping the ratio e^(μ_kinetic·θ) at each such wrap; solved
   *  here (implicit spring-damper that only pulls; changes the speeds in B). Single sections are left to the engine. */
  private rows(J: JTerm[][], B: (id: string) => LineBody, h: number) {
    const EA = this.spec.EA;
    const groups: { k: number[]; f: number[] }[] = [];
    this.sec.forEach((_, k) => {
      const w = this.wraps[k - 1];
      if (k && w.slide) { const g = groups[groups.length - 1], r = Math.exp(this.spec.mu.kinetic * w.theta); g.k.push(k); g.f.push(g.f[g.f.length - 1] * (w.slide > 0 ? r : 1 / r)); }
      else groups.push({ k: [k], f: [1] });
    });
    const list = groups.map((g) => {
      const terms = new Map<string, JTerm>();
      g.k.forEach((k, i) => { for (const t of J[k]) { let m = terms.get(t.body); if (!m) terms.set(t.body, (m = { body: t.body, lin: new THREE.Vector3(), ang: new THREE.Vector3() })); m.lin.addScaledVector(t.lin, g.f[i]); m.ang.addScaledVector(t.ang, g.f[i]); } });
      const taut = g.k.some((k) => this.sec[k].len > this.sec[k].s);
      const C = g.k.reduce((a, k, i) => a + g.f[i] * Math.max(0, this.sec[k].len - this.sec[k].s), 0);
      const kk = 1 / g.k.reduce((a, k, i) => a + (g.f[i] * g.f[i] * this.sec[k].s) / EA, 0);
      return { ...g, j: [...terms.values()], C, taut, kk, lam: 0 };
    });
    for (let pass = 0; pass < PASSES; pass++)
      for (const r of list) {
        if (r.k.length === 1 || (!r.taut && r.lam === 0)) continue;
        const W = effMass(r.j, B), Cd = rate(r.j, B);
        if (W <= 0) continue;
        const c = 2 * DAMPING_RATIO * Math.sqrt(r.kk / W);
        const gamma = 1 / (h * (c + h * r.kk)), beta = (h * r.kk) / (c + h * r.kk);
        let d = ((beta * r.C) / h + Cd - gamma * r.lam) / (W + gamma);
        if (r.lam + d < 0) d = -r.lam;
        r.lam += d;
        kick(r.j, B, d);
      }
    return { list };
  }

  /** This step's pulls. Sections between wraps where the line grips are handed back as spans for the physics engine (a
   *  one-sided spring between the two touching points, solved together with bearings and contacts, so a light pulley wheel
   *  or control horn held by a bearing is pulled exactly). Sections joined by a wrap the line slides over pull as one, with
   *  the tension ratio e^(μ_kinetic·θ) there; those are solved here and their impulses added to `out`. Grip or slide is
   *  decided from last step's pulls: a slide starts where one side pulled more than e^(μ_static·θ) times the other, and
   *  stops once the line runs over the part slower than SLIP_SPEED (as for contacts). */
  solve(B: (id: string) => LineBody, h: number, out: Map<string, { P: THREE.Vector3; L: THREE.Vector3 }>): Span[] {
    if (this.broken) return [];
    const J = this.sec.map((_, k) => jacobian(this.pts[k], B));
    this.wraps.forEach((w, i) => {
      const ta = this.sec[i].tension, tc = this.sec[i + 1].tension, grip = Math.exp(this.spec.mu.static * w.theta);
      if (!w.slide) w.slide = tc > grip * ta + 1e-6 ? 1 : ta > grip * tc + 1e-6 ? -1 : 0;
      else if (rate(J[w.slide > 0 ? i + 1 : i], B) <= SLIP_SPEED) w.slide = 0;
    });
    const rows = this.rows(J, B, h);
    const spans: Span[] = [];
    for (const r of rows.list) {
      if (r.k.length === 1) {
        const k = r.k[0], p = this.pts[k], half = (w?: Wrap) => (w ? (w.r * w.theta) / 2 : 0);
        const kk = this.spec.EA / this.sec[k].s, W = effMass(J[k], B);
        spans.push({ k, ba: p.ba, a: p.a, bb: p.bb, b: p.b, rest: Math.max(1e-5, this.sec[k].s - half(this.wraps[k - 1]) - half(this.wraps[k])), stiffness: kk, damping: W > 0 ? 2 * DAMPING_RATIO * Math.sqrt(kk / W) : 0 });
        continue;
      }
      r.k.forEach((k, i) => { this.sec[k].tension = (r.lam * r.f[i]) / h; });
      for (const t of r.j) {
        let o = out.get(t.body); if (!o) out.set(t.body, (o = { P: new THREE.Vector3(), L: new THREE.Vector3() }));
        o.P.addScaledVector(t.lin, -r.lam); o.L.addScaledVector(t.ang, -r.lam);
      }
    }
    return spans;
  }
  /** After the engine's step: the pulls it found in the gripping sections (N). Snaps the line above its breaking load. */
  settle(tension: Map<number, number>) {
    for (const [k, T] of tension) this.sec[k].tension = T;
    const T = Math.max(...this.sec.map((s) => s.tension));
    if (T > this.spec.breaking) { this.broken = true; this.brokeAt = T; }
  }

  after(B: (id: string) => LineBody) { this.markMids(B); }

  reading(): LineReading {
    const path: Vec3[] = [];
    const mm = (v: THREE.Vector3) => [v.x * 1000, v.y * 1000, v.z * 1000] as Vec3;
    const slack = this.sec.every((s) => s.len < s.s);
    this.pts.forEach((p, k) => {
      const sec = this.sec[k];
      if (sec.len < sec.s - 1e-4) path.push(...hang(p.a, p.b, p.a.distanceTo(p.b) + (sec.s - sec.len)).map(mm));
      else path.push(mm(p.a), mm(p.b));
      const w = this.wraps[k];
      if (w?.C && w.n) { const n = Math.max(2, Math.ceil(w.theta / 0.2)), u = w.tin.clone().sub(w.C); for (let i = 1; i < n; i++) path.push(mm(u.clone().applyAxisAngle(w.n, (w.side * w.theta * i) / n).add(w.C))); }
    });
    const rest = this.sec.reduce((a, s) => a + s.s, 0), len = this.sec.reduce((a, s) => a + s.len, 0);
    return { id: this.l.id, name: this.l.name, tension: this.broken ? 0 : Math.max(...this.sec.map((s) => s.tension)), sections: this.sec.map((s) => (this.broken ? 0 : s.tension)), broken: this.broken, brokeAt: this.brokeAt, path, slack, length: rest * 1000, stretch: Math.max(0, len - rest) * 1000, wound: this.wound * 1000 };
  }
}

/** A gripping section for the engine: a spring that only pulls, between a point on body ba and one on body bb (world, m). */
export interface Span { k: number; ba: string; a: THREE.Vector3; bb: string; b: THREE.Vector3; rest: number; stiffness: number; damping: number }

interface JTerm { body: string; lin: THREE.Vector3; ang: THREE.Vector3 }
/** How the section's length changes with each body's speed and turning: dL/dt = Σ lin·v + ang·ω. */
function jacobian(p: { a: THREE.Vector3; b: THREE.Vector3; ba: string; bb: string }, B: (id: string) => LineBody): JTerm[] {
  const u = p.b.clone().sub(p.a); const d = u.length(); if (d < 1e-9) return []; u.divideScalar(d);
  const terms = new Map<string, JTerm>();
  const add = (body: string, at: THREE.Vector3, dir: THREE.Vector3) => {
    let t = terms.get(body); if (!t) terms.set(body, (t = { body, lin: new THREE.Vector3(), ang: new THREE.Vector3() }));
    t.lin.add(dir); t.ang.add(at.clone().sub(B(body).x).cross(dir));
  };
  add(p.bb, p.b, u); add(p.ba, p.a, u.clone().negate());
  return [...terms.values()];
}
const effMass = (j: JTerm[], B: (id: string) => LineBody) => j.reduce((a, t) => { const b = B(t.body); return a + t.lin.lengthSq() * b.invM + t.ang.dot(t.ang.clone().applyMatrix3(b.invI)); }, 0);
const rate = (j: JTerm[], B: (id: string) => LineBody) => j.reduce((a, t) => { const b = B(t.body); return a + t.lin.dot(b.v) + t.ang.dot(b.w); }, 0);
/** Apply a pull impulse d (N·s) along the section: it shortens the section's rate by d × effMass. */
const kick = (j: JTerm[], B: (id: string) => LineBody, d: number) => { for (const t of j) { const b = B(t.body); b.v.addScaledVector(t.lin, -d * b.invM); b.w.add(t.ang.clone().applyMatrix3(b.invI).multiplyScalar(-d)); } };

/** Point where a line from P touches the circle (C, n, r) and goes round it in the `side` sense (arriving: P → circle;
 *  leaving: circle → P). */
export function tangent(P: THREE.Vector3, C: THREE.Vector3, n: THREE.Vector3, r: number, side: 1 | -1, arriving: boolean): THREE.Vector3 {
  const d = P.clone().sub(C); const ax = n.dot(d); d.addScaledVector(n, -ax);
  const dist = d.length();
  if (dist <= r * 1.0001) return C.clone().add(d.setLength(r));
  const u = d.divideScalar(dist), v = n.clone().cross(u), a = Math.acos(r / dist);
  let best = C.clone(), score = -Infinity;
  for (const phi of [a, -a]) {
    const T = C.clone().addScaledVector(u, r * Math.cos(phi)).addScaledVector(v, r * Math.sin(phi));
    const dir = u.clone().multiplyScalar(-Math.sin(phi)).addScaledVector(v, Math.cos(phi)).multiplyScalar(side); // the way round
    const s = (arriving ? T.clone().sub(P) : P.clone().sub(T)).dot(dir);
    if (s > score) { score = s; best = T; }
  }
  return best;
}
/** Angle the line lies on the circle from `a` to `b`, going round in the `side` sense, 0 … 2π. */
export function arc(a: THREE.Vector3, b: THREE.Vector3, C: THREE.Vector3, n: THREE.Vector3, side: 1 | -1): number {
  const x = a.clone().sub(C), y = b.clone().sub(C);
  let t = Math.atan2(x.clone().cross(y).dot(n), x.dot(y)) * side;
  if (t < 0) t += 2 * Math.PI;
  return t;
}
/** A slack line of length L hanging between a and b under gravity (−Y): the catenary, as points (m). */
export function hang(a: THREE.Vector3, b: THREE.Vector3, L: number, n = 16): THREE.Vector3[] {
  const dx = Math.hypot(b.x - a.x, b.z - a.z), dy = b.y - a.y;
  if (dx < 1e-6 || L * L <= dx * dx + dy * dy) return [a.clone(), b.clone()];
  // solve sinh(t)/t = √(L² − dy²)/dx for t = dx / (2c)
  const g = Math.sqrt(L * L - dy * dy) / dx;
  let t = Math.sqrt(6 * (g - 1)); for (let i = 0; i < 40; i++) t -= (Math.sinh(t) / t - g) / ((Math.cosh(t) * t - Math.sinh(t)) / (t * t));
  const c = dx / (2 * t), x0 = dx / 2 - c * Math.atanh(dy / L), y0 = a.y - c * Math.cosh((0 - x0) / c);
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) { const s = i / n, x = s * dx; out.push(new THREE.Vector3(a.x + (b.x - a.x) * s, y0 + c * Math.cosh((x - x0) / c), a.z + (b.z - a.z) * s)); }
  return out;
}
