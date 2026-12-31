import { playShot, type ShotInput, type Table } from '@rackhouse/physics';
import { ballName, legalTargets, type MatchState, type Ruling } from '@rackhouse/rules';
import type { ShotResult } from '@rackhouse/physics';
import type { Shot } from './game.ts';
/** After a miss, say what actually went wrong, worked out from the shot itself. */
export function explainMiss(s: MatchState, shot: ShotInput, r: ShotResult, ruling: Ruling, tb: Table): string | null {
  if (ruling.keeps || shot.call === 'safety' || shot.call === 'pushOut' || s.phase !== 'play') return null; if (r.miscue) return 'The tip slipped. Hit closer to the middle of the ball, or chalk up first.';
  const sn = s.options.mode === 'snooker', hit = r.events.find((e) => e.type === 'ball' && (e.a === 0 || e.b === 0)) as { t: number; a: number; b: number } | undefined, up = legalTargets(s);
  if (!hit) return 'You missed everything. Line the ring up with the edge of the ball you want to hit.'; const id = hit.a === 0 ? hit.b : hit.a; if (!up.includes(id)) return `The ${ballName(id, sn)} was in the way. Try the other side, or a different ball.`;
  const o = s.balls.find((b) => b.id === id)!.pos, g = r.segments.filter((q) => q.ball === 0 && q.t <= hit.t + 1e-9).at(-1)!, seg = r.segments.find((q) => q.ball === id && q.t >= hit.t - 1e-9 && q.motion > 1); if (!seg) return null; const dir = Math.atan2(seg.v[1], seg.v[0]);
  const call = typeof shot.call === 'object' ? shot.call : null, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), aims = tb.pockets.map((p, i) => ({ i, a: wrap(Math.atan2(p.mouthY - o.y, p.mouthX - o.x) - dir) })).sort((a, b) => Math.abs(a.a) - Math.abs(b.a)), want = call && call.ball === id ? aims.find((a) => a.i === call.pocket)! : aims[0]; if (Math.abs(want.a) > 0.6) return null;
  if (ruling.fouls.some((f) => f.code === 'scratch')) return shot.tip.vertical > 0.1 ? 'The cue ball followed in. Hit it lower, and it will hold.' : 'The cue ball ran into a pocket. A softer hit, or a little draw, would have held it.';
  const p = tb.pockets[want.i], far = Math.hypot(p.mouthX - o.x, p.mouthY - o.y), rolled = Math.max(...r.segments.filter((q) => q.ball === id).map((q) => Math.hypot(q.p[0] - o.x, q.p[1] - o.y))); if (Math.abs(want.a) < 0.02 && rolled < far * 0.97) return 'Good line, but not enough power. It died before the pocket.';
  // Which way was the contact off, seen from behind the cue ball?
  const cx = g.p[0], cy = g.p[1], cut = wrap(dir - Math.atan2(shot.aim.y, shot.aim.x)), mm = Math.abs(want.a) * 2 * tb.ballR * 1000, more = Math.sign(want.a) === Math.sign(cut), side = want.a > 0 ? 'right' : 'left'; void cx; void cy;
  if (Math.abs(want.a) < 0.045 && r.events.some((e) => e.type === 'cushion' && e.ball === id && e.jaw)) return shot.cueSpeed > 2.6 ? 'So close. It caught the jaw, and at that speed it had no chance to drop. Hit those softer.' : `It caught the jaw by about ${Math.max(1, Math.round(mm))} mm. Aim a touch further ${side}.`;
  return Math.abs(cut) < 0.05 ? `You hit it about ${Math.max(1, Math.round(mm))} mm off line. Aim a little further ${side}.` : `You hit it about ${Math.max(1, Math.round(mm))} mm too ${more ? 'thick' : 'thin'}. Aim a little further ${side}.`;
}
/** Predicted cue ball stop, for overlays. */
export const cueStops = (s: MatchState, shot: ShotInput, tb: Table, chalk: number) => playShot(s.balls, shot, tb, chalk, { record: false }).final[0].pos;

export interface Moment { shot: Shot; n: number; text: string; cost: number }
/** The shots of yours that cost the most: what the other side did straight afterwards, and whether you gave them the cue ball. */
export function moments(log: Shot[], mine: string[], tb: Table): Moment[] {
  const out: Moment[] = []; log.forEach((s, i) => {
    const v = s.ruling; if (!v || !mine.includes(s.player) || v.keeps || s.shot.call === 'safety' || s.before.phase !== 'play') return; let taken = 0; for (let k = i + 1; k < log.length && !mine.includes(log[k].player); k++) { taken += log[k].ruling?.legal ? log[k].ruling!.potted.length : 0; if (!log[k].ruling?.keeps) break; }
    const foul = !v.legal, lost = v.rackWinner !== undefined, cost = taken + (foul ? 1.5 : 0) + (lost ? 6 : 0); if (cost < 1) return; const who = log[i + 1]?.player; const after = lost ? 'It ended the rack.' : taken ? `The other side made ${taken} after it.` : 'It gave away ball in hand.'; void who; out.push({ shot: s, n: i + 1, cost, text: `${explainMiss(s.before, s.shot, s.result, v, tb) ?? (foul ? `${v.title}. ${v.detail}`.trim() : 'You missed.')} ${after}` });
  }); return out.sort((a, b) => b.cost - a.cost).slice(0, 3).sort((a, b) => a.n - b.n);
}
