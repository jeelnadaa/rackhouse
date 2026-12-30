// Finds a demonstration shot for every lesson and trick, and proves drills can be done. node tools/demos.ts [part/parts]
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { COURSES, DRILLS, solve, TRICKS, type Demo, type Layout } from '../packages/content/src/index.ts';
const [part = '0/1'] = process.argv.slice(2), [p, n] = part.split('/').map(Number), jobs: [string, Layout][] = [...COURSES.flatMap((c) => c.lessons.flatMap((l) => l.steps.map((s, i) => [`${c.id}.${l.id}.${i}`, s.layout] as [string, Layout]))), ...TRICKS.map((t) => [`trick.${t.id}`, t.layout] as [string, Layout]), ...DRILLS.flatMap((d) => [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => [`drill.${d.id}.${i}`, d.make(i)] as [string, Layout]))];
const out: Record<string, Demo> = {}, bad: string[] = []; jobs.forEach(([id, l], i) => { if (i % n !== p) return; let d: Demo | null = null; for (let k = 1; k <= 3 && !d; k++) d = solve(l, undefined, k * 77 + i, id.startsWith('drill') ? 14000 : 26000); if (d) out[id] = d; else bad.push(id); });
writeFileSync(`tools/scratch/demo-${p}.json`, JSON.stringify(out)); if (bad.length) console.log('No answer:', bad.join(' '));
if (process.argv[3] === 'join') { const all: Record<string, Demo> = {}; for (let i = 0; i < 64; i++) if (existsSync(`tools/scratch/demo-${i}.json`)) Object.assign(all, JSON.parse(readFileSync(`tools/scratch/demo-${i}.json`, 'utf8'))); }
