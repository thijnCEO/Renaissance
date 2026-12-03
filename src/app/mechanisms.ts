// The simple mechanisms, one example each (owner #134: "build me a showcase of all the simple mechanisms … i need to learn").
// Spec: docs/specs/mechanisms-showcase.md. Every one is built only from parts, pins (608 ball bearings), springs, lines and
// drives (a gearmotor or servos): nothing is labelled "lever" or "gear". It moves in Play because of shapes and contact.
//
// Layout shared by all: they stand upright in the XY plane (X right, Y up), every pin's axis along Z (towards you). A fixed
// ply backboard sits behind (z −6 … −1); moving pieces stack in front of it in 4 mm layers with 0.5 mm air between, so
// neighbouring pieces never rub. A gearmotor sits through a hole in the backboard, its shaft pointing at you; its shaft
// ends at z 12.7, so what it turns sits in layer 2 (z 9.5 … 13.5) and whatever passes over the shaft in layer 3.

import { componentById, insertComponent } from '../components/catalog';
import { m3, type Vec3 } from '../core/math';
import { emptyProject, ROOT, worldToLocal, worldTransform, type Part, type Project } from '../core/model';
import { findContact } from '../viewport/contacts';
import { pathLength } from '../sim/linePath';
import { pathLen, straight } from '../core/looseLine';

type P2 = [number, number];
const D = Math.PI / 180;

const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'name' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'al-6061-t6', massOverride: null, ...x } as Part;
  (p.children[x.parentId ?? ROOT] ??= []).push(x.id);
};

/** Layer k in front of the backboard: z from … to (mm). Thickness 4, 0.5 mm air between layers. */
export const layer = (k: number, t = 4): [number, number] => [0.5 + k * 4.5, 0.5 + k * 4.5 + t];

/** Helpers bound to one project. */
function kit(p: Project) {
  let n = 0;
  const dirToLocal = (a: string, d: Vec3) => m3.mulVec(m3.transpose(worldTransform(p.nodes, a).R), d);
  return {
    /** the fixed ply backboard behind everything, from (x0, y0) to (x1, y1) */
    board(x0: number, x1: number, y0: number, y1: number) {
      part(p, { id: 'board', name: 'Backboard (fixed)', materialId: 'birch-ply', anchored: true, shape: { kind: 'box', width: x1 - x0, height: y1 - y0, depth: 5, fillet: 0 }, position: [(x0 + x1) / 2, (y0 + y1) / 2, -3.5] });
    },
    /** a flat bar from pin A to pin B, `over` mm past each pin, in layer z */
    bar(id: string, name: string, A: P2, B: P2, z: [number, number], o: { w?: number; over?: number; mat?: string } = {}) {
      const { w = 10, over = 6, mat = 'al-6061-t6' } = o;
      const len = Math.hypot(B[0] - A[0], B[1] - A[1]), ang = Math.atan2(B[1] - A[1], B[0] - A[0]);
      part(p, { id, name, materialId: mat, shape: { kind: 'box', width: len + 2 * over, height: w, depth: z[1] - z[0], fillet: 0 }, position: [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (z[0] + z[1]) / 2], rotation: [0, 0, ang / D] });
    },
    box(id: string, name: string, x0: number, x1: number, y0: number, y1: number, z: [number, number], o: Partial<Part> = {}) {
      part(p, { id, name, shape: { kind: 'box', width: x1 - x0, height: y1 - y0, depth: z[1] - z[0], fillet: 0 }, position: [(x0 + x1) / 2, (y0 + y1) / 2, (z[0] + z[1]) / 2], ...o });
    },
    /** a round disc (axis along Z) */
    disc(id: string, name: string, c: P2, r: number, z: [number, number], o: Partial<Part> = {}) {
      part(p, { id, name, shape: { kind: 'cylinder', radius: r, length: z[1] - z[0] }, position: [c[0], c[1], (z[0] + z[1]) / 2], rotation: [90, 0, 0], ...o });
    },
    /** a flat piece cut to an outline (x, y around `c`), z thick */
    plate(id: string, name: string, c: P2, outline: P2[], z: [number, number], o: Partial<Part> = {}) {
      part(p, { id, name, shape: { kind: 'profile', length: z[1] - z[0], outline: { from: 'points', points: outline } }, position: [c[0], c[1], (z[0] + z[1]) / 2], ...o });
    },
    /** a pin (608 ball bearing) between a and b at world (x, y, z), axis along Z */
    pin(id: string, a: string, b: string, at: P2, z = 0) {
      (p.devices ??= []).push({ id, kind: 'bearing', spec: '608-2rs', a, b, point: worldToLocal(p.nodes, a, [at[0], at[1], z]), axis: dirToLocal(a, [0, 0, 1]), set: 0, on: true });
    },
    fuse(a: string, b: string, w: Vec3, kind: 'fused' | 'bolted' | 'press' | 'bonded' = 'fused') {
      (p.joints ??= []).push({ id: `j${n++}`, a, b, kind, point: worldToLocal(p.nodes, a, w) });
    },
    /** join two parts where they touch (as the app does when you connect them) */
    fix(a: string, b: string, kind: 'fused' | 'bolted' | 'press' = 'fused') {
      const t = findContact(p, a, b);
      if (!t) throw new Error(`${a} and ${b} don't touch`);
      (p.joints ??= []).push({ id: `j${n++}`, a, b, kind, point: worldToLocal(p.nodes, a, [t.point.x, t.point.y, t.point.z]) });
    },
    /** a Pololu 47:1 gearmotor through a hole in the backboard at (x, y), shaft towards you (z 0.2 … 12.7), bolted in.
     *  Returns its shaft part and its device (set = share of 12 V). */
    motor(at: P2, set: number) {
      const g = insertComponent(p, componentById('pololu-25d-47')!, null, [at[0], at[1], 0]);
      p.nodes[g].rotation = [0, -90, 0];   // its shaft (+X) now points along +Z
      const kid = (re: RegExp) => p.children[g].find((id) => re.test(p.nodes[id].name))!;
      const body = kid(/^Motor/), shaft = kid(/^Shaft/);
      part(p, { id: `hole-${g}`, name: 'Motor hole Ø 25 in the backboard', shape: { kind: 'cylinder', radius: 12.5, length: 7 }, position: [at[0], at[1], -3.5], rotation: [90, 0, 0], cutFrom: ['board'] });
      (p.joints ??= []).push({ id: `j${n++}`, a: 'board', b: body, kind: 'bolted', point: worldToLocal(p.nodes, 'board', [at[0] + 12.5, at[1], -3.5]) });
      const dev = p.devices!.find((d) => d.b === shaft)!;
      dev.set = set;
      return { group: g, body, shaft, dev };
    },
  };
}

const finish = (p: Project, name: string) => { p.name = name; p.environment.airspeed = 0; return p; };

// ─── 1. Lever ─────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A seesaw: an aluminium beam on one pin, 1 kg 100 mm left of it, `right` kg 200 mm right. 0.5 kg balances. */
export function leverExample(o: { right?: number } = {}): Project {
  const { right = 0.5 } = o;
  const p = emptyProject(), k = kit(p), Y = 200;
  k.board(-260, 260, 0, 300);
  k.bar('beam', 'Beam 440 mm (aluminium)', [-215, Y], [215, Y], layer(0), { over: 5, w: 16 });
  k.pin('fulcrum', 'board', 'beam', [0, Y]);
  // the weights: steel discs fixed on the beam's front, their centres on the beam's centre line
  k.disc('w1', 'Weight 1 kg', [-100, Y], 25, [4.5, 4.5 + 40], { materialId: 'ss-304', massOverride: 1 });
  k.disc('w2', `Weight ${right} kg`, [200, Y], 20, [4.5, 4.5 + 40], { materialId: 'ss-304', massOverride: right });
  k.fuse('beam', 'w1', [-100, Y, 4.5]); k.fuse('beam', 'w2', [200, Y, 4.5]);
  // two fixed rests under the beam's ends, so a tipped beam stops about 15° down
  for (const s of [-1, 1]) k.box(`rest${s < 0 ? 'L' : 'R'}`, `Rest ${s < 0 ? 'left' : 'right'} (fixed)`, s < 0 ? -225 : 185, s < 0 ? -185 : 225, 0, 135, layer(0), { materialId: 'birch-ply', anchored: true });
  return finish(p, right === 0.5 ? 'Mechanisms: lever (seesaw on a pin)' : `Mechanisms: lever, ${right} kg on the long side`);
}

// ─── 2. Two-bar arm ───────────────────────────────────────────────────────────────────────────────────────────────────

export const ARM = { L1: 120, L2: 100, Y: 220 };
/** A robot arm: a shoulder servo on a fixed block, an upper arm on its horn, an elbow servo on the upper arm's end, a
 *  forearm on that horn. Asked for `shoulder` and `elbow` degrees (+ = anticlockwise seen from the front). */
export function twoBarArmExample(o: { shoulder?: number; elbow?: number } = {}): Project {
  const { shoulder = 30, elbow = 45 } = o;
  const { L1, L2, Y } = ARM;
  const p = emptyProject(), k = kit(p);
  const servo = (at: Vec3) => {
    const g = insertComponent(p, componentById('mg996r')!, null, at);
    p.nodes[g].rotation = [90, 0, 0];     // its shaft (+Y) now points along +Z, towards you
    const kid = (re: RegExp) => p.children[g].find((id) => re.test(p.nodes[id].name))!;
    return { g, case: kid(/^Case/), horn: kid(/^Horn/), dev: p.devices!.find((d) => d.b === kid(/^Output/))! };
  };
  // the shoulder servo, its back on a fixed block. Its case runs z −26.6 … 10.3; the horn's top face is at z 15.3,
  // its shaft's end at 15.5
  const s1 = servo([0, Y, 0]);
  k.box('block', 'Fixed stand (ply)', -40, 60, 0, Y + 20, [-46.6, -26.6], { materialId: 'birch-ply', anchored: true });
  k.fix('block', s1.case, 'bolted');
  const z1: [number, number] = [15.3, 19.3];   // bolted to the horn's face; the shaft's end pokes into a hole
  k.bar('upper', `Upper arm ${L1} mm (aluminium)`, [0, Y], [L1, Y], z1, { w: 14, over: 10 });
  k.fix(s1.horn, 'upper', 'bolted');
  k.disc('upperHole', 'Hole Ø 6.4 for the shoulder shaft', [0, Y], 3.2, [z1[0] - 1, z1[1] + 1], { cutFrom: ['upper'] });
  // the elbow servo, its back on the upper arm's front face
  const s2 = servo([L1, Y, z1[1] + 26.6]);
  k.fix('upper', s2.case, 'bolted');
  const z2: [number, number] = [z1[1] + 26.6 + 15.3, z1[1] + 26.6 + 19.3];
  k.bar('fore', `Forearm ${L2} mm (aluminium)`, [L1, Y], [L1 + L2, Y], z2, { w: 12, over: 10 });
  k.fix(s2.horn, 'fore', 'bolted');
  k.disc('foreHole', 'Hole Ø 6.4 for the elbow shaft', [L1, Y], 3.2, [z2[0] - 1, z2[1] + 1], { cutFrom: ['fore'] });
  // the hand: a small ball at the forearm's end
  part(p, { id: 'hand', name: 'Hand (marker ball)', shape: { kind: 'sphere', radius: 6 }, position: [L1 + L2, Y, z2[1] + 6], materialId: 'pla' });
  k.fuse('fore', 'hand', [L1 + L2, Y, z2[1]]);
  s1.dev.set = shoulder; s2.dev.set = elbow;
  return finish(p, 'Mechanisms: two-bar arm (shoulder and elbow servos)');
}

// ─── 3. Four-bar linkage ──────────────────────────────────────────────────────────────────────────────────────────────

/** Crank a, coupler b, rocker c, fixed d (mm). Shortest + longest ≤ the other two (Grashof): the shortest (the crank) goes
 *  all the way round; the rocker only swings. */
export const FOURBAR = { a: 30, b: 100, c: 70, d: 90, A: [0, 150] as P2 };
/** where the coupler meets the rocker for a crank angle (deg): circle round B (radius b) meets circle round D (radius c), upper */
export function fourBarJoint(th: number): { B: P2; C: P2 } {
  const { a, b, c, d, A } = FOURBAR, Dp: P2 = [A[0] + d, A[1]];
  const B: P2 = [A[0] + a * Math.cos(th * D), A[1] + a * Math.sin(th * D)];
  const dx = Dp[0] - B[0], dy = Dp[1] - B[1], L = Math.hypot(dx, dy);
  const x = (b * b - c * c + L * L) / (2 * L), h = Math.sqrt(b * b - x * x);
  return { B, C: [B[0] + (x * dx - h * dy) / L, B[1] + (x * dy + h * dx) / L] };
}
/** the rocker's two end angles (deg, measured at D from the line D→A): where crank and coupler lie in one line */
export function fourBarSwing(): [number, number] {
  const { a, b, c, d } = FOURBAR;
  const at = (L: number) => Math.acos((d * d + c * c - L * L) / (2 * d * c)) / D;
  return [at(b - a), at(b + a)];
}
export function fourBarExample(o: { set?: number } = {}): Project {
  const { a, b, c, d, A } = FOURBAR;
  const p = emptyProject(), k = kit(p), Dp: P2 = [A[0] + d, A[1]];
  k.board(-60, 180, 60, 260);
  const m = k.motor(A, o.set ?? 0.3);
  const { B, C } = fourBarJoint(90);
  k.bar('crank', `Crank ${a} mm (turned by the motor)`, A, B, layer(2));
  k.fuse(m.shaft, 'crank', [A[0], A[1], 11.5], 'press');
  k.bar('coupler', `Coupler ${b} mm`, B, C, layer(3));
  k.bar('rocker', `Rocker ${c} mm`, Dp, C, layer(2));
  k.pin('pinB', 'crank', 'coupler', B, 4.75);
  k.pin('pinC', 'rocker', 'coupler', C, 4.75);
  k.pin('pinD', 'board', 'rocker', Dp);
  void c;
  return finish(p, 'Mechanisms: four-bar linkage (crank and rocker)');
}

// ─── 4. Slider-crank ──────────────────────────────────────────────────────────────────────────────────────────────────

export const SLIDER = { r: 25, L: 100, A: [0, 150] as P2 };
export function sliderCrankExample(o: { set?: number } = {}): Project {
  const { r, L, A } = SLIDER;
  const p = emptyProject(), k = kit(p);
  k.board(-50, 220, 90, 210);
  const m = k.motor(A, o.set ?? 0.3);
  const B: P2 = [A[0], A[1] + r], x0 = A[0] + Math.sqrt(L * L - r * r);   // crank up; the piston's pin
  k.bar('crank', `Crank ${r} mm (turned by the motor)`, A, B, layer(2));
  k.fuse(m.shaft, 'crank', [A[0], A[1], 11.5], 'press');
  k.bar('rod', `Connecting rod ${L} mm`, B, [x0, A[1]], layer(3));
  k.box('piston', 'Piston (acetal)', x0 - 15, x0 + 15, A[1] - 10, A[1] + 10, layer(2), { materialId: 'pom' });
  k.pin('pinB', 'crank', 'rod', B, 4.75);
  k.pin('pinP', 'piston', 'rod', [x0, A[1]], 4.75);
  // the bore: two fixed rails above and below the piston, 0.2 mm clear of it
  k.box('railTop', 'Bore rail, top (fixed)', 55, 210, A[1] + 10.2, A[1] + 20, layer(2), { anchored: true });
  k.box('railBottom', 'Bore rail, bottom (fixed)', 55, 210, A[1] - 20, A[1] - 10.2, layer(2), { anchored: true });
  return finish(p, 'Mechanisms: slider-crank (piston, rod and crank)');
}

// ─── 5. Over-centre lock ──────────────────────────────────────────────────────────────────────────────────────────────

export const OVERCENTRE = { F: [0, 150] as P2, W: [100, 150] as P2, Q: [100, 230] as P2, LC: 25, PAST: 4, RELEASED: -12, load: 0.5 };
/** A flap on a pin carries 0.5 kg at its end; a rod from the flap up to a crank holds it level. Locked, the crank points
 *  up 4° past in-line with the rod, onto a stop, a small keeper spring pressing it there. `release`: the crank turned 12°
 *  the other side of in-line (as a release line would). */
export function overCentreLockExample(o: { release?: boolean } = {}): Project {
  const { F, W, Q, LC, PAST, RELEASED, load } = OVERCENTRE;
  const p = emptyProject(), k = kit(p);
  k.board(-30, 240, 60, 290);
  const d = (o.release ? RELEASED : PAST) * D, u: P2 = [Math.sin(d), Math.cos(d)], r: P2 = [Math.cos(d), -Math.sin(d)];
  const C: P2 = [Q[0] + LC * u[0], Q[1] + LC * u[1]];
  k.bar('flap', 'Flap 200 mm (aluminium)', F, [200, F[1]], layer(0));
  k.pin('pinF', 'board', 'flap', F);
  k.disc('weight', `Load ${load} kg`, [190, F[1]], 18, [4.5, 44.5], { materialId: 'ss-304', massOverride: load });
  k.fuse('flap', 'weight', [190, F[1], 4.5]);
  k.bar('crank', `Crank ${LC} mm`, Q, C, layer(0));
  k.bar('rod', 'Rod', C, W, layer(1));
  k.pin('pinQ', 'board', 'crank', Q);
  k.pin('pinC', 'crank', 'rod', C, 4.75);
  k.pin('pinW', 'flap', 'rod', W, 4.75);
  // the stop and the keeper spring's seat are placed for the locked crank (4° past), whichever way this one is turned
  const ul: P2 = [Math.sin(PAST * D), Math.cos(PAST * D)], rl: P2 = [Math.cos(PAST * D), -Math.sin(PAST * D)];
  const K: P2 = [Q[0] + 15 * ul[0] + 5.05 * rl[0], Q[1] + 15 * ul[1] + 5.05 * rl[1]];   // where its right face meets the stop
  k.box('stop', 'Stop (fixed)', K[0], K[0] + 8, K[1] - 8, K[1], layer(0), { anchored: true, materialId: 'birch-ply' });
  // keeper: a small music-wire spring (Ø 0.4 wire, 4 mm across, 12 mm free) pushing the crank's short end left: that turns
  // the crank onto its stop. Why: without it the light crank bounces off the stop when the load comes on and can jump back.
  const tail: P2 = [Q[0] - 3 * ul[0] + 5 * rl[0], Q[1] - 3 * ul[1] + 5 * rl[1]], seat: P2 = [tail[0] + 10, tail[1]];
  k.box('seat', 'Keeper-spring seat (fixed)', seat[0], seat[0] + 8, seat[1] - 5, seat[1] + 5, layer(0), { anchored: true, materialId: 'birch-ply' });
  const ct: P2 = [Q[0] - 3 * u[0] + 5 * r[0], Q[1] - 3 * u[1] + 5 * r[1]];
  (p.springs ??= []).push({ id: 'keeper', name: 'Keeper spring', wire: 'music-wire', d: 0.4, OD: 4, total: 8, free: 12, ends: 'closed-ground', a: { part: 'seat', point: worldToLocal(p.nodes, 'seat', [seat[0], seat[1], 2.5]) }, b: { part: 'crank', point: worldToLocal(p.nodes, 'crank', [ct[0], ct[1], 2.5]) } });
  return finish(p, o.release ? 'Mechanisms: over-centre lock, released' : 'Mechanisms: over-centre lock');
}

// ─── 6. Over-centre spring (snap, two stable positions) ───────────────────────────────────────────────────────────────

export const SNAP = { O: [0, 150] as P2, RA: 60, S: [0, 300] as P2, STOP: 30 };
/** A switch arm on a pin, a long coil spring from a point 60 mm up the arm to a fixed seat above. The spring is squashed
 *  most when the arm points straight at the seat, so it pushes the arm away from upright, to whichever side it leans,
 *  until it rests on a stop at 30°. `start`: the arm's lean when Play starts (deg, + = to the left); `spring: false`: none. */
export function snapExample(o: { start?: number; spring?: boolean } = {}): Project {
  const { start = SNAP.STOP, spring = true } = o;
  const { O, RA, S, STOP } = SNAP;
  const p = emptyProject(), k = kit(p);
  k.board(-90, 90, 60, 330);
  const th = start * D, u: P2 = [-Math.sin(th), Math.cos(th)];
  k.bar('arm', 'Switch arm 130 mm (aluminium)', [O[0] - 65 * u[0], O[1] - 65 * u[1]], [O[0] + 65 * u[0], O[1] + 65 * u[1]], layer(0), { over: 0 });
  k.pin('pivot', 'board', 'arm', O);
  k.box('seat', 'Spring seat (fixed)', -15, 15, S[1], S[1] + 15, layer(0), { anchored: true, materialId: 'birch-ply' });
  // the stops, under the pivot: each meets the arm's lower half 45 mm below the pivot when it leans STOP° that way
  for (const sd of [1, -1]) {
    const t = sd * STOP * D, n: P2 = [Math.cos(t), Math.sin(t)].map((x) => x * sd) as P2;   // the face that leads as it leans that way
    const P: P2 = [O[0] + 45 * Math.sin(t) + 5.05 * n[0], O[1] - 45 * Math.cos(t) + 5.05 * n[1]];
    const x0 = sd > 0 ? P[0] : P[0] - 10, x1 = sd > 0 ? P[0] + 10 : P[0];
    k.box(`stop${sd > 0 ? 'R' : 'L'}`, `Stop ${sd > 0 ? 'right' : 'left'} (fixed)`, x0, x1, P[1], P[1] + 10, layer(0), { anchored: true, materialId: 'birch-ply' });
  }
  if (spring) {
    // music wire Ø 1 mm, 11 mm across, 22 coils, 110 mm free: ≈ 0.5 N per mm squashed. Upright it is 90 mm long (≈ 10 N);
    // on a stop ≈ 102 mm (≈ 4 N), still pushing.
    const A: P2 = [O[0] + RA * u[0], O[1] + RA * u[1]];
    (p.springs ??= []).push({ id: 'snap', name: 'Snap spring', wire: 'music-wire', d: 1, OD: 11, total: 22, free: 110, ends: 'closed', a: { part: 'seat', point: worldToLocal(p.nodes, 'seat', [S[0], S[1], 2.5]) }, b: { part: 'arm', point: worldToLocal(p.nodes, 'arm', [A[0], A[1], 2.5]) } });
  }
  return finish(p, spring ? 'Mechanisms: over-centre spring (snaps to one of two sides)' : 'Mechanisms: switch arm with no spring');
}

// ─── 7. Cam and follower ──────────────────────────────────────────────────────────────────────────────────────────────

export const CAM = { A: [0, 120] as P2, R: 30, e: 10, O: [-60, 154.05] as P2, half: 4, z: [5, 13.5] as [number, number] };
/** the follower's angle (deg, + = tip up) resting on the cam turned `phi` deg: its underside (4 mm below the pin's line)
 *  touches the disc */
export function camFollowerAngle(phi: number): number {
  const { A, R, e, O, half } = CAM;
  const dx = A[0] + e * Math.cos(phi * D) - O[0], dy = A[1] + e * Math.sin(phi * D) - O[1];
  // −sin α·dx + cos α·dy = −(R + half): the disc's centre is R + half below the arm's centre line. Of the two answers, the
  // one near level.
  const Rr = Math.hypot(dx, dy), b = Math.atan2(dx, dy), c = Math.acos(-(R + half) / Rr);
  const wrap = (x: number) => Math.atan2(Math.sin(x), Math.cos(x));
  const [x1, x2] = [wrap(c - b), wrap(-c - b)];
  return (Math.abs(x1) < Math.abs(x2) ? x1 : x2) / D;
}
/** A round disc fixed off-centre on the motor's shaft (an eccentric cam); a follower arm on a pin rests on it by its weight. */
export function camExample(o: { set?: number } = {}): Project {
  const { A, R, e, O, half, z } = CAM;
  const p = emptyProject(), k = kit(p);
  k.board(-90, 90, 70, 190);
  const m = k.motor(A, o.set ?? 0.3);
  k.disc('cam', `Cam: disc Ø ${2 * R}, ${e} mm off-centre (acetal)`, [A[0] + e, A[1]], R, z, { materialId: 'pom' });
  k.fuse(m.shaft, 'cam', [A[0], A[1], 11.5], 'press');
  k.bar('follower', 'Follower arm', O, [70, O[1]], z, { w: 2 * half, over: 10 });
  k.pin('pinO', 'board', 'follower', O);
  return finish(p, 'Mechanisms: cam and follower');
}

// ─── 8. Ratchet and pawl ──────────────────────────────────────────────────────────────────────────────────────────────

export const RATCHET = { A: [0, 120] as P2, N: 12, tip: 40, root: 32, P: [48, 172] as P2, z: [5, 13.5] as [number, number] };
/** saw teeth: each a straight radial face, then a slope back down to the next */
export function ratchetOutline(): P2[] {
  const { N, tip, root } = RATCHET, pts: P2[] = [];
  for (let i = 0; i < N; i++) {
    const a = (2 * Math.PI * i) / N, b = (2 * Math.PI * (i + 1)) / N;
    pts.push([root * Math.cos(a), root * Math.sin(a)], [tip * Math.cos(a + 0.02), tip * Math.sin(a + 0.02)]);
    for (let s = 1; s < 4; s++) { const t = a + 0.02 + ((b - a - 0.02) * s) / 4, rr = tip + ((root - tip) * s) / 4; pts.push([rr * Math.cos(t), rr * Math.sin(t)]); }
  }
  return pts;
}
const inside = (pt: P2, poly: P2[]) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c; } return c; };
/** A saw-toothed wheel on the motor's shaft, a pawl on a pin resting on its teeth by its weight. Turned one way the teeth's
 *  slopes lift the pawl (click, click); turned the other way a tooth's straight face runs into the pawl's end and stops. */
export function ratchetExample(o: { set?: number; pawl?: boolean } = {}): Project {
  const { A, P, z } = RATCHET;
  const p = emptyProject(), k = kit(p);
  k.board(-60, 80, 60, 200);
  const m = k.motor(A, o.set ?? 0.3);
  const wheel = ratchetOutline();
  k.plate('wheel', 'Ratchet wheel, 12 teeth (acetal)', A, wheel, z, { materialId: 'pom' });
  k.fuse(m.shaft, 'wheel', [A[0], A[1], 11.5], 'press');
  // the pawl: 6 mm wide, from its pin to a square end; lowered until it rests on a tooth (searched, then 0.3 mm up)
  const len = 50, w = 6, world = wheel.map(([x, y]) => [x + A[0], y + A[1]] as P2);
  const corners = (b: number) => { const u: P2 = [Math.cos(b), Math.sin(b)], n: P2 = [-u[1], u[0]], out: P2[] = []; for (let s = 0; s <= 20; s++) for (const h of [-w / 2, w / 2]) out.push([P[0] + u[0] * (len * s) / 20 + n[0] * h, P[1] + u[1] * (len * s) / 20 + n[1] * h]); return out; };
  let b = 180 * D;
  while (!corners(b).some((c) => inside(c, world))) b += 0.05 * D;   // turn it down (anticlockwise, the tip at the left) till it touches
  b -= 0.4 * D;
  const T: P2 = [P[0] + len * Math.cos(b), P[1] + len * Math.sin(b)];
  if (o.pawl !== false) { k.bar('pawl', 'Pawl (steel)', P, T, z, { w, over: 0, mat: 'ss-304' }); k.pin('pinP', 'board', 'pawl', P); }
  return finish(p, 'Mechanisms: ratchet and pawl');
}

// ─── 9. Pulleys ───────────────────────────────────────────────────────────────────────────────────────────────────────

export const PULLEY = { R: 30, load: 2, z: [0.5, 10.5] as [number, number] };
/** A line tied to the beam runs down, under a pulley that carries the load, up over a fixed pulley and down to a weight you
 *  pull with. Load total `load` kg (wheel, strap and weight), effort `effort` kg. */
export function pulleyExample(o: { effort?: number } = {}): Project {
  const { R, load, z } = PULLEY, effort = o.effort ?? load / 2;
  const p = emptyProject(), k = kit(p);
  k.board(-80, 160, 800, 920);
  const zm = (z[0] + z[1]) / 2;
  k.disc('fixedWheel', 'Fixed pulley Ø 60 (aluminium)', [60, 860], R, z);
  k.pin('pinFixed', 'board', 'fixedWheel', [60, 860]);
  k.disc('movingWheel', 'Moving pulley Ø 60 (aluminium)', [0, 600], R, z, { massOverride: 0.1 });
  // a steel strap each side of the wheel, the load hanging under both: its weight sits in the rope's plane (hung in front of
  // the wheel, it tipped forward and swung)
  k.box('strap', 'Pulley strap, front (steel)', -8, 8, 520, 630, [z[1] + 0.5, z[1] + 4.5], { materialId: 'ss-304', massOverride: 0.05 });
  k.box('strapBack', 'Pulley strap, back (steel)', -8, 8, 520, 630, [z[0] - 4.5, z[0] - 0.5], { materialId: 'ss-304', massOverride: 0.05 });
  k.pin('pinMoving', 'strap', 'movingWheel', [0, 600]);
  k.box('load', `Load ${(load - 0.2).toFixed(1)} kg`, -25, 25, 460, 520, [zm - 15, zm + 15], { materialId: 'ss-304', massOverride: load - 0.2 });
  k.fix('strap', 'load'); k.fix('strapBack', 'load');
  part(p, { id: 'effort', name: `Effort weight ${effort} kg`, shape: { kind: 'cylinder', radius: 15, length: 60 }, position: [90, 550, zm], materialId: 'ss-304', massOverride: effort });
  const wrap = (part: string, side: 1 | -1) => ({ part, point: [0, 0, 0] as Vec3, axis: [0, 1, 0] as Vec3, radius: R + 1, side });
  (p.lines ??= []).push({ id: 'rope', name: 'Rope (Dyneema)', spec: 'dyneema-2', a: { part: 'board', point: worldToLocal(p.nodes, 'board', [-31, 800, zm]) }, b: { part: 'effort', point: [0, 30, 0] }, over: [wrap('movingWheel', 1), wrap('fixedWheel', -1)], length: 0 });
  p.lines[0].length = pathLength(p, p.lines[0]);
  // a floor well below (Play's own floor sits under the lowest part: without this one the effort weight met it at once)
  k.box('floor', 'Floor', -150, 250, -20, 0, [-60, 60], { materialId: 'birch-ply', anchored: true });
  return finish(p, effort === load / 2 ? 'Mechanisms: pulleys (a 2 kg load held by 1 kg)' : `Mechanisms: pulleys, ${effort} kg pulling 2 kg`);
}

// ─── 10. Gears ────────────────────────────────────────────────────────────────────────────────────────────────────────

export const GEARS = { m: 3, z1: 16, z2: 32, backlash: 0.15, A: [0, 150] as P2, zl: [5, 13.5] as [number, number] };
/** A spur gear's outline (mm, centred): `teeth` involute teeth of module m (pitch Ø = m × teeth), 20° pressure angle, each
 *  tooth `backlash` mm thinner on the pitch circle; tooth 0 centred on angle `phase` (rad). */
export function gearOutline(teeth: number, m: number, backlash: number, phase = 0): P2[] {
  const al = 20 * D, r = (m * teeth) / 2, rb = r * Math.cos(al), ra = r + m, rf = r - 1.25 * m;
  const inv = (a: number) => Math.tan(a) - a;
  const half = Math.PI / (2 * teeth) - backlash / (2 * r) + inv(al);   // half the tooth's angle at the base circle
  const pts: P2[] = [], at = (rr: number, t: number): P2 => [rr * Math.cos(t), rr * Math.sin(t)];
  const r0 = Math.max(rb, rf);
  for (let i = 0; i < teeth; i++) {
    const c = phase + (2 * Math.PI * i) / teeth;
    // root, up the right flank (clockwise side), across the tip, down the left flank
    if (rf < rb) pts.push(at(rf, c - half));
    for (let s = 0; s <= 6; s++) { const rr = r0 + ((ra - r0) * s) / 6; pts.push(at(rr, c - half + inv(Math.acos(rb / rr)))); }
    for (let s = 6; s >= 0; s--) { const rr = r0 + ((ra - r0) * s) / 6; pts.push(at(rr, c + half - inv(Math.acos(rb / rr)))); }
    if (rf < rb) pts.push(at(rf, c + half));
  }
  return pts;
}
/** A 16-tooth gear on the motor drives a 32-tooth gear on a pin: the big one turns half as fast, the other way. */
export function gearsExample(o: { set?: number } = {}): Project {
  const { m, z1, z2, backlash, A, zl } = GEARS;
  const p = emptyProject(), k = kit(p), cd = (m * (z1 + z2)) / 2;
  const B: P2 = [A[0] + cd, A[1]];
  k.board(-40, cd + 60, 80, 220);
  const mo = k.motor(A, o.set ?? 0.3);
  k.plate('gear1', `Gear ${z1} teeth (acetal)`, A, gearOutline(z1, m, backlash), zl, { materialId: 'pom' });
  k.fuse(mo.shaft, 'gear1', [A[0], A[1], 11.5], 'press');
  // the big gear turned so a gap between its teeth faces the small gear's tooth 0
  k.plate('gear2', `Gear ${z2} teeth (acetal)`, B, gearOutline(z2, m, backlash, Math.PI + Math.PI / z2), zl, { materialId: 'pom' });
  k.pin('pinB', 'board', 'gear2', B);
  return finish(p, 'Mechanisms: gears (16 teeth drive 32)');
}

// ─── Learning cards (shown in Learn while the example is open) ───────────────────────────────────────────────────────

export interface MechanismCard {
  title: string;
  /** what it is, in one or two sentences */
  what: string;
  /** where you meet it */
  where: string;
  /** what to watch for in Play */
  watch: string;
  /** one number, and why it is that number */
  number: string;
  why: string;
}

const lever: MechanismCard = {
  title: 'Lever',
  what: 'A stiff bar on one pin. A weight far from the pin turns the bar harder than the same weight close to it.',
  where: 'A seesaw, a crowbar, scissors, a wheelbarrow, a bottle opener.',
  watch: 'Press Play: the beam stays level. Then open “lever, 0.6 kg on the long side”: the right end goes down onto its rest.',
  number: '1 kg at 100 mm balances 0.5 kg at 200 mm',
  why: 'What turns the bar is weight times distance from the pin. Left: 1 kg × 100 mm. Right: 0.5 kg × 200 mm. Both are 100, so neither side wins. Half the weight needs twice the distance.',
};
const snap: MechanismCard = {
  title: 'Over-centre spring (snap)',
  what: 'A spring pushes on the arm, and it is squashed hardest when the arm points straight at it. So the arm can’t rest upright: whichever side it leans to, the spring pushes it further, until it hits a stop. Two resting places, and a snap between them.',
  where: 'A light switch, a hair clip, the lid catch on a box, a toggle switch. (We guessed this is your “energy reversal”. Tell us if you meant something else.)',
  watch: 'Press Play and grab the arm (click and drag it). Push it past upright: it jumps to the other stop by itself. Let go before upright: it falls back.',
  number: 'The spring is 90 mm long upright and 102 mm on a stop',
  why: 'Upright it is squashed most (about 10 N of push). To flip the arm you must squash it that bit more first: that is the energy you put in. Past upright the spring gives it back, and that is the snap. With no spring (the “no spring” example) the arm just stays where you leave it.',
};
export const MECHANISM_CARDS: Record<string, MechanismCard> = {
  'Mechanisms: lever (seesaw on a pin)': lever,
  'Mechanisms: lever, 0.6 kg on the long side': lever,
  'Mechanisms: two-bar arm (shoulder and elbow servos)': {
    title: 'Two-bar arm',
    what: 'Two bars in a row, each turned at its joint by a servo (a motor that goes to the angle you ask for). The elbow servo rides on the upper arm.',
    where: 'Robot arms, a digger’s boom and stick, a desk lamp, your own shoulder and elbow.',
    watch: 'Press Play: the shoulder turns to 30°, the elbow 45° more. Change a servo’s Set (select the servo, Inspector) and Play again: the hand goes somewhere else.',
    number: 'The hand ends at about (130, 377) mm',
    why: 'Add the bars up one after the other: 120 mm at 30°, then 100 mm at 75° (30 + 45, because the elbow is carried round by the shoulder). Robots do this sum backwards to find the angles for a point they want to reach.',
  },
  'Mechanisms: four-bar linkage (crank and rocker)': {
    title: 'Four-bar linkage',
    what: 'Four bars joined in a loop by four pins. The board between the two fixed pins is the fourth bar. The short crank goes all the way round; the rocker on the other side can only swing back and forth.',
    where: 'Windscreen wipers, bike rear suspension, oil-well pump jacks, the Humboldt’s wing linkage.',
    watch: 'The motor turns the crank round and round. Watch the rocker slow down, stop and come back at each end of its swing.',
    number: 'The rocker swings from 50° to 108° (measured 49.9° to 108.0°)',
    why: 'It turns back each time the crank and the coupler lie in one straight line: then the rocker’s end is as close (100 − 30 mm) or as far (100 + 30 mm) from the crank’s pin as it can ever get. And the crank can go all the way round because shortest + longest (30 + 100) is less than the other two (70 + 90).',
  },
  'Mechanisms: slider-crank (piston, rod and crank)': {
    title: 'Slider-crank',
    what: 'A crank, a rod, and a block that can only slide between two rails. It turns round-and-round into back-and-forth (or back the other way: push the piston and the crank turns).',
    where: 'The pistons in a car engine, a pump, a sewing-machine needle, a steam train’s wheels.',
    watch: 'The piston stops and turns back twice every turn of the crank. It is fastest in the middle.',
    number: 'The piston travels 50 mm (measured 50.00)',
    why: 'The crank’s pin goes 25 mm to one side of the motor and 25 mm to the other, so the piston travels twice the crank: 2 × 25 = 50 mm. The rod’s length doesn’t change that; it only changes how smooth the motion is.',
  },
  'Mechanisms: over-centre lock': {
    title: 'Over-centre lock',
    what: 'A crank and a rod that hold a load with nothing pushing. Locked, the crank sits just past the point where crank and rod make one straight line, on a stop. The load’s pull then turns it harder onto the stop, not off it.',
    where: 'Toggle clamps, folding table legs, a pram’s frame lock, locking pliers, the wing locks on the roll-out tail-sitter.',
    watch: 'Press Play: the flap with 0.5 kg on its end stays level; nothing is powered. Then open “over-centre lock, released”: the crank starts 12° on the other side of straight, and the same pull swings it round and the flap drops.',
    number: '4° past straight',
    why: 'Short of straight, the pull swings the crank away (that is the released example). Past straight, the same pull pushes it onto its stop. A few degrees is enough; more makes it harder to release. The little spring keeps the light crank from bouncing off its stop when the load comes on.',
  },
  'Mechanisms: over-centre spring (snaps to one of two sides)': snap,
  'Mechanisms: switch arm with no spring': snap,
  'Mechanisms: cam and follower': {
    title: 'Cam and follower',
    what: 'A shape that turns and pushes something resting on it. Here a round disc sits off-centre on the motor’s shaft, so the arm on it rises and falls once every turn. Change the cam’s shape and you change the motion.',
    where: 'A car engine’s camshaft (it opens the valves), music boxes, wind-up toys, sewing machines.',
    watch: 'The arm lifts and drops once per turn. Its own weight keeps it on the cam: spin it fast enough and it would fly off.',
    number: 'The arm tilts from −9.2° to +10.1° (measured −9.3° to +9.9°)',
    why: 'The disc’s centre is 10 mm off the shaft, so its top goes 10 mm above and 10 mm below the middle: 20 mm of lift, about 60 mm from the arm’s pin. Not quite the same up and down, because the arm turns about its pin and slides along the disc.',
  },
  'Mechanisms: ratchet and pawl': {
    title: 'Ratchet and pawl',
    what: 'A wheel with saw teeth and a pawl resting on them. One way, the teeth’s slopes lift the pawl and it drops behind each tooth: click, click. The other way, a tooth’s straight face runs into the pawl’s end and everything stops.',
    where: 'A socket wrench, cable ties, winches, ratchet straps, winding a clock.',
    watch: 'Watch the pawl ride up each slope and fall. Then select the motor, set its Set to a minus number and Play: the wheel stops almost at once.',
    number: 'Backwards it stops within 30°',
    why: '12 teeth round the wheel: 360 ÷ 12 = 30° between straight faces. Going backwards the wheel can only move until the next straight face meets the pawl. More teeth = less play.',
  },
  'Mechanisms: gears (16 teeth drive 32)': {
    title: 'Gears',
    what: 'Two wheels with teeth that mesh: each tooth of the small gear pushes one tooth of the big gear along. Nothing slips.',
    where: 'Inside the motor itself (its gearbox is 47 to 1), bikes (with a chain), clocks, drills, cars.',
    watch: 'The big gear turns the other way, at half the speed, and with twice the turning force.',
    number: 'Ratio −0.5 (measured −0.5000)',
    why: 'Each turn of the small gear moves 16 teeth past the meeting point. That is half of the big gear’s 32 teeth: half a turn. The teeth have a special curved side (an involute) so they roll on each other smoothly instead of knocking.',
  },
};
const pulleys: MechanismCard = {
  title: 'Pulleys',
  what: 'The load hangs on a pulley that moves with it. The rope is tied to the beam at one end, so two pieces of rope hold the load up, and each carries half. The top pulley only turns the rope round so you can pull down.',
  where: 'Cranes, sailing boats, gym machines, a block and tackle in a workshop.',
  watch: 'Press Play: 1 kg holds 2 kg still. Then open “pulleys, 1.2 kg pulling 2 kg”: the load goes up half as fast as the weight comes down.',
  number: '2 to 1 (measured 1.99)',
  why: 'Half the force, twice the rope. To lift the load 10 cm both rope pieces must get 10 cm shorter, so you pull 20 cm of rope. Force × distance is the same both ways: a machine trades force for distance, it never makes energy.',
};
MECHANISM_CARDS['Mechanisms: pulleys (a 2 kg load held by 1 kg)'] = pulleys;
MECHANISM_CARDS['Mechanisms: pulleys, 1.2 kg pulling 2 kg'] = pulleys;
MECHANISM_CARDS['Mechanisms: over-centre lock, released'] = MECHANISM_CARDS['Mechanisms: over-centre lock'];

/** The examples list entries, in learning order. */
// ─── Loose lines (owner #136) ────────────────────────────────────────────────────────────────────────────────────────

/** Lines that are things of their own: a paracord laid loose across a peg (in Play it drapes over it, its ends falling to
 *  the floor either side), and a Dyneema line tied to a hook at one end, held out sideways (in Play it swings down and
 *  hangs straight under the hook, swinging like a hanging chain: about 2π√(2L / 3g) = 0.82 s a swing for its 250 mm). */
export function looseLinesExample(): Project {
  const p = emptyProject();
  part(p, { id: 'floor', name: 'Floor', materialId: 'birch-ply', anchored: true, shape: { kind: 'box', width: 900, height: 20, depth: 400, fillet: 0 }, position: [0, -10, 0] });
  part(p, { id: 'stand', name: 'Peg stand', materialId: 'birch-ply', anchored: true, shape: { kind: 'box', width: 20, height: 144.5, depth: 20, fillet: 0 }, position: [-150, 72.75, -60.5] });
  // the peg stands out from the stand behind it (0.5 mm apart: both are fixed, so nothing has to join them)
  part(p, { id: 'peg', name: 'Peg Ø10 (steel)', materialId: 'ss-304', anchored: true, shape: { kind: 'cylinder', radius: 5, length: 100 }, position: [-150, 150, 0], rotation: [90, 0, 0] });
  part(p, { id: 'post', name: 'Hook post', materialId: 'birch-ply', anchored: true, shape: { kind: 'box', width: 20, height: 329.5, depth: 20, fillet: 0 }, position: [180, 165.25, 0] });
  part(p, { id: 'arm', name: 'Hook arm', materialId: 'birch-ply', anchored: true, shape: { kind: 'box', width: 79.5, height: 15, depth: 20, fillet: 0 }, position: [230.25, 322.5, 0] });
  const loose = (point: Vec3) => ({ part: '', point, free: true as const });
  // the paracord: 400 mm, lying straight across the top of the peg (its 2 mm radius above it)
  const cord = straight([-350, 157, 0], [1, 0, 0], 400);
  (p.lines ??= []).push({ id: 'cord', name: 'Paracord, loose over the peg', spec: 'paracord-550', a: loose(cord[0]), b: loose(cord[cord.length - 1]), lay: cord, length: pathLen(cord) });
  // the Dyneema: tied under the hook arm's end, held out 250 mm sideways
  const hang = straight([251, 315, 0], [1, 0, 0], 250);
  p.lines.push({ id: 'hung', name: 'Dyneema, tied at one end', spec: 'dyneema-2', a: { part: 'arm', point: worldToLocal(p.nodes, 'arm', [250, 315, 0]) }, b: loose(hang[hang.length - 1]), lay: hang, length: 1 + pathLen(hang) });
  return finish(p, 'Lines on their own: over a peg, from a hook');
}

export const MECHANISM_EXAMPLES: { id: string; label: string; build: () => Project }[] = [
  { id: 'mech-lever', label: 'Mechanisms: lever (seesaw on a pin)', build: () => leverExample() },
  { id: 'mech-lever-tip', label: 'Mechanisms: lever, 0.6 kg on the long side', build: () => leverExample({ right: 0.6 }) },
  { id: 'mech-pulleys', label: 'Mechanisms: pulleys (a 2 kg load held by 1 kg)', build: () => pulleyExample() },
  { id: 'mech-pulleys-lift', label: 'Mechanisms: pulleys, 1.2 kg pulling 2 kg', build: () => pulleyExample({ effort: 1.2 }) },
  { id: 'mech-gears', label: 'Mechanisms: gears (16 teeth drive 32)', build: () => gearsExample() },
  { id: 'mech-two-bar', label: 'Mechanisms: two-bar arm (shoulder and elbow servos)', build: () => twoBarArmExample() },
  { id: 'mech-four-bar', label: 'Mechanisms: four-bar linkage (crank and rocker)', build: () => fourBarExample() },
  { id: 'mech-slider-crank', label: 'Mechanisms: slider-crank (piston, rod and crank)', build: () => sliderCrankExample() },
  { id: 'mech-cam', label: 'Mechanisms: cam and follower', build: () => camExample() },
  { id: 'mech-ratchet', label: 'Mechanisms: ratchet and pawl', build: () => ratchetExample() },
  { id: 'mech-over-centre', label: 'Mechanisms: over-centre lock', build: () => overCentreLockExample() },
  { id: 'mech-over-centre-released', label: 'Mechanisms: over-centre lock, released', build: () => overCentreLockExample({ release: true }) },
  { id: 'loose-lines', label: 'Lines on their own: a cord loose over a peg, a line from a hook (Play: it drapes, it swings)', build: () => looseLinesExample() },
  { id: 'mech-snap', label: 'Mechanisms: over-centre spring (snap, “energy reversal”?)', build: () => snapExample() },
  { id: 'mech-snap-none', label: 'Mechanisms: switch arm with no spring', build: () => snapExample({ start: 5, spring: false }) },
];
