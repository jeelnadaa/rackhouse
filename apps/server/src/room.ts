import { randomBytes, randomInt } from 'node:crypto';
import { onTable, type ShotInput } from '@rackhouse/physics';
import { applyChoice, chalkUp, checkOptions, clockFoul, concede, createMatch, DEFAULTS, HOUSE, MODES, nextRack, OFFICIAL, refuse, takeShot, type ChoiceId, type MatchOptions, type MatchState } from '@rackhouse/rules';
import { feel, LEVELS, newMood, PERSONAS, wantsChalk, type Mood, type Plan } from '@rackhouse/ai';
import { cleanName, CODE_CHARS, EMOTE_LIST, type LevelName, type Member, type Party, type ToClient, type ToServer } from '@rackhouse/shared';

export interface Think { think(s: MatchState, o: object): Promise<Plan>; decide(s: MatchState, o: object): Promise<ChoiceId> }
export interface Timing { away: number; empty: number; idle: number; ai: number }
export const TIMING: Timing = { away: 60_000, empty: 5 * 60_000, idle: 2 * 3600_000, ai: 1 };
export interface Saved { party: Party; tokens: [string, string][]; state: MatchState | null; at: number }
type Send = (m: ToClient) => void;
export const newCode = (taken: (c: string) => boolean): string => { for (;;) { let c = ''; for (let i = 0; i < 6; i++) c += CODE_CHARS[randomInt(CODE_CHARS.length)]; if (!taken(c)) return c; } };
const oneOf = <T,>(v: unknown, list: readonly T[], or: T): T => (list.includes(v as T) ? (v as T) : or);
const HOUSE_KEYS = Object.keys(OFFICIAL) as (keyof typeof OFFICIAL)[];
/** Take only known, valid settings from what a client sent. */
export function cleanOptions(o: Party['options'], p: Partial<Party['options']>): Party['options'] {
  const t = p.table ?? {}, h = p.house as Record<string, unknown> | undefined;
  return { mode: oneOf(p.mode, Object.keys(MODES) as MatchOptions['mode'][], o.mode), table: { id: oneOf(t.id, ['7ft', '8ft', '9ft', 'snooker'] as const, o.table.id ?? '9ft'), pockets: oneOf(t.pockets, ['forgiving', 'standard', 'tight'] as const, o.table.pockets ?? 'standard'), cloth: oneOf(t.cloth, ['slow', 'medium', 'fast'] as const, o.table.cloth ?? 'medium') }, house: h ? (Object.fromEntries(HOUSE_KEYS.map((k) => [k, typeof h[k] === 'boolean' ? h[k] : o.house[k]])) as unknown as typeof OFFICIAL) : o.house, raceTo: oneOf(p.raceTo, [1, 2, 3, 5, 7, 9], o.raceTo), breaks: oneOf(p.breaks, ['alternate', 'winner', 'loser'] as const, o.breaks), turnStyle: oneOf(p.turnStyle, ['shot', 'turn'] as const, o.turnStyle), first: oneOf(p.first, ['coin', 'lag'] as const, o.first === 'lag' ? 'lag' : 'coin'), target: oneOf(p.target, [25, 50, 100, 150], o.target), lives: oneOf(p.lives, [1, 2, 3, 4, 5], o.lives), reds: oneOf(p.reds, [6, 10, 15] as const, o.reds), shotClock: oneOf(p.shotClock, [0, 20, 35, 60] as const, o.shotClock) };
}
/** One party. Knows nothing about sockets, so it can be tested on its own. */
export class Room {
  party: Party; state: MatchState | null = null; tokens = new Map<string, string>(); private links = new Map<string, Send>(); private timers = new Set<ReturnType<typeof setTimeout>>(); private clockT?: ReturnType<typeof setTimeout>; private clockEnd = 0; private turn = 0; private moods: Record<string, Mood> = {}; touched = Date.now(); private brain: Think; private time: Timing; onChange?: () => void; onClose?: (why: string) => void; closed = false; private busyUntil = 0; private awayT = new Map<string, ReturnType<typeof setTimeout>>(); private emptyT?: ReturnType<typeof setTimeout>;
  constructor(code: string, brain: Think, time: Timing = TIMING, saved?: Saved) {
    this.brain = brain; this.time = time; const { seed: _s, ...rest } = DEFAULTS; void _s; this.party = saved?.party ?? { code, host: '', locked: false, phase: 'lobby', members: [], options: { ...rest, house: { ...HOUSE, doubleHit: false }, turnStyle: 'turn', raceTo: 1 }, guide: 'Full', stroke: 'Assisted', room: 'rackhouse', cover: 'Club', points: true };
    if (saved) { this.state = saved.state; this.tokens = new Map(saved.tokens); for (const m of this.party.members) if (!m.ai) { m.online = false; m.awaySince = Date.now(); this.watchAway(m); } this.watchEmpty(); }
  }
  save(): Saved { return { party: this.party, tokens: [...this.tokens], state: this.state, at: Date.now() }; }
  private all(m: ToClient, but?: string) { for (const [id, f] of this.links) if (id !== but) f(m); }
  private tell(id: string, m: ToClient) { this.links.get(id)?.(m); }
  private wait(ms: number, f: () => void) { const t = setTimeout(() => { this.timers.delete(t); if (!this.closed) f(); }, ms); this.timers.add(t); return t; }
  private sync() { this.all({ t: 'party', party: this.party }); this.onChange?.(); }
  member(id: string) { return this.party.members.find((m) => m.id === id); }
  get online() { return this.links.size; }

  join(name: string, token: string | undefined, send: Send): string | null {
    this.touched = Date.now(); const known = token ? [...this.tokens].find(([, t]) => t === token)?.[0] : undefined, back = known ? this.member(known) : undefined;
    if (back) { const old = this.links.get(back.id); if (old && old !== send) old({ t: 'bye', why: 'You opened this party somewhere else' }); back.online = true; back.left = undefined; back.awaySince = undefined; if (back.covered) { back.covered = false; } clearTimeout(this.awayT.get(back.id)); this.links.set(back.id, send); clearTimeout(this.emptyT); if (!this.member(this.party.host)?.online) this.party.host = back.id; send({ t: 'welcome', you: back.id, token: token!, party: this.party, state: this.state, clock: this.left() }); this.sync(); this.go(); return back.id; }
    const people = this.party.members.filter((m) => !m.ai); if (this.party.locked) { send({ t: 'bye', why: 'That party is locked' }); return null; } if (people.length >= 28) { send({ t: 'bye', why: 'That party is full' }); return null; }
    let n = cleanName(name); if (this.party.members.some((m) => m.name === n)) { let k = 2; while (this.party.members.some((m) => m.name === `${n} ${k}`)) k++; n = `${n} ${k}`; } const id = 'm' + randomBytes(5).toString('hex'), tk = randomBytes(18).toString('base64url'); this.tokens.set(id, tk);
    const seated = this.party.members.filter((m) => m.seat !== null).length, solo = MODES[this.party.options.mode].solo, seat = this.party.phase === 'match' || seated >= 8 ? null : solo ? seated : [0, 1].map((s) => this.party.members.filter((m) => m.seat === s).length).reduce((a, c, i, all) => (c < all[a] ? i : a), 0);
    this.party.members.push({ id, name: n, online: true, seat, wins: 0 }); if (!this.party.host || !this.member(this.party.host)) this.party.host = id; this.links.set(id, send); clearTimeout(this.emptyT); send({ t: 'welcome', you: id, token: tk, party: this.party, state: this.state, clock: this.left() }); this.sync(); return id;
  }
  /** Someone who never left, after the server itself slept. Nobody else needs telling. */
  resume(id: string, send: Send) { const m = this.member(id); if (!m) return; m.online = true; m.awaySince = undefined; clearTimeout(this.awayT.get(id)); clearTimeout(this.emptyT); this.links.set(id, send); }
  /** The connection dropped. They keep their place. */
  drop(id: string, send?: Send) { if (send && this.links.get(id) !== send) return; const m = this.member(id); this.links.delete(id); if (!m || this.closed) return; m.online = false; m.awaySince = Date.now(); if (this.party.host === id) this.newHost(); this.watchAway(m); this.watchEmpty(); this.sync(); }
  private watchEmpty() { if (this.links.size) return; clearTimeout(this.emptyT); this.emptyT = this.wait(this.time.empty, () => { if (!this.links.size) this.close('Everyone left'); }); }
  private watchAway(m: Member) { clearTimeout(this.awayT.get(m.id)); this.awayT.set(m.id, this.wait(this.time.away, () => { if (m.online) return; if (this.party.phase === 'match' && this.playing(m.id)) { m.covered = true; this.sync(); this.go(); } else if (this.party.phase === 'lobby') this.forget(m.id); })); }
  private newHost() { const n = this.party.members.find((m) => m.online && !m.ai); if (n) this.party.host = n.id; }
  private playing(id: string) { return !!this.state && this.state.options.teams.some((t) => t.includes(id)); }
  private forget(id: string) { this.party.members = this.party.members.filter((m) => m.id !== id); this.tokens.delete(id); if (this.party.host === id) this.newHost(); this.sync(); }
  close(why: string) { if (this.closed) return; this.closed = true; this.all({ t: 'bye', why }); for (const t of this.timers) clearTimeout(t); clearTimeout(this.clockT); this.links.clear(); this.onClose?.(why); }
  stop() { this.closed = true; for (const t of this.timers) clearTimeout(t); clearTimeout(this.clockT); }

  handle(id: string, m: ToServer): void {
    const me = this.member(id); if (!me || this.closed) return; this.touched = Date.now(); const host = this.party.host === id, p = this.party, no = (message: string) => this.tell(id, { t: 'error', message }), s = this.state;
    switch (m.t) {
      case 'ping': this.tell(id, { t: 'pong' }); return;
      case 'name': me.name = cleanName(m.name); this.sync(); return;
      case 'leave': this.links.delete(id); me.online = false; me.left = true; if (p.members.every((q) => q.ai || q.left)) { this.close('Everyone left'); return; } if (p.phase === 'match' && this.playing(id)) { me.covered = true; if (p.host === id) this.newHost(); this.sync(); this.go(); } else this.forget(id); this.watchEmpty(); return;
      case 'emote': if (EMOTE_LIST.includes(m.text)) this.all({ t: 'emote', from: id, text: m.text }); return;
      case 'options': if (!host || p.phase !== 'lobby') return no('Only the host can change that'); if (m.options && typeof m.options === 'object') { const was = MODES[p.options.mode].solo; p.options = cleanOptions(p.options, m.options); if (MODES[p.options.mode].solo !== was) this.reseat(); } if (m.guide) p.guide = oneOf(m.guide, ['Extended', 'Full', 'Short', 'Contact only', 'Off'], p.guide); if (m.stroke) p.stroke = oneOf(m.stroke, ['Assisted', 'Real stroke'], p.stroke); if (m.room) p.room = oneOf(m.room, ['rackhouse', 'cornerbar', 'basement', 'arena', 'rooftop', 'snookerclub'], p.room); if (m.cover) p.cover = oneOf(m.cover, LEVELS, p.cover); if (typeof m.points === 'boolean') p.points = m.points; this.sync(); return;
      case 'seat': { const who = this.member(m.id); if (!who || p.phase !== 'lobby' || (!host && m.id !== id)) return no('You cannot move them'); const n = m.seat; if (n !== null && !(Number.isInteger(n) && n >= 0 && n < 8)) return; const solo = MODES[p.options.mode].solo; if (n !== null && !solo && (n > 1 || p.members.filter((x) => x.seat === n && x.id !== m.id).length >= 4)) return no('That side is full'); if (n !== null && who.seat === null && p.members.filter((x) => x.seat !== null).length >= 8) return no('All eight places are taken'); who.seat = n; if (solo) this.reseat(); this.sync(); return; }
      case 'addAi': { if (!host || p.phase !== 'lobby') return no('Only the host can add players'); if (p.members.filter((x) => x.seat !== null).length >= 8) return no('All eight places are taken'); const persona = m.persona in PERSONAS && !p.members.some((x) => x.ai?.persona === m.persona) ? m.persona : Object.keys(PERSONAS).find((k) => !p.members.some((x) => x.ai?.persona === k)); if (!persona) return no('Everyone is already here'); const solo = MODES[p.options.mode].solo, c = [0, 1].map((q) => p.members.filter((x) => x.seat === q).length); p.members.push({ id: 'a' + randomBytes(4).toString('hex'), name: persona, online: true, ai: { level: oneOf(m.level, LEVELS, 'Club') as LevelName, persona }, seat: solo ? p.members.filter((x) => x.seat !== null).length : c[1] < c[0] ? 1 : c[0] < 4 && c[0] <= c[1] ? 0 : 1, wins: 0 }); if (solo) this.reseat(); this.sync(); return; }
      case 'remove': { if (!host || m.id === id) return no('Only the host can remove players'); const who = this.member(m.id); if (!who) return; if (p.phase === 'match' && this.playing(m.id)) return no('Finish the match first'); this.tell(m.id, { t: 'bye', why: 'The host removed you from the party' }); this.links.delete(m.id); this.forget(m.id); if (MODES[p.options.mode].solo) this.reseat(); this.sync(); return; }
      case 'lock': if (!host) return no('Only the host can lock the party'); p.locked = !!m.on; this.sync(); return;
      case 'start': { if (!host || p.phase !== 'lobby') return no('Only the host can start'); const solo = MODES[p.options.mode].solo, seated = p.members.filter((x) => x.seat !== null).sort((a, b) => a.seat! - b.seat!), teams = solo ? seated.map((x) => [x.id]) : [0, 1].map((q) => seated.filter((x) => x.seat === q).map((x) => x.id)); const o: MatchOptions = { ...p.options, table: { ...p.options.table, seed: randomInt(1000) }, teams, seed: randomInt(2 ** 31 - 1) }, bad = teams.some((t) => !t.length) ? ['Both sides need a player'] : checkOptions(o); if (bad.length) return no(bad[0]); this.state = createMatch(o); p.phase = 'match'; this.moods = {}; for (const x of seated) this.moods[x.id] = newMood(randomInt(1e6)); this.busyUntil = 0; this.sync(); this.all({ t: 'match', state: this.state }); this.go(); return; }
      case 'lobby': if (!host) return no('Only the host can do that'); if (s && s.phase !== 'matchOver' && !p.members.some((x) => x.online)) return; this.turn++; clearTimeout(this.clockT); this.state = null; p.phase = 'lobby'; for (const x of [...p.members]) if (!x.online) this.forget(x.id); this.sync(); return;
      case 'aim': if (s && s.player === id && okAim(m.a)) this.all({ t: 'aim', from: id, a: m.a }, id); return;
      case 'point': if (s && p.points && Number.isFinite(m.x) && Number.isFinite(m.y)) { const team = s.options.teams.find((t) => t.includes(id)); if (team) for (const x of team) if (x !== id) this.tell(x, { t: 'point', from: id, x: m.x, y: m.y }); } return;
      case 'chalk': if (s && s.player === id) this.state = chalkUp(s, id); return;
      case 'shoot': { if (!s) return no('There is no match'); if (m.n !== s.shots) return this.tell(id, { t: 'state', state: s }); const why = refuse(s, id, m.shot); if (why) { no(why); this.tell(id, { t: 'state', state: s }); return; } this.shoot(m.shot, id); return; }
      case 'choose': { if (!s) return; try { this.state = applyChoice(s, id, m.id); } catch (e) { return no((e as Error).message); } this.all({ t: 'state', state: this.state }); this.go(); return; }
      case 'next': if (s?.phase === 'rackOver' && (host || this.playing(id))) { this.state = nextRack(s); this.all({ t: 'state', state: this.state }); this.go(); } return;
      case 'concede': { if (!s) return; const t = s.options.teams.findIndex((x) => x.includes(id)); if (t < 0) return; this.state = concede(s, t, m.what === 'match' ? 'match' : 'rack'); this.turn++; this.all({ t: 'state', state: this.state }); this.go(); return; }
    }
  }
  private reseat() { let k = 0; const solo = MODES[this.party.options.mode].solo, c = [0, 0]; for (const m of this.party.members.filter((x) => x.seat !== null).sort((a, b) => a.seat! - b.seat!)) { if (solo) m.seat = k++; else { const t = c[0] <= c[1] ? 0 : 1; c[t]++; m.seat = c[t] > 4 ? null : t; } } }
  private shoot(shot: ShotInput, by: string) {
    const s = this.state!, chalk = s.chalk[by] ?? 1, n = s.shots, clean: ShotInput = { aim: { x: shot.aim.x, y: shot.aim.y }, cueSpeed: shot.cueSpeed, tip: { side: shot.tip.side, vertical: shot.tip.vertical }, elevation: shot.elevation, cue: shot.cue, ...(shot.cueBall ? { cueBall: { x: shot.cueBall.x, y: shot.cueBall.y } } : {}), ...(shot.call ? { call: typeof shot.call === 'string' ? shot.call : { ball: shot.call.ball, pocket: shot.call.pocket } } : {}) };
    const { state, ruling, result } = takeShot(s, clean); this.state = state; this.busyUntil = Date.now() + (result.duration * 1000 + 1700) * this.time.ai; this.all({ t: 'shot', by, shot: clean, chalk, state, ruling, checksum: result.checksum, n }); this.last = { ruling }; if (ruling.matchWinner !== undefined) this.won(ruling.matchWinner); this.onChange?.(); this.go();
  }
  last: { ruling: ReturnType<typeof takeShot>['ruling'] } | null = null; private counted = '';
  private won(team: number) { const k = `${this.state!.options.seed}`; if (this.counted === k) return; this.counted = k; for (const id of this.state!.options.teams[team]) { const m = this.member(id); if (m) m.wins++; } this.sync(); }
  private left() { return this.clockEnd ? Math.max(0, this.clockEnd - Date.now()) : null; }
  /** Work out what should happen next, and who has to do it. */
  private go() {
    const s = this.state, turn = ++this.turn; clearTimeout(this.clockT); this.clockEnd = 0; if (!s || this.party.phase !== 'match') return; if (s.phase === 'matchOver') { this.won(s.winner!); this.all({ t: 'clock', ms: null }); return; } if (s.phase === 'rackOver') { this.all({ t: 'clock', ms: null }); if (!this.party.members.some((m) => m.online && !m.ai && this.playing(m.id))) this.wait(4000 * this.time.ai, () => { if (turn === this.turn && this.state?.phase === 'rackOver') { this.state = nextRack(this.state); this.all({ t: 'state', state: this.state }); this.go(); } }); return; }
    const m = this.member(s.player), lead = Math.max(0, this.busyUntil - Date.now()); if (!m || m.ai || m.covered) { this.ai(s, m, turn, lead); return; }
    const c = s.options.shotClock; if (c) { const ms = (s.phase === 'break' ? 60 : c) * 1000; this.clockEnd = Date.now() + lead + ms; this.wait(lead, () => { if (turn === this.turn) this.all({ t: 'clock', ms: this.left() }); }); this.clockT = setTimeout(() => { if (turn !== this.turn || !this.state) return; if (!m.online && !m.covered) { m.covered = true; this.sync(); this.go(); return; } const { state, ruling } = clockFoul(this.state); this.state = state; this.all({ t: 'state', state, ruling }); this.onChange?.(); this.go(); }, lead + ms); } else this.all({ t: 'clock', ms: null });
  }
  private ai(s: MatchState, m: Member | undefined, turn: number, lead: number) {
    const id = s.player, level = m?.ai?.level ?? this.party.cover, persona = m?.ai?.persona ?? 'Priya', o = { level, persona, seed: (s.shots + 1) * 7919 + s.options.seed, mood: this.moods[id] ?? { form: 0, streak: 0 } }, live = () => turn === this.turn && !this.closed && this.state === s2; let s2 = s;
    if (s.phase === 'choice') { void this.brain.decide(s, o).then((c) => this.wait(lead + 900 * this.time.ai, () => { if (!live()) return; this.state = applyChoice(s, id, c); this.all({ t: 'state', state: this.state }); this.go(); })).catch(() => this.wait(500, () => { if (live()) { this.state = applyChoice(s, id, s.choice!.options[0]); this.all({ t: 'state', state: this.state }); this.go(); } })); return; }
    if (wantsChalk(s, level)) { s2 = chalkUp(s, id); this.state = s2; } const t0 = Date.now();
    void this.brain.think(s2, o).then((p) => { const rest = Math.max(300, p.think * this.time.ai - (Date.now() - t0)); this.wait(lead, () => { if (live()) this.all({ t: 'aim', from: id, a: { a: Math.atan2(p.shot.aim.y, p.shot.aim.x), tip: p.shot.tip, elev: p.shot.elevation, power: 0.15, cue: p.shot.cue, ball: p.shot.cueBall } }); }); this.wait(lead + rest, () => { if (!live()) return; const why = refuse(this.state!, id, p.shot); if (why) throw new Error(why); this.shoot(p.shot, id); this.moods[id] = feel(o.mood, p, this.last?.ruling.keeps ?? false, this.last?.ruling.legal ?? true, o.seed); }); }).catch((e) => { console.error('AI:', (e as Error).message); this.wait(400, () => { if (!live()) return; const r = clockFoul(this.state!); this.state = r.state; this.all({ t: 'state', state: r.state, ruling: r.ruling }); this.go(); }); });
  }
}
const okAim = (a: unknown): boolean => { const q = a as { a: number; tip: { side: number; vertical: number }; elev: number; power: number; ball?: { x: number; y: number } }; return !!q && [q.a, q.tip?.side, q.tip?.vertical, q.elev, q.power, q.ball?.x ?? 0, q.ball?.y ?? 0].every((v) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1000); };
void onTable;
