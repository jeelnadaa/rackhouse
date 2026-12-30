import { sin, cos } from './math.ts';
import type { Table } from './table.ts';
import { simulate, type BallState, type SimOptions, type SimResult } from './sim.ts';

export type CueId = 'standard' | 'lowSquirt' | 'break' | 'jump';
export interface CueSpec { mass: number; e: number; squirt: number; maxSpeed: number }
export const CUES: Record<CueId, CueSpec> = {
  standard: { mass: 0.54, e: 0.73, squirt: 0.05, maxSpeed: 5.2 },
  lowSquirt: { mass: 0.53, e: 0.72, squirt: 0.022, maxSpeed: 5.2 },
  break: { mass: 0.57, e: 0.84, squirt: 0.055, maxSpeed: 9.2 },
  jump: { mass: 0.26, e: 0.85, squirt: 0.05, maxSpeed: 5.4 },
};
export type Call = { ball: number; pocket: number } | 'safety' | 'pushOut';
export interface ShotInput {
  aim: { x: number; y: number };
  cueSpeed: number;
  /** Where the tip strikes, as a fraction of the ball's radius. side > 0 is right, vertical > 0 is high. */
  tip: { side: number; vertical: number };
  elevation: number;
  cue: CueId;
  cueBall?: { x: number; y: number };
  call?: Call;
}
/** Chalk runs from 1 (fresh) to 0 (bare). */
export const tipLimit = (chalk: number) => { const mu = 0.35 + 0.25 * (chalk < 0 ? 0 : chalk > 1 ? 1 : chalk); return mu / Math.sqrt(1 + mu * mu); };
export function chalkAfter(chalk: number, s: ShotInput): number {
  const off = Math.sqrt(s.tip.side * s.tip.side + s.tip.vertical * s.tip.vertical);
  const left = chalk - 0.05 - 0.12 * off - 0.012 * s.cueSpeed;
  return left < 0 ? 0 : left;
}
export const isMiscue = (s: ShotInput, chalk: number) => s.tip.side * s.tip.side + s.tip.vertical * s.tip.vertical > tipLimit(chalk) * tipLimit(chalk) + 1e-12;

/** Is this something a person could actually play? Used by the server too. */
export function validShot(s: ShotInput): boolean {
  if (!s || typeof s !== 'object' || !s.aim || !s.tip || !(s.cue in CUES)) return false;
  const nums = [s.aim.x, s.aim.y, s.cueSpeed, s.tip.side, s.tip.vertical, s.elevation];
  if (!nums.every((v) => typeof v === 'number' && Number.isFinite(v))) return false;
  if (s.cueBall && !(Number.isFinite(s.cueBall.x) && Number.isFinite(s.cueBall.y))) return false;
  const len = s.aim.x * s.aim.x + s.aim.y * s.aim.y;
  return len > 0.98 && len < 1.02 && s.cueSpeed > 0 && s.cueSpeed <= CUES[s.cue].maxSpeed + 1e-9 && s.tip.side * s.tip.side + s.tip.vertical * s.tip.vertical <= 0.7225 + 1e-9 && s.elevation >= 0 && s.elevation <= 1.5;
}

/** Turn a cue strike into the cue ball's first movement. */
export function strike(ball: BallState, s: ShotInput, tb: Table, chalk = 1): BallState {
  const R = tb.ballR, cue = CUES[s.cue], len = Math.sqrt(s.aim.x * s.aim.x + s.aim.y * s.aim.y);
  let ax = s.aim.x / len, ay = s.aim.y / len, a = s.tip.side, b = s.tip.vertical, power = s.cueSpeed;
  if (isMiscue(s, chalk)) {
    // The tip skids off: little power, little spin, and the ball squirts away from the side struck.
    const off = Math.sqrt(a * a + b * b), kick = (0.35 * a) / off, kx = ax - ay * kick, ky = ay + ax * kick, l = Math.sqrt(kx * kx + ky * ky);
    ax = kx / l; ay = ky / l; a *= 0.25; b *= 0.25; power *= 0.3;
  } else {
    const k = cue.squirt * a, kx = ax - ay * k, ky = ay + ax * k, l = Math.sqrt(kx * kx + ky * ky); // right-hand side sends the ball left
    ax = kx / l; ay = ky / l;
  }
  const d2 = a * a + b * b, v = ((1 + cue.e) * power) / (1 + tb.ballM / cue.mass + 2.5 * d2);
  const ce = cos(s.elevation), se = sin(s.elevation), k = (2.5 * v) / R;
  // side = aim x up, "up" is perpendicular to the cue
  const sx = ay, sy = -ax, ux = ax * se, uy = ay * se, uz = ce;
  const out: BallState = {
    id: ball.id, motion: 'sliding', pos: { x: ball.pos.x, y: ball.pos.y, z: 0 },
    vel: { x: v * ce * ax, y: v * ce * ay, z: 0 },
    spin: { x: k * (a * ux - b * sx), y: k * (a * uy - b * sy), z: k * a * uz },
  };
  const down = v * se;
  if (down > 0.02) {
    let up = tb.eSlate * down; if (up < 0.11) up = 0;
    const px = out.vel.x - R * out.spin.y, py = out.vel.y + R * out.spin.x, p = Math.sqrt(px * px + py * py);
    if (p > 1e-9) {
      let jt = tb.muSlide * (down + up); if (jt > (2 * p) / 7) jt = (2 * p) / 7;
      const ex = px / p, ey = py / p, c = (2.5 * jt) / R;
      out.vel.x -= jt * ex; out.vel.y -= jt * ey; out.spin.x -= c * ey; out.spin.y += c * ex;
    }
    out.vel.z = up;
  }
  return out;
}

export interface ShotResult extends SimResult { miscue: boolean }
export function playShot(balls: BallState[], s: ShotInput, tb: Table, chalk = 1, o: SimOptions = {}): ShotResult {
  const start = balls.map((b) => {
    if (b.id !== 0) return b;
    const at = s.cueBall ? { ...b, motion: 'still' as const, pos: { x: s.cueBall.x, y: s.cueBall.y, z: 0 } } : b;
    return strike(at, s, tb, chalk);
  });
  return { ...simulate(start, tb, o), miscue: isMiscue(s, chalk) };
}
export const still = (id: number, x: number, y: number): BallState => ({ id, pos: { x, y, z: 0 }, vel: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 }, motion: 'still' });
export const onTable = (b: BallState) => b.motion !== 'pocketed' && b.motion !== 'off';
/** Room for a ball here? */
export function isFree(balls: BallState[], x: number, y: number, tb: Table, ignore = -1): boolean {
  const R = tb.ballR, lx = tb.length / 2 - R, ly = tb.width / 2 - R;
  if (!(x >= -lx && x <= lx && y >= -ly && y <= ly)) return false;
  return balls.every((b) => b.id === ignore || !onTable(b) || (b.pos.x - x) * (b.pos.x - x) + (b.pos.y - y) * (b.pos.y - y) >= 4 * R * R + 1e-9);
}
