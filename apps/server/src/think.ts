import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { decide, think } from '@rackhouse/ai';
import type { Think } from './room.ts';
// The AI runs on other threads, so one slow think never holds up anybody else's match.
if (!isMainThread && parentPort) parentPort.on('message', ({ id, job, s, o }) => { try { parentPort!.postMessage({ id, ok: job === 'think' ? think(s, o) : decide(s, o) }); } catch (e) { parentPort!.postMessage({ id, error: String((e as Error).message) }); } });
export function thinkers(n = Math.max(1, Math.min(4, availableParallelism() - 1))): Think & { close(): void } {
  const ws: { w: Worker; load: number }[] = [], wait = new Map<number, { ok(v: never): void; no(e: Error): void; i: number }>(); let k = 0; const make = (i: number) => { const w = new Worker(new URL('./think.ts', import.meta.url)); w.unref(); w.on('message', (m) => { const p = wait.get(m.id); wait.delete(m.id); if (p) { ws[p.i].load--; if (m.error) p.no(new Error(m.error)); else p.ok(m.ok as never); } }); w.on('error', () => { for (const [id, p] of wait) if (p.i === i) { wait.delete(id); p.no(new Error('The AI thread stopped')); } ws[i] = { w: make(i), load: 0 }; }); return w; }; for (let i = 0; i < n; i++) ws.push({ w: make(i), load: 0 });
  const ask = <T,>(job: string, s: unknown, o: unknown) => new Promise<T>((ok, no) => { const i = ws.reduce((a, q, j) => (q.load < ws[a].load ? j : a), 0), id = ++k; ws[i].load++; wait.set(id, { ok, no, i }); ws[i].w.postMessage({ id, job, s, o }); }); return { think: (s, o) => ask('think', s, o), decide: (s, o) => ask('decide', s, o), close: () => { for (const q of ws) void q.w.terminate(); } };
}
