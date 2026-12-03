// The simple mechanisms (owner #134), each against its known answer. Every one is only parts, pins, springs, lines and
// drives; these check it is clean (nothing overlaps unless joined, nothing loose, no warnings) and that Play moves it the way
// geometry and the law of the lever say it must.
import { describe, it, expect, beforeAll } from 'vitest';
import * as THREE from 'three';
import * as M from './mechanisms';
import { EXAMPLES } from './examples';
import { buildSimScene } from '../sim/simScene';
import { Simulation, initPhysics } from '../sim/runtime';
import { splitJoined, checkInterference } from '../viewport/interference';
import { brokenJoints } from '../viewport/contacts';
import type { Project } from '../core/model';
const REPORT = !!(globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.REPORT;
const say = (...x: unknown[]) => REPORT && console.log(...x);
beforeAll(async () => { await initPhysics(); });

/** Play `seconds` in 1/60 s calls (advance runs at most 512 small steps per call), calling `each` after every one. */
function play(p: Project, seconds: number, each: (sim: Simulation, i: number) => void = () => {}) {
  const sim = new Simulation(buildSimScene(p), { gravity: 9.80665, ground: true });
  for (let i = 0; i < seconds * 60; i++) { sim.advance(1 / 60); each(sim, i); }
  return sim;
}
/** a part's own X axis in the drawing plane, degrees from world X */
const ang = (sim: Simulation, id: string) => { const x = new THREE.Vector3(1, 0, 0).transformDirection(sim.partMatrix(id)!); return (Math.atan2(x.y, x.x) * 180) / Math.PI; };
const pos = (sim: Simulation, id: string) => new THREE.Vector3().setFromMatrixPosition(sim.partMatrix(id)!);
const wrap = (d: number) => (d > 180 ? d - 360 : d < -180 ? d + 360 : d);
/** total turn of a part (deg), followed through full turns */
const turner = (id: string) => { let tot = 0, prev: number | null = null; return { step(sim: Simulation) { const a = ang(sim, id); if (prev !== null) tot += wrap(a - prev); prev = a; }, get total() { return tot; } }; };

const ALL: [string, () => Project][] = [
  ['lever', () => M.leverExample()], ['lever 0.6', () => M.leverExample({ right: 0.6 })], ['arm', () => M.twoBarArmExample()],
  ['four-bar', () => M.fourBarExample()], ['slider-crank', () => M.sliderCrankExample()], ['over-centre', () => M.overCentreLockExample()],
  ['over-centre released', () => M.overCentreLockExample({ release: true })], ['snap', () => M.snapExample()], ['snap no spring', () => M.snapExample({ start: 5, spring: false })],
  ['cam', () => M.camExample()], ['ratchet', () => M.ratchetExample()], ['ratchet no pawl', () => M.ratchetExample({ pawl: false })],
  ['pulleys', () => M.pulleyExample()], ['gears', () => M.gearsExample()],
];

describe('simple mechanisms from parts (#134)', () => {
  it('each is clean: nothing overlaps unless joined, every joint touches, no warnings, and each is in the Examples list', () => {
    for (const [name, build] of ALL) {
      const p = build();
      expect([name, splitJoined(p, checkInterference(p)).overlaps]).toEqual([name, []]);
      expect([name, brokenJoints(p)]).toEqual([name, []]);
      expect([name, buildSimScene(p).warnings]).toEqual([name, []]);
      // nothing in it is a preset: only pins (bearings), drives, fixed joints, springs, lines
      expect((p.joints ?? []).every((j) => ['fused', 'bolted', 'press', 'bonded'].includes(j.kind))).toBe(true);
    }
    const names = new Set(EXAMPLES.map((e) => e.build().name));
    for (const b of [M.leverExample, M.twoBarArmExample, M.fourBarExample, M.sliderCrankExample, M.overCentreLockExample, M.snapExample, M.camExample, M.ratchetExample, M.pulleyExample, M.gearsExample]) expect(names.has(b().name)).toBe(true);
  });

  it('lever: 1 kg at 100 mm balances 0.5 kg at 200 mm; 0.6 kg tips it', () => {
    let a = 0; play(M.leverExample(), 2, (s) => { a = ang(s, 'beam'); }).dispose();
    let b = 0; play(M.leverExample({ right: 0.6 }), 2, (s) => { b = ang(s, 'beam'); }).dispose();
    say(`lever: balanced ${a.toFixed(3)}°, 0.6 kg ${b.toFixed(1)}°`);
    expect(Math.abs(a)).toBeLessThan(0.5);
    expect(b).toBeLessThan(-10);   // the right end went down onto its rest
  });

  it('two-bar arm: shoulder 30°, elbow 45° puts the hand where the angles say (within 3 mm)', () => {
    const { L1, L2, Y } = M.ARM;
    let h = new THREE.Vector3(); play(M.twoBarArmExample({ shoulder: 30, elbow: 45 }), 2, (s) => { h = pos(s, 'hand'); }).dispose();
    const want = [L1 * Math.cos(30 * Math.PI / 180) + L2 * Math.cos(75 * Math.PI / 180), Y + L1 * Math.sin(30 * Math.PI / 180) + L2 * Math.sin(75 * Math.PI / 180)];
    say(`arm: hand (${h.x.toFixed(1)}, ${h.y.toFixed(1)}), angles say (${want[0].toFixed(1)}, ${want[1].toFixed(1)})`);
    expect(Math.hypot(h.x - want[0], h.y - want[1])).toBeLessThan(3);
  });

  it('four-bar: the crank goes round, the rocker swings between the two angles geometry gives (within 1°)', { timeout: 60000 }, () => {
    const { A, d } = M.FOURBAR, crank = turner('crank');
    let lo = 999, hi = -999;
    play(M.fourBarExample(), 3, (s, i) => {
      crank.step(s);
      const c = pos(s, 'rocker'), a = 180 - (Math.atan2(c.y - A[1], c.x - A[0] - d) * 180) / Math.PI;   // at D, from the line D→A
      if (i > 30) { lo = Math.min(lo, a); hi = Math.max(hi, a); }
    }).dispose();
    const [w0, w1] = M.fourBarSwing();
    say(`four-bar: crank turned ${(crank.total / 360).toFixed(1)} times; rocker ${lo.toFixed(2)}…${hi.toFixed(2)}°, geometry ${w0.toFixed(2)}…${w1.toFixed(2)}°`);
    expect(Math.abs(crank.total)).toBeGreaterThan(720);
    expect(Math.abs(lo - w0)).toBeLessThan(1); expect(Math.abs(hi - w1)).toBeLessThan(1);
  });

  it('slider-crank: the piston travels twice the crank (50 mm, within 0.5)', { timeout: 60000 }, () => {
    let lo = 999, hi = -999;
    play(M.sliderCrankExample(), 3, (s, i) => { const x = pos(s, 'piston').x; if (i > 30) { lo = Math.min(lo, x); hi = Math.max(hi, x); } }).dispose();
    say(`slider-crank: stroke ${(hi - lo).toFixed(2)} mm (2 × ${M.SLIDER.r})`);
    expect(Math.abs(hi - lo - 2 * M.SLIDER.r)).toBeLessThan(0.5);
  });

  it('over-centre lock: holds the 0.5 kg flap with nothing powered (< 0.5°); released, the same load opens it (> 15°)', { timeout: 60000 }, () => {
    let held = 0; play(M.overCentreLockExample(), 2, (s) => { held = Math.max(held, Math.abs(ang(s, 'flap'))); }).dispose();
    let open = 0; play(M.overCentreLockExample({ release: true }), 2, (s) => { open = Math.max(open, -ang(s, 'flap')); }).dispose();
    say(`over-centre: locked flap moved ${held.toFixed(2)}°, released it dropped ${open.toFixed(1)}°`);
    expect(held).toBeLessThan(0.5); expect(open).toBeGreaterThan(15);
  });

  it('over-centre spring: pushed 5° either side of upright it snaps to that side\'s stop (30°); with no spring it stays put', () => {
    const lean = (o: Parameters<typeof M.snapExample>[0]) => { let a = 0; play(M.snapExample(o), 1.5, (s) => { a = ang(s, 'arm') - 90; }).dispose(); return a; };
    const r = { on: lean({ start: 30 }), left: lean({ start: 5 }), right: lean({ start: -5 }), none: lean({ start: 5, spring: false }) };
    say(`snap: resting ${r.on.toFixed(2)}°, from +5° → ${r.left.toFixed(2)}°, from −5° → ${r.right.toFixed(2)}°, no spring from +5° → ${r.none.toFixed(2)}°`);
    expect(Math.abs(r.on - 30)).toBeLessThan(1); expect(Math.abs(r.left - 30)).toBeLessThan(1); expect(Math.abs(r.right + 30)).toBeLessThan(1);
    expect(Math.abs(r.none - 5)).toBeLessThan(1);
  });

  it('cam: the follower rises and falls between the angles the disc\'s offset gives (within 0.5°)', { timeout: 60000 }, () => {
    let lo = 99, hi = -99;
    play(M.camExample(), 3, (s, i) => { const a = ang(s, 'follower'); if (i > 30) { lo = Math.min(lo, a); hi = Math.max(hi, a); } }).dispose();
    let pl = 99, ph = -99; for (let f = 0; f < 360; f++) { const a = M.camFollowerAngle(f); pl = Math.min(pl, a); ph = Math.max(ph, a); }
    say(`cam: follower ${lo.toFixed(2)}…${hi.toFixed(2)}°, geometry ${pl.toFixed(2)}…${ph.toFixed(2)}°`);
    expect(Math.abs(lo - pl)).toBeLessThan(0.5); expect(Math.abs(hi - ph)).toBeLessThan(0.5);
  });

  it('ratchet: the motor turns it the free way; the other way it stops within one tooth, and turns freely with no pawl', { timeout: 60000 }, () => {
    const turn = (o: Parameters<typeof M.ratchetExample>[0]) => { const t = turner('wheel'); play(M.ratchetExample(o), 2, (s) => t.step(s)).dispose(); return t.total; };
    const r = { free: turn({ set: 0.3 }), back: turn({ set: -0.3 }), noPawl: turn({ set: -0.3, pawl: false }) };
    say(`ratchet: free way ${r.free.toFixed(0)}°, back ${r.back.toFixed(1)}°, back with no pawl ${r.noPawl.toFixed(0)}°`);
    expect(r.free).toBeGreaterThan(360); expect(Math.abs(r.back)).toBeLessThan(360 / M.RATCHET.N); expect(r.noPawl).toBeLessThan(-360);
  });

  it('pulleys: 1 kg holds 2 kg still; 1.2 kg lifts it, the load rising half as far as the effort falls (within 5 %)', { timeout: 60000 }, () => {
    const run = (effort: number) => { let y0 = 0, e0 = 0, dy = 0, de = 0; play(M.pulleyExample({ effort }), 0.6, (s, i) => { const y = pos(s, 'load').y, e = pos(s, 'effort').y; if (!i) { y0 = y; e0 = e; } dy = y - y0; de = e - e0; }).dispose(); return { dy, de }; };
    const still = run(1), lift = run(1.2);
    say(`pulleys: 1 kg → load moved ${still.dy.toFixed(2)} mm; 1.2 kg → load up ${lift.dy.toFixed(1)} mm, effort down ${(-lift.de).toFixed(1)} mm`);
    expect(Math.abs(still.dy)).toBeLessThan(2);
    expect(lift.dy).toBeGreaterThan(20); expect(Math.abs(-lift.de / lift.dy - 2)).toBeLessThan(0.1);
  });

  it('gears: 16 teeth drive 32: the big gear turns half as far, the other way (ratio −0.5 within 1 %)', { timeout: 60000 }, () => {
    const g1 = turner('gear1'), g2 = turner('gear2');
    play(M.gearsExample(), 3, (s) => { g1.step(s); g2.step(s); }).dispose();
    say(`gears: small ${g1.total.toFixed(0)}°, big ${g2.total.toFixed(0)}°, ratio ${(g2.total / g1.total).toFixed(4)}`);
    expect(g1.total).toBeGreaterThan(720); expect(Math.abs(g2.total / g1.total + 0.5)).toBeLessThan(0.005);
  });
});
