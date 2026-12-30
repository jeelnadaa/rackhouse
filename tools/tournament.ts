// AI against AI. node tools/tournament.ts [mode] [racks] [levelA] [levelB] [seed]
import { applyChoice, chalkUp, createMatch, refuse, takeShot, type ModeId } from '../packages/rules/src/index.ts';
import { decide, feel, newMood, think, wantsChalk, type Level } from '../packages/ai/src/index.ts';
const [mode = '8ball', racks = '40', A = 'Club', B = 'Pro', seed0 = '1'] = process.argv.slice(2), lv: Level[] = [A as Level, B as Level], who = ['Priya', 'Priya'];
export function playRack(mode: ModeId, lv: Level[], seed: number, teams = lv.map((_, i) => [`p${i}`]), who: string[] = []) {
  let s = createMatch({ mode, teams, seed, first: seed % teams.length, target: 50, raceTo: 1, reds: 15 }), n = 0; const mood = lv.map((_, i) => newMood(seed * 31 + i)), st = lv.map(() => ({ shots: 0, tried: 0, made: 0, fouls: 0, slow: 0, run: 0, best: 0, ms: 0 }));
  while (s.phase !== 'matchOver' && n++ < 600) {
    const t = s.team, o = { level: lv[t], persona: who[t] ?? 'Priya', seed: seed * 1009 + n, mood: mood[t] };
    if (s.phase === 'choice') { s = applyChoice(s, s.choice!.player, decide(s, o)); continue; }
    if (wantsChalk(s, lv[t])) s = chalkUp(s, s.player);
    const t0 = performance.now(), p = think(s, o), ms = performance.now() - t0; st[t].slow = Math.max(st[t].slow, ms); st[t].ms += ms;
    const why = refuse(s, s.player, p.shot); if (why) throw new Error(`${mode} seed ${seed} shot ${n}: ${why} ${JSON.stringify(p.shot)} phase ${s.phase} cue ${s.cueBall}`);
    const r = takeShot(s, p.shot); st[t].shots++; if (['pot', 'bank', 'combo'].includes(p.kind)) { st[t].tried++; if (r.ruling.keeps || r.ruling.rackWinner === t) st[t].made++; } if (!r.ruling.legal) st[t].fouls++;
    st[t].run = r.ruling.keeps ? st[t].run + r.ruling.potted.length : 0; st[t].best = Math.max(st[t].best, st[t].run); mood[t] = feel(mood[t], p, r.ruling.keeps, r.ruling.legal, seed + n); s = r.state;
  }
  return { winner: s.winner, shots: n, st };
}
if (process.argv[1]?.endsWith('tournament.ts')) {
  const N = +racks, w = [0, 0], sum = [0, 1].map(() => ({ shots: 0, tried: 0, made: 0, fouls: 0, slow: 0, ms: 0, best: 0 })); let unfinished = 0; const t0 = performance.now();
  for (let i = 0; i < N; i++) { const r = playRack(mode as ModeId, lv, +seed0 * 10000 + i, undefined, who); if (r.winner === undefined) unfinished++; else w[r.winner]++; r.st.forEach((q, k) => { for (const f of ['shots', 'tried', 'made', 'fouls', 'ms', 'best'] as const) sum[k][f] += q[f]; sum[k].slow = Math.max(sum[k].slow, q.slow); }); }
  console.log(`${mode} ${A} v ${B}: ${w[0]}-${w[1]}${unfinished ? ` (${unfinished} unfinished)` : ''}  ` + sum.map((q, k) => `${lv[k]}: pots ${((100 * q.made) / Math.max(1, q.tried)).toFixed(0)}%, fouls ${((100 * q.fouls) / q.shots).toFixed(0)}%, best run avg ${(q.best / N).toFixed(1)}, think avg ${(q.ms / q.shots).toFixed(0)} max ${q.slow.toFixed(0)} ms`).join(' | ') + `  ${((performance.now() - t0) / N / 1000).toFixed(1)}s/rack`);
}
