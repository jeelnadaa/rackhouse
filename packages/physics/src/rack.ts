import { rng } from './math.ts';
import { still } from './shot.ts';
import type { BallState } from './sim.ts';
import type { Table } from './table.ts';

const ROW = Math.sqrt(3) / 2;
/** Places balls in a triangle or diamond. Each has a gap of up to about 0.1 mm, so no two breaks are the same. */
function place(rows: number[][], apexX: number, tb: Table, rand: () => number): BallState[] {
  const d = 2 * tb.ballR + 0.00006, out: BallState[] = [];
  rows.forEach((row, r) => row.forEach((id, i) => out.push(still(id, apexX + r * d * ROW + (rand() - 0.5) * 0.00003, (i - (row.length - 1) / 2) * d + (rand() - 0.5) * 0.00003))));
  return out;
}
const shuffle = <T>(a: T[], rand: () => number) => { for (let i = a.length - 1; i > 0; i--) { const j = (rand() * (i + 1)) | 0; const x = a[i]; a[i] = a[j]; a[j] = x; } return a; };
export const cueBallHome = (tb: Table) => still(0, tb.headString - (tb.id === 'snooker' ? 0.08 : 0.12), tb.id === 'snooker' ? 0.1 : 0.0);

export function rack8(tb: Table, seed: number): BallState[] {
  const rand = rng(seed), solids = shuffle([1, 2, 3, 4, 5, 6, 7], rand), stripes = shuffle([9, 10, 11, 12, 13, 14, 15], rand);
  const flip = rand() < 0.5, left = flip ? solids.pop()! : stripes.pop()!, right = flip ? stripes.pop()! : solids.pop()!;
  const rest = shuffle([...solids, ...stripes], rand), take = () => rest.pop()!;
  const rows = [[take()], [take(), take()], [take(), 8, take()], [take(), take(), take(), take()], [left, take(), take(), take(), right]];
  return [cueBallHome(tb), ...place(rows, tb.footSpot, tb, rand)];
}
export function rack9(tb: Table, seed: number): BallState[] {
  const rand = rng(seed), r = shuffle([2, 3, 4, 5, 6, 7, 8], rand), d = 2 * tb.ballR + 0.00006;
  return [cueBallHome(tb), ...place([[1], [r[0], r[1]], [r[2], 9, r[3]], [r[4], r[5]], [r[6]]], tb.footSpot - 2 * d * ROW, tb, rand)];
}
export function rack10(tb: Table, seed: number): BallState[] {
  const rand = rng(seed), r = shuffle([2, 3, 4, 5, 6, 7, 8, 9], rand);
  return [cueBallHome(tb), ...place([[1], [r[0], r[1]], [r[2], 10, r[3]], [r[4], r[5], r[6], r[7]]], tb.footSpot, tb, rand)];
}
/** Any fifteen, or fourteen with the front space empty, for straight pool, cutthroat and killer. */
export function rackAny(tb: Table, seed: number, ids = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]): BallState[] {
  const rand = rng(seed), q = shuffle([...ids], rand), short = q.length === 14, rows: number[][] = [];
  for (let r = 0; r < 5; r++) { rows.push([]); for (let i = 0; i <= r; i++) if (!(short && r === 0)) rows[r].push(q.pop()!); }
  return place(rows, tb.footSpot, tb, rand);
}
/** Snooker ids: reds 1-15, then yellow 16, green 17, brown 18, blue 19, pink 20, black 21. */
export const snookerSpots = (tb: Table): Record<number, [number, number]> => ({
  16: [tb.headString, -tb.dRadius], 17: [tb.headString, tb.dRadius], 18: [tb.headString, 0], 19: [0, 0], 20: [tb.length / 4, 0], 21: [tb.footSpot, 0],
});
export function rackSnooker(tb: Table, seed: number, reds: 6 | 10 | 15 = 15): BallState[] {
  const rand = rng(seed), n = reds === 15 ? 5 : reds === 10 ? 4 : 3, rows: number[][] = []; let id = 1;
  for (let r = 0; r < n; r++) { rows.push([]); for (let i = 0; i <= r; i++) rows[r].push(id++); }
  const spots = snookerSpots(tb);
  return [cueBallHome(tb), ...place(rows, tb.length / 4 + 2 * tb.ballR + 0.002, tb, rand), ...Object.entries(spots).map(([k, [x, y]]) => still(+k, x, y))];
}
