import { decide, think, type ThinkOptions } from '@rackhouse/ai';
import type { MatchState } from '@rackhouse/rules';
self.onmessage = (e: MessageEvent<{ id: number; job: 'think' | 'decide'; state: MatchState; o: ThinkOptions }>) => { const { id, job, state, o } = e.data; try { self.postMessage({ id, ok: job === 'think' ? think(state, o) : decide(state, o) }); } catch (x) { self.postMessage({ id, error: String((x as Error).message ?? x) }); } };
