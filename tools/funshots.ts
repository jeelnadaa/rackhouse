// Finds one shot that completes each ready-made Fun Table.  node tools/funshots.ts <part> <parts>   then   node tools/funshots.ts join <parts>
import fs from 'node:fs';
import { playFun, rng } from '../packages/physics/src/index.ts';
import { FUN_TABLES, funBalls, funMet, funShot, TB, type FunShot } from '../packages/content/src/index.ts';
const [, , a, b] = process.argv, dir = 'tools/scratch/', n = Number(b); fs.mkdirSync(dir, { recursive: true });
if (a === 'join') { const o = Object.assign({}, ...Array.from({ length: n }, (_, i) => JSON.parse(fs.readFileSync(`${dir}fun-${i}.json`, 'utf8')))); fs.writeFileSync('packages/content/src/funshots.ts', `// Made by tools/funshots.ts. Each one really completes its table.\nimport type { FunShot } from './fun.ts';\nexport const FUN_SHOTS: Record<string, FunShot> = {\n${Object.entries(o).map(([k, v]) => `  ${k}: ${JSON.stringify(v)},`).join('\n')}\n};\n`); console.log(Object.keys(o).length, 'tables solved'); }
else {
  const out: Record<string, FunShot> = {}; FUN_TABLES.filter((t, i) => (n ? i % n === Number(a) : t.id === a) && t.g).forEach((t) => {
    const r = rng(77), balls = funBalls(t), moving = t.p.some((p) => ['windmill', 'gate', 'spinner', 'drawbridge'].includes(p.k)), t0 = Date.now(); let tries = 0; const x = (v: number, d: number) => +v.toFixed(d);
    while (Date.now() - t0 < 50000) { tries++; const w = tries < 40 ? 0 : 0.02 + 0.25 * r() * r(), an = (r() - 0.5) * 2 * w + (t.id === 'helter' ? 0 : 0), s: FunShot = { a: [Math.cos(an), Math.sin(an)], v: x(0.3 + r() * 5.2, 3), t: [0, x((r() - 0.5) * 0.7, 2)], e: 0.035, ph: moving ? x(r() * 7, 2) : 0 }, res = playFun(balls, funShot(s), TB, t.p, { phase: s.ph }); if (funMet(t.g!, t, res) && res.final.find((q) => q.id === 0)!.motion !== 'off') { out[t.id] = s; console.log(t.id, 'solved after', tries, 'tries:', s.v, 'm/s'); return; } } console.log(t.id, 'NOT SOLVED in', tries, 'tries');
  }); fs.writeFileSync(`${dir}fun-${a}.json`, JSON.stringify(out));
}
