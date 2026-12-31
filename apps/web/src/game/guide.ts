import { Playback, playShot, type ShotInput, type Table, type BallState } from '@rackhouse/physics';
import type { GuideData, GuidePath } from '../scene/guide3d.ts';
import type { GuideLevel } from './settings.ts';

/** Lines come from the real simulation, so spin, squirt and jumps all show. */
export function guideFor(balls: BallState[], shot: ShotInput, tb: Table, chalk: number, level: GuideLevel, legal: number[] | null, stretch = 1): GuideData | null {
  if (level === 'Off') return null;
  const r = playShot(balls, shot, tb, chalk, { maxTime: 14, maxEvents: 220 }), pb = new Playback(r, tb), hit = r.events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0)) as { t: number; a: number; b: number } | undefined, tHit = hit?.t ?? Infinity, first = hit ? (hit.a === 0 ? hit.b : hit.a) : null, paths: GuidePath[] = [];
  const cushions = (b: number, from: number) => r.events.filter((e) => e.type === 'cushion' && e.ball === b && e.t > from && !e.jaw).map((e) => e.t), gone = (b: number) => r.events.find((e) => (e.type === 'pocket' || e.type === 'off') && e.ball === b)?.t ?? Infinity;
  const trace = (b: number, t0: number, t1: number, maxLen: number) => { const pts: GuidePath['pts'] = []; let len = 0; const marks = [t0, t1, ...r.segments.filter((s) => s.ball === b && s.t > t0 && s.t < t1).map((s) => s.t)].sort((a, c) => a - c); for (let i = 0; i < marks.length - 1; i++) { const n = Math.max(1, Math.min(40, Math.ceil((marks[i + 1] - marks[i]) / 0.02))); for (let k = i ? 1 : 0; k <= n; k++) { const p = pb.at(b, marks[i] + ((marks[i + 1] - marks[i]) * k) / n - (k === n ? 1e-9 : 0)); if (!p) continue; const q = pts[pts.length - 1]; if (q) { const d = Math.hypot(p.x - q.x, p.y - q.y); if (d < 1e-5) continue; if (len + d >= maxLen) { const f = (maxLen - len) / d; pts.push({ x: q.x + (p.x - q.x) * f, y: q.y + (p.y - q.y) * f, z: Math.max(0, p.z) }); return pts; } len += d; } pts.push({ x: p.x, y: p.y, z: Math.max(0, p.z) }); } } return pts; };
  const air = r.events.find((e) => e.type === 'land' && e.ball === 0 && e.t < tHit) as { x: number; y: number; speed: number } | undefined, stopT = Math.min(tHit, gone(0), r.duration), banks = cushions(0, 0).filter((t) => t < stopT), before = Math.min(stopT, banks[level === 'Extended' ? 2 : 1] ?? Infinity);
  const way = trace(0, 0, before, 9), over = way.some((q) => q.z! > 0.002) ? balls.find((b) => b.id && b.id !== first && b.motion !== 'pocketed' && b.motion !== 'off' && way.some((q, i) => { const p = way[i - 1]; if (!p || Math.max(q.z!, p.z!) < 0.002) return false; const dx = q.x - p.x, dy = q.y - p.y, k = Math.max(0, Math.min(1, ((b.pos.x - p.x) * dx + (b.pos.y - p.y) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(p.x + dx * k - b.pos.x, p.y + dy * k - b.pos.y) < 1.7 * tb.ballR; }))?.id ?? null : null; /* flying over a ball looks just like a line drawn through it, so it gets a colour of its own */
  paths.push({ pts: way, colour: over === null ? 0xffffff : 0xff9a4d, width: 0.0045, alpha: 0.9 }); let ghost: GuideData['ghost'] = null; const stops: { x: number; y: number }[] = [];
  if (hit && before === tHit) {
    const g = pb.at(0, tHit - 1e-7)!; const bad = !!legal && !legal.includes(first!) && level !== 'Contact only'; ghost = { x: g.x, y: g.y, bad };
    if (level !== 'Contact only') {
      const lim = level === 'Extended' ? [9, 9, 2, 2] : level === 'Full' ? [0.6, 0.4, 1, 1] : [0.2, 0.06, 0, 0], end = (b: number, n: number) => Math.min(gone(b), r.duration, r.events.find((e) => e.type === 'ball' && e.t > tHit + 1e-6 && (e.a === b || e.b === b))?.t ?? Infinity, cushions(b, tHit)[n] ?? Infinity);
      paths.push({ pts: trace(first!, tHit, end(first!, lim[2]), lim[0] * stretch), colour: 0xffe08a, dash: true, width: 0.0052, alpha: 0.95, fade: level !== 'Extended' }); paths.push({ pts: trace(0, tHit, end(0, lim[3]), lim[1] * stretch), colour: 0xdff2ff, width: 0.0036, alpha: 0.8, fade: true });
    }
  }
  // The longest guideline also shows where the two balls come to rest, when nothing else gets in the way first
  if (level === 'Extended') for (const p of hit && ghost ? paths.slice(1) : paths) { const z = p.pts[p.pts.length - 1], b = r.final.find((q) => z && q.motion === 'still' && Math.hypot(q.pos.x - z.x, q.pos.y - z.y) < 0.002); if (b) stops.push({ x: b.pos.x, y: b.pos.y }); }
  return { over, stops, paths: paths.filter((p) => p.pts.length > 1), ghost, land: air && air.speed > 0.25 ? { x: air.x, y: air.y } : null };
}
/** Half the thickness of the shaft near the tip, and a hair of room. The shaft gets thicker further back. */
const CLEAR = 0.0075;
/** The lowest the cue can lie without going through a rail or a ball. */
export function minElevation(balls: BallState[], x: number, y: number, aim: { x: number; y: number }, tip: { side: number; vertical: number }, tb: Table, cueLen = 1.45): number {
  const R = tb.ballR, h0 = R + tip.vertical * R, sx = x + aim.y * tip.side * R, sy = y - aim.x * tip.side * R; let need = 0.035; const over = (d: number, top: number) => { if (d > 0.02) need = Math.max(need, Math.atan2(top - h0 + CLEAR + 0.0056 * d, d)); };
  const hx = tb.length / 2, hy = tb.width / 2, dx = aim.x > 0 ? (sx + hx) / aim.x : aim.x < 0 ? (sx - hx) / aim.x : Infinity, dy = aim.y > 0 ? (sy + hy) / aim.y : aim.y < 0 ? (sy - hy) / aim.y : Infinity, d = Math.min(dx, dy); if (d < cueLen) { const out = d === dx ? Math.abs(aim.x) : Math.abs(aim.y); over(Math.max(0.021, d), tb.noseH); over(d + 0.05 / Math.max(0.2, out), tb.noseH + 0.009); /* when the wood is right under the only place the back hand can go, there has to be room for its fingers too */ const from = 0.757 * cueLen, to = 0.9 * cueLen, wood = 0.22 / Math.max(0.2, out); if (d - 0.05 < from && d + wood > to - 0.1) need = Math.max(need, Math.atan2(tb.noseH + 0.009 + 0.045 - h0, 0.83 * cueLen)); }
  for (const b of balls) { if (b.id === 0 || b.motion === 'pocketed' || b.motion === 'off') continue; const px = b.pos.x - sx, py = b.pos.y - sy, k = -(px * aim.x + py * aim.y), off = Math.abs(px * aim.y - py * aim.x); if (k > 0 && k < cueLen && off < R + CLEAR) over(Math.max(0.03, k), R + Math.sqrt(Math.max(0, R * R - Math.max(0, off - CLEAR) ** 2))); }
  return Math.min(1.2, need);
}
/** Half power is a medium stroke, about 2 m/s off the cue ball. The curve still leaves fine control at the soft end. */
const CURVE = 1.35;
export const powerToSpeed = (p: number, max: number) => max * (0.035 + 0.965 * p ** CURVE);
export const speedToPower = (v: number, max: number) => Math.max(0, Math.min(1, (v / max - 0.035) / 0.965)) ** (1 / CURVE);
