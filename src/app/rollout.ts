// The roll-out tail-sitter from parts (owner #122–#131, spec docs/specs/rollout-tailsitter.md, plan step 4).
//
// A round body with a dome nose; a stiff ring round it where the wings sit; per side two CURVED wing segments, each bent
// to the body's curve so that, stowed, they wrap round it. Out, they stand in a row and make the wing.
//
// How a joint holds, from shapes alone: the pin of each joint is at the BOTTOM skin, and the two pieces meet face to face
// on the TOP skin (flat, upright end faces through the pin). Lift pushes a wing up: each outer piece tries to turn up
// about its pin, and its top face presses into its neighbour's: the joint can't close further, so it holds with no
// actuator. Pushed from above (a hard push-over, flying upside down, its own weight on the ground) the outer piece turns
// DOWN about its pin, its top face lifts away, and the joint opens — that is also how the wing folds round the body.
// Unless something across the top holds it shut: a lock. Both kinds the owner asked to compare (#131):
//   • spring latch: a hooked pawl on a pin, pressed down by a small coil spring; its hook sits behind a catch on the
//     next piece. The catch's push on the hook points at the pawl's pin, so it can't turn the pawl out of the way;
//     the spring only keeps the hook in. To release: lift the pawl's tail-end (a line, step 5).
//   • over-centre lock: a crank on the inboard piece and a rod to a post on the next piece. Locked, the crank points
//     back, 3° past in-line with the rod, onto a stop: the pull of an opening joint turns it further onto the stop. To
//     release: turn the crank back over in-line (a line, step 5); then the same pull swings it round and the joint folds.
//     (Two links across the top with a knee — a toggle — would never let the joint fold: folding pulls the top apart, and
//     a toggle can't get longer than straight. Tried first in session 11 and replaced.)
// Every pin is a 608 ball bearing (the only pin in the catalogue so far; a plain printed pin has more friction).
//
// Pose: level flight, body along X (nose at −X), wings along ±Z, held in a test stand (the stand is fixed to the
// ground). Sizes as illustrated with the owner: body Ø 120 × 360 mm, segments 150 mm chord, span ≈ 0.38 m.

import { m3 } from '../core/math';
import { emptyProject, ROOT, worldToLocal, worldTransform, type Part, type Project } from '../core/model';

export type WingLock = 'none' | 'latch' | 'overcentre';
export interface RolloutOptions {
  /** 'out' (level flight, joints shut) or 'stowed' (each joint turned 60° down, the segments wrapped round the ring) */
  wings?: 'out' | 'stowed';
  /** what holds each wing joint against a push from above */
  lock?: WingLock;
  /** the locks turned to "open" (as a release line would): the latch's hook lifted 12° clear of its catch (something must
   *  then hold it up against its spring: the release line, step 5), the crank 3° on the other side of in-line */
  release?: boolean;
}

const part = (p: Project, x: Partial<Part> & Pick<Part, 'id' | 'name' | 'shape'>) => {
  p.nodes[x.id] = { type: 'part', parentId: null, position: [0, 0, 0], rotation: [0, 0, 0], visible: true, shell: { hollow: false, wall: 1, openEnds: false }, materialId: 'pla', massOverride: null, ...x } as Part;
  p.children[x.parentId ?? ROOT] ??= [];
  p.children[x.parentId ?? ROOT].push(x.id);
};

/** Body radius, ring wall, gap under the stowed wing, wing thickness, segment bend (deg), chord (mm). */
export const ROLLOUT = { RB: 60, RING: 3, GAP: 0.5, T: 6, BEND: 60, CHORD: 150, H0: 300, XW: 40, ROOT_DEG: 60 };

export function rolloutExample(o: RolloutOptions = {}): Project {
  const { lock = 'none', wings = 'out' } = o;
  const stowed = wings === 'stowed', release = !stowed && !!o.release;
  const { RB, RING, GAP, T, BEND, CHORD, H0, XW, ROOT_DEG } = ROLLOUT;
  const D = Math.PI / 180;
  const p = emptyProject();
  p.name = `Roll-out tail-sitter — wings ${wings}, ${lock === 'none' ? 'no lock' : lock === 'latch' ? 'spring latches' : 'over-centre locks'}`;
  let n = 0;
  const fuse = (a: string, b: string, w: [number, number, number], kind: 'fused' | 'bonded' = 'fused') => (p.joints ??= []).push({ id: `j${n++}`, a, b, kind, point: worldToLocal(p.nodes, a, w) });
  const dirToLocal = (a: string, d: [number, number, number]) => m3.mulVec(m3.transpose(worldTransform(p.nodes, a).R), d);
  const pin = (id: string, a: string, b: string, w: [number, number, number]) => (p.devices ??= []).push({ id, kind: 'bearing', spec: '608-2rs', a, b, point: worldToLocal(p.nodes, a, w), axis: dirToLocal(a, [1, 0, 0]), set: 0, on: true });

  // ── body: a printed LW-PLA shell, dome nose at −X (sections along its own Y, turned so +Y runs to the tail)
  part(p, {
    id: 'body', name: 'Body (LW-PLA shell, dome nose)', materialId: 'lw-pla', position: [0, H0, 0], rotation: [0, 0, -90],
    shape: { kind: 'turned', sections: [{ length: 12, bottom: 2, top: 30 }, { length: 18, bottom: 30, top: 45 }, { length: 25, bottom: 45, top: 55 }, { length: 35, bottom: 55, top: RB }, { length: 270, bottom: RB, top: RB }] },
    shell: { hollow: true, wall: 1.5, openEnds: false },
  });
  // the test stand: a fixed post under the body (Play holds the body still, so only the wings move)
  part(p, { id: 'stand', name: 'Test stand (fixed)', materialId: 'birch-ply', anchored: true, shape: { kind: 'box', width: 40, height: H0 - RB, depth: 40, fillet: 0 }, position: [-60, (H0 - RB) / 2, 0] });
  fuse('stand', 'body', [-60, H0 - RB, 0], 'bonded');
  // the wing-root ring: solid PLA, round the body where the wings sit; 1 mm wider than the wing each side (with ends
  // flush, the stowed segment's end faces lie in the ring's end planes and the overlap check counts them as overlapping)
  const RR = RB + RING;
  part(p, { id: 'ring', name: 'Wing-root ring (PLA)', shape: { kind: 'cylinder', radius: RR, length: CHORD + 2 }, shell: { hollow: true, wall: RING, openEnds: true }, position: [XW, H0, 0], rotation: [0, 0, 90] });
  fuse('body', 'ring', [XW, H0 + RB, 0], 'bonded');

  // ── cross-section geometry (z out along the right wing, y up; mm from the body's centre line)
  /** gap between stop faces, mm: they touch the moment a joint is loaded shut (within the engine's 0.06 mm) */
  const SHUT = 0.05;
  const r = RR + GAP, R = r + T, a2 = (BEND * D) / 2, c = 2 * r * Math.sin(a2);   // inner/outer radius, half bend, pin-to-pin
  const P0: [number, number] = [r * Math.cos(ROOT_DEG * D), r * Math.sin(ROOT_DEG * D)];   // the root pin: on the stowed wing's circle
  const y0 = P0[1];
  /** a segment's outline (out pose, right side): inner arc from pin A to pin B (both at y0), upright end faces, outer arc */
  const segment = (za: number): [number, number][] => {
    const cz = za + c / 2, cy = y0 - r * Math.cos(a2), pts: [number, number][] = [];
    // the end faces stand SHUT (half of 0.05 mm each side), so neighbours rest face to face without overlapping
    const N = 12, ti = Math.acos((c / 2 - SHUT / 2) / r);
    for (let k = 0; k <= N; k++) { const t = Math.PI - ti - ((Math.PI - 2 * ti) * k) / N; pts.push([cz + r * Math.cos(t), cy + r * Math.sin(t)]); }
    const to = Math.acos((c / 2 - SHUT / 2) / R);
    for (let k = 0; k <= N; k++) { const t = to + ((Math.PI - 2 * to) * k) / N; pts.push([cz + R * Math.cos(t), cy + R * Math.sin(t)]); }
    return pts;
  };
  /** height of a segment's top at z (za = its root pin) */
  const segTop = (za: number, z: number) => y0 - r * Math.cos(a2) + Math.sqrt(R * R - (z - za - c / 2) ** 2);
  // the root fitting: solid PLA on the ring, its upright face through the root pin is the first stop face
  const FW = 20, FH = 8, ft: [number, number][] = [P0, [P0[0], y0 + FH], [P0[0] - FW, y0 + FH]];
  const aTop = Math.atan2(Math.sqrt(RR * RR - (P0[0] - FW) ** 2), P0[0] - FW), aPin = ROOT_DEG * D;
  for (let k = 0; k <= 8; k++) { const t = aTop + ((aPin - aTop) * k) / 8; ft.push([RR * Math.cos(t), RR * Math.sin(t)]); }
  const fitTop = () => y0 + FH;

  /** the deck height above a joint: everything a lock needs sits between the skins' tops and this */
  const DECK = 25;
  const X = (pz: number, side: number) => pz * side;

  for (const side of [1, -1]) {
    const S = side > 0 ? 'R' : 'L', nm = side > 0 ? 'right' : 'left';
    const at = (z: number, y: number, x = XW): [number, number, number] => [x, H0 + y, X(z, side)];
    const outline = (pts: [number, number][]) => ({ from: 'points' as const, points: pts.map(([z, y]) => [X(z, side), y] as [number, number]) });
    part(p, { id: `fit${S}`, name: `Wing root fitting ${nm} (PLA)`, shape: { kind: 'profile', length: CHORD, outline: outline(ft) }, position: [XW, H0, 0], rotation: [0, -90, 0] });
    fuse('ring', `fit${S}`, at(RR * Math.cos((aTop + aPin) / 2), RR * Math.sin((aTop + aPin) / 2)));
    const pieces = [`fit${S}`];
    /** which piece each part rides with (0 = root fitting, 1, 2 = segments): stowing turns them together */
    const rides = new Map<string, number>([[`fit${S}`, 0]]);
    for (let k = 0; k < 2; k++) {
      const id = `seg${S}${k + 1}`, za = P0[0] + k * c;
      part(p, { id, name: `Wing segment ${k + 1} ${nm} (LW-PLA, curved)`, materialId: 'lw-pla', shape: { kind: 'profile', length: CHORD, outline: outline(segment(za)) }, position: [XW, H0, 0], rotation: [0, -90, 0] });
      // the joint's pin at the bottom skin, through the inner corner both pieces share
      pin(`pin${S}${k}`, pieces[k], id, at(za, y0));
      // the fold spring on that pin: it turns the outboard piece down (folds the joint). Why: stowed, nothing else keeps the
      // outer segment against the ring (level, its weight swings it 14° out like a pendulum), and with the line let out
      // the springs wrap the wing round the body by themselves; the roll-out line works against them. Music wire Ø 0.5 mm,
      // 10 mm across (fits over the 8 mm pin), 4 coils: 5.3 mN·m per radian. Wound 50° stowed (4.7 mN·m, twice the
      // outer segment's swing-out pull), 110° out (10 mN·m, half of what bends it for good).
      (p.torsions ??= []).push({ id: `fold${S}${k}`, name: `Fold spring ${nm} ${k + 1}`, wire: 'music-wire', d: 0.5, OD: 10, coils: 4, a: pieces[k], b: id, point: worldToLocal(p.nodes, pieces[k], at(za, y0)), axis: dirToLocal(pieces[k], [side, 0, 0]), wind: stowed ? 50 : 110, hooked: true });
      pieces.push(id);
      rides.set(id, k + 1);
    }
    // the top of the piece inboard / outboard of joint k at z
    const topL = (k: number, z: number) => (k === 0 ? fitTop() : segTop(P0[0] + (k - 1) * c, z));
    const topR = (k: number, z: number) => segTop(P0[0] + k * c, z);
    // a post: a PLA block standing on a piece's top, from just under its skin (the curve dips a little across the post)
    // up to `y`, in the slice of the chord x0…x1
    const post = (id: string, name: string, on: string, top: (z: number) => number, zc: number, w: number, y: number, x0: number, x1: number) => {
      const base = Math.min(top(zc - w / 2), top(zc + w / 2), top(zc)) - 0.3;
      part(p, { id, name, shape: { kind: 'box', width: x1 - x0, height: y - base, depth: w, fillet: 0 }, position: at(zc, (base + y) / 2, XW + (x0 + x1) / 2) });
      fuse(on, id, at(zc, top(zc), XW + (x0 + x1) / 2));
      rides.set(id, pieces.indexOf(on));
    };
    const box = (id: string, name: string, ride: number, z0: number, z1: number, y0b: number, y1b: number, x0: number, x1: number) =>
      rides.set(id, ride) && part(p, { id, name, shape: { kind: 'box', width: x1 - x0, height: y1b - y0b, depth: z1 - z0, fillet: 0 }, position: at((z0 + z1) / 2, (y0b + y1b) / 2, XW + (x0 + x1) / 2) });

    /** turn a part about the chord-wise axis through q (z, y), anticlockwise seen with the wing going right */
    const turn = (id: string, q: [number, number], th: number) => {
      const n = p.nodes[id] as Part, z = n.position[2] * side - q[0], y = n.position[1] - H0 - q[1];
      n.position = [n.position[0], H0 + q[1] + z * Math.sin(th) + y * Math.cos(th), (q[0] + z * Math.cos(th) - y * Math.sin(th)) * side];
      n.rotation = [n.rotation[0] - (th / D) * side, n.rotation[1], n.rotation[2]];
    };
    if (lock === 'latch') for (let k = 0; k < 2; k++) {
      // joint k: between pieces[k] (inboard) and pieces[k+1] (outboard); its pin at zj, the deck at yd
      const zj = P0[0] + k * c, yd = y0 + DECK, L = `${S}${k}`;
      const Q: [number, number] = [zj - 8, yd - 3.5];   // the pawl's pin: level with the middle of where hook meets catch
      // pawl (one PLA piece): arm over the joint, a lug down to its pin, a hook down behind the catch; x 0…4 of the chord
      box(`pawl${L}`, `Latch pawl ${nm} ${k + 1} (PLA)`, k, zj - 19, zj + 16, yd, yd + 3, -2, 2);
      box(`pawlLug${L}`, `Latch pawl ${nm} ${k + 1}: pin lug`, k, zj - 10, zj - 6, yd - 5.5, yd, -2, 2);
      box(`pawlHook${L}`, `Latch pawl ${nm} ${k + 1}: hook`, k, zj + 12 + SHUT, zj + 15, yd - 5, yd, -2, 2);
      fuse(`pawl${L}`, `pawlLug${L}`, at(zj - 8, yd, XW));
      fuse(`pawl${L}`, `pawlHook${L}`, at(zj + 13.5, yd, XW));
      // the pawl's pin post on the inboard piece, beside the lug (x 2.2…6.2)
      post(`pawlPost${L}`, `Latch pin post ${nm} ${k + 1} (PLA)`, pieces[k], (z) => topL(k, z), Q[0], 4, yd - 1.5, 2.2, 6.2);
      pin(`pawlPin${L}`, `pawlPost${L}`, `pawl${L}`, at(Q[0], Q[1]));
      // the catch on the outboard piece: its outboard face meets the hook's inboard face
      post(`catch${L}`, `Latch catch ${nm} ${k + 1} (PLA)`, pieces[k + 1], (z) => topR(k, z), zj + 10, 4, yd - 2, -2, 2);
      // the spring seat on the inboard piece under the pawl's tail; the spring pushes the tail up = the hook down
      // the pawl's rest: a post under the arm just inboard of the joint, so the spring can't turn the hook lower than
      // "locked" when no catch is there (stowed, or the wing still on its way out)
      post(`pawlStop${L}`, `Latch pawl rest ${nm} ${k + 1} (PLA)`, pieces[k], (z) => topL(k, z), zj - 3, 4, yd - SHUT, -2, 2);
      post(`seat${L}`, `Latch spring seat ${nm} ${k + 1} (PLA)`, pieces[k], (z) => topL(k, z), zj - 16, 5, yd - 10, -2, 2);
      // a small music-wire spring: Ø 0.4 mm wire, 4 mm across, 8 coils, 12 mm long; fitted at 10 mm (≈ 1.8 N)
      (p.springs ??= []).push({ id: `spring${L}`, name: `Latch spring ${nm} ${k + 1}`, wire: 'music-wire', d: 0.4, OD: 4, total: 8, free: 12, ends: 'closed-ground', a: { part: `seat${L}`, point: worldToLocal(p.nodes, `seat${L}`, at(zj - 16, yd - 10)) }, b: { part: `pawl${L}`, point: worldToLocal(p.nodes, `pawl${L}`, at(zj - 16, yd)) } });
      if (release) for (const id of [`pawl${L}`, `pawlLug${L}`, `pawlHook${L}`]) turn(id, Q, 12 * D);
    }

    if (lock === 'overcentre') for (let k = 0; k < 2; k++) {
      // a crank on the inboard piece and a rod to the outboard piece. Folding pulls the two posts apart (the top skin
      // opens), so the lock must stop the rod being pulled: locked, the crank points BACK, away from the rod's far end,
      // 3° past the point where crank and rod lie in one line (their shortest reach), resting on a stop. A pull on the rod
      // then turns the crank further onto its stop: it holds with nothing driving it. Turned back over that line (by a
      // release line, step 5), the same pull swings the crank round and the joint folds (reach grows by 2 × the crank).
      const zj = P0[0] + k * c, yt = y0 + DECK, L = `${S}${k}`, LC = 13, PAST = 4 * D;
      const Q: [number, number] = [zj - 4, yt], W: [number, number] = [zj + 10, yt];
      const tipAt = (past: number): [number, number] => [Q[0] - LC * Math.cos(past), Q[1] - LC * Math.sin(past)];
      // stowed: the joint stands 60° open, so the outboard post (W) has swung down about the joint's pin; the crank sits
      // where crank and rod reach it, on the side the released crank swings to (above the line from its pin to W)
      const Lr = Math.hypot(W[0] - tipAt(PAST)[0], W[1] - tipAt(PAST)[1]);
      const Wo: [number, number] = stowed ? (() => { const dz = W[0] - zj, dy = W[1] - y0, t = -BEND * D; return [zj + dz * Math.cos(t) - dy * Math.sin(t), y0 + dz * Math.sin(t) + dy * Math.cos(t)]; })() : W;
      const C: [number, number] = !stowed ? tipAt(release ? -PAST : PAST) : (() => {
        const dz = Wo[0] - Q[0], dy = Wo[1] - Q[1], d = Math.hypot(dz, dy), a = (LC * LC - Lr * Lr + d * d) / (2 * d), h = Math.sqrt(LC * LC - a * a);
        return [Q[0] + (a * dz - h * dy) / d, Q[1] + (a * dy + h * dz) / d];
      })();
      // posts: inboard at x −6.2…−2.2, outboard at x 6.4…10.4; crank at x −2…2, rod at x 2.2…6.2
      post(`postA${L}`, `Lock post ${nm} ${k + 1} inboard (PLA)`, pieces[k], (z) => topL(k, z), Q[0], 5, yt + 2.5, -6.2, -2.2);
      post(`postB${L}`, `Lock post ${nm} ${k + 1} outboard (PLA)`, pieces[k + 1], (z) => topR(k, z), W[0], 5, yt + 2.5, 6.4, 10.4);
      const link = (id: string, name: string, from: [number, number], to: [number, number], x0: number, x1: number) => {
        const len = Math.hypot(to[0] - from[0], to[1] - from[1]) + 8, ang = Math.atan2(to[1] - from[1], to[0] - from[0]);
        const mid: [number, number] = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
        // a box along the link, turned about X; on the left side z is mirrored, so the turn is too
        part(p, { id, name, shape: { kind: 'box', width: x1 - x0, height: 3, depth: len, fillet: 0 }, position: at(mid[0], mid[1], XW + (x0 + x1) / 2), rotation: [(-ang / D) * side, 0, 0] });
      };
      link(`crank${L}`, `Lock crank ${nm} ${k + 1} (PLA)`, Q, C, -2, 2);
      link(`rod${L}`, `Lock rod ${nm} ${k + 1} (PLA)`, C, Wo, 2.2, 6.2);
      // both links are placed in the inboard piece's frame (the rod's far end at the swung-down post), so they ride with it
      rides.set(`crank${L}`, k); rides.set(`rod${L}`, k);
      // the stop under the locked crank's end (1 mm beyond its tip pin), on the inboard piece
      const Cl = tipAt(PAST), u = [(Cl[0] - Q[0]) / LC, (Cl[1] - Q[1]) / LC], dn = [-u[1], u[0]];   // along the crank, toward its underside
      const sp: [number, number] = [Cl[0] + u[0] * 1 + dn[0] * 1.5, Cl[1] + u[1] * 1 + dn[1] * 1.5];
      post(`stop${L}`, `Lock stop ${nm} ${k + 1} (PLA)`, pieces[k], (z) => topL(k, z), sp[0], 4, sp[1] - SHUT - 4 * Math.sin(PAST), -2, 2);   // its flat top meets the tilted crank at the edge nearest the tip pin
      // the keeper spring: under the crank's short end (3 mm the other side of its pin), pressing the tip onto the stop. Why:
      // without it a sudden pull slams the 0.3 g crank onto its stop, it bounces back (PLA on PLA) over in-line, and the
      // lock lets go (found in session 11 with a 2 N push from above). Same small spring as the latch: 12 → 10 mm, ≈ 1.8 N.
      const ke: [number, number] = [Q[0] - u[0] * 3, Q[1] - u[1] * 3 - 1.5];          // the crank's underside, 3 mm past its pin
      // the spring's end on the crank where the crank really is (stowed: swung round, so the spring is stretched)
      const uc = [(C[0] - Q[0]) / LC, (C[1] - Q[1]) / LC], kc: [number, number] = stowed ? [Q[0] - uc[0] * 3 - uc[1] * 1.5, Q[1] - uc[1] * 3 + uc[0] * 1.5] : ke;
      const seatTop = ke[1] - 10;
      post(`keeperSeat${L}`, `Lock keeper-spring seat ${nm} ${k + 1} (PLA)`, pieces[k], (z) => topL(k, z), ke[0], 2, seatTop, -2, 2);
      (p.springs ??= []).push({ id: `keeper${L}`, name: `Lock keeper spring ${nm} ${k + 1}`, wire: 'music-wire', d: 0.4, OD: 4, total: 8, free: 12, ends: 'closed-ground', a: { part: `keeperSeat${L}`, point: worldToLocal(p.nodes, `keeperSeat${L}`, at(ke[0], seatTop)) }, b: { part: `crank${L}`, point: worldToLocal(p.nodes, `crank${L}`, at(kc[0], kc[1])) } });
      pin(`pinQ${L}`, `postA${L}`, `crank${L}`, at(Q[0], Q[1]));
      pin(`pinC${L}`, `crank${L}`, `rod${L}`, at(C[0], C[1]));
      pin(`pinW${L}`, `postB${L}`, `rod${L}`, at(W[0], W[1]));   // on the post where it stands now; the post turns later
    }
    // stowed: everything outboard of the root pin turns 60° down about it, then everything outboard of the middle pin
    // another 60° about that pin (now at the ring's side, level with the body's centre): the segments lie on the ring
    if (stowed) {
      for (const [id, k] of rides) if (k >= 1) turn(id, P0, -BEND * D);
      for (const [id, k] of rides) if (k >= 2) turn(id, [r, 0], -BEND * D);
    }
  }
  p.environment.airspeed = 0;
  return p;
}
