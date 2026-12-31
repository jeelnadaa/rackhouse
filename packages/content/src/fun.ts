import { buildPiece, dropHeight, playFun, readPieces, still, type BallState, type FunResult, type Piece, type ShotInput } from '@rackhouse/physics';
import { FUN_SHOTS } from './funshots.ts';
import { TB } from './goals.ts';
/** Fun Table goals. None of them is needed: a table without one is just for messing about. */
export type FunGoal = { t: 'pot'; balls: number[] } | { t: 'hoops' } | { t: 'bell' } | { t: 'dominoes' };
export interface FunLayout { p: Piece[]; b: [number, number, number][]; g?: FunGoal }
export interface FunMade extends FunLayout { id: string; title: string; about: string }
export interface FunShot { a: [number, number]; v: number; t: [number, number]; e: number; ph: number }
export const goalText = (g: FunGoal): string => (g.t === 'pot' ? `Sink ${g.balls.length > 1 ? `the ${g.balls.slice(0, -1).join(', ')} and ${g.balls.at(-1)}` : `the ${g.balls[0]}`}` : g.t === 'hoops' ? 'Send a ball through every hoop' : g.t === 'bell' ? 'Ring the bell' : 'Knock down every domino');
/** done holds what earlier shots already managed, so a goal can take more than one. */
export function funMet(g: FunGoal, l: FunLayout, r: FunResult, done: { hoops: number[]; bells: number[]; fell: number; pots: number[] } = { hoops: [], bells: [], fell: 0, pots: [] }): boolean {
  const n = (k: Piece['k']) => l.p.filter((p) => p.k === k).length; switch (g.t) { case 'pot': { const d = new Set([...done.pots, ...r.final.filter((b) => b.motion === 'pocketed').map((b) => b.id)]); return g.balls.every((b) => d.has(b)); } case 'hoops': return n('hoop') > 0 && new Set([...done.hoops, ...r.hoops]).size === n('hoop'); case 'bell': return done.bells.length + r.bells.length > 0; case 'dominoes': return n('dominoes') > 0 && r.fell === n('dominoes') * 7; }
}
/** Balls where the layout says, resting on whatever is under them. */
export function funBalls(l: FunLayout, R = TB.ballR): BallState[] { const built = l.p.map(buildPiece); return l.b.map(([id, x, y]) => ({ ...still(id, x, y), pos: { x, y, z: dropHeight(x, y, built, l.p, R) } })); }
export const funShot = (s: FunShot): ShotInput => ({ aim: { x: s.a[0], y: s.a[1] }, cueSpeed: s.v, tip: { side: s.t[0], vertical: s.t[1] }, elevation: s.e, cue: 'standard' });
export const playMade = (l: FunLayout, s: FunShot) => playFun(funBalls(l), funShot(s), TB, l.p, { phase: s.ph });
/** Read a table from a link. Anything odd is refused. */
export function readFun(d: unknown): (FunLayout & { s?: FunShot }) | null {
  const q = d as { p?: unknown; b?: unknown; g?: FunGoal; s?: FunShot }; if (!q || typeof q !== 'object') return null; const p = readPieces(q.p); if (!p || !Array.isArray(q.b) || q.b.length > 22) return null;
  const b = q.b.filter((x): x is [number, number, number] => Array.isArray(x) && x.length === 3 && Number.isInteger(x[0]) && x[0] >= 0 && x[0] <= 21 && [x[1], x[2]].every((n) => typeof n === 'number' && Number.isFinite(n)) && Math.abs(x[1]) < 1.25 && Math.abs(x[2]) < 0.62); if (b.length !== q.b.length || !b.some((x) => x[0] === 0) || new Set(b.map((x) => x[0])).size !== b.length) return null;
  const g = q.g, goal: FunGoal | undefined = g?.t === 'pot' && Array.isArray(g.balls) && g.balls.length > 0 && g.balls.every((n) => b.some((x) => x[0] === n && n > 0)) ? { t: 'pot', balls: g.balls } : g?.t === 'hoops' || g?.t === 'bell' || g?.t === 'dominoes' ? { t: g.t } : undefined; return { p, b, ...(goal ? { g: goal } : {}) };
}
const P = Math.PI, pc = (k: Piece['k'], x: number, y: number, r = 0, h = 0, s = 1): Piece => ({ k, x, y, r, h, s });
export const FUN_TABLES: FunMade[] = [
  { id: 'longbridge', title: 'The long bridge', about: 'Up, across and down. Too soft and it rolls back to you.', p: [pc('bridge', -0.1, 0), pc('bumper', -0.05, 0.3), pc('bumper', -0.05, -0.3), pc('pocket', 1.02, 0)], b: [[0, -0.95, 0], [1, 0.72, 0]], g: { t: 'pot', balls: [1] } },
  { id: 'helter', title: 'Helter-skelter', about: 'A gentle tap at the top sends the cue ball round and round.', p: [pc('spiral', 0.11, 0.1)], b: [[0, -0.005, -0.01], [1, -0.0575, -0.56]], g: { t: 'pot', balls: [1] } },
  { id: 'windmill', title: 'The windmill', about: 'Wait for the gap between the sails.', p: [pc('windmill', 0, 0), pc('pocket', 0.95, 0)], b: [[0, -0.8, 0], [1, 0.6, 0]], g: { t: 'pot', balls: [1] } },
  { id: 'doubleloop', title: 'Double loop', about: 'Two loops, one shot. It needs real pace.', p: [pc('loop', -0.42, 0), pc('loop', 0.06, 0.092), pc('bell', 0.75, 0.138, 0, 0, 0.6)], b: [[0, -1.0, -0.046]], g: { t: 'bell' } },
  { id: 'domino', title: 'Domino run', about: 'Two lines to topple, and only one cue ball.', p: [pc('dominoes', -0.1, 0, 0, 0, 1.5), pc('dominoes', 0.75, 0.0, 0, 0, 1.5)], b: [[0, -0.9, 0], [1, 0.32, 0.0]], g: { t: 'dominoes' } },
  { id: 'hoops', title: 'Through the hoop', about: 'Hit the ramp hard enough to fly, and not so hard you overshoot.', p: [pc('jumpramp', -0.35, 0), pc('hoop', 0.1, 0, 0, 0, 1.45)], b: [[0, -0.95, 0]], g: { t: 'hoops' } },
  { id: 'highbell', title: 'High bell', about: 'The bell hangs above the cloth. So must the ball.', p: [pc('ramp', -0.2, 0, 0, 0, 1.4), pc('bell', 0.32, 0, 0, 0, 1.5)], b: [[0, -0.95, 0]], g: { t: 'bell' } },
  { id: 'pinball', title: 'Pinball', about: 'Bumpers, flippers and three balls to clear.', p: [pc('bumper', 0, 0), pc('bumper', 0.35, 0.28), pc('bumper', 0.35, -0.28), pc('flipper', 0.75, 0.3, 2.4), pc('flipper', 0.75, -0.3, -2.4), pc('pocket', 0.62, 0)], b: [[0, -0.8, 0.05], [1, 0.2, 0.12], [2, 0.2, -0.12], [3, 0.48, 0]], g: { t: 'pot', balls: [3] } },
  { id: 'seesaw', title: 'Seesaw', about: 'The ball tips it over as it crosses.', p: [pc('seesaw', 0, 0), pc('pocket', 0.85, 0)], b: [[0, -0.8, 0], [1, 0.58, 0]], g: { t: 'pot', balls: [1] } },
  { id: 'gatehouse', title: 'The gatehouse', about: 'Past a swinging gate, then under the roof.', p: [pc('gate', -0.25, 0), pc('tunnel', 0.2, 0), pc('pocket', 0.95, 0)], b: [[0, -0.85, 0], [1, 0.62, 0]], g: { t: 'pot', balls: [1] } },
  { id: 'drawbridge', title: 'Drawbridge', about: 'Only cross when it is down.', p: [pc('drawbridge', -0.05, 0), pc('funnel', 0.62, 0), pc('pocket', 1.0, 0)], b: [[0, -0.95, 0]], g: undefined },
  { id: 'funfair', title: 'The whole funfair', about: 'A bit of everything, and no goal at all.', p: [pc('bridge', -0.55, 0.36, 0, 0, 0.8), pc('spinner', 0.2, 0.3), pc('spring', 0.62, 0.32), pc('loop', -0.1, -0.34, P), pc('dominoes', 0.75, -0.3, P), pc('bell', 1.02, 0.02, 0, 0, 0.6), pc('bumper', 0.35, 0), pc('arch', -0.65, -0.02, 0, 0, 0.8)], b: [[0, -1.1, 0.12], [1, 0.05, 0.05], [2, 0.55, 0.05], [3, 0.95, -0.45]] },
];
export { FUN_SHOTS };
