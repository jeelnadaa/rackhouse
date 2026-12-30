import type { Plan, ThinkOptions } from '@rackhouse/ai';
import type { ChoiceId, MatchState } from '@rackhouse/rules';
/** The AI thinks on its own thread, so the picture never stutters. */
class Brain {
  private w?: Worker; private n = 0; private wait = new Map<number, { ok(v: never): void; no(e: Error): void }>();
  private ask<T>(job: 'think' | 'decide', state: MatchState, o: ThinkOptions): Promise<T> {
    if (!this.w) { this.w = new Worker(new URL('./ai.worker.ts', import.meta.url), { type: 'module' }); this.w.onmessage = (e) => { const p = this.wait.get(e.data.id); this.wait.delete(e.data.id); if (e.data.error) p?.no(new Error(e.data.error)); else p?.ok(e.data.ok as never); }; this.w.onerror = () => { for (const p of this.wait.values()) p.no(new Error('The AI stopped')); this.wait.clear(); this.w = undefined; }; }
    const id = ++this.n; return new Promise<T>((ok, no) => { this.wait.set(id, { ok, no }); this.w!.postMessage({ id, job, state, o }); });
  }
  think(s: MatchState, o: ThinkOptions) { return this.ask<Plan>('think', s, o); }
  decide(s: MatchState, o: ThinkOptions) { return this.ask<ChoiceId>('decide', s, o); }
}
export const brain = new Brain();
