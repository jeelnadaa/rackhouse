import { describe, expect, it } from 'vitest';
import { hitCushion } from '../src/sim.ts';
import { firstDrop, sin, cos, makeTable, playShot, still, rack8, rack9, rack10, rackSnooker, rng, isFree, isMiscue, tipLimit, Playback, simulate, validShot, G, type BallState, type ShotInput, type Table, type ShotResult } from '../src/index.ts';

const tb = makeTable({ id: '9ft' }), R = tb.ballR;
/** A table with no edges to run into, for clean measurements. */
const open: Table = { ...tb, length: 400, width: 400, rails: [], tips: [], pockets: [] };
const shot = (o: Partial<ShotInput> = {}): ShotInput => ({ aim: { x: 1, y: 0 }, cueSpeed: 2, tip: { side: 0, vertical: 0 }, elevation: 0, cue: 'standard', ...o });
const at = (r: ShotResult, id: number) => r.final.find((b) => b.id === id)!;
const energy = (bs: BallState[], t: Table) => bs.filter((b) => b.motion !== 'pocketed' && b.motion !== 'off').reduce((s, b) => s + 0.5 * t.ballM * (b.vel.x ** 2 + b.vel.y ** 2 + b.vel.z ** 2) + 0.2 * t.ballM * t.ballR ** 2 * (b.spin.x ** 2 + b.spin.y ** 2 + b.spin.z ** 2) + t.ballM * G * b.pos.z, 0);
const randomShot = (r: () => number, max = 5): ShotInput => { const a = r() * 6.283, q = r() * 6.283, o = r() * 0.5; return shot({ aim: { x: Math.cos(a), y: Math.sin(a) }, cueSpeed: 0.2 + r() * max, tip: { side: Math.cos(q) * o, vertical: Math.sin(q) * o }, elevation: r() < 0.3 ? r() * 1.2 : 0.05 }); };
const scatter = (r: () => number, n: number, t = tb) => { const bs: BallState[] = []; while (bs.length < n) { const x = (r() - 0.5) * (t.length - 2 * t.ballR), y = (r() - 0.5) * (t.width - 2 * t.ballR); if (isFree(bs, x, y, t)) bs.push(still(bs.length, x, y)); } return bs; };

describe('maths', () => {
  it('own sine and cosine match the real ones', () => { for (let a = -20; a < 20; a += 0.0137) { expect(sin(a)).toBeCloseTo(Math.sin(a), 13); expect(cos(a)).toBeCloseTo(Math.cos(a), 13); } });
  it('finds the first time a curve drops below zero', () => {
    const r = rng(5); let found = 0;
    for (let k = 0; k < 4000; k++) {
      const c = [r() * 2, (r() - 0.5) * 6, (r() - 0.5) * 8, (r() - 0.5) * 6, (r() - 0.2) * 3], f = (t: number) => (((c[4] * t + c[3]) * t + c[2]) * t + c[1]) * t + c[0];
      const got = firstDrop([...c], 4, 3, 0); let slow = Infinity; for (let t = 0; t <= 3; t += 0.0005) if (f(t) < 0) { slow = t; break; }
      if (slow < Infinity) { found++; expect(got).toBeLessThanOrEqual(slow + 1e-9); expect(got).toBeGreaterThan(slow - 0.0011); } else if (got < Infinity) expect(Math.abs(f(got))).toBeLessThan(1e-9);
    }
    expect(found).toBeGreaterThan(1000);
  });
  it('uses no functions that browsers may round differently', async () => {
    const fs = await import('node:fs'), dir = new URL('../src/', import.meta.url);
    for (const f of fs.readdirSync(dir)) { const s = fs.readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, ''); expect([...s.matchAll(/Math\.(\w+)/g)].map((m) => m[1]).filter((m) => !['sqrt', 'imul'].includes(m)), f).toEqual([]); expect(s.replace(/\/\*[\s\S]*?\*\//g, ''), `${f} must not use **`).not.toContain('**'); }
  });
});

describe('one ball', () => {
  it('a sliding ball starts rolling at 5/7 of its speed', () => {
    const r = playShot([still(0, 0, 0)], shot(), open), first = r.segments[0], roll = r.segments.find((s) => s.motion === 2)!;
    expect(roll.v[0] / first.v[0]).toBeCloseTo(5 / 7, 6); expect(roll.t).toBeCloseTo((2 * first.v[0]) / (7 * open.muSlide * G), 6);
  });
  it('rolls v²/2μg', () => { const v = 1.4, r = simulate([{ ...still(0, 0, 0), vel: { x: v, y: 0, z: 0 }, spin: { x: 0, y: v / R, z: 0 }, motion: 'rolling' }], open); expect(r.final[0].pos.x).toBeCloseTo((v * v) / (2 * open.muRoll * G), 4); });
  it('follow goes further than centre, draw less', () => { const d = (v: number) => at(playShot([still(0, 0, 0)], shot({ tip: { side: 0, vertical: v } }), open), 0).pos.x; expect(d(0.35)).toBeGreaterThan(d(0)); expect(d(-0.35)).toBeLessThan(d(0)); });
  it('a level cue with side spin runs straight apart from squirt, away from the side struck', () => { const p = at(playShot([still(0, 0, 0)], shot({ tip: { side: 0.4, vertical: 0 } }), open), 0).pos; expect(p.y).toBeGreaterThan(0); expect(p.y / p.x).toBeCloseTo(0.02, 2); });
  it('squirt does not depend on speed', () => { const s = (v: number) => { const q = playShot([still(0, 0, 0)], shot({ cueSpeed: v, tip: { side: 0.4, vertical: 0 } }), open).segments[0].v; return q[1] / q[0]; }; expect(s(1)).toBeCloseTo(s(5), 9); });
  it('a raised cue with side spin curves the ball, and both ways', () => {
    for (const side of [0.4, -0.4]) { const r = playShot([still(0, 0, 0)], shot({ elevation: 1.15, cueSpeed: 3.4, tip: { side, vertical: -0.12 } }), open), p = new Playback(r, open); const early = p.at(0, 0.12)!, end = at(r, 0).pos; const bend = end.y / end.x - early.y / early.x; expect(Math.sign(bend)).toBe(-Math.sign(side)); expect(Math.abs(bend)).toBeGreaterThan(0.15); }
  });
  it('speeds follow published bands', () => { const v = (c: 'standard' | 'break', s: number) => Math.hypot(...playShot([still(0, 0, 0)], shot({ cue: c, cueSpeed: s }), open).segments[0].v); expect(v('standard', 5.2)).toBeGreaterThan(4.5); expect(v('standard', 5.2)).toBeLessThan(7.5); expect(v('break', 9.2)).toBeGreaterThan(11); expect(v('break', 9.2)).toBeLessThan(14); });
});

describe('two balls', () => {
  it('stop shot: the cue ball stops at the contact point', () => {
    // Enough draw to be sliding without spin on arrival
    let best = 9; for (let v = -0.4; v < 0; v += 0.002) { const r = playShot([still(0, 0, 0), still(1, 0.7, 0)], shot({ cueSpeed: 2.2, tip: { side: 0, vertical: v } }), open), d = Math.abs(at(r, 0).pos.x - (0.7 - 2 * R)); if (d < best) best = d; } expect(best).toBeLessThan(0.005);
  });
  it('stun: the balls part at close to 90°', () => {
    const cut = 0.5, b = still(1, 1, 0), x = 1 - 2 * R * Math.cos(cut), y = -2 * R * Math.sin(cut);
    const r = simulate([{ ...still(0, x - 0.0005, y), vel: { x: 3, y: 0, z: 0 }, motion: 'sliding' }, b], open), s0 = r.segments.filter((s) => s.ball === 0)[1].v, s1 = r.segments.filter((s) => s.ball === 1)[1].v;
    const ang = (Math.acos((s0[0] * s1[0] + s0[1] * s1[1]) / Math.hypot(s0[0], s0[1]) / Math.hypot(s1[0], s1[1])) * 180) / Math.PI; expect(ang).toBeGreaterThan(84); expect(ang).toBeLessThan(91);
  });
  it('a rolling cue ball turns about 30-35° on a half-ball hit', () => {
    const v = 2, y = R, x = 1 - Math.sqrt(4 * R * R - y * y); const r = simulate([{ ...still(0, x - 0.001, -y), vel: { x: v, y: 0, z: 0 }, spin: { x: 0, y: v / R, z: 0 }, motion: 'rolling' }, still(1, 1, 0)], open), roll = r.segments.filter((s) => s.ball === 0 && s.motion === 2 && s.t > 0.01)[0].v; const a = Math.abs((Math.atan2(roll[1], roll[0]) * 180) / Math.PI); expect(a).toBeGreaterThan(29); expect(a).toBeLessThan(37);
  });
  it('follow and draw send the cue ball on and back, more with more spin', () => {
    const d = (v: number) => at(playShot([still(0, 0, 0), still(1, 0.5, 0)], shot({ cueSpeed: 2.5, tip: { side: 0, vertical: v } }), open), 0).pos.x - (0.5 - 2 * R);
    expect(d(0.4)).toBeGreaterThan(d(0.2)); expect(d(0.2)).toBeGreaterThan(0.05); expect(d(-0.45)).toBeLessThan(-0.05); expect(d(-0.45)).toBeLessThan(d(-0.3));
  });
  it('cut shots are thrown a little, up to about 6°, and outside spin cancels it', () => {
    const cut = (30 * Math.PI) / 180, thrown = (spin: number) => { const s = simulate([{ ...still(0, 1 - 2 * R * Math.cos(cut) - 0.0003, -2 * R * Math.sin(cut)), vel: { x: 1, y: 0, z: 0 }, spin: { x: 0, y: 0, z: spin }, motion: 'sliding' }, still(1, 1, 0)], open).segments.filter((q) => q.ball === 1)[1].v; return ((cut - Math.atan2(s[1], s[0])) * 180) / Math.PI; };
    expect(thrown(0)).toBeGreaterThan(0.5); expect(thrown(0)).toBeLessThan(6); expect(Math.abs(thrown(0.5 / R))).toBeLessThan(0.5);
  });
});

describe('cushions', () => {
  const bank = (spin: number, v = 2) => { const r = simulate([{ ...still(0, 0.25, 0), vel: { x: v * 0.6, y: v * 0.8, z: 0 }, spin: { x: (-v * 0.8) / R, y: (v * 0.6) / R, z: spin }, motion: 'rolling' }], tb, { stop: (e) => e.type === 'cushion' }), b = r.final[0]; return b.vel.x / -b.vel.y; };
  it('running side widens the angle, check side narrows it', () => { /* moving right into the top cushion, right-hand side is running */ expect(bank(40)).toBeGreaterThan(bank(0)); expect(bank(-40)).toBeLessThan(bank(0)); });
  it('gives back a realistic share of speed', () => { const v = 2, r = simulate([{ ...still(0, 0.4, 0), vel: { x: 0, y: v, z: 0 }, spin: { x: -v / R, y: 0, z: 0 }, motion: 'rolling' }], { ...tb, length: 40 }), hit = r.events.find((e) => e.type === 'cushion')!, after = r.segments.filter((s) => s.t > hit.t && s.motion === 2)[0].v; const share = Math.abs(after[1]) / v; expect(share).toBeGreaterThan(0.45); expect(share).toBeLessThan(0.75); });
  it('a hard lag travels a sensible number of table lengths', () => { const go = (v: number) => { const r = playShot([still(0, -0.9, 0.2)], shot({ cueSpeed: v }), tb); return r.events.filter((e) => e.type === 'cushion').length; }; expect(go(1.2)).toBeGreaterThanOrEqual(1); expect(go(1.2)).toBeLessThanOrEqual(3); expect(go(5.2)).toBeGreaterThanOrEqual(4); expect(go(5.2)).toBeLessThanOrEqual(8); });
});

describe('pockets', () => {
  it('straight shots drop in every pocket', () => { for (const p of tb.pockets) { const x = p.mouthX - p.dirX * 0.4, y = p.mouthY - p.dirY * 0.4, r = simulate([{ ...still(1, x, y), vel: { x: p.dirX * 1.2, y: p.dirY * 1.2, z: 0 }, motion: 'sliding' }], tb); expect(r.final[0].motion).toBe('pocketed'); } });
  const corner = tb.pockets.find((q) => q.corner && q.dirX > 0 && q.dirY > 0)!;
  /** Roll a ball at the corner, off the true line by `off` metres and turned by `turn` radians. */
  const roll = (v: number, off = 0, turn = 0, p = corner, d = 0.6) => { const c = Math.cos(turn), s = Math.sin(turn), dx = p.dirX * c - p.dirY * s, dy = p.dirX * s + p.dirY * c, x = p.mouthX - dx * d - p.dirY * off, y = p.mouthY - dy * d + p.dirX * off; return simulate([{ ...still(1, x, y), vel: { x: dx * v, y: dy * v, z: 0 }, spin: { x: (-dy * v) / R, y: (dx * v) / R, z: 0 }, motion: 'rolling' }], tb); };
  it('a perfect line drops at every speed, soft to very hard', () => { for (let v = 0.45; v < 8; v += 0.15) for (const p of tb.pockets) expect(roll(v, 0, 0, p).final[0].motion, `speed ${v}`).toBe('pocketed'); });
  it('a ball that is hit too softly can stop on the edge of the pocket', () => {
    let hanging = 0; for (let v = 0.3; v < 0.6; v += 0.0005) { const b = roll(v).final[0], gap = Math.hypot(b.pos.x - corner.x, b.pos.y - corner.y) - corner.r; if (b.motion === 'still' && gap >= 0 && gap < 0.012) hanging++; } expect(hanging).toBeGreaterThan(3);
  });
  it('a pocket plays smaller the harder you hit, most of all along the rail', () => {
    // width in mm of the lines that drop, coming straight in and coming along the cushion
    const width = (v: number, turn: number) => { let n = 0; for (let k = -56; k <= 56; k++) { const c = Math.cos(turn), q = Math.sin(turn), dx = corner.dirX * c - corner.dirY * q, dy = corner.dirX * q + corner.dirY * c, o = k * 0.001; if (simulate([{ ...still(1, corner.mouthX - dx * 0.45 - dy * o, corner.mouthY - dy * 0.45 + dx * o), vel: { x: dx * v, y: dy * v, z: 0 }, spin: { x: (-dy * v) / R, y: (dx * v) / R, z: 0 }, motion: 'rolling' }], tb).final[0].motion === 'pocketed') n++; } return n; };
    const straight = [width(0.9, 0), width(7, 0)], rail = [width(0.9, 0.65), width(5, 0.65)]; console.log('pocket width mm: straight soft/hard', straight, 'along the rail', rail);
    expect(straight[0]).toBeGreaterThan(56); expect(straight[0]).toBeLessThan(80); expect(straight[1]).toBeLessThan(straight[0] - 8); expect(rail[1]).toBeLessThan(rail[0] * 0.6); expect(rail[1]).toBeGreaterThan(5);
  });
  it('a hard ball can go over the edge, hit the jaws and come back onto the table', () => {
    let out = 0; for (let k = -36; k <= 36; k++) for (const v of [3, 4, 5, 6, 7]) for (const turn of [-0.08, 0, 0.08]) { const r = roll(v, k * 0.001, turn); if (r.events.some((e) => e.type === 'rattle')) { out++; const e = r.events.findIndex((q) => q.type === 'rattle'); expect(r.events.slice(0, e).some((q) => q.type === 'cushion' || q.type === 'liner')).toBe(true); } } console.log('came back out', out, 'of 1095'); expect(out).toBeGreaterThan(5); expect(out).toBeLessThan(400);
  });
  it('tight pockets accept less than forgiving ones', () => { const width = (cut: 'tight' | 'forgiving') => { const t = makeTable({ pockets: cut }), p = t.pockets[5]; let n = 0; for (let k = -60; k <= 60; k++) { const o = k * 0.001; if (simulate([{ ...still(1, p.mouthX - p.dirX * 0.5 - p.dirY * o, p.mouthY - p.dirY * 0.5 + p.dirX * o), vel: { x: p.dirX * 1.5, y: p.dirY * 1.5, z: 0 }, motion: 'sliding' }], t).final[0].motion === 'pocketed') n++; } return n; }; expect(width('forgiving')).toBeGreaterThan(width('tight') + 5); });
});

describe('jumps, massé and miscues', () => {
  it('a 45° cue at two-thirds power clears a ball 30 cm away', () => { const r = playShot([still(0, 0, 0), still(1, 0.3, 0)], shot({ elevation: Math.PI / 4, cueSpeed: 3.5, cue: 'jump' }), open); expect(r.events.some((e) => e.type === 'ball')).toBe(false); expect(at(r, 0).pos.x).toBeGreaterThan(0.6); });
  it('the same shot with a level cue hits it', () => expect(playShot([still(0, 0, 0), still(1, 0.3, 0)], shot({ cueSpeed: 3.5 }), open).events[0]?.type).toBe('ball'));
  it('massé goes around a blocking ball on either side', () => { for (const s of [1, -1]) { const block = still(1, 0.3, 0); let ok = false; for (let a = 0; a < 0.5 && !ok; a += 0.01) for (const sp of [3, 3.8, 4.6]) { const r = playShot([still(0, 0, 0), block], shot({ aim: { x: Math.cos(a), y: s * Math.sin(a) }, elevation: 1.2, cueSpeed: sp, tip: { side: s * 0.42, vertical: -0.1 } }), open), end = at(r, 0).pos; if (!r.events.some((e) => e.type === 'ball') && end.x > 0.4 && s * end.y < 0.02) { ok = true; break; } } expect(ok).toBe(true); } });
  it('a bare tip slips where a chalked one holds', () => { const s = shot({ tip: { side: 0.45, vertical: 0 } }); expect(isMiscue(s, 1)).toBe(false); expect(isMiscue(s, 0)).toBe(true); expect(tipLimit(1)).toBeCloseTo(0.514, 2); expect(tipLimit(0)).toBeCloseTo(0.33, 2); });
  it('refuses impossible shots', () => { for (const bad of [{ cueSpeed: 99 }, { cueSpeed: NaN }, { cueSpeed: -1 }, { aim: { x: 3, y: 0 } }, { tip: { side: 0.9, vertical: 0 } }, { elevation: 2 }, { cue: 'laser' as never }, { cueBall: { x: Infinity, y: 0 } }]) expect(validShot(shot(bad))).toBe(false); expect(validShot(shot())).toBe(true); });
});

describe('hard cases', () => {
  const each = (n: number, go: (seed: number) => void) => { for (let i = 0; i < n; i++) go(i); };
  it('energy never rises and balls never overlap, in 2,000 random shots', () => {
    each(2000, (i) => {
      const r = rng(i + 1), bs = scatter(r, 2 + ((r() * 14) | 0)), s = randomShot(r), res = playShot(bs, s, tb), pb = new Playback(res, tb), ids = bs.map((b) => b.id);
      let last = Infinity; const times = [0, ...res.events.map((e) => e.t + 1e-9)].slice(0, 60);
      for (const t of times) {
        const ps = ids.map((id) => pb.at(id, t)!).filter((p) => p.motion < 6); const e = ps.reduce((q, p) => q + 0.5 * tb.ballM * (p.vx ** 2 + p.vy ** 2 + p.vz ** 2) + 0.2 * tb.ballM * R * R * (p.wx ** 2 + p.wy ** 2 + p.wz ** 2) + tb.ballM * G * (p.z + R), 0);
        expect(e).toBeLessThanOrEqual(last * (1 + 1e-6) + 2e-6); last = e;
        for (let a = 0; a < ps.length; a++) for (let b = a + 1; b < ps.length; b++) expect(Math.hypot(ps[a].x - ps[b].x, ps[a].y - ps[b].y, ps[a].z - ps[b].z)).toBeGreaterThan(2 * R - 1e-6);
      }
      expect(energy(res.final, tb)).toBeLessThan(1e-9); expect(res.count).toBeLessThan(6000);
    });
  });
  it('every ball ends on the table, in a pocket, or is reported off it', () => {
    each(1500, (i) => { const r = rng(9000 + i), t = makeTable({ id: (['7ft', '8ft', '9ft', 'snooker'] as const)[i % 4], pockets: (['tight', 'standard', 'forgiving'] as const)[i % 3] }), res = playShot(scatter(r, 6, t), { ...randomShot(r, 8), cue: 'break' }, t); for (const b of res.final) if (b.motion === 'still') { expect(Math.abs(b.pos.x)).toBeLessThan(t.length / 2 + 0.05); expect(Math.abs(b.pos.y)).toBeLessThan(t.width / 2 + 0.05); } });
  });
  it('breaks spread the rack, differ by seed, and repeat exactly', () => {
    const go = (seed: number) => playShot(rack8(tb, seed), shot({ cue: 'break', cueSpeed: 8.5, aim: { x: 1, y: 0.004 / Math.hypot(1, 0.004) } }), tb); let railed = 0, potted = 0; const seen = new Set<string>();
    each(200, (i) => { const r = go(i); seen.add(r.checksum); railed += new Set(r.events.filter((e) => e.type === 'cushion' && e.ball > 0).map((e) => (e as { ball: number }).ball)).size; potted += r.events.filter((e) => e.type === 'pocket' && e.ball > 0).length; expect(go(i).checksum).toBe(r.checksum); });
    expect(seen.size).toBe(200); expect(railed / 200).toBeGreaterThan(6); expect(potted / 200).toBeGreaterThan(0.5); expect(potted / 200).toBeLessThan(4);
  });
  it('the order balls are given in makes no difference', () => { const bs = rack9(tb, 3), s = shot({ cue: 'break', cueSpeed: 8 }); expect(playShot([...bs].reverse(), s, tb).checksum).toBe(playShot(bs, s, tb).checksum); });
  it('frozen balls and balls against cushions do not get stuck', () => { const row = [still(0, -0.5, 0), ...[0, 1, 2, 3, 4].map((k) => still(k + 1, k * 2 * R, 0)), still(9, tb.length / 2 - R * 0.963, 0.3), still(10, tb.length / 2 - R * 0.963, 0.3 + 2 * R)]; for (const v of [0.3, 1, 3, 5]) for (const y of [0, 0.01, 0.2]) { const r = playShot(row, shot({ cueSpeed: v, aim: { x: 1 / Math.hypot(1, y), y: y / Math.hypot(1, y) }, tip: { side: 0.1, vertical: 0.4 } }), tb); expect(r.count).toBeLessThan(5000); expect(energy(r.final, tb)).toBeLessThan(1e-9); } });
  it('a ball hopping past the point of a pocket jaw does not stick to it', () => { for (const t of [tb, makeTable({ id: '7ft', pockets: 'tight' })]) { const r = rng(t === tb ? 31 : 32); let most = 0; for (let k = 0; k < 1500; k++) { const bs = scatter(r, 6, t), a = r() * 6.283, q = r() * 6.283, o = r() * 0.5; most = Math.max(most, playShot(bs, shot({ aim: { x: Math.cos(a), y: Math.sin(a) }, cueSpeed: 0.2 + r() * 5, tip: { side: Math.cos(q) * o, vertical: Math.sin(q) * o }, elevation: r() * 0.5 }), t).count); } expect(most).toBeLessThan(3000); } });
  it('racks never overlap', () => { for (const bs of [rack8(tb, 1), rack9(tb, 2), rack10(tb, 3)]) for (const b of bs) expect(isFree(bs, b.pos.x, b.pos.y, tb, b.id)).toBe(true); const sn = makeTable({ id: 'snooker' }), s = rackSnooker(sn, 4); expect(s.length).toBe(22); for (const b of s) expect(isFree(s, b.pos.x, b.pos.y, sn, b.id)).toBe(true); });
  it('is fast enough', () => { const r = rng(77), games = Array.from({ length: 60 }, () => scatter(r, 12)), t0 = performance.now(); for (const g of games) playShot(g, randomShot(r), tb); const usual = (performance.now() - t0) / 60; const t1 = performance.now(); for (let i = 0; i < 20; i++) playShot(rack8(tb, i), shot({ cue: 'break', cueSpeed: 9 }), tb); const brk = (performance.now() - t1) / 20; console.log(`typical shot ${usual.toFixed(2)} ms, break ${brk.toFixed(2)} ms`); expect(usual).toBeLessThan(10); expect(brk).toBeLessThan(50); });
});

describe('spin, checked against the formulas for a sliding ball', () => {
  // On the cloth: speed falls by μg, and spin turns forward by 5μg/2, until the ball rolls. All as speeds at the ball's edge.
  // A ball with more topspin than a rolling one is pushed forward instead, so the sign depends on which is faster.
  const mu = open.muSlide * G, arrive = (v0: number, w0: number, d: number) => { const sg = v0 > w0 ? 1 : -1, tRoll = (2 * Math.abs(v0 - w0)) / (7 * mu), dRoll = v0 * tRoll - (sg * mu * tRoll * tRoll) / 2; if (dRoll > d) { const v = Math.sqrt(v0 * v0 - 2 * sg * mu * d); return { v, w: w0 + 2.5 * (v0 - v) }; } const vr = v0 - sg * mu * tRoll, v = Math.sqrt(Math.max(0, vr * vr - 2 * open.muRoll * G * (d - dRoll))); return { v, w: v }; };
  // Ball on ball: friction falls with speed and takes some of the spin. The law is the engine's own, so this checks the working. The throw test above checks the law.
  const afterHit = (v: number, w: number) => { const jn = (v * (1 + open.eBall)) / 2, s = Math.abs(w), jt = Math.min((0.03 + 0.05 / (1 + 1.2 * s * s)) * jn, s / 7); return { v: v - jn, w: w - Math.sign(w) * 2.5 * jt }; };
  const play = (tip: number, speed: number, gap: number) => { const r = playShot([still(0, 0, 0), still(1, gap + 2 * R, 0)], shot({ cueSpeed: speed, tip: { side: 0, vertical: tip } }), open), pb = new Playback(r, open), hit = r.events.find((e) => e.type === 'ball')?.t, s0 = r.segments.find((s) => s.ball === 0)!, a = pb.at(0, (hit ?? r.duration) - 1e-6)!; return { short: hit === undefined, v0: s0.v[0], w0: s0.w[1] * R, v: a.vx, w: a.wy * R, end: at(r, 0).pos.x - a.x }; };
  it('speed and spin on arrival are right for 60 shots: five tips, four speeds, three distances', () => { for (const tip of [-0.49, -0.3, 0, 0.3, 0.49]) for (const speed of [1.2, 2, 3, 4.5]) for (const gap of [0.2, 0.5, 1]) { const p = play(tip, speed, gap), e = arrive(p.v0, p.w0, gap), at_ = `tip ${tip}, ${speed} m/s, ${gap} m`; expect(p.w0 / p.v0, at_).toBeCloseTo(2.5 * tip, 1); expect(p.short, `${at_}: stops short only when the formula says so`).toBe(e.v === 0); expect(p.v, at_).toBeCloseTo(e.v, 1); expect(p.w, at_).toBeCloseTo(e.w, 1); } });
  it('the cue ball then follows or draws the distance the formulas give', () => { for (const [tip, speed, gap] of [[-0.49, 2, 0.3], [-0.49, 3, 0.5], [-0.49, 4, 1], [-0.3, 3, 0.3], [0.49, 2, 0.3], [0.49, 3, 0.8], [0.3, 4, 0.3]] as const) { const p = play(tip, speed, gap), { v: after, w } = afterHit(p.v, p.w), roll = (5 * after + 2 * w) / 7, way = Math.sign(roll), slide = ((after + roll) / 2) * (Math.abs(roll - after) / mu), want = slide + (way * roll * roll) / (2 * open.muRoll * G); expect(Math.sign(p.end), `tip ${tip} ${speed}`).toBe(way); expect(Math.abs(p.end - want) / Math.abs(want), `tip ${tip}, ${speed} m/s, ${gap} m: ${p.end.toFixed(2)} m, formula ${want.toFixed(2)} m`).toBeLessThan(0.05); } });
  it('more low spin always comes back further, and soft shots from far lose it on the way', () => { const back = [-0.1, -0.2, -0.3, -0.4, -0.49].map((t) => play(t, 3.2, 0.4).end); for (let i = 1; i < back.length; i++) expect(back[i]).toBeLessThan(back[i - 1]); expect(back.at(-1)!).toBeLessThan(-0.5); expect(play(-0.49, 1.4, 1).short).toBe(false); expect(play(-0.49, 1.4, 1).end).toBeGreaterThan(-0.01); });
  it('left and right are mirror images, off the cushion and through the air of a raised cue', () => { const end = (side: number, elevation: number, aim: number) => { const t = makeTable({ id: '9ft' }), r = playShot([still(0, 0.3, 0)], shot({ cueSpeed: 2.4, elevation, aim: { x: Math.sin(aim), y: Math.cos(aim) }, tip: { side, vertical: 0 } }), t), c = r.events.filter((e) => e.type === 'cushion'); return new Playback(r, t).at(0, (c[1]?.t ?? r.duration) - 1e-4)!.x - 0.3; }; /* where it reaches the second cushion */ expect(end(0.4, 0.03, 0)).toBeCloseTo(-end(-0.4, 0.03, 0), 6); expect(end(0.4, 0.03, 0)).toBeGreaterThan(0.4); expect(end(0.2, 0.03, 0)).toBeGreaterThan(0.2); expect(end(0.2, 0.03, 0)).toBeLessThan(end(0.4, 0.03, 0)); expect(end(0, 0.03, 0)).toBeCloseTo(0, 6); const curve = (side: number) => { const r = playShot([still(0, 0, 0)], shot({ cueSpeed: 2.5, elevation: 0.6, tip: { side, vertical: 0 } }), open); return at(r, 0).pos.y; }; expect(curve(0.4)).toBeCloseTo(-curve(-0.4), 6); expect(Math.abs(curve(0.4))).toBeGreaterThan(0.03); });
});

describe('cushions, checked against a slow and careful version of the same impact', () => {
  type S = { v: number[]; w: number[] }; const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // Mathavan, Jackson and Parkin (2010): cushion and slate both act for as long as the ball is pressed in. Written separately from the game's, with 50 times as many steps.
  const careful = (s0: S): S => { const v = [...s0.v], w = [...s0.w], sin = tb.noseH / R - 1, c = Math.sqrt(1 - sin * sin), n = [0, -c, -sin], rI = [0, R * c, R * sin], rC = [0, 0, -R], push = (J: number[], r: number[]) => { const t = cross(r, J); for (let i = 0; i < 3; i++) { v[i] += J[i]; w[i] += (2.5 * t[i]) / (R * R); } }, dP = -dot(v, n) / 2000; let W = 0, back = 0, out = false; while (true) { const vn = -dot(v, n); if (vn <= 0) out = true; if (out && back >= tb.eCushion ** 2 * W) break; const s = cross(w, rI).map((x, i) => x + v[i]), q = dot(s, n), t = s.map((x, i) => x - q * n[i]), m = Math.hypot(...t), J = n.map((x, i) => x * dP - (m > 1e-6 ? (tb.muCushion * dP * t[i]) / m : 0)), g = cross(w, rC).map((x, i) => x + v[i]), l = Math.hypot(g[0], g[1]), N = Math.max(0, -J[2]); push(J, rI); if (l > 1e-6) push([(-tb.muSlide * N * g[0]) / l, (-tb.muSlide * N * g[1]) / l, 0], rC); v[2] = 0; const work = ((vn - dot(v, n)) / 2) * dP; if (out) back -= work; else W += work; } return { v, w }; };
  const game = (s: S): S => { const b = { m: 2, z: 0, vx: s.v[0], vy: s.v[1], vz: 0, wx: s.w[0], wy: s.w[1], wz: s.w[2] }; hitCushion(b, 0, -1, tb, false); return { v: [b.vx, b.vy, b.vz], w: [b.wx, b.wy, b.wz] }; };
  const into = (V: number, deg: number, side: number, roll = 1): S => { const a = (deg * Math.PI) / 180, x = V * Math.sin(a), y = V * Math.cos(a); return { v: [x, y, 0], w: [(-y * roll) / R, (x * roll) / R, (2.5 * V * side) / R] }; };
  it('speed, direction and spin agree within 1% for 140 bounces', () => { for (const V of [0.4, 1, 2]) for (const deg of [0, 15, 30, 45, 60, 75]) for (const side of [-0.4, -0.2, 0, 0.2, 0.4]) for (const roll of deg === 30 || deg === 0 ? [1, 0, -1] : [1]) { const s = into(V, deg, side, roll), a = game(s), b = careful(s), what = `${V} m/s, ${deg}°, side ${side}, roll ${roll}`; for (let i = 0; i < 2; i++) expect(Math.abs(a.v[i] - b.v[i]) / V, what).toBeLessThan(0.01); for (let i = 0; i < 3; i++) expect((Math.abs(a.w[i] - b.w[i]) * R) / V, what).toBeLessThan(0.015); } });
  it('straight in and rolling, it keeps 0.6 to 0.9 of its speed at first, and about half once it rolls again', () => { const s = into(1.5, 0, 0), a = game(s), roll = (5 * a.v[1] - 2 * R * a.w[0]) / 7; expect(-a.v[1] / 1.5).toBeGreaterThan(0.6); expect(-a.v[1] / 1.5).toBeLessThan(0.9); expect(-roll / 1.5).toBeGreaterThan(0.45); expect(-roll / 1.5).toBeLessThan(0.6); });
  it('across the table: harder comes off shorter, running side opens the angle, check side closes it', () => { const angle = (speed: number, side: number) => { const r = playShot([still(0, -1, -0.45)], shot({ aim: { x: 0.5, y: Math.sqrt(0.75) }, cueSpeed: speed, elevation: 0.035, tip: { side, vertical: 0 } }), tb), pb = new Playback(r, tb), c = r.events.filter((e) => e.type === 'cushion'), a = pb.at(0, c[0].t)!, b = pb.at(0, (c[1]?.t ?? r.duration) - 1e-4)!; return (Math.atan2(b.x - a.x, a.y - b.y) * 180) / Math.PI; }; expect(angle(4.5, 0)).toBeLessThan(angle(1.6, 0) - 4); for (const v of [1.6, 2.4, 3.6]) { expect(angle(v, 0.3), `running at ${v}`).toBeGreaterThan(angle(v, 0) + 8); expect(angle(v, -0.3), `check at ${v}`).toBeLessThan(angle(v, 0) - 4); } });
});
