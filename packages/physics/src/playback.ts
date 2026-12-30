import { accelerate, advance, type Segment, type SimResult } from './sim.ts';
import type { Table } from './table.ts';

export interface Pose { x: number; y: number; z: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number; motion: number }
/** Replays a finished shot exactly, at any time and in any order. */
export class Playback {
  readonly duration: number;
  private lists = new Map<number, Segment[]>();
  private tb: Table;
  constructor(shot: Pick<SimResult, 'segments' | 'duration'>, tb: Table) {
    this.duration = shot.duration; this.tb = tb;
    for (const s of shot.segments) { const l = this.lists.get(s.ball); if (l) l.push(s); else this.lists.set(s.ball, [s]); }
  }
  get balls() { return [...this.lists.keys()]; }
  at(ball: number, t: number, out?: Pose): Pose | null {
    const l = this.lists.get(ball); if (!l) return null;
    let lo = 0, hi = l.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (l[mid].t <= t) lo = mid; else hi = mid - 1; }
    const s = l[lo], b = { m: s.motion, end: 0, x: s.p[0], y: s.p[1], z: s.p[2], vx: s.v[0], vy: s.v[1], vz: s.v[2], wx: s.w[0], wy: s.w[1], wz: s.w[2], ax: 0, ay: 0, az: 0, bx: 0, by: 0 };
    accelerate(b, this.tb);
    const d = t - s.t; advance(b, d < b.end ? d : b.end === Infinity ? 0 : b.end, this.tb);
    const p = out ?? ({} as Pose);
    p.x = b.x; p.y = b.y; p.z = b.z; p.vx = b.vx; p.vy = b.vy; p.vz = b.vz; p.wx = b.wx; p.wy = b.wy; p.wz = b.wz; p.motion = b.m;
    return p;
  }
}
