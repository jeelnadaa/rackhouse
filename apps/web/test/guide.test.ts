import { describe, expect, it } from 'vitest';
import { CUES, makeTable, Playback, playShot, rng, still } from '@rackhouse/physics';
import { guideFor, powerToSpeed, speedToPower } from '../src/game/guide.ts';
const tb = makeTable({ id: '9ft' }), R = tb.ballR;
type P = { x: number; y: number };
const off = (q: P, a: P, b: P) => { const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / l)) : 0; return Math.hypot(q.x - a.x - k * dx, q.y - a.y - k * dy); };
describe('guidelines', () => {
  it('lie on the paths the balls really take, for 200 shots with every kind of spin, power and cut', () => {
    const r = rng(41); let seen = 0;
    for (let i = 0; i < 200; i++) {
      const c = { x: -0.9 + r() * 0.6, y: (r() - 0.5) * 0.8 }, o = { x: 0.1 + r() * 0.7, y: (r() - 0.5) * 0.8 }, a = Math.atan2(o.y - c.y, o.x - c.x) + Math.asin(((r() - 0.5) * 3.4 * R) / Math.hypot(o.x - c.x, o.y - c.y)), power = 0.1 + r() * 0.9, bs = [still(0, c.x, c.y), still(1, o.x, o.y)];
      const shot = { aim: { x: Math.cos(a), y: Math.sin(a) }, cueSpeed: powerToSpeed(power, CUES.standard.maxSpeed), tip: { side: (r() - 0.5) * 0.7, vertical: (r() - 0.5) * 0.7 }, elevation: 0.035 + r() * 0.2, cue: 'standard' as const }, g = guideFor(bs, shot, tb, 1, 'Full', null)!, real = playShot(bs, shot, tb, 1), pb = new Playback(real, tb), hit = real.events.find((e) => e.type === 'ball'); expect(!!g.ghost, `shot ${i}`).toBe(!!hit && !real.events.filter((e) => e.type === 'cushion' && e.ball === 0 && e.t < hit.t)[1]); if (!g.ghost || !hit) continue; seen++;
      const at = pb.at(0, hit.t - 1e-7)!; expect(Math.hypot(at.x - g.ghost.x, at.y - g.ghost.y)).toBeLessThan(1e-6); expect(Math.hypot(at.x - o.x, at.y - o.y, at.z), 'the ghost ball touches the ball, even in a small hop').toBeCloseTo(2 * R, 5);
      g.paths.forEach((p, k) => { const ball = k === 1 ? 1 : 0, from = k ? hit.t : 0, to = k ? real.duration : hit.t, pts: P[] = [], times = [to - 1e-7, ...real.segments.filter((s) => s.ball === ball && s.t > from && s.t < to).flatMap((s) => [s.t - 1e-9, s.t])]; for (let t = from; t < to; t += 0.004) times.push(t); /* with the exact moment of every bounce, so corners are not cut */ for (const t of times.sort((a, b) => a - b)) { const q = pb.at(ball, t); if (q) pts.push({ x: q.x, y: q.y }); } for (const q of p.pts) { let d = 9; for (let j = 1; j < pts.length; j++) d = Math.min(d, off(q, pts[j - 1], pts[j])); expect(d, `shot ${i} line ${k}`).toBeLessThan(0.001); } });
    }
    expect(seen).toBeGreaterThan(150);
  });
  it('power and speed turn into each other exactly', () => { for (let p = 0.01; p <= 1; p += 0.01) expect(speedToPower(powerToSpeed(p, 5.2), 5.2)).toBeCloseTo(p, 9); });
});
