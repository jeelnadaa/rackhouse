import * as THREE from 'three';
import { CUES, isFree, onTable, Playback, playShot, still, tipLimit, isMiscue, type BallState, type Call, type CueId, type Pose, type ShotInput, type ShotResult, type Table } from '@rackhouse/physics';
import { applyChoice, canCallSafety, canPlace, canPushOut, chalkUp, clockFoul, concede, createMatch, legalTargets, needsCall, nextRack, refuse, takeShot, tableFor, type ChoiceId, type MatchOptions, type MatchState, type Ruling } from '@rackhouse/rules';
import { feel, newMood, PERSONAS, wantsChalk, type Level, type Mood, type Plan } from '@rackhouse/ai';
import { Stage } from '../scene/stage.ts';
import { spinBall } from '../scene/balls3d.ts';
import { P } from '../scene/table3d.ts';
import type { ViewId } from '../scene/views.ts';

import { sound } from './audio.ts';
import { brain } from './brain.ts';
import { explainMiss } from './coach.ts';
import { guideFor, minElevation, powerToSpeed } from './guide.ts';
import type { ToClient } from '@rackhouse/shared';
import { quality, settings, type GuideLevel } from './settings.ts';

export interface Player { id: string; name: string; kind: 'human' | 'ai' | 'remote'; level?: Level; persona?: string }
export interface Link { me: string; shoot(s: ShotInput, n: number): void; point(x: number, y: number): void; aim(a: AimNote): void; choose(id: ChoiceId): void; chalk(): void; next(): void; concede(what: 'rack' | 'match'): void }
export interface AimNote { a: number; tip: { side: number; vertical: number }; elev: number; power: number; cue: CueId; ball?: { x: number; y: number } }
export interface Setup { options: Omit<MatchOptions, 'teams'> & { teams: string[][] }; players: Record<string, Player>; guide: GuideLevel; stroke: 'Assisted' | 'Real stroke'; coach: boolean; sandbox?: boolean; state?: MatchState; link?: Link; save?: boolean; length?: number }
export interface Shot { before: MatchState; shot: ShotInput; chalk: number; result: ShotResult; ruling: Ruling | null; player: string; after: MatchState }
export type Stagey = 'aim' | 'strike' | 'roll' | 'think' | 'wait' | 'choice' | 'over';
export interface Ui {
  match: MatchState; players: Record<string, Player>; stage: Stagey; mine: boolean; power: number; tip: { side: number; vertical: number }; elev: number; minElev: number; cue: CueId; call: Call | null; auto: boolean; view: ViewId; banner: { title: string; detail: string; tone: 'good' | 'bad' | 'plain'; key: number } | null;
  clock: number | null; placing: boolean; tipMax: number; chalk: number; line: { who: string; text: string; key: number } | null; coach: string | null; caption: { text: string; key: number } | null; fast: boolean; replay: boolean; canUndo: boolean; canRedo: boolean; loading: boolean; paused: boolean; need: ReturnType<typeof needsCall>; safety: boolean; push: boolean; hint: string | null; shots: number; miscue: boolean; suggesting: boolean; warn: string | null;
}
const pose = {} as Pose, V = new THREE.Vector3();
const ease = (t: number) => t * t * (3 - 2 * t);

export class Game {
  readonly stage: Stage; tb: Table; s: MatchState; setup: Setup; ui: Ui; log: Shot[] = []; history: MatchState[] = []; future: MatchState[] = [];
  private subs = new Set<() => void>(); private raf = 0; private last = 0; private a = 0; private power = 0; private tip = { side: 0, vertical: 0 }; private elev = 0; private cue: CueId = 'standard'; private view: ViewId; private homeView: ViewId; private call: Call | null = null; private manual = false;
  private strike: { t: number; pre: number; pull: number; shot: ShotInput; done: boolean; strokes: number; go(): void; from: number; to: number } | null = null; private run: { pb: Playback; t: number; next: number; shot: Shot; rate: number; replay: boolean; done(): void } | null = null; private moods: Record<string, Mood> = {}; private stop = false; private key = 0; private clockEnd = 0; private busy = 0; private gone = new Map<number, { t: number; v: THREE.Vector3; pocket: boolean; at: THREE.Vector3 }>();
  private aiAim: { from: number; to: number; t: number; dur: number; tip: { side: number; vertical: number }; elev: number; power: number } | null = null; private remote: AimNote | null = null; private dirty = true; private guideAt = 0; private place: { x: number; y: number } | null = null; private keys = new Set<string>(); private charge = 0; private sentAim = 0; private idle = 0; fast = false; private marker: THREE.Mesh; private rings: THREE.InstancedMesh; private fpsBad = 0; onEnd?: (s: MatchState) => void; onShot?: (r: Shot) => void; onFrame?: (dt: number) => void; people?: { tick(dt: number, g: Game): void; dispose(): void }; private pocketView: number | undefined; private lineAt = 0;

  constructor(canvas: HTMLCanvasElement, setup: Setup) {
    this.setup = setup; this.s = setup.state ?? createMatch(setup.options); this.tb = tableFor(this.s.options); const st = settings.get(); this.view = this.homeView = st.view; this.stage = new Stage(canvas, this.tb, { quality: quality(), room: st.room, clearBalls: st.balls, snooker: this.s.options.mode === 'snooker', ids: this.s.balls.map((b) => b.id) });
    this.marker = new THREE.Mesh(new THREE.TorusGeometry(this.tb.pockets[0].r + 0.012, 0.0045, 8, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7cc0e8, toneMapped: false })); this.rings = new THREE.InstancedMesh(new THREE.RingGeometry(this.tb.ballR * 1.12, this.tb.ballR * 1.32, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }), 22); this.rings.frustumCulled = false; this.stage.extras.add(this.marker, this.rings); this.marker.visible = false;
    this.ui = {} as Ui; this.a = 0; this.layout(); this.emit({ loading: true, banner: null, line: null, coach: null, caption: null, paused: false, replay: false, fast: false, hint: null, shots: 0, miscue: false, suggesting: false, clock: null, warn: null }); sound.caption = (t) => this.emit({ caption: { text: t, key: ++this.key } });
    void this.stage.loadRoom(st.room).catch(() => {}).then(() => { if (!this.stop) this.emit({ loading: false }); }); this.stage.applyEnv(); for (const p of Object.values(setup.players)) this.moods[p.id] = newMood(hash(p.id) + this.s.options.seed); this.raf = requestAnimationFrame(this.loop); if (!setup.state) sound.rack(); this.begin();
  }
  on(f: () => void) { this.subs.add(f); return () => { this.subs.delete(f); }; }
  private queued = false;
  emit(p: Partial<Ui> = {}) {
    const s = this.s, need = this.setup.sandbox ? null : needsCall(s), aiming = this.ui.stage === undefined || (p.stage ?? this.ui.stage) === 'aim', chalk = s.chalk[s.player] ?? 1; this.ui = { ...this.ui, match: s, players: this.setup.players, power: this.power, tip: this.tip, elev: this.elev, cue: this.cue, call: this.call, auto: !this.manual, view: this.view, placing: this.canMove(), tipMax: tipLimit(chalk), chalk, need, safety: !this.setup.sandbox && canCallSafety(s), push: !this.setup.sandbox && canPushOut(s), canUndo: this.history.length > 0, canRedo: this.future.length > 0, fast: this.fast, mine: this.mine(), miscue: aiming && isMiscue(this.shotNow(), chalk), minElev: this.low, ...p };
    if (!this.queued) { this.queued = true; queueMicrotask(() => { this.queued = false; this.subs.forEach((f) => f()); }); }
  }
  private low = 0.035;
  private need() { return this.setup.sandbox ? null : needsCall(this.s); }
  me(id = this.s.player) { return this.setup.players[id]; }
  mine() { const p = this.me(); return !!p && p.kind === 'human' && (!this.setup.link || p.id === this.setup.link.me); }
  private canMove() { return this.setup.sandbox ? false : this.s.cueBall !== 'inPlace' && (this.s.phase === 'break' || this.s.phase === 'play'); }
  aimVec() { return { x: Math.cos(this.a), y: Math.sin(this.a) }; }
  cueXY() { return this.place ?? this.s.balls.find((b) => b.id === 0)!.pos; }
  shotNow(p = this.power): ShotInput { const c = this.call; return { aim: this.aimVec(), cueSpeed: Math.max(0.05, powerToSpeed(p, CUES[this.cue].maxSpeed)), tip: { ...this.tip }, elevation: Math.max(this.elev, this.low), cue: this.cue, ...(this.place ? { cueBall: this.place } : {}), ...(c && (this.manual || c === 'safety' || c === 'pushOut' || this.need()) ? { call: c } : {}) }; }
  /** Put every ball where the state says it is. */
  layout(bs: BallState[] = this.s.balls) { this.gone.clear(); for (const b of bs) { const o = this.stage.balls.list.get(b.id); if (!o) continue; const on = onTable(b); o.mesh.visible = on; if (on) o.mesh.position.set(b.pos.x, this.tb.ballR + Math.max(0, b.pos.z), -b.pos.y); } }

  /** Start whoever's turn it is. */
  begin() {
    const s = this.s, turn = ++this.busy; this.strike = null; this.aiAim = null; this.remote = null; this.place = null; this.power = 0; this.charge = 0; this.tip = { side: 0, vertical: 0 }; this.elev = 0; this.call = null; this.manual = false; this.dirty = true; this.stage.cue.fade(1); this.fast = false; this.pocketView = undefined; this.layout();
    this.setCue(s.phase === 'break' && s.options.mode !== 'snooker' && s.options.mode !== 'straight' && !this.setup.sandbox ? 'break' : this.cue === 'break' ? 'standard' : this.cue, true);
    if (s.phase === 'matchOver' || s.phase === 'rackOver') { this.stage.cue.fade(0); this.emit({ stage: 'over', clock: null }); if (this.setup.save) saveMatch(null); if (s.phase === 'matchOver') { sound.ui('win'); this.onEnd?.(s); } return; }
    if (this.canMove()) { const c = s.balls.find((b) => b.id === 0)!.pos; if (canPlace(s, c.x, c.y)) this.place = { x: c.x, y: c.y }; else this.place = this.findSpot(c.x, c.y); }
    this.view = this.homeView; const c = this.cueXY(); if (!this.setup.sandbox || !this.log.length) { const t = legalTargets(s).map((id) => s.balls.find((b) => b.id === id)!.pos).sort((p, q) => Math.hypot(p.x - c.x, p.y - c.y) - Math.hypot(q.x - c.x, q.y - c.y))[0]; if (s.phase === 'lag') this.a = 0; else if (t) this.a = Math.atan2(t.y - c.y, t.x - c.x); }
    this.stage.table.headLine.visible = s.cueBall === 'behindHeadString' && this.mine(); this.startClock(); const p = this.me(); if (this.setup.save) saveMatch(this);
    if (s.phase === 'choice') { this.stage.cue.fade(0); if (p?.kind === 'ai') { this.emit({ stage: 'think' }); void brain.decide(s, this.ask(p)).then((id) => wait(900).then(() => { if (turn === this.busy && !this.stop) this.choose(id, true); })); } else this.emit({ stage: this.mine() ? 'choice' : 'wait' }); return; }
    if (p?.kind === 'ai') { this.emit({ stage: 'think' }); this.runAi(p, turn); return; }
    if (this.mine()) { if (this.setup.players && Object.values(this.setup.players).length > 1) sound.ui('turn'); if (settings.get().chalk && (s.chalk[s.player] ?? 1) < 0.72) this.chalkNow(true); this.emit({ stage: 'aim' }); speak(this.setup, `${p!.name} to play`); } else this.emit({ stage: 'wait' });
  }
  private ask(p: Player) { return { level: p.level ?? 'Club', persona: p.persona, seed: (this.s.shots + 1) * 7919 + this.s.options.seed + hash(p.id), mood: this.moods[p.id] }; }
  private runAi(p: Player, turn: number) {
    const s = this.s, o = this.ask(p); if (wantsChalk(s, o.level)) this.chalkNow(true, true); const t0 = performance.now(); void brain.think(this.s, o).then(async (plan: Plan) => {
      if (turn !== this.busy || this.stop) return; const q = plan.shot; if (q.cueBall) { this.place = q.cueBall; this.dirty = true; } this.setCue(q.cue, true); const to = near(this.a, Math.atan2(q.aim.y, q.aim.x)), rest = Math.max(700, plan.think - (performance.now() - t0)) / 1000; this.aiAim = { from: this.a, to, t: 0, dur: rest, tip: q.tip, elev: q.elevation, power: q.cueSpeed / CUES[q.cue].maxSpeed }; this.emit();
      while (this.aiAim && this.aiAim.t < this.aiAim.dur) { await wait(60); if (turn !== this.busy || this.stop) return; } this.a = Math.atan2(q.aim.y, q.aim.x); this.tip = q.tip; this.elev = q.elevation; this.aiAim = null; this.swing(q, 2 + (plan.chance < 0.6 ? 1 : 0), () => { this.moods[p.id] = feel(this.moods[p.id], plan, this.lastRuling?.keeps ?? false, this.lastRuling?.legal ?? true, o.seed); this.talk(p, plan); });
    }).catch((e) => { console.error(e); if (turn === this.busy) { const t = legalTargets(s)[0], b = s.balls.find((x) => x.id === t)!.pos, c = this.cueXY(); this.a = Math.atan2(b.y - c.y, b.x - c.x); this.swing({ ...this.shotNow(0.4), call: needsCall(s) ? { ball: t, pocket: 0 } : undefined }, 1); } });
  }
  private talk(p: Player, plan: Plan) { if (!settings.get().talk || !p.persona) return; const l = PERSONAS[p.persona]?.lines, r = this.lastRuling; if (!l || !r) return; const now = performance.now(); let t = ''; if (r.matchWinner !== undefined) t = pick(this.s.options.teams[r.matchWinner].includes(p.id) ? l.win : l.lose); else if (now - this.lineAt < 24000) return; else if (r.keeps && plan.chance < 0.7 && Math.random() < 0.6) t = pick(l.good); else if (!r.keeps && plan.kind === 'pot' && plan.chance > 0.6 && Math.random() < 0.6) t = pick(l.miss); if (t) { this.lineAt = now; this.emit({ line: { who: p.id, text: t, key: ++this.key } }); } }
  say(id: string, text: string) { this.emit({ line: { who: id, text, key: ++this.key } }); }

  // --- what the player can do ---
  setAim(a: number) { if (!this.can()) return; this.a = a; this.dirty = true; this.poke(); }
  turn(d: number) { this.setAim(this.a + d); }
  angle() { return this.a; }
  private can() { return this.ui.stage === 'aim' && !this.ui.paused && !this.run; }
  setPower(p: number) { if (!this.can()) return; this.power = Math.max(0, Math.min(1, p)); this.dirty = true; this.poke(); this.emit(); }
  setTip(side: number, vertical: number) { if (!this.can()) return; const l = Math.hypot(side, vertical), m = 0.8; this.tip = l > m ? { side: (side / l) * m, vertical: (vertical / l) * m } : { side, vertical }; this.dirty = true; this.poke(); this.emit(); }
  setElev(e: number) { if (!this.can()) return; this.elev = Math.max(0, Math.min(1.45, e)); this.dirty = true; this.poke(); this.emit(); }
  setCue(c: CueId, quiet = false) { if (this.cue !== c) { this.cue = c; this.stage.cue.set(c); this.stage.applyEnv(this.stage.cue.group); this.dirty = true; } if (!quiet) this.emit(); }
  clear() { this.tip = { side: 0, vertical: 0 }; this.elev = 0; this.dirty = true; this.emit(); }
  setView(v: ViewId) { this.view = this.homeView = v; this.stage.views.zoom = 1; this.stage.views.pitch = 0; this.dirty = true; this.poke(); this.emit(); }
  setCall(c: Call | null) { if (!this.can()) return; this.call = c; this.manual = c !== null; this.dirty = true; this.emit(); }
  moveCue(x: number, y: number, slide = true) { if (!this.can()) return false; if (this.setup.sandbox) return false; if (!this.canMove()) return false; if (canPlace(this.s, x, y)) this.place = { x, y }; else if (slide) { const p = this.findSpot(x, y); if (p) this.place = p; } this.dirty = true; this.poke(); return true; }
  private findSpot(x: number, y: number) { for (let r = 0; r < 0.5; r += 0.006) for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.2832, px = x + Math.cos(a) * r, py = y + Math.sin(a) * r; if (canPlace(this.s, px, py)) return { x: px, y: py }; } return this.place; }
  chalkNow(quiet = false, instant = false) { const p = this.s.player; if ((this.s.chalk[p] ?? 1) > 0.985) return; this.s = chalkUp(this.s, p); this.setup.link?.chalk(); if (!instant || !quiet) { this.chalkT = 0.001; sound.chalk(); } this.dirty = true; this.emit(); }
  private chalkT = 0;
  shoot(p = this.power, drift = 0) { if (!this.can() || p < 0.015) { this.setPower(0); return; } if (drift) this.a += drift; const shot = this.shotNow(p); if (!this.setup.sandbox) { let why = refuse(this.s, this.s.player, shot); if (why && /Call a ball|which ball/.test(why)) { this.emit({ hint: why }); this.setPower(0); setTimeout(() => this.emit({ hint: null }), 2600); return; } if (why) { this.emit({ hint: why }); this.setPower(0); setTimeout(() => this.emit({ hint: null }), 2600); return; } } this.power = p; if (this.setup.link) { this.sent = this.s.shots; this.setup.link.shoot(shot, this.s.shots); } this.swing(shot, 0); }
  choose(id: ChoiceId, ai = false) { if (this.s.phase !== 'choice' || (!ai && !this.mine())) return; if (this.setup.link && !ai) { this.setup.link.choose(id); this.emit({ stage: 'wait' }); return; } const rebreak = ['rebreak', 'rebreakSelf', 'rebreakOther'].includes(id); this.s = applyChoice(this.s, this.s.choice!.player, id); if (rebreak) this.freshRack(); this.begin(); }
  private freshRack() { sound.rack(); this.stage.balls.clean(); }
  next() { if (this.setup.link) { this.setup.link.next(); return; } if (this.s.phase === 'rackOver') { this.s = nextRack(this.s); this.freshRack(); this.stage.table.marks.clear(); this.emit({ banner: null }); this.begin(); } }
  rematch() { const o = this.s.options; this.s = createMatch({ ...o, seed: (o.seed * 31 + 17) >>> 0, first: o.first === 'coin' ? 'coin' : o.first }); this.log = []; this.freshRack(); this.stage.table.marks.clear(); this.emit({ banner: null }); this.begin(); }
  giveUp(what: 'rack' | 'match') { if (this.setup.link) { this.setup.link.concede(what); return; } const me = Object.values(this.setup.players).find((p) => p.kind === 'human')!, team = this.mine() ? this.s.team : this.s.options.teams.findIndex((t) => t.includes(me.id)); this.run = null; this.strike = null; this.s = concede(this.s, Math.max(0, team), what); this.begin(); }
  pause(v: boolean) { if (this.setup.link) { this.emit({ paused: v }); return; } if (v && this.clockEnd) this.clockLeft = this.clockEnd - performance.now(); if (!v && this.clockLeft) { this.clockEnd = performance.now() + this.clockLeft; this.clockLeft = 0; } this.emit({ paused: v }); }
  private clockLeft = 0; private extended = new Set<string>();
  private startClock() { if (this.setup.link) { this.clockEnd = 0; return; } const c = this.s.options.shotClock; this.clockEnd = c && !this.setup.sandbox && this.s.phase !== 'choice' ? performance.now() + (this.s.phase === 'break' ? 60 : c) * 1000 : 0; }
  extend() { const k = `${this.s.rackNo}:${this.s.player}`; if (!this.clockEnd || this.extended.has(k) || !this.mine() || this.setup.link) return; this.extended.add(k); this.clockEnd += 25000; this.emit(); }
  canExtend() { return !!this.clockEnd && !this.setup.link && !this.extended.has(`${this.s.rackNo}:${this.s.player}`); }
  setFast(v: boolean) { this.fast = v; if (this.run) this.run.rate = v ? 4 : 1; this.emit(); }
  async suggest() { if (!this.can() || this.ui.suggesting) return; this.emit({ suggesting: true }); const turn = this.busy; try { const p = await brain.think(this.setup.sandbox ? { ...this.s, phase: 'play', cueBall: 'inPlace' } : this.s, { level: 'Master', perfect: true, seed: 5 }); if (turn !== this.busy) return; const q = p.shot; this.a = Math.atan2(q.aim.y, q.aim.x); this.tip = q.tip; this.elev = 0; this.power = Math.max(0, (q.cueSpeed / CUES[q.cue].maxSpeed - 0.035) / 0.965) ** (1 / 1.75); if (q.cueBall) this.place = q.cueBall; this.setCue(q.cue, true); if (q.call) { this.call = q.call; this.manual = true; } this.dirty = true; const w = p.target === null ? 'Break them up from here.' : p.kind === 'safety' ? 'No good pot here. Hide the cue ball instead.' : `${p.kind === 'bank' ? 'Bank' : p.kind === 'combo' ? 'Play a combination on' : 'Pot'} the ${p.target}${p.pocket !== null ? ` in the ${pocketName(p.pocket)}` : ''}${q.tip.vertical > 0.12 ? ', with follow' : q.tip.vertical < -0.12 ? ', with draw' : ''}${Math.abs(q.tip.side) > 0.12 ? ` and ${q.tip.side > 0 ? 'right' : 'left'} side` : ''}. About ${Math.round(p.chance * 100)} times in 100 for a master.`; this.emit({ suggesting: false, coach: w }); } catch { this.emit({ suggesting: false }); } }

  // --- sandbox ---
  edit(bs: BallState[]) { this.push(); this.s = { ...this.s, balls: bs }; this.place = null; this.syncBalls(); this.layout(); this.dirty = true; this.emit(); }
  private syncBalls() { const have = [...this.stage.balls.list.keys()].sort().join(), want = this.s.balls.map((b) => b.id).sort().join(); if (have !== want) { this.stage.reset(this.tb, { ids: this.s.balls.map((b) => b.id), snooker: this.s.options.mode === 'snooker' }); this.stage.applyEnv(); } }
  private push() { this.history.push(this.s); if (this.history.length > 80) this.history.shift(); this.future = []; }
  undo() { const p = this.history.pop(); if (!p) return; this.future.push(this.s); this.back(p); }
  redo() { const p = this.future.pop(); if (!p) return; this.history.push(this.s); this.back(p); }
  /** Same table, same aim, spin and power, ready to adjust. */
  retry() { const l = this.log[this.log.length - 1]; if (!l) return; const a = Math.atan2(l.shot.aim.y, l.shot.aim.x), q = l.shot; this.push(); this.back(l.before); this.a = a; this.tip = { ...q.tip }; this.elev = q.elevation; this.setCue(q.cue, true); this.power = Math.max(0, (q.cueSpeed / CUES[q.cue].maxSpeed - 0.035) / 0.965) ** (1 / 1.75); if (q.cueBall) this.place = q.cueBall; this.dirty = true; this.emit(); }
  private back(s: MatchState) { this.run = null; this.strike = null; this.s = s; this.syncBalls(); this.begin(); }
  setTable(o: MatchOptions['table']) { this.push(); const from = this.tb; this.s = { ...this.s, options: { ...this.s.options, table: o } }; this.tb = tableFor(this.s.options); const kx = this.tb.length / from.length, ky = this.tb.width / from.width; this.s.balls = this.s.balls.map((b) => (onTable(b) ? still(b.id, b.pos.x * kx, b.pos.y * ky) : b)); this.stage.reset(this.tb, {}); this.stage.applyEnv(); this.layout(); this.dirty = true; this.emit(); }

  // --- playing a shot ---
  private swing(shot: ShotInput, strokes: number, then?: () => void) { if (shot.cueBall) this.place = shot.cueBall; this.a = Math.atan2(shot.aim.y, shot.aim.x); this.tip = shot.tip; this.elev = shot.elevation; const speed = shot.cueSpeed; this.stage.guide.set(null); this.stage.table.headLine.visible = false; this.emit({ stage: 'strike', coach: null, hint: null, clock: null }); this.clockEnd = 0; const pull = 0.05 + 0.26 * Math.min(1, speed / 7); this.strike = { t: 0, pre: strokes * 0.62 + (strokes ? 0.25 : 0), pull, shot, done: false, strokes, from: 0.02 + (strokes ? 0 : 0.24 * this.power), to: Math.min(0.32, 0.05 + speed * 0.035 * (1 + Math.max(0, shot.tip.vertical)) * (shot.tip.vertical < -0.1 ? 0.7 : 1)), go: () => this.launch(shot, then) }; }
  private launch(shot: ShotInput, then?: () => void) {
    const before = this.s, chalk = before.chalk[before.player] ?? 1; let result: ShotResult, after: MatchState, ruling: Ruling | null = null;
    if (this.setup.sandbox) { this.push(); result = playShot(before.balls, shot, this.tb, chalk); after = { ...before, shots: before.shots + 1, balls: result.final.map((b) => (onTable(b) ? still(b.id, b.pos.x, b.pos.y) : b)), chalk: { ...before.chalk, [before.player]: Math.max(0, chalk - 0.1) } }; const c = after.balls.find((b) => b.id === 0)!; if (!onTable(c)) { let x = this.tb.headString; while (!isFree(after.balls, x, 0, this.tb, 0) && x > -this.tb.length / 2) x -= 0.01; after.balls = after.balls.map((b) => (b.id === 0 ? still(0, x, 0) : b)); } }
    else ({ state: after, ruling, result } = takeShot(before, shot));
    this.lastRuling = ruling; const rec: Shot = { before, shot, chalk, result, ruling, player: before.player, after }; this.log.push(rec); if (this.log.length > 400) this.log.shift(); this.fx(rec);
    this.play(rec, false, () => { this.s = this.override ?? after; this.override = null; then?.(); this.finish(rec); }); if (this.after) { this.override = this.after; this.after = null; } this.emit({ stage: 'roll', shots: this.log.length });
  }
  lastRuling: Ruling | null = null; override: MatchState | null = null;
  private fx(r: Shot) {
    const c = r.shot.cueBall ?? r.before.balls.find((b) => b.id === 0)!.pos, f = new THREE.Vector3(r.shot.aim.x, -Math.sin(r.shot.elevation), -r.shot.aim.y).normalize(), s = new THREE.Vector3(r.shot.aim.y, 0, r.shot.aim.x), pan = c.x / 1.6, off = Math.hypot(r.shot.tip.side, r.shot.tip.vertical), at = P(c.x, c.y, this.tb.ballR).addScaledVector(f, -this.tb.ballR).addScaledVector(s, r.shot.tip.side * this.tb.ballR).add(new THREE.Vector3(0, r.shot.tip.vertical * this.tb.ballR, 0)), low = this.stage.o.quality === 'low', v = r.shot.cueSpeed;
    if (r.result.miscue) sound.miscue(pan); else sound.cue(v, off, pan); const n = Math.round((low ? 10 : 34) * (0.5 + v / 5) * (0.3 + r.chalk) * (r.result.miscue ? 1.8 : 1)); this.stage.dust.burst(at, f.clone().multiplyScalar(-0.4).add(new THREE.Vector3(0, 0.25, 0)), Math.min(low ? 24 : 130, n), 0.25 + v * 0.09, r.result.miscue ? 0.34 : 0.16, r.result.miscue ? 0.012 : 0.008); if (!low) { const d = at.clone().sub(P(c.x, c.y, this.tb.ballR)); this.stage.balls.smudge(d); this.stage.table.marks.dust(c.x - r.shot.aim.x * 0.02, c.y - r.shot.aim.y * 0.02, (0.25 + r.chalk * 0.6) * Math.min(1, 0.4 + v / 6)); }
  }
  play(r: Shot, replay: boolean, done: () => void, rate = 1) { const start = r.shot.cueBall ? r.before.balls.map((b) => (b.id === 0 ? still(0, r.shot.cueBall!.x, r.shot.cueBall!.y) : b)) : r.before.balls; this.layout(start); this.run = { pb: new Playback(r.result, this.tb), t: 0, next: 0, shot: r, rate, replay, done }; }
  get playing() { return this.run; }
  replayLast(rate = 0.5, view?: ViewId) { const l = this.log[this.log.length - 1]; if (!l || this.run || !['aim', 'over', 'wait'].includes(this.ui.stage)) return; const keep = this.view; if (view) this.view = view; this.stage.cue.fade(0); this.stage.guide.set(null); this.emit({ replay: true }); this.play(l, true, () => { this.view = keep; this.run = null; this.layout(this.place ? this.s.balls.map((b) => (b.id === 0 ? still(0, this.place!.x, this.place!.y) : b)) : this.s.balls); if (this.ui.stage !== 'over') this.stage.cue.fade(1); this.dirty = true; this.emit({ replay: false }); }, rate); }
  stopReplay() { if (this.run?.replay) { const d = this.run.done; this.run = null; d(); } }
  private finish(r: Shot) {
    this.run = null; (window as { rackhouseLast?: unknown }).rackhouseLast = { shot: r.shot, chalk: r.chalk, options: r.before.options, balls: r.before.balls.map((b) => [b.id, b.pos.x, b.pos.y, b.motion]), checksum: r.result.checksum }; this.onShot?.(r); const v = r.ruling; if (v) { const big = v.rackWinner !== undefined, tone = !v.legal ? 'bad' : v.keeps ? 'good' : 'plain'; if (!v.legal) sound.ui('bad'); else if (v.keeps && v.potted.length && !big) sound.ui('good'); const who = this.setup.players[v.next.player]; const nextWord = this.s.phase === 'play' && !v.keeps && who ? ` ${this.nameFor(who)} ${v.next.cueBall === 'inPlace' ? 'to play' : v.next.cueBall === 'inHand' ? (this.nameFor(who) === 'You' ? 'have ball in hand' : 'has ball in hand') : (this.nameFor(who) === 'You' ? 'have' : 'has') + ' ball in hand behind the line'}.` : ''; const quiet = v.legal && !v.detail && !v.potted.length && !big && v.title === 'No ball'; this.emit({ banner: quiet ? null : { title: v.title, detail: (v.detail + nextWord).trim(), tone, key: ++this.key } }); speak(this.setup, `${v.title}. ${v.detail}${nextWord}`); }
    if (this.setup.coach && v && this.setup.players[r.player]?.kind === 'human') this.emit({ coach: explainMiss(r.before, r.shot, r.result, v, this.tb) }); this.begin();
  }
  nameFor(p: Player) { const humans = Object.values(this.setup.players).filter((q) => q.kind === 'human'); return p.kind === 'human' && (this.setup.link ? p.id === this.setup.link.me : humans.length === 1) ? 'You' : p.name; }

  // --- online ---
  private inbox: ToClient[] = [];
  /** Messages wait their turn, so nobody's table changes in the middle of a shot. */
  server(m: ToClient) { if (m.t === 'aim') { if (this.s.player === m.from) this.remote = m.a; return; } if (m.t === 'clock') { this.inbox.push(m); return; } if (m.t === 'point') { this.point(m.x, m.y); return; } this.inbox.push(m); this.poke(); }
  private take(m: ToClient) {
    if (m.t === 'clock') { this.clockEnd = m.ms === null ? 0 : now() + m.ms; if (m.ms === null) this.emit({ clock: null }); return; }
    if (m.t === 'shot') {
      const mine = m.by === this.setup.link?.me && this.sent === m.n; if (mine) { this.sent = -1; if (JSON.stringify(m.state.balls) !== JSON.stringify(this.s.balls) || m.state.phase !== this.s.phase || m.state.player !== this.s.player) { this.s = m.state; this.begin(); } else this.s = m.state; return; }
      this.s = { ...this.s, chalk: { ...this.s.chalk, [m.by]: m.chalk } }; if (!this.s.balls.length) return; this.setCue(m.shot.cue, true); this.after = m.state; this.swing(m.shot, 1); return;
    }
    if (m.t === 'state' || m.t === 'match') { const fresh = m.t === 'match' || m.state.rackNo !== this.s.rackNo; this.s = m.state; this.tb = tableFor(m.state.options); if (m.t === 'state' && m.ruling) { this.lastRuling = m.ruling; this.emit({ banner: { title: m.ruling.title, detail: m.ruling.detail, tone: m.ruling.legal ? 'plain' : 'bad', key: ++this.key } }); } if (fresh) { this.freshRack(); this.stage.table.marks.clear(); if (m.t === 'match') { this.log = []; this.emit({ banner: null }); } } this.begin(); }
  }
  private sent = -1; private after: MatchState | null = null; private spot: { m: THREE.Mesh; t: number } | null = null;
  /** A teammate is pointing at something. */
  point(x: number, y: number) { if (!this.spot) { const m = new THREE.Mesh(new THREE.RingGeometry(this.tb.ballR * 1.5, this.tb.ballR * 1.9, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf0c27a, transparent: true, depthWrite: false, toneMapped: false })); this.stage.extras.add(m); this.spot = { m, t: 0 }; } this.spot.t = 2.6; this.spot.m.position.set(x, 0.002, -y); this.poke(); }
  remoteAim(n: AimNote) { this.remote = n; }

  // --- every frame ---
  poke() { this.idle = 0; }
  key_(k: string, down: boolean) { if (down) this.keys.add(k); else this.keys.delete(k); if (k === ' ' && !down && this.charge > 0) { const p = this.charge; this.charge = 0; this.shoot(p); } this.poke(); }
  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop); const st = settings.get(), moving = !!this.run || !!this.strike || !!this.aiAim || this.chalkT > 0 || this.idle < 1.5, cap = st.saver && !moving ? 20 : st.fps === '30' ? 30 : st.fps === '60' ? 60 : 240, gap = now - this.last; if (document.hidden || gap < 1000 / cap - 2.5) return; const dt = Math.min(0.05, gap / 1000); this.last = now; this.idle += dt; if (this.ui.paused && !this.setup.link) { this.stage.render(); return; } this.tick(dt); this.watch(gap);
  };
  /** Before anyone has chosen a setting, ease off if the device is struggling. */
  private watch(gap: number) { const st = settings.get(); if (st.quality !== 'Auto' || document.hidden || !this.run) { return; } this.fpsBad = gap > 38 ? this.fpsBad + 1 : Math.max(0, this.fpsBad - 0.35); if (this.fpsBad > 70 && st.picked !== 'low') { this.fpsBad = 0; settings.set({ picked: st.picked === 'high' ? 'medium' : 'low' }); this.stage.cap(st.picked === 'high' ? 1.25 : 1); } }
  tick(dt: number) {
    const st = this.stage, R = this.tb.ballR; while (this.inbox.length && !this.run && !this.strike) this.take(this.inbox.shift()!); if (this.spot) { this.spot.t -= dt; this.spot.m.visible = this.spot.t > 0; (this.spot.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, this.spot.t); this.spot.m.scale.setScalar(1 + Math.sin(this.spot.t * 7) * 0.12); } if (this.run) this.roll(dt); this.falling(dt);
    // keys: fine aim, and hold Space for power
    if (this.can()) { const fine = this.keys.has('Shift') ? 0.12 : 1; let d = 0; if (this.keys.has('a') || this.keys.has('ArrowLeft')) d += 1; if (this.keys.has('d') || this.keys.has('ArrowRight')) d -= 1; if (d) { this.hold += dt; this.turn(d * dt * fine * Math.min(0.9, 0.06 + this.hold * 0.5)); } else this.hold = 0; if (this.keys.has(' ')) { this.charge = this.charge + dt * 0.62; const p = this.charge > 1 ? 2 - Math.min(2, this.charge) : this.charge; this.power = Math.max(0.02, p); if (this.charge >= 2) this.charge = 0.02; this.emit(); } }
    if (this.aiAim) { const q = this.aiAim; q.t += dt * (this.fast ? 6 : 1); const k = ease(Math.min(1, q.t / (q.dur * 0.62))), w = Math.sin(q.t * 2.1) * 0.012 * (1 - k) + Math.sin(q.t * 5.3) * 0.0022; this.a = q.from + (q.to - q.from) * k + w; const m = Math.min(1, q.t / q.dur); this.tip = { side: q.tip.side * m, vertical: q.tip.vertical * m }; this.elev = q.elev * k; this.dirty = true; }
    if (this.remote && this.ui.stage === 'wait') { const r = this.remote, k = Math.min(1, dt * 12); this.a += (near(this.a, r.a) - this.a) * k; this.tip = r.tip; this.elev = r.elev; this.power += (r.power - this.power) * k; if (r.ball && this.canMove()) this.place = r.ball; if (r.cue !== this.cue) this.setCue(r.cue, true); this.dirty = true; }
    const c = this.cueXY(), ball = st.balls.list.get(0)?.mesh; if (!this.run && ball && this.place) { ball.position.x += (this.place.x - ball.position.x) * Math.min(1, dt * 24); ball.position.z += (-this.place.y - ball.position.z) * Math.min(1, dt * 24); const lift = this.dragging ? 0.02 : 0; ball.position.y += (R + lift - ball.position.y) * Math.min(1, dt * 16); }
    if (this.dirty && !this.run && now() - this.guideAt > (st.o.quality === 'low' ? 30 : 12)) { this.dirty = false; this.guideAt = now(); const bs = this.place ? this.s.balls.map((b) => (b.id === 0 ? still(0, this.place!.x, this.place!.y) : b)) : this.s.balls; this.low = minElevation(bs, c.x, c.y, this.aimVec(), this.tip, this.tb, st.cue.length); if (this.ui.stage === 'aim' && !this.strike) { this.look(bs); this.emit(); } }
    if (this.ui.stage === 'aim' && this.setup.link && now() - this.sentAim > 95) { this.sentAim = now(); this.setup.link.aim({ a: this.a, tip: this.tip, elev: this.elev, power: this.power, cue: this.cue, ball: this.place ?? undefined }); }
    // the cue
    const cueAt = this.run ? null : V.set(ball?.position.x ?? c.x, R, ball?.position.z ?? -c.y), el = Math.max(this.elev, this.low); if (this.strike) this.stroke(dt, cueAt ?? V.set(c.x, R, -c.y)); else if (cueAt && ['aim', 'think', 'wait'].includes(this.ui.stage)) { const breathe = Math.sin(now() / 900) * 0.0012, chalking = this.chalkT > 0 ? Math.sin(Math.min(1, this.chalkT / 1.3) * Math.PI) * 0.26 : 0; st.cue.place(cueAt, this.aimVec(), this.tip.side, this.tip.vertical, el + chalking * 0.5, 0.012 + breathe + 0.24 * this.power + chalking, R); }
    if (this.chalkT > 0) { this.chalkT += dt; const k = this.chalkT / 1.3; if (k < 1) { const tip = st.cue.group.position; st.chalk.position.lerp(V.copy(tip).add(new THREE.Vector3(0, -0.004 + Math.sin(k * 40) * 0.0015, 0)), Math.min(1, dt * 14)); st.chalk.rotation.y += Math.sin(k * 40) * dt * 9; if (Math.random() < dt * 26) st.dust.burst(tip.clone(), new THREE.Vector3(0, -0.1, 0), 3, 0.05, 0.05, 0.005); } else { this.chalkT = 0; } } else st.chalk.position.lerp(V.copy(P(-this.tb.length / 4 - 0.08, -this.tb.width / 2 - 0.12, st.table.railTop)), Math.min(1, dt * 6));
    st.cue.chalk(this.s.chalk[this.s.player] ?? 1); st.cue.tick(dt); st.dust.tick(dt); this.marks(); if (this.clockEnd && this.ui.stage !== 'over') { const left = Math.max(0, this.clockEnd - now()), sec = Math.ceil(left / 1000); if (sec !== this.ui.clock) { this.emit({ clock: sec }); if (sec <= 5 && sec > 0 && this.mine()) sound.ui('tick'); } if (left <= 0 && !this.setup.link && ['aim', 'think'].includes(this.ui.stage)) this.timeUp(); }
    let look: THREE.Vector3 | undefined; if (this.run && !this.run.replay) { const v = this.view; if (!settings.get().cam && !settings.get().motion && v !== 'top' && v !== 'free' && v !== 'corner') { look = this.focus(); } } const vw: ViewId = this.run ? (this.run.replay ? this.view : settings.get().cam || this.view === 'top' || this.view === 'free' || this.view === 'corner' ? this.view : 'corner') : this.view; void look;
    st.views.tick(st.camera, { view: this.pocketView !== undefined ? 'pocket' : vw, pocket: this.pocketView, look: this.run ? this.focus() : undefined, aim: this.aimVec(), cue: V.set(ball?.position.x ?? c.x, R, ball?.position.z ?? -c.y).clone(), aspect: st.width / st.height, elev: el }, dt, settings.get().motion); this.people?.tick(dt, this); this.onFrame?.(dt); st.render();
  }
  private hold = 0; dragging = false;
  private focus() { let best: THREE.Object3D | null = null, v = 0.02; if (this.run) for (const id of this.run.pb.balls) { const p = this.run.pb.at(id, this.run.t, pose); if (p && p.motion < 6) { const q = Math.hypot(p.vx, p.vy) * (id === 0 ? 0.8 : 1); if (q > v) { v = q; best = this.stage.balls.list.get(id)!.mesh; } } } return (best ?? this.stage.balls.list.get(0)!.mesh).position.clone(); }
  setPocketView(i: number | undefined) { this.pocketView = i; }
  private timeUp() { this.busy++; this.strike = null; this.aiAim = null; const { state, ruling } = clockFoul(this.s); this.lastRuling = ruling; this.s = state; sound.ui('bad'); this.emit({ banner: { title: ruling.title, detail: ruling.detail, tone: 'bad', key: ++this.key } }); this.begin(); }
  /** Work out the guide lines, and what the shot would most obviously be calling. */
  private look(bs: BallState[]) {
    const s = this.s, legal = this.setup.sandbox ? null : legalTargets(s), shot = this.shotNow(this.power > 0.03 ? this.power : 0.42), chalk = s.chalk[s.player] ?? 1, lvl = this.setup.guide, probe = lvl === 'Off' || this.need() ? guideFor(bs, shot, this.tb, chalk, 'Full', legal) : null; const g = lvl === 'Off' ? null : guideFor(bs, shot, this.tb, chalk, lvl, legal, this.setup.length ?? 1); this.stage.guide.set(g);
    const need = this.need(); if (need && !this.manual) { const p = probe?.paths[1]?.pts, q = p && p.length > 1 ? { x: p[Math.min(p.length - 1, 3)].x - p[0].x, y: p[Math.min(p.length - 1, 3)].y - p[0].y } : null, o = p?.[0]; let id: number | null = null; if (o) id = bs.filter((b) => b.id && onTable(b)).sort((a, b) => Math.hypot(a.pos.x - o.x, a.pos.y - o.y) - Math.hypot(b.pos.x - o.x, b.pos.y - o.y))[0]?.id ?? null; if (id !== null && legal!.includes(id) && q && o) { const best = this.tb.pockets.map((k, i) => { const dx = k.mouthX - o.x, dy = k.mouthY - o.y; return { i, c: (dx * q.x + dy * q.y) / (Math.hypot(dx, dy) * Math.hypot(q.x, q.y) || 1) }; }).sort((a, b) => b.c - a.c)[0]; this.call = { ball: id, pocket: best.i }; } else if (!this.call || typeof this.call !== 'object') this.call = null; } this.warnClose(bs);
  }
  private warnClose(bs: BallState[]) { if (!this.s.options.house.doubleHit || this.setup.sandbox) { if (this.ui.warn) this.emit({ warn: null }); return; } const c = this.cueXY(), a = this.aimVec(), bad = bs.some((b) => { if (!b.id || !onTable(b)) return false; const dx = b.pos.x - c.x, dy = b.pos.y - c.y, d = Math.hypot(dx, dy), gap = d - 2 * this.tb.ballR; return gap > 0.0003 && gap < 0.008 && (dx * a.x + dy * a.y) / d > 0.82; }) && Math.max(this.elev, this.low) < 0.5, w = bad ? 'Too close: a level cue would hit twice. Aim across it, or raise the cue.' : null; if (w !== this.ui.warn) this.emit({ warn: w }); }
  private marks() {
    const s = this.s, aim = this.ui.stage === 'aim' || this.ui.stage === 'think' || this.ui.stage === 'wait', c = this.call; this.marker.visible = aim && !!c && typeof c === 'object' && s.options.mode !== 'snooker' && !!this.need(); if (this.marker.visible) { const p = this.tb.pockets[(c as { pocket: number }).pocket]; this.marker.position.set(p.x, this.stage.table.railTop + 0.006, -p.y); this.marker.scale.setScalar(1 + Math.sin(now() / 260) * 0.03); }
    const m = new THREE.Matrix4(); let n = 0; const ids = settings.get().outline && aim && !this.setup.sandbox ? legalTargets(s) : c && typeof c === 'object' && aim && this.need() ? [c.ball] : []; for (const id of ids) { const b = this.stage.balls.list.get(id)?.mesh; if (b?.visible) this.rings.setMatrixAt(n++, m.makeTranslation(b.position.x, 0.0018, b.position.z)); } this.rings.count = n; this.rings.instanceMatrix.needsUpdate = true;
  }
  private stroke(dt: number, at: THREE.Vector3) {
    const q = this.strike!, R = this.tb.ballR; q.t += dt * (this.fast ? 3 : 1); let back: number; const v = q.shot.cueSpeed, fwd = Math.max(0.045, Math.min(0.17, (q.pull / Math.max(0.6, v)) * 1.5)), draw = q.strokes ? 0.42 : 0.1, hold = q.strokes ? 0.13 : 0.02;
    if (q.t < q.pre) { const k = q.t / 0.62; back = 0.018 + (1 - Math.cos(k * 2 * Math.PI)) * 0.5 * q.pull * 0.55; } else { const t = q.t - q.pre; if (t < draw) back = q.from + (q.pull - q.from) * ease(t / draw); else if (t < draw + hold) back = q.pull; else { const k = (t - draw - hold) / fwd; if (k < 1) back = q.pull * (1 - k * k); else { if (!q.done) { q.done = true; q.go(); } const f = Math.min(1, (k - 1) * fwd / 0.13), out = q.shot.tip.vertical < -0.15 ? Math.sin(f * Math.PI) * q.to * 0.55 : q.to * (1 - (1 - f) ** 2); back = -out; if (f >= 1) { this.stage.cue.fade(0); this.strike = null; } } } }
    const el = Math.max(q.shot.elevation, this.low); if (q.done) at = this.hitAt ?? at; else this.hitAt = at.clone(); this.stage.cue.place(at, q.shot.aim, q.shot.tip.side, q.shot.tip.vertical, el, back, R);
  }
  private hitAt: THREE.Vector3 | null = null;
  private roll(dt: number) {
    const r = this.run!, st = this.stage, R = this.tb.ballR; let rate = r.rate; if (this.fast) rate = 4; const step = dt * rate; r.t += step; const ev = r.shot.result.events; while (r.next < ev.length && ev[r.next].t <= r.t) this.hear(ev[r.next++], r);
    const fast: { v: number; pan: number }[] = []; for (const id of r.pb.balls) { const b = st.balls.list.get(id), p = r.pb.at(id, r.t, pose); if (!b || !p || this.gone.has(id)) continue; if (p.motion >= 6) continue; const x0 = b.mesh.position.x, z0 = b.mesh.position.z; b.mesh.position.set(p.x, R + p.z, -p.y); b.mesh.visible = true; spinBall(b.mesh, p.wx, p.wy, p.wz, step); const v = Math.hypot(p.vx, p.vy); if (v > 0.05 && p.motion < 4) { fast.push({ v, pan: p.x / 1.6 }); if (!r.replay && st.o.quality === 'high' && v > 0.6 && Math.random() < 0.3) st.table.marks.track(x0, -z0, p.x, p.y, 0.018); } }
    fast.sort((a, b) => b.v - a.v); sound.roll(rate > 1.5 ? [] : fast.slice(0, 3)); if (r.t >= r.pb.duration + (this.gone.size ? 0.35 : 0.12) && !this.strike) { sound.roll([]); r.done(); }
  }
  private hear(e: ShotResult['events'][number], r: NonNullable<Game['run']>) {
    const slow = r.rate < 0.9 ? 0.6 : 1; if (e.type === 'ball') { sound.ball(e.speed * slow, e.x / 1.6); if (e.speed > 6 && this.stage.o.quality !== 'low') this.stage.dust.burst(P(e.x, e.y, 0.01), new THREE.Vector3(0, 0.2, 0), 26, 0.3, 0.3, 0.012); } else if (e.type === 'cushion') sound.cushion(e.speed * slow, e.x / 1.6, e.jaw); else if (e.type === 'land') sound.land(e.speed, e.x / 1.6); else if (e.type === 'liner') sound.cushion(e.speed * 0.8, this.tb.pockets[e.pocket].x / 1.6, true);
    else if (e.type === 'bell' || e.type === 'hoop' || e.type === 'spring') sound.toy(e.type, e.x / 1.6);
    else if (e.type === 'pocket') { const hole = this.tb.pockets[e.pocket] ?? r.pb.at(e.ball, e.t - 1e-6, pose)!; sound.pocket(e.speed, hole.x / 1.6); this.gone.set(e.ball, { t: 0, v: new THREE.Vector3(0, -0.9, 0), pocket: true, at: P(hole.x, hole.y, 0) }); }
    else if (e.type === 'off') { const p = r.pb.at(e.ball, e.t - 1e-6, pose)!; this.gone.set(e.ball, { t: 0, v: new THREE.Vector3(p.vx, Math.max(0.5, -p.vz * 0.3), -p.vy), pocket: false, at: new THREE.Vector3() }); sound.floor(); }
  }
  private falling(dt: number) { for (const [id, g] of this.gone) { const b = this.stage.balls.list.get(id); if (!b) continue; g.t += dt; const p = b.mesh.position; g.v.y -= 9.8 * dt; p.addScaledVector(g.v, dt); if (g.pocket) { p.x += (g.at.x - p.x) * Math.min(1, dt * 14); p.z += (g.at.z - p.z) * Math.min(1, dt * 14); if (p.y < -0.12) b.mesh.visible = false; } else { if (p.y < -0.76 + this.tb.ballR) { p.y = -0.76 + this.tb.ballR; g.v.y = Math.abs(g.v.y) * 0.45; g.v.x *= 0.8; g.v.z *= 0.8; } if (g.t > 2.4) b.mesh.visible = false; } } }
  dispose() { this.stop = true; this.busy++; cancelAnimationFrame(this.raf); sound.roll([]); this.people?.dispose(); this.marker.geometry.dispose(); this.rings.geometry.dispose(); this.stage.dispose(); this.subs.clear(); }
}
const now = () => performance.now(), wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)), pick = <T,>(a: T[]) => a[(Math.random() * a.length) | 0];
export const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 100003; };
const near = (from: number, to: number) => { while (to - from > Math.PI) to -= 2 * Math.PI; while (to - from < -Math.PI) to += 2 * Math.PI; return to; };
export const pocketName = (i: number) => ['bottom left corner', 'bottom side', 'bottom right corner', 'top left corner', 'top side', 'top right corner'][i];
function speak(_: Setup, t: string) { if (!settings.get().speak || !('speechSynthesis' in window)) return; const u = new SpeechSynthesisUtterance(t); u.rate = 1.08; u.volume = settings.get().master / 100; speechSynthesis.cancel(); speechSynthesis.speak(u); }
const SAVE = 'rackhouse.match';
export function saveMatch(g: Game | null) { try { if (!g || g.setup.link || g.setup.sandbox) { if (!g) localStorage.removeItem(SAVE); return; } localStorage.setItem(SAVE, JSON.stringify({ v: 1, state: g.s, players: g.setup.players, guide: g.setup.guide, stroke: g.setup.stroke, coach: g.setup.coach })); } catch { /* storage full or blocked */ } }
export function savedMatch(): Setup | null { try { const d = JSON.parse(localStorage.getItem(SAVE) ?? 'null'); if (d?.v !== 1 || !d.state?.options) return null; return { options: d.state.options, players: d.players, guide: d.guide, stroke: d.stroke, coach: d.coach, state: d.state, save: true }; } catch { return null; } }
