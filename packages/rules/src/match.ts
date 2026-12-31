import { chalkAfter, makeTable, onTable, playShot, rack10, rack8, rack9, rackAny, rackSnooker, rng, still, validShot, isFree, cueBallHome, type BallState, type ShotInput, type ShotResult, type Table } from '@rackhouse/physics';
import { gather, objectBalls } from './facts.ts';
import { clearTo, placeCue, put, spotBall, spotColour } from './spot.ts';
import { MODES, OFFICIAL, type Choice, type ChoiceId, type CueBallRule, type Facts, type Foul, type FoulCode, type MatchOptions, type MatchState, type Ruling } from './types.ts';

const tables = new Map<string, Table>();
export function tableFor(o: MatchOptions): Table {
  const t = { ...o.table, id: o.mode === 'snooker' ? ('snooker' as const) : o.table.id === 'snooker' ? ('9ft' as const) : o.table.id }, k = JSON.stringify(t);
  let tb = tables.get(k); if (!tb) { tb = makeTable(t); tables.set(k, tb); if (tables.size > 60) tables.delete(tables.keys().next().value!); } return tb;
}
export const DEFAULTS: Omit<MatchOptions, 'teams'> = { mode: '8ball', table: { id: '9ft', pockets: 'standard', cloth: 'medium' }, house: OFFICIAL, raceTo: 1, breaks: 'alternate', turnStyle: 'shot', first: 'coin', seed: 1, target: 50, lives: 3, reds: 15, shotClock: 0 };

export const isSolid = (id: number) => id >= 1 && id <= 7;
export const isStripe = (id: number) => id >= 9 && id <= 15;
export const isRed = (id: number) => id >= 1 && id <= 15;
export const snookerValue = (id: number) => (isRed(id) ? 1 : id - 14);
export const ballName = (id: number, snooker = false) => snooker ? (isRed(id) ? 'red' : ['yellow', 'green', 'brown', 'blue', 'pink', 'black'][id - 16]) : id === 0 ? 'cue ball' : `${id}`;
const clone = <T>(x: T): T => structuredClone(x);

/** Problems with a set of options, or an empty list. */
export function checkOptions(o: MatchOptions): string[] {
  const m = MODES[o.mode], out: string[] = []; if (!m) return ['Unknown game'];
  const n = o.teams.length, players = o.teams.flat();
  if (o.mode === 'cutthroat' ? n !== 3 && n !== 5 : n < m.min || n > m.max) out.push(o.mode === 'cutthroat' ? 'Cutthroat needs 3 or 5 players' : m.solo ? `${m.name} needs ${m.min} to ${m.max} players` : `${m.name} needs two sides`);
  if (o.teams.some((t) => t.length < 1 || t.length > 4) || (m.solo && o.teams.some((t) => t.length !== 1))) out.push(m.solo ? 'Everyone plays for themselves in this game' : 'Each side needs 1 to 4 players');
  if (new Set(players).size !== players.length) out.push('Someone is on two sides');
  if (![1, 2, 3, 5, 7, 9].includes(o.raceTo)) out.push('Race length is not valid');
  if (!(o.target >= 10 && o.target <= 200) || !(o.lives >= 1 && o.lives <= 5)) out.push('Target or lives are not valid');
  return out;
}
export function createMatch(opts: Partial<MatchOptions> & { teams: string[][] }): MatchState {
  const options: MatchOptions = { ...DEFAULTS, ...opts }; const bad = checkOptions(options); if (bad.length) throw new Error(bad[0]);
  const n = options.teams.length, zero = () => Array<number>(n).fill(0);
  const s: MatchState = { v: 1, options, phase: 'break', rackNo: 0, balls: [], team: 0, player: '', cueBall: 'behindHeadString', pos: zero(), breakPos: zero(), breaker: 0, score: zero(), fouls: zero(), m: {}, shots: 0, chalk: Object.fromEntries(options.teams.flat().map((p) => [p, 1])), lag: Array(n).fill(null) };
  if (options.first === 'lag' && n === 2) { s.phase = 'lag'; s.team = 0; s.player = options.teams[0][0]; const tb = tableFor(options); s.balls = [still(0, tb.headString, -tb.width / 4)]; s.cueBall = 'inPlace'; return s; }
  s.breaker = typeof options.first === 'number' ? options.first % n : (rng(options.seed)() * n) | 0;
  startRack(s); return s;
}
function startRack(s: MatchState): void {
  const o = s.options, tb = tableFor(o), seed = (Math.imul(o.seed, 7919) + s.rackNo * 104729 + s.shots * 31) >>> 0, n = o.teams.length;
  s.rackNo++; s.phase = 'break'; s.choice = undefined; s.rackWinner = undefined; s.fouls = Array(n).fill(0); s.cueBall = o.mode === 'snooker' ? 'inD' : 'behindHeadString';
  switch (o.mode) {
    case '8ball': s.balls = rack8(tb, seed); s.m = { groups: [null, null], lastPocket: [null, null] }; break;
    case '9ball': s.balls = rack9(tb, seed); s.m = {}; break;
    case '10ball': s.balls = rack10(tb, seed); s.m = {}; break;
    case 'straight': s.balls = [cueBallHome(tb), ...rackAny(tb, seed)]; s.m = { opening: true, run: 0 }; break;
    case 'snooker': s.balls = rackSnooker(tb, seed, o.reds); s.m = { expect: 'red', points: [0, 0], run: 0 }; break;
    case 'cutthroat': { s.balls = [cueBallHome(tb), ...rackAny(tb, seed)]; const k = 15 / n; s.m = { owned: Array.from({ length: n }, (_, t) => Array.from({ length: k }, (_, i) => t * k + i + 1)) }; break; }
    case 'killer': s.balls = [cueBallHome(tb), ...rackAny(tb, seed)]; s.m = { lives: s.m.lives ?? Array(n).fill(o.lives) }; break;
  }
  s.team = s.breaker; const team = o.teams[s.team]; s.pos[s.team] = s.breakPos[s.team] % team.length; s.breakPos[s.team]++; s.player = team[s.pos[s.team]];
}

/** The balls the shooter may hit first. */
export function legalTargets(s: MatchState): number[] {
  if (s.phase === 'lag') return []; // only the cue ball is out, and there is nothing to hit
  const up = objectBalls(s.balls);
  switch (s.options.mode) {
    case '8ball': {
      if (s.phase === 'break') return up; const g = s.m.groups![s.team];
      if (!g) { const solids = up.filter(isSolid), stripes = up.filter(isStripe); return up.filter((b) => b !== 8 || !solids.length || !stripes.length); }
      const mine = up.filter(g === 'solids' ? isSolid : isStripe); return mine.length ? mine : up.filter((b) => b === 8);
    }
    case '9ball': case '10ball': return up.slice(0, 1);
    case 'snooker': {
      if (s.m.free) return up; const reds = up.filter(isRed);
      if (s.m.expect === 'red') return reds; if (s.m.expect === 'colour') return up.filter((b) => !isRed(b)); return up.slice(0, 1);
    }
    default: return up;
  }
}
/** What must be called before this shot, if anything. */
export function needsCall(s: MatchState): 'pocket' | 'colour' | null {
  const m = s.options.mode; if (s.phase !== 'play') return null;
  if (m === 'snooker') return s.m.expect === 'colour' || s.m.free ? 'colour' : null;
  if (m === '10ball' || m === 'straight') return 'pocket';
  if (m === '8ball') return s.options.house.callAll || legalTargets(s).join() === '8' ? 'pocket' : null;
  return null;
}
export const canPushOut = (s: MatchState) => s.phase === 'play' && !!s.m.pushAllowed;
export const canCallSafety = (s: MatchState) => s.phase === 'play' && ((s.options.mode === '8ball' && s.options.house.callAll) || s.options.mode === 'straight');

export function canPlace(s: MatchState, x: number, y: number): boolean {
  const tb = tableFor(s.options); if (s.cueBall === 'inPlace' || !isFree(s.balls, x, y, tb, 0)) return false;
  if (s.cueBall === 'behindHeadString') return x < tb.headString;
  if (s.cueBall === 'inD') return x <= tb.headString && (x - tb.headString) ** 2 + y * y <= tb.dRadius ** 2;
  return true;
}
/** Why a shot cannot be taken, or null when it can. The server trusts nothing else. */
export function refuse(s: MatchState, player: string, shot: ShotInput): string | null {
  if (s.phase !== 'break' && s.phase !== 'play' && s.phase !== 'lag') return 'It is not time to shoot';
  if (player !== s.player) return 'It is not your turn';
  if (!validShot(shot)) return 'That shot is not possible';
  if (shot.cueBall) { if (!canPlace(s, shot.cueBall.x, shot.cueBall.y)) return 'The cue ball cannot go there'; }
  else if (!onTable(s.balls.find((b) => b.id === 0)!)) return 'Place the cue ball first';
  const need = needsCall(s), up = objectBalls(s.balls), c = shot.call;
  if (c === 'pushOut') { if (!canPushOut(s)) return 'You cannot push out now'; }
  else if (c === 'safety') { if (!canCallSafety(s)) return 'You cannot call safety here'; }
  else if (need && (!c || !up.includes(c.ball) || (need === 'pocket' && !(c.pocket >= 0 && c.pocket < 6)))) return need === 'colour' ? 'Say which ball you are playing' : 'Call a ball and a pocket';
  else if (need === 'colour' && c && !legalTargets(s).includes(c.ball)) return 'That ball is not on';
  else if (c && need === 'pocket' && s.options.mode !== 'straight' && !(legalTargets(s).includes(c.ball) || s.options.mode === '10ball')) return 'You cannot call that ball';
  return null;
}

export interface Outcome { state: MatchState; ruling: Ruling; result: ShotResult }
/** Play a shot: physics, then the referee. The state passed in is left alone. */
export function takeShot(s0: MatchState, shot: ShotInput): Outcome {
  const result = playShot(s0.balls, shot, tableFor(s0.options), s0.chalk[s0.player] ?? 1);
  return { ...referee(s0, shot, result), result };
}
/** The referee alone, for a shot that has already been simulated. */
export function referee(s0: MatchState, shot: ShotInput, result: ShotResult): { state: MatchState; ruling: Ruling } {
  const s = clone(s0); s.chalk[s.player] = chalkAfter(s0.chalk[s0.player] ?? 1, shot);
  const ruling = judge(s, s0, shot, result, tableFor(s0.options)); s.last = ruling; return { state: s, ruling };
}
export const chalkUp = (s0: MatchState, player: string): MatchState => ({ ...s0, chalk: { ...s0.chalk, [player]: 1 } });

const TEXT: Record<FoulCode, string> = {
  scratch: 'the cue ball went in a pocket', cueOff: 'the cue ball left the table', wrongBall: '', noHit: 'the cue ball did not hit anything', noRail: 'nothing was pocketed or reached a cushion after the hit',
  ballOff: 'a ball left the table', doubleHit: 'the cue hit the cue ball twice, because the next ball was too close', headString: 'the cue ball had to cross the line first', breakRails: 'fewer than four balls reached a cushion', clock: 'time ran out', wrongPot: '',
};
interface Verdict { fouls: Foul[]; keeps: boolean; spot?: number[]; win?: number; choice?: { team: number; options: ChoiceId[] }; cueBall?: CueBallRule; points?: number[]; title?: string; detail?: string; stay?: boolean; matchWin?: number }
const foul = (code: FoulCode, message = TEXT[code]): Foul => ({ code, message });

function common(s: MatchState, f: Facts, targets: number[] | null, rails = true): Foul[] {
  const out: Foul[] = [], sn = s.options.mode === 'snooker';
  if (f.cuePotted) out.push(foul('scratch')); if (f.cueOff) out.push(foul('cueOff'));
  if (f.first === null) out.push(foul('noHit'));
  else if (targets && !targets.includes(f.first)) out.push(foul('wrongBall', `the ${ballName(f.first, sn)} was hit first`));
  else if (rails && !f.railAfter) out.push(foul('noRail'));
  if (f.off.length) out.push(foul('ballOff'));
  if (f.headString) out.push(foul('headString'));
  if (s.options.house.doubleHit && f.doubleHit) out.push(foul('doubleHit'));
  return out;
}
const other = (s: MatchState) => (s.team + 1) % s.options.teams.length;
const madeCall = (f: Facts, shot: ShotInput) => typeof shot.call === 'object' && f.potted.some((p) => p.ball === (shot.call as { ball: number }).ball && p.pocket === (shot.call as { pocket: number }).pocket);
const list = (ids: number[], sn = false) => { const n = ids.map((i) => (sn ? ballName(i, true) : `the ${i}`)); return n.length < 2 ? n.join('') : `${n.slice(0, -1).join(', ')} and ${n.at(-1)}`; };

function judge(s: MatchState, s0: MatchState, shot: ShotInput, r: ShotResult, tb: Table): Ruling {
  const shooter = { team: s.team, player: s.player };
  s.balls = r.final.map((b) => (onTable(b) ? still(b.id, b.pos.x, b.pos.y) : b)); s.shots++;
  if (s.phase === 'lag') return judgeLag(s, r, tb, shooter);
  const f = gather(r, shot, tb, s0.cueBall), v = VERDICT[s.options.mode](s, s0, f, shot, tb);
  return settle(s, v, f.potted.map((p) => p.ball), shooter, tb);
}
type Judge = (s: MatchState, s0: MatchState, f: Facts, shot: ShotInput, tb: Table) => Verdict;

const eight: Judge = (s, s0, f, shot) => {
  const h = s.options.house, opp = other(s), pots = f.potted.map((p) => p.ball), sunk8 = pots.includes(8), off8 = f.off.includes(8);
  if (s0.phase === 'break') {
    const fouls = common(s, f, null, false), clean = !fouls.length, enough = pots.length > 0 || f.railed >= 4, spot = off8 ? [8] : [];
    if (sunk8 && clean) return h.eightOnBreakWins ? { fouls, keeps: true, win: s.team, title: 'The 8 on the break' } : { fouls, keeps: true, choice: { team: s.team, options: ['spot8', 'rebreak'] }, title: 'The 8 went in on the break' };
    if (sunk8) return { fouls, keeps: false, choice: { team: opp, options: ['spot8Kitchen', 'rebreak'] } };
    if (!clean) return f.cuePotted || f.cueOff ? { fouls, keeps: false, spot, cueBall: 'behindHeadString' } : { fouls, keeps: false, spot, choice: { team: opp, options: ['accept', 'kitchen'] } };
    if (!enough) return { fouls, keeps: false, choice: { team: opp, options: ['accept', 'rebreakSelf', 'rebreakOther'] }, title: 'Illegal break', detail: 'No ball went in and fewer than four reached a cushion.' };
    if (h.groupsOnBreak && pots.length) { const g = isSolid(pots[0]) ? 'solids' : 'stripes'; s.m.groups![s.team] = g; s.m.groups![opp] = g === 'solids' ? 'stripes' : 'solids'; }
    return { fouls, keeps: pots.length > 0 };
  }
  const targets = legalTargets(s0), onEight = targets.length === 1 && targets[0] === 8, open = !s0.m.groups![s.team];
  const eightNow = onEight || (open && typeof shot.call === 'object' && shot.call.ball === 8);
  const fouls = common(s, f, targets), call = typeof shot.call === 'object' ? shot.call : null;
  if (off8) return { fouls, keeps: false, win: opp, title: 'The 8 left the table', detail: 'That loses the rack.' };
  if (sunk8) {
    const why = fouls.length ? 'It went in on a foul.' : !eightNow ? 'It went in too early.' : call && !madeCall(f, shot) ? 'It went in the wrong pocket.' : h.eightInLastPocket && s0.m.lastPocket![s.team] !== null && f.potted.find((p) => p.ball === 8)!.pocket !== s0.m.lastPocket![s.team] ? 'It had to go in your last pocket.' : shot.call === 'safety' ? 'It went in on a safety.' : '';
    return why ? { fouls, keeps: false, win: opp, title: 'The 8 is down too soon', detail: `${why} That loses the rack.` } : { fouls, keeps: true, win: s.team, title: 'The 8 is down' };
  }
  if (fouls.length) return { fouls, keeps: false };
  if (shot.call === 'safety') return { fouls, keeps: false, title: 'Safety' };
  const mine = open ? null : s0.m.groups![s.team] === 'solids' ? isSolid : isStripe;
  let good: number | null = null;
  if (h.callAll) good = call && madeCall(f, shot) ? call.ball : null; else good = pots.find((b) => (mine ? mine(b) : b !== 8)) ?? null;
  if (good === null) return { fouls, keeps: false, ...(!pots.length ? {} : h.callAll ? { title: 'Not the called shot', detail: `${call ? `You called the ${call.ball}. ` : ''}The ball stays down, and the turn passes.` } : { title: 'That one was theirs', detail: 'It stays down, and the turn passes.' }) };
  let title: string | undefined;
  if (open && good !== 8) { const g = isSolid(good) ? 'solids' : 'stripes'; s.m.groups![s.team] = g; s.m.groups![opp] = g === 'solids' ? 'stripes' : 'solids'; title = g === 'solids' ? 'You’re on solids' : 'You’re on stripes'; }
  s.m.lastPocket![s.team] = f.potted.find((p) => p.ball === good)!.pocket;
  return { fouls, keeps: true, title };
};

const rotation = (money: 9 | 10): Judge => (s, s0, f, shot) => {
  const h = s.options.house, opp = other(s), pots = f.potted.map((p) => p.ball), low = legalTargets(s0), money1 = pots.includes(money), gone = f.off.includes(money), brk = s0.phase === 'break', push = shot.call === 'pushOut';
  s.m.pushAllowed = false;
  const fouls = common(s, f, push ? null : low, !brk && !push).filter((x) => !(push && x.code === 'noHit'));
  if (brk && !fouls.length && !pots.length && f.railed < 4) fouls.push(foul('breakRails'));
  const spot = gone || (money1 && (fouls.length || push)) ? [money] : [];
  if (fouls.length) return { fouls, keeps: false, spot };
  if (brk) {
    if (money === 9 && h.threeBallBreak && pots.length + f.crossed < 3) return { fouls, keeps: false, spot: money1 ? [9] : [], choice: { team: opp, options: ['accept', 'handBack'] }, title: 'Weak break', detail: 'Three balls must go in or come back past the line.' };
    if (money === 9 && money1) return { fouls, keeps: true, win: s.team, title: 'The 9 on the break' };
    s.m.pushAllowed = true; return { fouls, keeps: pots.length > 0, spot: money1 ? [money] : [] };
  }
  if (push) return { fouls, keeps: false, spot, choice: { team: opp, options: ['shoot', 'passBack'] }, title: 'Push out' };
  if (money === 9) return money1 ? { fouls, keeps: true, win: s.team, title: 'The 9 is down' } : { fouls, keeps: pots.length > 0 };
  const made = madeCall(f, shot), last = objectBalls(s0.balls).length === 1;
  if (money1 && made && last) return { fouls, keeps: true, win: s.team, title: 'The 10 is down' };
  const back = money1 ? [10] : [];
  if (made) return { fouls, keeps: true, spot: back, ...(back.length ? { title: 'The 10 goes back', detail: 'It only counts as the last ball.' } : {}) };
  if (pots.length) return { fouls, keeps: false, spot: back, choice: { team: opp, options: ['shoot', 'passBack'] }, title: 'Not the called shot' };
  return { fouls, keeps: false };
};

const straight: Judge = (s, s0, f, shot, tb) => {
  const opp = other(s), pots = f.potted.map((p) => p.ball), made = madeCall(f, shot), pts = [0, 0], opening = !!s0.m.opening;
  const fouls = common(s, f, null, !opening), brk = opening && !made && (f.railed < 2 || !s0railed(f)); const bad = fouls.length > 0 || brk;
  if (opening && brk) {
    pts[s.team] = -2; s.score[s.team] -= 2; const spot = [...pots, ...f.off];
    if (f.cuePotted || f.cueOff) { s.m.opening = false; return { fouls: [foul('breakRails', 'the opening break did not send two balls to a cushion'), ...fouls], keeps: false, spot, points: pts, cueBall: 'behindHeadString' }; }
    return { fouls: [foul('breakRails', 'the opening break did not send two balls to a cushion')], keeps: false, spot, points: pts, choice: { team: opp, options: ['accept', 'rebreakOther'] } };
  }
  s.m.opening = false;
  if (bad) { pts[s.team] = -1; s.score[s.team] -= 1; s.m.run = 0; return { fouls, keeps: false, spot: [...pots, ...f.off], points: pts, cueBall: f.cuePotted || f.cueOff ? 'behindHeadString' : 'inPlace' }; }
  if (!made || shot.call === 'safety') { s.m.run = 0; return { fouls, keeps: false, spot: pots, ...(shot.call === 'safety' ? { title: 'Safety' } : pots.length ? { title: 'Not the called shot', detail: 'The ball goes back up.' } : {}) }; }
  pts[s.team] = pots.length; s.score[s.team] += pots.length; s.m.run = (s0.m.run ?? 0) + pots.length;
  if (s.score[s.team] >= s.options.target) return { fouls, keeps: true, points: pts, matchWin: s.team, title: `${s.options.target} up` };
  if (objectBalls(s.balls).length <= 1) { rerack14(s, tb); return { fouls, keeps: true, points: pts, stay: true, cueBall: s.cueBall, title: 'New rack', detail: 'Fourteen balls go back and you carry on.' }; }
  return { fouls, keeps: true, points: pts };
};
const s0railed = (f: Facts) => f.railAfter;
/** Rack fourteen and leave the fifteenth ball and the cue ball where the rule book says. */
function rerack14(s: MatchState, tb: Table): void {
  const left = objectBalls(s.balls), all = Array.from({ length: 15 }, (_, i) => i + 1), seed = (Math.imul(s.options.seed, 31) + s.shots * 7919) >>> 0, R = tb.ballR, cue = s.balls.find((b) => b.id === 0)!.pos, ball = left.length ? s.balls.find((b) => b.id === left[0])!.pos : null;
  const inRack = (p: { x: number; y: number }) => p.x > tb.footSpot - 2 * R && p.x < tb.footSpot + 9 * R && Math.abs(p.y) < 7 * R, cueIn = inRack(cue), ballIn = ball ? inRack(ball) : false, near = (p: { x: number; y: number }, x: number) => (p.x - x) ** 2 + p.y ** 2 < 4 * R * R;
  s.cueBall = 'inPlace'; let rack: BallState[], extra: BallState | null = null, c = still(0, cue.x, cue.y);
  if (!ball || (cueIn && ballIn)) { rack = rackAny(tb, seed); if (cueIn) { s.cueBall = 'behindHeadString'; c = cueBallHome(tb); } }
  else {
    rack = rackAny(tb, seed, all.filter((i) => i !== left[0])); extra = still(left[0], ball.x, ball.y);
    if (ballIn) extra = still(left[0], near(cue, tb.headString) ? 0 : tb.headString, 0);
    else if (cueIn) { if (ball.x >= tb.headString) { s.cueBall = 'behindHeadString'; c = cueBallHome(tb); } else c = still(0, near(ball, tb.headString) ? 0 : tb.headString, 0); }
  }
  s.balls = [c, ...rack, ...(extra ? [extra] : [])];
}

const snooker: Judge = (s, s0, f, shot, tb) => {
  const opp = other(s), up0 = objectBalls(s0.balls), pots = f.potted.map((p) => p.ball), expect = s0.m.expect!, free = !!s0.m.free, targets = legalTargets(s0), pts = [0, 0], reds0 = up0.filter(isRed).length;
  const named = typeof shot.call === 'object' ? shot.call.ball : null, base = expect === 'red' ? 1 : expect === 'clear' ? snookerValue(up0[0]) : 0;
  const on = free || expect === 'colour' ? (named !== null ? [named] : []) : targets;
  const fouls = common(s, f, on, false), good = (b: number) => (free ? b === named || (expect === 'red' ? isRed(b) : b === up0[0]) : on.includes(b));
  const wrong = pots.filter((b) => !good(b)); if (wrong.length && !fouls.length) fouls.push(foul('wrongPot', `the ${ballName(wrong[0], true)} went in`));
  s.m.free = false;
  const colours = [...pots, ...f.off].filter((b) => !isRed(b)), blackOnly = up0.length === 1 && up0[0] === 21;
  if (fouls.length) {
    const worth = Math.max(4, expect === 'colour' ? (named !== null ? snookerValue(named) : 4) : base, f.first !== null && fouls.some((x) => x.code === 'wrongBall') ? snookerValue(f.first) : 0, ...[...wrong, ...f.off].map(snookerValue));
    pts[opp] = worth; s.m.points![opp] += worth; s.m.run = 0;
    for (const c of colours.sort((a, b) => b - a)) spotColour(s.balls, c, tb);
    if (blackOnly) return { fouls, keeps: false, points: pts, win: s.m.points![s.team] > s.m.points![opp] ? s.team : opp };
    const reds = objectBalls(s.balls).filter(isRed).length; s.m.expect = reds ? 'red' : 'clear';
    const cueGone = f.cuePotted || f.cueOff, next = legalTargets({ ...s, team: opp }), snookered = !cueGone && !next.some((b) => clearTo(s.balls, b, next, tb));
    const options: ChoiceId[] = snookered ? ['freeBall', 'playOn', 'putBack'] : ['playOn', 'putBack'];
    if (s.options.house.missRule && !cueGone && fouls.some((x) => x.code === 'noHit' || x.code === 'wrongBall') && targets.some((b) => clearTo(s0.balls, b, targets, tb))) { options.push('replace'); s.m.before = clone(s0.balls); s.m.beforeRule = s0.cueBall; s.m.free = false; }
    return { fouls, keeps: false, points: pts, choice: { team: opp, options }, cueBall: cueGone ? 'inD' : 'inPlace' };
  }
  let got = 0; for (const b of pots) got += free && b === named && !(expect === 'red' && isRed(b)) ? base : snookerValue(b);
  pts[s.team] = got; s.m.points![s.team] += got; s.m.run = got ? (s0.m.run ?? 0) + got : 0;
  const reds = objectBalls(s.balls).filter(isRed).length;
  // Colours come back while reds are in play, on the colour after the last red, and after a free ball
  const comeBack = colours.filter((c) => expect !== 'clear' || (free && c === named && c !== up0[0]));
  for (const c of comeBack.sort((a, b) => b - a)) spotColour(s.balls, c, tb);
  if (!pots.length) { s.m.expect = reds ? 'red' : 'clear'; return { fouls, keeps: false }; }
  if (expect === 'red') s.m.expect = 'colour'; else s.m.expect = reds ? 'red' : 'clear';
  if (expect === 'red' && !reds && !reds0) s.m.expect = 'clear';
  if (!objectBalls(s.balls).length) {
    const [a, b] = s.m.points!; if (a === b) { spotColour(s.balls, 21, tb); s.m.expect = 'clear'; s.team = (rng(s.options.seed + s.shots)() * 2) | 0; return { fouls, keeps: true, points: pts, cueBall: 'inD', stay: true, title: 'Level! Re-spotted black', detail: 'Next score or foul wins the frame.' }; }
    return { fouls, keeps: true, points: pts, win: a > b ? 0 : 1 };
  }
  return { fouls, keeps: true, points: pts, title: `${ballName(pots[0], true)[0].toUpperCase()}${ballName(pots[0], true).slice(1)}, ${s.m.run}` };
};

const cutthroat: Judge = (s, s0, f, _shot, tb) => {
  const own = s0.m.owned!, pots = f.potted.map((p) => p.ball), brk = s0.phase === 'break', fouls = common(s, f, null, !brk), alive = (bs: BallState[]) => { const up = objectBalls(bs); return own.map((o) => o.some((b) => up.includes(b))); };
  if (brk && !fouls.length && !pots.length && f.railed < 4) fouls.push(foul('breakRails'));
  const spot: number[] = [];
  if (fouls.length) {
    const up = objectBalls(s.balls), was = alive(s0.balls);
    own.forEach((o, t) => { if (t === s.team || (!s.options.house.revive && !was[t])) return; const down = o.filter((b) => !up.includes(b)); if (down.length) spot.push(down[0]); });
    for (const b of pots) if (!own[s.team].includes(b) && !spot.includes(b)) spot.push(b);
  }
  const after = clone(s.balls); for (const b of spot) spotBall(after, b, tb);
  const live = alive(after), left = live.flatMap((x, i) => (x ? [i] : []));
  if (left.length <= 1) return { fouls, keeps: true, spot, win: left[0] ?? s.team };
  return { fouls, keeps: !fouls.length && live[s.team] && pots.some((b) => !own[s.team].includes(b)), spot };
};
const killer: Judge = (s, s0, f, _shot, tb) => {
  const lives = s.m.lives!, brk = s0.phase === 'break', fouls = common(s, f, null, !brk), pots = f.potted.length; let title: string | undefined;
  if (!brk && (fouls.length || !pots)) { lives[s.team]--; title = lives[s.team] ? `${lives[s.team]} ${lives[s.team] === 1 ? 'life' : 'lives'} left` : 'Out'; }
  else if (s.options.house.bonusLife && pots >= 2 && !fouls.length) { lives[s.team]++; title = 'Bonus life'; }
  const left = lives.flatMap((x, i) => (x > 0 ? [i] : [])); if (left.length === 1) return { fouls, keeps: false, win: left[0] };
  const spot = [...f.off];
  if (!objectBalls(s.balls).length && !spot.length) { const cue = s.balls.find((b) => b.id === 0)!; s.balls = [onTable(cue) ? cueBallHome(tb) : cue, ...rackAny(tb, (s.options.seed * 13 + s.shots) >>> 0)]; return { fouls, keeps: false, cueBall: 'behindHeadString', title: title ?? 'New rack', stay: false }; }
  return { fouls, keeps: false, spot, title };
};
const VERDICT: Record<MatchOptions['mode'], Judge> = { '8ball': eight, '9ball': rotation(9), '10ball': rotation(10), straight, snooker, cutthroat, killer };

const still_in = (s: MatchState, t: number) => (s.options.mode === 'killer' ? s.m.lives![t] > 0 : s.options.mode === 'cutthroat' ? s.m.owned![t].some((b) => objectBalls(s.balls).includes(b)) : true);
function setPlayer(s: MatchState, t: number): void { s.team = t; const team = s.options.teams[t]; s.player = team[s.pos[t] % team.length]; }
/** Work out who is up next once a shot is over. */
function moveOn(s: MatchState, keeps: boolean): void {
  if (keeps) { if (s.options.turnStyle === 'shot') s.pos[s.team]++; return setPlayer(s, s.team); }
  s.pos[s.team]++; let t = s.team; const n = s.options.teams.length;
  for (let i = 0; i < n; i++) { t = (t + 1) % n; if (still_in(s, t)) break; }
  setPlayer(s, t);
}
function settle(s: MatchState, v: Verdict, potted: number[], shooter: Ruling['shooter'], tb: Table): Ruling {
  const o = s.options, mode = o.mode, isFoul = v.fouls.length > 0, n = o.teams.length, cue = () => s.balls.find((b) => b.id === 0)!;
  s.phase = 'play'; s.choice = undefined;
  for (const id of v.spot ?? []) spotBall(s.balls, id, tb);
  let title = v.title, detail = v.detail ?? '', win = v.win;
  // Three fouls in a row
  if (isFoul) s.fouls[s.team]++; else s.fouls[s.team] = 0;
  const three = o.house.threeFouls && s.fouls[s.team] >= 3 && !(mode === 'straight' && v.fouls.some((f) => f.code === 'breakRails'));
  if (three && win === undefined && (mode === '9ball' || mode === '10ball')) { win = other(s); title = 'Three fouls in a row'; detail = 'That loses the rack.'; }
  s.cueBall = v.cueBall ?? (isFoul ? (o.house.kitchenAfterFoul ? 'behindHeadString' : 'inHand') : 'inPlace');
  if (!onTable(cue()) && s.cueBall === 'inPlace') s.cueBall = mode === 'snooker' ? 'inD' : mode === 'straight' ? 'behindHeadString' : 'inHand';
  const r: Ruling = { legal: !isFoul, fouls: v.fouls, spotted: v.spot ?? [], potted, points: v.points ?? Array(n).fill(0), title: '', detail: '', shooter, next: { team: s.team, player: s.player, cueBall: s.cueBall }, keeps: v.keeps };
  if (three && mode === 'straight') {
    s.score[s.team] -= 15; r.points[s.team] -= 15; s.fouls[s.team] = 0; title = 'Three fouls in a row'; detail = 'Fifteen more points off, and you break again.';
    s.balls = [cueBallHome(tb), ...rackAny(tb, (o.seed + s.shots * 17) >>> 0)]; s.m.opening = true; s.cueBall = 'behindHeadString'; v = { ...v, keeps: true, stay: true, choice: undefined };
  }
  if (v.matchWin !== undefined) { s.phase = 'matchOver'; s.winner = r.matchWinner = v.matchWin; r.rackWinner = v.matchWin; }
  else if (win !== undefined) {
    r.rackWinner = s.rackWinner = win; s.phase = 'rackOver'; s.score[win]++;
    if (mode === 'killer' || s.score[win] >= o.raceTo) { s.phase = 'matchOver'; s.winner = r.matchWinner = win; }
  } else if (v.choice) {
    s.choice = { team: v.choice.team, player: '', options: v.choice.options }; s.phase = 'choice';
    if (v.choice.team !== s.team) { moveOn(s, false); setPlayer(s, v.choice.team); }
    s.choice.player = s.player; r.choice = s.choice;
  } else if (v.stay) setPlayer(s, s.team); else moveOn(s, v.keeps);
  if (s.phase === 'play' && mode === 'straight' && s.m.opening) s.phase = 'break';
  if (!onTable(cue())) { put(s.balls, 0, s.cueBall === 'inHand' ? -tb.length / 8 : tb.headString - (mode === 'snooker' ? 0.05 : 0.1), 0); placeCue(s.balls, cue().pos.x, 0, tb); }
  r.next = { team: s.team, player: s.player, cueBall: s.cueBall };
  const sn = mode === 'snooker';
  r.title = isFoul && win === undefined && !three ? 'Foul' : title ?? (potted.length ? `${v.keeps ? '' : ''}${potted.length > 1 ? 'Down go' : 'Down goes'} ${list(potted, sn)}` : win !== undefined ? 'Rack over' : 'No ball');
  if (isFoul && win === undefined && !three) { const t = v.fouls[0].message; r.detail = `${t[0].toUpperCase()}${t.slice(1)}.${detail ? ` ${detail}` : ''}`; if (title && title !== 'Foul') r.detail += ` ${title}.`; } else r.detail = detail || (isFoul ? `${v.fouls[0].message[0].toUpperCase()}${v.fouls[0].message.slice(1)}.` : '');
  if (o.house.threeFouls && s.fouls[shooter.team] === 2 && (mode === '9ball' || mode === '10ball' || mode === 'straight')) r.detail += ' That is two in a row. A third loses ' + (mode === 'straight' ? 'fifteen points.' : 'the rack.');
  return r;
}

export function applyChoice(s0: MatchState, player: string, id: ChoiceId): MatchState {
  if (s0.phase !== 'choice' || !s0.choice || s0.choice.player !== player || !s0.choice.options.includes(id)) throw new Error('That is not one of the choices');
  const s = clone(s0), c: Choice = s.choice!, tb = tableFor(s.options), chooser = c.team, opp = (chooser + 1) % 2; s.choice = undefined; s.phase = 'play';
  const kitchen = () => { s.cueBall = 'behindHeadString'; const q = cueBallHome(tb).pos; placeCue(s.balls, q.x, q.y, tb); };
  const rack = (who: number) => { s.rackNo--; s.breaker = who; s.breakPos[who] = Math.max(0, s.breakPos[who] - (who === s0.breaker ? 1 : 0)); s.shots++; startRack(s); };
  switch (id) {
    case 'kitchen': kitchen(); break;
    case 'spot8': spotBall(s.balls, 8, tb); break;
    case 'spot8Kitchen': kitchen(); spotBall(s.balls, 8, tb); break;
    case 'rebreak': rack(chooser); break;
    case 'rebreakSelf': rack(chooser); break;
    case 'rebreakOther': { const sc = [...s.score]; rack(opp); s.score = sc; break; }
    case 'accept': s.m.pushAllowed = false; if (s.options.mode === 'straight') s.m.opening = false; if (s.cueBall !== 'inPlace') s.cueBall = 'inPlace'; break;
    case 'handBack': s.m.pushAllowed = true; setPlayer(s, opp); break;
    // After a push out handed back, the partner plays. That is the standard doubles rule.
    case 'passBack': setPlayer(s, opp); break;
    case 'putBack': s.pos[opp]--; if (s.pos[opp] < 0) s.pos[opp] = 0; setPlayer(s, opp); break;
    case 'replace': s.balls = s.m.before!; s.cueBall = s.m.beforeRule === 'inD' ? 'inD' : 'inPlace'; s.pos[opp]--; if (s.pos[opp] < 0) s.pos[opp] = 0; setPlayer(s, opp); break;
    case 'freeBall': s.m.free = true; break;
    case 'shoot': case 'playOn': break;
  }
  if (id !== 'replace' || s.m.before) { s.m.before = undefined; s.m.beforeRule = undefined; }
  return s;
}
export function nextRack(s0: MatchState): MatchState {
  if (s0.phase !== 'rackOver') throw new Error('The rack is not over');
  const s = clone(s0), n = s.options.teams.length, w = s.rackWinner!; s.breaker = s.options.breaks === 'winner' ? w : s.options.breaks === 'loser' ? (n === 2 ? 1 - w : (w + 1) % n) : (s.breaker + 1) % n; startRack(s); return s;
}
/** The shot clock ran out: a standard foul without a shot. */
export function clockFoul(s0: MatchState): { state: MatchState; ruling: Ruling } {
  const s = clone(s0), tb = tableFor(s.options), shooter = { team: s.team, player: s.player }, v: Verdict = { fouls: [foul('clock')], keeps: false }; s.shots++;
  if (s0.phase === 'choice') { const st = applyChoice(s0, s0.choice!.player, s0.choice!.options[0]); return { state: st, ruling: { ...s0.last!, title: 'Time', detail: 'The first choice was taken.', choice: undefined, next: { team: st.team, player: st.player, cueBall: st.cueBall } } }; }
  if (s0.phase === 'lag') { s.lag[s.team] = Infinity; const ruling = lagNext(s, tb, shooter, true); s.last = ruling; return { state: s, ruling }; }
  if (s.options.mode === 'killer') s.m.lives![s.team]--;
  if (s.options.mode === 'killer') { const left = s.m.lives!.flatMap((x, i) => (x > 0 ? [i] : [])); if (left.length === 1) v.win = left[0]; }
  if (s.options.mode === 'snooker') { const o = other(s); s.m.points![o] += 4; v.points = o ? [0, 4] : [4, 0]; v.cueBall = 'inPlace'; s.m.expect = objectBalls(s.balls).some(isRed) ? 'red' : 'clear'; s.m.free = false; }
  if (s.options.mode === 'straight') { s.score[s.team]--; v.points = s.team ? [0, -1] : [-1, 0]; v.cueBall = 'inPlace'; }
  const ruling = settle(s, v, [], shooter, tb); if (s0.phase === 'break' && s.phase === 'play') { s.phase = 'break'; s.cueBall = s0.cueBall; ruling.next.cueBall = s.cueBall; } s.last = ruling; return { state: s, ruling };
}
export function concede(s0: MatchState, team: number, what: 'rack' | 'match'): MatchState {
  if (s0.phase === 'matchOver' || s0.phase === 'rackOver') return s0;
  const s = clone(s0), n = s.options.teams.length; s.choice = undefined;
  if (n > 2) {
    if (s.options.mode === 'killer') s.m.lives![team] = 0; else for (const b of s.m.owned![team]) { const q = s.balls.find((x) => x.id === b); if (q) q.motion = 'pocketed'; }
    const left = s.options.teams.flatMap((_, i) => (still_in(s, i) ? [i] : [])); if (left.length === 1) { s.phase = 'matchOver'; s.winner = s.rackWinner = left[0]; s.score[left[0]]++; } else if (s.team === team) { s.phase = s.phase === 'break' ? 'break' : 'play'; moveOn(s, false); } return s;
  }
  const w = 1 - team; if (s.options.mode === 'straight' || what === 'match') { s.phase = 'matchOver'; s.winner = w; return s; }
  s.score[w]++; s.rackWinner = w; s.phase = 'rackOver'; if (s.score[w] >= s.options.raceTo) { s.phase = 'matchOver'; s.winner = w; } return s;
}
/** Both sides agree nobody can make progress: the same side breaks again. */
export function stalemate(s0: MatchState): MatchState { const s = clone(s0); s.rackNo--; s.breakPos[s.breaker] = Math.max(0, s.breakPos[s.breaker] - 1); s.shots++; startRack(s); return s; }

function judgeLag(s: MatchState, r: ShotResult, tb: Table, shooter: Ruling['shooter']): Ruling {
  const cue = r.final[0], foot = r.events.filter((e) => e.type === 'cushion' && e.x > tb.length / 2 - 2 * tb.ballR).length, side = r.events.some((e) => e.type === 'cushion' && Math.abs(e.y) > tb.width / 2 - 1.5 * tb.ballR && Math.abs(e.x) < tb.length / 2 - 2 * tb.ballR);
  const home = s.team === 0 ? -1 : 1, crossed = r.segments.some((q) => q.p[1] * home < 0), bad = !onTable(cue) || foot !== 1 || side || crossed;
  s.lag[s.team] = bad ? Infinity : cue.pos.x + tb.length / 2; return lagNext(s, tb, shooter, bad);
}
function lagNext(s: MatchState, tb: Table, shooter: Ruling['shooter'], bad: boolean): Ruling {
  const mm = s.lag[shooter.team]!, r: Ruling = { legal: !bad, fouls: [], spotted: [], potted: [], points: [0, 0], title: bad ? 'That lag does not count' : `${Math.round((mm - tb.ballR) * 100)} cm from the cushion`, detail: '', shooter, next: { team: 0, player: '', cueBall: 'inPlace' }, keeps: false };
  const again = () => { s.lag = [null, null]; s.team = 0; s.player = s.options.teams[0][0]; s.balls = [still(0, tb.headString, -tb.width / 4)]; };
  if (s.team === 0 && s.lag[1] === null) { s.team = 1; s.player = s.options.teams[1][0]; s.balls = [still(0, tb.headString, tb.width / 4)]; }
  else { const [a, b] = s.lag as number[]; if (a === b) { again(); r.detail = 'Too close to call. Lag again.'; } else { s.breaker = a < b ? 0 : 1; r.detail = 'The closer side breaks.'; startRack(s); } }
  r.next = { team: s.team, player: s.player, cueBall: s.cueBall }; return r;
}
