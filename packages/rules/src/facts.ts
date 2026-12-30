import { onTable, type ShotInput, type ShotResult, type Table } from '@rackhouse/physics';
import type { CueBallRule, Facts } from './types.ts';

export function gather(r: ShotResult, shot: ShotInput, tb: Table, rule: CueBallRule): Facts {
  let first: number | null = null, firstT = Infinity, firstX = 0, railAfter = false;
  const potted: Facts['potted'] = [], off: number[] = [], railed = new Set<number>(), crossed = new Set<number>();
  let cuePotted = false, cueOff = false, crossedBefore = false;
  const start = r.segments.filter((s) => s.t === 0), cue0 = start.find((s) => s.ball === 0);
  for (const e of r.events) {
    if (e.type === 'ball' && first === null && (e.a === 0 || e.b === 0)) { first = e.a === 0 ? e.b : e.a; firstT = e.t; firstX = start.find((s) => s.ball === first)?.p[0] ?? e.x; }
    else if (e.type === 'cushion') { if (e.ball !== 0) railed.add(e.ball); if (first !== null) railAfter = true; }
    else if (e.type === 'pocket') { if (e.ball === 0) cuePotted = true; else potted.push({ ball: e.ball, pocket: e.pocket }); }
    else if (e.type === 'off') { if (e.ball === 0) cueOff = true; else off.push(e.ball); }
  }
  for (const s of r.segments) {
    if (s.ball === 0 && s.t < firstT && s.p[0] >= tb.headString) crossedBefore = true;
    if (s.ball !== 0 && s.t > 0 && s.p[0] < tb.headString) crossed.add(s.ball);
  }
  // Very close to the first ball, not frozen, and shot straight through it with a level cue: the tip would still be on the cue ball.
  let doubleHit = false;
  if (cue0 && first !== null) {
    const o = start.find((s) => s.ball === first)!, dx = o.p[0] - cue0.p[0], dy = o.p[1] - cue0.p[1], d = Math.sqrt(dx * dx + dy * dy), gap = d - 2 * tb.ballR;
    const along = (dx * shot.aim.x + dy * shot.aim.y) / d;
    doubleHit = gap > 0.0003 && gap < 0.008 && along > 0.82 && shot.elevation < 0.5;
  }
  return { first, railAfter: railAfter || potted.length > 0, potted, cuePotted, cueOff, off, railed: railed.size, crossed: crossed.size, doubleHit, headString: rule === 'behindHeadString' && first !== null && firstX < tb.headString && !crossedBefore };
}
export const objectBalls = (bs: ShotResult['final']) => bs.filter((b) => b.id !== 0 && onTable(b)).map((b) => b.id).sort((a, b) => a - b);
