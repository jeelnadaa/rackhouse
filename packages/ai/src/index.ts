import { chalkAfter, CUES, isFree, onTable, playShot, rng, simulate, strike, still, type BallState, type Call, type CueId, type ShotInput, type Table } from '@rackhouse/physics';
import { applyChoice, canCallSafety, canPlace, canPushOut, legalTargets, needsCall, objectBalls, referee, snookerValue, tableFor, type ChoiceId, type MatchState } from '@rackhouse/rules';

export type Level = 'Rookie' | 'Casual' | 'Club' | 'Pro' | 'Master';
export const LEVELS: Level[] = ['Rookie', 'Casual', 'Club', 'Pro', 'Master'];
interface Skill { aim: number; speed: number; tip: number; spin: number; ahead: number; safety: number; tricks: number; misread: number; looks: number; tries: number }
/** Aim error is an angle in degrees, the same on every shot. Distance does the rest, as it does for people. */
export const SKILL: Record<Level, Skill> = {
  Rookie: { aim: 0.345, speed: 0.15, tip: 0.07, spin: 0, ahead: 0, safety: 0, tricks: 0, misread: 0.2, looks: 5, tries: 3 },
  Casual: { aim: 0.196, speed: 0.1, tip: 0.05, spin: 1, ahead: 0.35, safety: 0.1, tricks: 0.2, misread: 0.12, looks: 7, tries: 4 },
  Club: { aim: 0.137, speed: 0.065, tip: 0.035, spin: 2, ahead: 0.7, safety: 0.45, tricks: 0.5, misread: 0.06, looks: 9, tries: 5 },
  Pro: { aim: 0.084, speed: 0.04, tip: 0.02, spin: 3, ahead: 1, safety: 0.8, tricks: 0.8, misread: 0.03, looks: 12, tries: 7 },
  Master: { aim: 0.041, speed: 0.025, tip: 0.012, spin: 3, ahead: 1.15, safety: 1, tricks: 1, misread: 0.01, looks: 15, tries: 9 },
};
export interface Persona { name: string; style: string; about: string; power: number; safety: number; flair: number; nerves: number; pace: number; banks: number; position: number; habit: number; lines: { good: string[]; miss: string[]; win: string[]; lose: string[]; start: string[] } }
export const PERSONAS: Record<string, Persona> = {
  Nora: { name: 'Nora', style: 'Patient and safe', about: 'Never in a hurry. Leaves you nothing.', power: 0.9, safety: 1.5, flair: 0.2, nerves: 0.4, pace: 1.2, banks: 0.7, position: 1.1, habit: 0, lines: { start: ['Take your time. I will.'], good: ['There we are.', 'Quietly does it.'], miss: ['Hm. Not my best.', 'You may have that one.'], win: ['Good game. Patience pays.'], lose: ['Well played. Properly.'] } },
  Tico: { name: 'Tico', style: 'Huge break, loose position', about: 'Small, cheerful, hits it like a truck.', power: 1.35, safety: 0.3, flair: 0.8, nerves: 0.7, pace: 0.7, banks: 1, position: 0.55, habit: 0.06, lines: { start: ['Stand well back!'], good: ['Boom!', 'Did you hear that?'], miss: ['Too much! Always too much!', 'It wanted to go in.'], win: ['Ha! Again, again!'], lose: ['You got me. One more?'] } },
  Priya: { name: 'Priya', style: 'Plays by the book', about: 'Perfect position, until the plan breaks.', power: 1, safety: 1, flair: 0.1, nerves: 1.1, pace: 1, banks: 0.6, position: 1.3, habit: 0, lines: { start: ['Shall we?'], good: ['As planned.', 'And now the next one.'], miss: ['That was not the plan.', 'I left myself too much angle.'], win: ['Thank you. That came together.'], lose: ['I need to think about that one.'] } },
  Ace: { name: 'Ace', style: 'Loves a flashy shot', about: 'Streaky, stylish, never boring.', power: 1.15, safety: 0.4, flair: 1.6, nerves: 0.5, pace: 0.8, banks: 1.5, position: 0.8, habit: 0.05, lines: { start: ['Watch closely.'], good: ['Too easy.', 'Put that on a poster.'], miss: ['I meant to do that.', 'The table moved.'], win: ['And that is why they call me Ace.'], lose: ['Lucky night for you.'] } },
  Silas: { name: 'Silas', style: 'Slow, clever, good at banks', about: 'Has seen every shot at least twice.', power: 0.85, safety: 1.3, flair: 0.6, nerves: 0.2, pace: 1.45, banks: 1.8, position: 1, habit: -0.05, lines: { start: ['Rack them up, then.'], good: ['Old trick, that.', 'Still works.'], miss: ['Used to make those.', 'The cushion lied to me.'], win: ['You will get there.'], lose: ['Well now. Good for you.'] } },
  Jun: { name: 'Jun', style: 'Fast and fearless', about: 'Shoots first, worries at match point.', power: 1.1, safety: 0.5, flair: 0.9, nerves: 1.6, pace: 0.5, banks: 1, position: 0.9, habit: 0, lines: { start: ['Ready? Go.'], good: ['Next!', 'Keep up.'], miss: ['Ugh. Fine.', 'Rushed it.'], win: ['Quick one! Again?'], lose: ['No way. Rematch.'] } },
};
/** How many shots a player may try out in their head. Counted, not timed, so the same position always gets the same answer, and a phone keeps up. */
const ENOUGH = 1700; let tried = 0;
/** How the player feels tonight. Drifts from shot to shot. */
export interface Mood { form: number; streak: number }
export const newMood = (seed: number): Mood => { const r = rng(seed); return { form: (r() + r() + r() - 1.5) * 0.35, streak: 0 }; };
export interface Plan { shot: ShotInput; intended: ShotInput; think: number; kind: 'pot' | 'bank' | 'kick' | 'combo' | 'safety' | 'break' | 'hit' | 'push' | 'lag'; chance: number; target: number | null; pocket: number | null }

const gauss = (r: () => number) => { let u = 0; for (let i = 0; i < 12; i++) u += r(); return u - 6; };
const turn = (x: number, y: number, a: number) => { const c = Math.cos(a), s = Math.sin(a); return { x: x * c - y * s, y: x * s + y * c }; };
const DEG = Math.PI / 180;

/** Aim so that the cue ball arrives at (gx, gy). Squirt and throw are found by trying it, as a player learns to. */
function aimAt(cx: number, cy: number, gx: number, gy: number) { const dx = gx - cx, dy = gy - cy, l = Math.hypot(dx, dy) || 1; return { x: dx / l, y: dy / l }; }
/** Is a rolling ball's straight path clear of every other ball? */
function clear(bs: BallState[], ax: number, ay: number, bx: number, by: number, skip: number[], gap: number): boolean {
  const lx = bx - ax, ly = by - ay, len = Math.hypot(lx, ly) || 1e-9;
  for (const b of bs) { if (!onTable(b) || skip.includes(b.id)) continue; const px = b.pos.x - ax, py = b.pos.y - ay, k = (px * lx + py * ly) / len; if (k < -gap * 0.5 || k > len + gap * 0.3) continue; if (Math.abs(px * ly - py * lx) / len < gap) return false; }
  return true;
}
interface Look { target: number; pocket: number; gx: number; gy: number; cut: number; near: number; far: number; kind: Plan['kind']; first: number; ease: number }
/** Every pot worth thinking about from here. */
export function pots(bs: BallState[], on: number[], potable: number[], tb: Table, tricks: boolean): Look[] {
  const R = tb.ballR, cue = bs.find((b) => b.id === 0)!.pos, out: Look[] = [], gap = 2 * R * 0.985;
  const consider = (target: number, first: number, pocket: number, px: number, py: number, kind: Plan['kind'], tax: number, viaX?: number, viaY?: number) => {
    const o = bs.find((b) => b.id === target)!.pos, tx = viaX ?? px, ty = viaY ?? py, dx = tx - o.x, dy = ty - o.y, far = Math.hypot(dx, dy) + (viaX !== undefined ? Math.hypot(px - viaX, py - viaY!) : 0), l = Math.hypot(dx, dy) || 1e-9;
    let gx = o.x - (dx / l) * 2 * R, gy = o.y - (dy / l) * 2 * R, hitX = gx, hitY = gy;
    if (!clear(bs, o.x, o.y, tx, ty, [target, 0], gap)) return; if (viaX !== undefined && !clear(bs, viaX, viaY!, px, py, [target, 0], gap)) return;
    if (first !== target) { const f = bs.find((b) => b.id === first)!.pos, ex = gx - f.x, ey = gy - f.y, m = Math.hypot(ex, ey) || 1e-9; if (m > 0.7 || !clear(bs, f.x, f.y, gx, gy, [first, target, 0], gap)) return; if ((ex * dx + ey * dy) / m / l < 0.5) return; hitX = f.x - (ex / m) * 2 * R; hitY = f.y - (ey / m) * 2 * R; }
    if (Math.abs(hitX) > tb.length / 2 - R * 0.6 || Math.abs(hitY) > tb.width / 2 - R * 0.6) return;
    const ax = hitX - cue.x, ay = hitY - cue.y, near = Math.hypot(ax, ay), f = bs.find((b) => b.id === first)!.pos, fx = f.x - hitX, fy = f.y - hitY, cut = near < 1e-6 ? 1 : (ax * fx + ay * fy) / near / (2 * R);
    if (cut < 0.12 || !clear(bs, cue.x, cue.y, hitX, hitY, [0, first], gap)) return;
    const pk = tb.pockets[pocket], into = Math.max(0.05, ((px - (viaX ?? o.x)) * pk.dirX + (py - (viaY ?? o.y)) * pk.dirY) / (Math.hypot(px - (viaX ?? o.x), py - (viaY ?? o.y)) || 1)); if (into < (pk.corner ? 0.35 : 0.5)) return;
    const room = Math.max(0.004, (pk.mouth * (pk.corner ? 0.35 + 0.65 * into : into) - 2 * R) / 2 + 0.006);
    out.push({ target, pocket, gx: hitX, gy: hitY, cut, near, far, kind, first, ease: ((room / Math.max(0.12, far)) * (2 * R * cut)) / Math.max(0.12, near) / tax });
  };
  for (const t of potable) for (let p = 0; p < 6; p++) {
    const k = tb.pockets[p]; if (on.includes(t)) consider(t, t, p, k.mouthX + k.dirX * 0.012, k.mouthY + k.dirY * 0.012, 'pot', 1);
    if (!tricks) continue;
    for (const f of on) if (f !== t) consider(t, f, p, k.mouthX, k.mouthY, 'combo', 3);
    if (on.includes(t)) { // one-cushion banks, by mirror image, a little short because balls leave a cushion short
      const o = bs.find((b) => b.id === t)!.pos;
      for (const [axis, side] of [['x', 1], ['x', -1], ['y', 1], ['y', -1]] as const) { const wall = side * ((axis === 'x' ? tb.length : tb.width) / 2 - R); if (axis === 'x' ? k.corner && Math.sign(k.x) === side : Math.sign(k.y) === side) continue; const a = axis === 'x' ? Math.abs(wall - o.x) : Math.abs(wall - o.y), b = axis === 'x' ? Math.abs(wall - k.mouthX) : Math.abs(wall - k.mouthY), q = a / (a + b * 0.86); if (axis === 'x') consider(t, t, p, k.mouthX, k.mouthY, 'bank', 3.2, wall, o.y + (k.mouthY - o.y) * q); else consider(t, t, p, k.mouthX, k.mouthY, 'bank', 3.2, o.x + (k.mouthX - o.x) * q, wall); }
    }
  }
  return out.sort((a, b) => b.ease - a.ease);
}

const input = (aim: { x: number; y: number }, cueSpeed: number, side = 0, vertical = 0, elevation = 0.05, cue: CueId = 'standard', call?: Call): ShotInput => ({ aim, cueSpeed: Math.min(CUES[cue].maxSpeed, Math.max(0.12, cueSpeed)), tip: { side, vertical }, elevation, cue, call });
/** Correct the aim until the first ball actually goes where it should. */
function tune(bs: BallState[], s: ShotInput, look: Look, tb: Table, chalk: number, wantX: number, wantY: number): ShotInput {
  const o = bs.find((b) => b.id === look.first)!.pos, want = Math.atan2(wantY - o.y, wantX - o.x), pair = bs.filter((b) => b.id === 0 || b.id === look.first); let shot = s;
  for (let i = 0; i < 4; i++) {
    const r = simulate(pair.map((b) => (b.id === 0 ? strike(b, shot, tb, chalk) : b)), { ...tb, rails: [], tips: [], pockets: [] }, { record: true, stop: (e) => e.type === 'ball' }), m = r.segments.filter((q) => q.ball === look.first && q.t > 0)[0];
    if (!m) { shot = { ...shot, aim: aimAt(bs.find((b) => b.id === 0)!.pos.x, bs.find((b) => b.id === 0)!.pos.y, look.gx, look.gy) }; break; }
    let err = want - Math.atan2(m.v[1], m.v[0]); while (err > Math.PI) err -= 2 * Math.PI; while (err < -Math.PI) err += 2 * Math.PI;
    if (Math.abs(err) < 0.0004) break; const lever = (2 * tb.ballR * Math.max(0.15, look.cut)) / Math.max(0.06, look.near); const a = turn(shot.aim.x, shot.aim.y, -err * lever * 0.95); shot = { ...shot, aim: a };
  }
  return shot;
}
const shake = (s: ShotInput, k: Skill, r: () => number, scale: number, bias = 0): ShotInput => {
  const hard = 1 + 0.35 * Math.max(0, s.cueSpeed - 2.5) + 0.6 * Math.hypot(s.tip.side, s.tip.vertical), a = turn(s.aim.x, s.aim.y, (gauss(r) * k.aim * scale * hard + bias) * DEG);
  let side = s.tip.side + gauss(r) * k.tip * scale, vert = s.tip.vertical + gauss(r) * k.tip * scale; const o = Math.hypot(side, vert); if (o > 0.8) { side *= 0.8 / o; vert *= 0.8 / o; }
  return { ...s, aim: a, cueSpeed: Math.min(CUES[s.cue].maxSpeed, Math.max(0.1, s.cueSpeed * (1 + gauss(r) * k.speed * scale))), tip: { side, vertical: vert } };
};
/** How good is this table for whoever shoots next, from 0 to 1? */
export function outlook(s: MatchState, tb: Table): number {
  const on = legalTargets(s), cue = s.balls.find((b) => b.id === 0)!; if (!onTable(cue) || !on.length) return 0.5; if (s.cueBall === 'inHand') return 0.93; if (s.cueBall !== 'inPlace') return 0.7;
  const l = pots(s.balls, on, on, tb, false); if (!l.length) return 0.05; const e = l[0].ease * 57.3; return Math.min(0.97, (e / (e + 0.22)) * 0.95 + (l.length > 1 ? 0.03 : 0));
}

export interface ThinkOptions { level: Level; persona?: string; seed: number; mood?: Mood; /** Sharper and slower, for coaching. */ perfect?: boolean }
/** Choose a shot. The same physics and controls as a person, and nothing a person could not see. */
export function think(s: MatchState, o: ThinkOptions): Plan {
 tried = 0;  const k = SKILL[o.level], who = PERSONAS[o.persona ?? 'Priya'] ?? PERSONAS.Priya, r = rng(o.seed), tb = tableFor(s.options), chalk = s.chalk[s.player] ?? 1, mood = o.mood ?? { form: 0, streak: 0 };
  const finish = (i: ShotInput, kind: Plan['kind'], chance: number, target: number | null, pocket: number | null, close = false): Plan => {
    const big = isBig(s), scale = o.perfect ? 0 : Math.max(0.45, 1 - mood.form * 0.5 - mood.streak * 0.04 + (big ? who.nerves * 0.22 : 0)), ease = Math.min(1, chance), pace = who.pace * (close ? 1.4 : 1);
    return { intended: i, shot: o.perfect ? i : shake(i, k, r, scale, who.habit), think: Math.round((1900 + (1 - ease) * 5200 * (0.5 + r()) + r() * 900) * pace), kind, chance, target, pocket };
  };
  if (s.phase === 'lag') return finish(lagShot(s, tb), 'lag', 0.5, null, null);
  let bs = s.balls, place: { x: number; y: number } | undefined;
  if (s.phase === 'break') { const b = breakShot(s, tb, o, who, r); return finish(b, 'break', 0.7, null, null); }
  const on = legalTargets(s), up = objectBalls(bs), mode = s.options.mode, need = needsCall(s);
  const good = mode === '9ball' || mode === '10ball' || mode === 'straight' || mode === 'killer' ? up : mode === 'cutthroat' ? up.filter((b) => !s.m.owned![s.team].includes(b)) : on;
  const tricky = k.tricks * who.banks > 0.15;
  if (s.cueBall !== 'inPlace') { place = bestSpot(s, on, good, tb, k, r); bs = bs.map((b) => (b.id === 0 ? still(0, place!.x, place!.y) : b)); }
  const here: MatchState = { ...s, balls: bs, cueBall: 'inPlace' }, cue = bs.find((b) => b.id === 0)!.pos;
  let looks = pots(bs, on, good, tb, tricky);
  if (mode === 'straight' || mode === 'killer') looks = looks.filter((l) => l.kind !== 'combo' || k.tricks > 0.7);
  if (mode === 'snooker') looks = looks.map((l) => ({ ...l, ease: l.ease * (1 + snookerValue(l.target) * 0.06) })).sort((a, b) => b.ease - a.ease);
  if (!o.perfect && r() < k.misread && looks.length > 2) looks.splice(0, 1); // didn't see it
  let best: { i: ShotInput; v: number; c: number; l: Look } | null = null;
  const tries = o.perfect ? 7 : k.tries, seen = looks.slice(0, k.looks);
  for (const l of seen) {
    if (best && best.v > 1.2 && l.ease < seen[0].ease * 0.12) break;
    const pk = tb.pockets[l.pocket], obj = bs.find((b) => b.id === l.first)!.pos, wx = obj.x + (obj.x - l.gx), wy = obj.y + (obj.y - l.gy), travel = l.near / Math.max(0.25, l.cut) + l.far, base = 0.75 + Math.sqrt(travel) * (l.kind === 'bank' ? 1.35 : 0.95);
    const spins: [number, number][] = [[0, 0]]; if (k.spin >= 1) spins.push([0, 0.32], [0, -0.34]); if (k.spin >= 2) spins.push([0, -0.18], [0.24, 0], [-0.24, 0]); if (k.spin >= 3) spins.push([0.25, 0.22], [-0.25, 0.22], [0.25, -0.22], [-0.25, -0.22]);
    const speeds = k.ahead > 0.5 ? [base, base * 1.45, base * 0.8, base * 2] : [base * 1.1]; const easy = l.ease * 57.3 / k.aim;
    const menu: ShotInput[] = []; for (const v of speeds) for (const [a, b] of spins) { if (easy < 1 && (a || b || v !== speeds[0])) continue; menu.push(input(aimAt(cue.x, cue.y, l.gx, l.gy), Math.min(4.6, v * who.power ** 0.6), a, b, 0.05, 'standard', need === 'pocket' ? { ball: l.target, pocket: l.pocket } : need === 'colour' ? { ball: l.first, pocket: 0 } : undefined)); }
    for (const raw of menu) {
      if (tried > ENOUGH) break;
      const shot = tune(bs, raw, l, tb, chalk, wx, wy), first = play(here, shot, tb, chalk); if (!first.legal && l.kind === 'pot' && easy > 3) continue;
      if (!first.made(l.target, pk ? l.pocket : -1) && l.kind !== 'pot') continue;
      let made = 0, val = 0; const n = first.made(l.target, l.pocket) ? tries : 1;
      for (let t = 0; t < n; t++) { const p = t === 0 ? first : play(here, shake(shot, k, r, 0.9), tb, chalk); if (p.win) { made++; val += 3; } else if (p.lose) val -= 2; else if (!p.legal) val -= 0.75; else if (p.keeps) { made++; val += 1 + k.ahead * who.position * 0.75 * outlook(p.state, tb); } else val -= 0.45 * outlook(p.state, tb); }
      const c = made / n; let v = val / n + (l.kind !== 'pot' ? 0.06 * who.flair : 0) + r() * 0.03; if (!o.perfect && k.ahead < 0.5) v += c * 0.4;
      if (!best || v > best.v) best = { i: shot, v, c, l };
    }
  }
  const wantsSafe = k.safety * who.safety, bar = 0.18 + 0.28 * Math.min(1.2, wantsSafe);
  if (canPushOut(s) && (!best || best.v < 0.1) && k.safety > 0.3) { const a = turn(1, 0, r() * 6.28), i = input(a, 0.7 + r() * 0.5, 0, 0, 0.05, 'standard', 'pushOut'); return finish(place ? { ...i, cueBall: place } : i, 'push', 0.5, null, null); }
  if (!best || (best.v < bar && best.l.kind !== undefined && wantsSafe > 0.05)) {
    const safe = safety(here, on, tb, k, r, chalk, need, best?.l); if (safe && (!best || safe.v > best.v - 0.02)) return finish({ ...safe.i, ...(place ? { cueBall: place } : {}) }, safe.kind, 0.35, safe.target, null, true);
  }
  if (!best) { const t = on[0] ?? up[0], b = bs.find((q) => q.id === t)!.pos; return finish({ ...input(aimAt(cue.x, cue.y, b.x, b.y), 2, 0, 0, 0.05, 'standard', need ? { ball: t, pocket: 0 } : undefined), ...(place ? { cueBall: place } : {}) }, 'hit', 0.1, t, null, true); }
  return finish({ ...best.i, ...(place ? { cueBall: place } : {}) }, best.l.kind, best.c, best.l.target, best.l.pocket);
}
/** Is this the shot that could win or lose the rack? */
export function isBig(s: MatchState): boolean { const on = legalTargets(s); return (s.options.mode === '8ball' && on.join() === '8') || (s.options.mode === '9ball' && on[0] === 9) || (s.options.mode === '10ball' && on[0] === 10) || (s.options.mode === 'killer' && s.m.lives![s.team] === 1) || (s.options.mode === 'snooker' && on[0] === 21); }
function play(s: MatchState, shot: ShotInput, tb: Table, chalk: number) {
  tried++; const result = playShot(s.balls, shot, tb, chalk), { state, ruling } = referee(s, shot, result);
  return { state, legal: ruling.legal, keeps: ruling.keeps && state.phase !== 'choice', win: ruling.rackWinner === s.team, lose: ruling.rackWinner !== undefined && ruling.rackWinner !== s.team, made: (b: number, p: number) => result.events.some((e) => e.type === 'pocket' && e.ball === b && (p < 0 || e.pocket === p)) };
}
/** Leave the other side with nothing: hit a legal ball and hide the cue ball. */
function safety(s: MatchState, on: number[], tb: Table, k: Skill, r: () => number, chalk: number, need: ReturnType<typeof needsCall>, near?: Look): { i: ShotInput; v: number; target: number; kind: Plan['kind'] } | null {
  const cue = s.balls.find((b) => b.id === 0)!.pos, R = tb.ballR; let best: { i: ShotInput; v: number; target: number; kind: Plan['kind'] } | null = null;
  const call = (t: number): Call | undefined => (canCallSafety(s) ? 'safety' : need === 'colour' ? { ball: t, pocket: 0 } : need === 'pocket' ? { ball: t, pocket: near?.pocket ?? 0 } : undefined);
  const attempt = (i: ShotInput, t: number, kind: Plan['kind'], n: number) => { if (tried > ENOUGH * 1.25 && best) return; let v = 0; for (let q = 0; q < n; q++) { const p = play(s, q ? shake(i, k, r, 0.9) : i, tb, chalk); if (q === 0 && !p.legal) return; v += p.win ? 2 : p.lose ? -2 : !p.legal ? -0.8 : p.keeps ? 0.6 : 0.42 - 0.95 * outlook(p.state, tb); } v /= n; if (!best || v > best.v) best = { i, v, target: t, kind }; };
  const near4 = [...on].map((id) => ({ id, p: s.balls.find((b) => b.id === id)!.pos })).sort((a, b) => Math.hypot(a.p.x - cue.x, a.p.y - cue.y) - Math.hypot(b.p.x - cue.x, b.p.y - cue.y)).slice(0, 5), budget = 10 + Math.round(26 * k.safety);
  for (const { id, p } of near4) for (let q = 0; q < budget / near4.length; q++) { const off = (r() * 2 - 1) * 1.85 * R, d = Math.hypot(p.x - cue.x, p.y - cue.y) || 1, gx = p.x - ((p.y - cue.y) / d) * off, gy = p.y + ((p.x - cue.x) / d) * off; attempt(input(aimAt(cue.x, cue.y, gx, gy), 0.5 + r() * r() * 3.2, 0, (r() - 0.5) * 0.6 * Math.min(1, k.spin), 0.05, 'standard', call(id)), id, 'safety', k.safety > 0.4 ? 2 : 1); }
  if (!best || (best as { v: number }).v < -0.3) { // cannot see one: kick off a cushion
    const hx = tb.length / 2 - R, hy = tb.width / 2 - R; for (const { id, p } of near4) for (const [mx, my] of [[2 * hx - p.x, p.y], [-2 * hx - p.x, p.y], [p.x, 2 * hy - p.y], [p.x, -2 * hy - p.y]]) for (const v of [1.8, 2.8]) for (const e of [-0.03, -0.015, 0, 0.015, 0.03]) { const a = aimAt(cue.x, cue.y, mx, my); attempt(input(turn(a.x, a.y, e), v, 0, 0, 0.05, 'standard', call(id)), id, 'kick', 1); }
    if (!best && k.spin >= 2) for (const { id, p } of near4.slice(0, 2)) { const a = aimAt(cue.x, cue.y, p.x, p.y); for (const el of [0.7, 0.9]) for (const v of [2.6, 3.4, 4.2]) attempt(input(a, v, 0, 0, el, 'jump', call(id)), id, 'kick', 1); }
  }
  return best;
}
function bestSpot(s: MatchState, on: number[], good: number[], tb: Table, k: Skill, r: () => number): { x: number; y: number } {
  let best = { x: s.balls.find((b) => b.id === 0)!.pos.x, y: s.balls.find((b) => b.id === 0)!.pos.y }, top = -1; const R = tb.ballR, others = s.balls.filter((b) => b.id !== 0);
  const test = (x: number, y: number) => { if (!canPlace(s, x, y)) return; const l = pots([...others, still(0, x, y)], on, good, tb, false); const v = l.length ? l[0].ease * 57.3 + (l.length > 1 ? 0.12 * Math.min(1, l[1].ease * 57.3) * k.ahead : 0) - (l[0].cut > 0.998 ? 0.08 * k.ahead : 0) : 0.0001 * r(); if (v > top) { top = v; best = { x, y }; } };
  if (s.cueBall === 'inHand') for (const id of on) { const o = s.balls.find((b) => b.id === id)!.pos; for (const p of tb.pockets) { const d = Math.hypot(p.mouthX - o.x, p.mouthY - o.y) || 1, ux = (p.mouthX - o.x) / d, uy = (p.mouthY - o.y) / d; for (const back of [0.18, 0.3, 0.45]) for (const a of [-0.35, -0.15, 0.06, 0.15, 0.35]) { const w = turn(-ux, -uy, a); test(o.x + w.x * back, o.y + w.y * back); } } }
  for (let i = 0; i < 60; i++) { const lx = tb.length / 2 - R; if (s.cueBall === 'inHand') test((r() * 2 - 1) * lx, (r() * 2 - 1) * (tb.width / 2 - R)); else if (s.cueBall === 'inD') { const a = r() * Math.PI - Math.PI / 2, q = Math.sqrt(r()) * tb.dRadius; test(tb.headString - Math.cos(a) * q, Math.sin(a) * q); } else test(-lx + r() * (tb.headString + lx), (r() * 2 - 1) * (tb.width / 2 - R)); }
  if (top < 0) for (let x = -tb.length / 2 + R; x < tb.length / 2; x += R) for (let y = -tb.width / 2 + R; y < tb.width / 2; y += R) if (canPlace(s, x, y)) return { x, y };
  return best;
}
function breakShot(s: MatchState, tb: Table, o: ThinkOptions, who: Persona, r: () => number): ShotInput {
  const on = legalTargets(s), k = SKILL[o.level], snk = s.options.mode === 'snooker', lvl = LEVELS.indexOf(o.level);
  if (snk) { const y = 0.1 * (r() < 0.5 ? 1 : -1), x = tb.headString - 0.06, last = s.balls.filter((b) => on.includes(b.id)).sort((a, b) => b.pos.x - a.pos.x || (b.pos.y - a.pos.y) * Math.sign(y))[0].pos, sg = Math.sign(y); return { ...input(aimAt(x, y, last.x - 0.01, last.y + sg * tb.ballR * 1.55), 2.5 + 0.1 * r(), -sg * 0.18, 0.1), cueBall: { x, y } }; }
  const apex = s.balls.filter((b) => b.id !== 0 && onTable(b)).sort((a, b) => a.pos.x - b.pos.x)[0].pos; let x = tb.headString - 0.03, y = (r() - 0.5) * 0.3 + (s.options.mode === '9ball' ? 0.3 : 0);
  for (let i = 0; i < 20 && !canPlace(s, x, y); i++) y = (r() - 0.5) * tb.width * 0.7; if (!canPlace(s, x, y)) { const q = bestSpot(s, on, on, tb, k, r); x = q.x; y = q.y; }
  if (s.options.mode === 'straight' && lvl >= 2) { const c = s.balls.filter((b) => b.id !== 0 && onTable(b)).sort((a, b) => b.pos.x - a.pos.x || a.pos.y - b.pos.y)[0].pos; return { ...input(aimAt(x, -0.3, c.x, c.y - tb.ballR * 1.6), 2.4, 0.3, 0), cueBall: { x, y: -0.3 }, call: undefined }; }
  const v = Math.min(9.2, (5.6 + lvl * 0.7) * Math.min(1.25, 0.75 + who.power * 0.28)); return { ...input(aimAt(x, y, apex.x, apex.y), v, 0, 0.06, 0.05, 'break'), cueBall: { x, y } };
}
function lagShot(s: MatchState, tb: Table): ShotInput {
  let best = input({ x: 1, y: 0 }, 1.9), gap = 9; for (let v = 1.2; v < 3.6; v += 0.03) { const i = input({ x: 1, y: 0 }, v), r = playShot(s.balls, i, tb, 1, { record: false }), c = r.final[0], n = r.events.filter((e) => e.type === 'cushion' && e.x > 0).length, d = c.pos.x + tb.length / 2; if (n === 1 && onTable(c) && d < gap) { gap = d; best = i; } } return best;
}
/** What to do when the rules hand over a choice. */
export function decide(s: MatchState, o: ThinkOptions): ChoiceId {
  const c = s.choice!.options, tb = tableFor(s.options), score = (id: ChoiceId) => { const n = applyChoice(s, s.choice!.player, id); if (n.phase === 'break') return n.team === s.choice!.team ? 0.56 : 0.45; const v = outlook(n, tb); return n.team === s.choice!.team ? v : 1 - v; };
  const r = rng(o.seed); return [...c].map((id) => ({ id, v: score(id) + (r() - 0.5) * SKILL[o.level].misread })).sort((a, b) => b.v - a.v)[0].id;
}
/** Form follows results: a few good shots build confidence, a bad miss dents it. */
export function feel(m: Mood, p: Plan, kept: boolean, legal: boolean, seed: number): Mood {
  const r = rng(seed), drift = (r() - 0.5) * 0.08; if (p.kind === 'safety' || p.kind === 'break' || p.kind === 'push') return { form: clamp(m.form + drift), streak: m.streak };
  return kept ? { form: clamp(m.form + 0.03 + drift), streak: Math.min(4, m.streak + 1) } : { form: clamp(m.form - (p.chance > 0.75 ? 0.12 : 0.02) - (legal ? 0 : 0.04) + drift), streak: 0 };
}
const clamp = (x: number) => Math.max(-0.7, Math.min(0.7, x));
export const wantsChalk = (s: MatchState, level: Level) => (s.chalk[s.player] ?? 1) < (level === 'Rookie' ? 0.35 : 0.7);
export { chalkAfter, isFree };
