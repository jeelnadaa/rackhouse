import { describe, expect, it } from 'vitest';
import { isFree, pieceBlocked, playShot } from '@rackhouse/physics';
import { ballsOf, COURSES, DEMOS, demoShot, DRILLS, FUN_SHOTS, FUN_TABLES, funBalls, funMet, passed, playMade, readFun, solve, TB, TRICKS, type Layout } from '../src/index.ts';
const all: [string, Layout][] = [...COURSES.flatMap((c) => c.lessons.flatMap((l) => l.steps.map((s, i) => [`${c.id}.${l.id}.${i}`, s.layout] as [string, Layout]))), ...TRICKS.map((t) => [`trick.${t.id}`, t.layout] as [string, Layout])];
describe('lessons, drills and tricks', () => {
  it('every lesson and trick has a demonstration that works', () => { for (const [id, l] of all) { expect(DEMOS[id], id).toBeTruthy(); const r = playShot(ballsOf(l), demoShot(DEMOS[id]), TB); expect(r.miscue, id).toBe(false); expect(passed(l, r), id).toBe(true); } });
  it('every set-up fits on the table', () => { for (const [id, l] of [...all, ...DRILLS.flatMap((d) => [0, 5, 9].map((i) => [`${d.id}.${i}`, d.make(i)] as [string, Layout]))]) { const b = ballsOf(l); for (const q of b) expect(isFree(b, q.pos.x, q.pos.y, { ...TB, ballR: TB.ballR - 2e-5, length: TB.length + 0.09, width: TB.width + 0.09 }, q.id), id).toBe(true); } });
  it('all ten versions of all twenty drills can be done, and are always the same ten', () => { expect(DRILLS.length).toBeGreaterThanOrEqual(20); for (const d of DRILLS) for (let i = 0; i < 10; i++) { expect(d.make(i)).toEqual(d.make(i)); let ok = null; for (let k = 1; k < 5 && !ok; k++) ok = solve(d.make(i), TB, k * 91 + i, 14000); expect(ok, `${d.id} ${i}`).toBeTruthy(); } });
  it('there are seven courses and at least twenty tricks', () => { expect(COURSES.length).toBe(7); expect(TRICKS.length).toBeGreaterThanOrEqual(20); expect(new Set([...TRICKS, ...DRILLS].map((t) => t.id)).size).toBe(TRICKS.length + DRILLS.length - TRICKS.filter((t) => DRILLS.some((d) => d.id === t.id)).length); });
});
describe('ready-made Fun Tables', () => {
  it('there are at least ten, and nothing overlaps', () => { expect(FUN_TABLES.length).toBeGreaterThanOrEqual(10); for (const t of FUN_TABLES) t.p.forEach((p, i) => expect(pieceBlocked(p, t.p.filter((_, k) => k !== i), funBalls(t).map((b) => b.pos), TB.ballR), `${t.id} ${p.k}`).toBe(false)); });
  it('every one with a goal can be finished, by a real shot', () => { for (const t of FUN_TABLES) if (t.g) { expect(FUN_SHOTS[t.id], t.id).toBeTruthy(); expect(funMet(t.g, t, playMade(t, FUN_SHOTS[t.id])), t.id).toBe(true); } });
  it('a table survives being sent as a link, and rubbish is refused', () => { for (const t of FUN_TABLES) { const r = readFun(JSON.parse(JSON.stringify({ p: t.p, b: t.b, g: t.g })))!; expect(r.p).toEqual(t.p); expect(r.b).toEqual(t.b); expect(r.g).toEqual(t.g); } for (const bad of [null, 5, {}, { p: [], b: [] }, { p: [], b: [[1, 0, 0]] }, { p: [], b: [[0, 0, 0], [0, 1, 0]] }, { p: [], b: [[0, 9, 0]] }, { p: [{ k: 'x' }], b: [[0, 0, 0]] }]) expect(readFun(bad)).toBeNull(); });
});
