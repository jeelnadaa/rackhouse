import { firstDrop, type Vec3 } from './math.ts';
import { squeeze } from './cluster.ts';
import type { Table } from './table.ts';

export const G = 9.81;
export type Motion = 'still' | 'spinning' | 'rolling' | 'sliding' | 'airborne' | 'falling' | 'pocketed' | 'off';
const STILL = 0, SPIN = 1, ROLL = 2, SLIDE = 3, AIR = 4, FALL = 5, POCKETED = 6, OFF = 7;
/** How far below the cloth a ball must sink before it is gone. */
const GONE = 0.95;
export const MOTIONS: Motion[] = ['still', 'spinning', 'rolling', 'sliding', 'airborne', 'falling', 'pocketed', 'off'];

/** Height z is measured from resting on the cloth, so a ball on the table has z = 0. */
export interface BallState { id: number; pos: Vec3; vel: Vec3; spin: Vec3; motion: Motion }
export interface Segment { ball: number; t: number; motion: number; p: [number, number, number]; v: [number, number, number]; w: [number, number, number] }
export type ShotEvent =
  | { type: 'ball'; t: number; a: number; b: number; speed: number; x: number; y: number }
  | { type: 'bell' | 'hoop' | 'spring'; t: number; ball: number; x: number } // Fun Table only
  | { type: 'cushion'; t: number; ball: number; rail: number; jaw: boolean; speed: number; x: number; y: number }
  | { type: 'pocket'; t: number; ball: number; pocket: number; speed: number }
  | { type: 'off'; t: number; ball: number }
  | { type: 'liner'; t: number; ball: number; pocket: number; speed: number }
  | { type: 'rattle'; t: number; ball: number; pocket: number }
  | { type: 'land'; t: number; ball: number; speed: number; x: number; y: number };
export interface SimResult { segments: Segment[]; events: ShotEvent[]; final: BallState[]; duration: number; checksum: string; count: number }

interface B {
  id: number; m: number; t: number; end: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number;
  ax: number; ay: number; az: number; bx: number; by: number; // linear and angular acceleration
  hole: number; // the pocket it is dropping into
}

export function accelerate(b: Omit<B, 'id' | 't' | 'hole'>, tb: Table): void {
  const R = tb.ballR;
  b.ax = b.ay = b.az = b.bx = b.by = 0;
  if (b.m >= POCKETED) { b.end = Infinity; return; }
  if (b.m === FALL) { b.az = -G; b.end = (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * (b.z + GONE * R))) / G; if (!(b.end > 0)) b.end = 0; return; }
  if (b.z > 0 || b.vz > 0) {
    b.m = AIR; b.az = -G;
    b.end = (b.vz + Math.sqrt(b.vz * b.vz + 2 * G * b.z)) / G;
    return;
  }
  b.z = 0; b.vz = 0;
  const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.sqrt(ux * ux + uy * uy);
  if (u > 2e-4) {
    const k = tb.muSlide * G, ex = ux / u, ey = uy / u, c = (2.5 * k) / R;
    b.m = SLIDE; b.ax = -k * ex; b.ay = -k * ey; b.bx = -c * ey; b.by = c * ex;
    b.end = (2 * u) / (7 * k);
    return;
  }
  const v = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
  if (v > 2e-4) {
    const k = tb.muRoll * G;
    b.m = ROLL; b.ax = (-k * b.vx) / v; b.ay = (-k * b.vy) / v;
    b.wx = -b.vy / R; b.wy = b.vx / R; b.bx = -b.ay / R; b.by = b.ax / R;
    b.end = v / k;
    return;
  }
  b.vx = b.vy = b.wx = b.wy = 0;
  const s = b.wz < 0 ? -b.wz : b.wz;
  if (s > 1e-3) { b.m = SPIN; b.end = s / tb.spinDecel; return; }
  b.wz = 0; b.m = STILL; b.end = Infinity;
}

/** Move a ball forward by d seconds inside its current motion. */
export function advance(b: Omit<B, 'id' | 't' | 'end' | 'hole'>, d: number, tb: Table): void {
  if (d <= 0 || b.m === STILL || b.m >= POCKETED) return;
  const h = 0.5 * d * d;
  b.x += b.vx * d + b.ax * h; b.y += b.vy * d + b.ay * h;
  b.vx += b.ax * d; b.vy += b.ay * d;
  b.wx += b.bx * d; b.wy += b.by * d;
  if (b.m === AIR || b.m === FALL) { b.z += b.vz * d + b.az * h; b.vz += b.az * d; return; }
  const k = tb.spinDecel * d;
  b.wz = b.wz > k ? b.wz - k : b.wz < -k ? b.wz + k : 0;
}

/** The slate pushes up on a ball. jn is the impulse divided by mass. Cloth friction acts during the hit. */
function slatePush(b: Pick<B, 'vx' | 'vy' | 'wx' | 'wy' | 'wz'>, jn: number, tb: Table): void {
  const R = tb.ballR, ux = b.vx - R * b.wy, uy = b.vy + R * b.wx, u = Math.sqrt(ux * ux + uy * uy);
  if (u < 1e-9) return;
  let jt = tb.muSlide * jn; const stick = (2 * u) / 7; if (jt > stick) jt = stick;
  const ex = ux / u, ey = uy / u, c = (2.5 * jt) / R;
  b.vx -= jt * ex; b.vy -= jt * ey; b.wx -= c * ey; b.wy += c * ex;
}
function land(b: B, tb: Table, e: number): void {
  const down = -b.vz; b.z = 0;
  let up = e * down; if (up < 0.07) up = 0;
  slatePush(b, down + up, tb); b.vz = up;
}

const ballFriction = (s: number) => 0.03 + 0.05 / (1 + 1.2 * s * s);
const MIN_PART = 0.0015; // m/s. Stops endless tiny contacts when something keeps pressing two things together.

function hitBalls(a: B, b: B, tb: Table): number {
  const R = tb.ballR;
  let nx = b.x - a.x, ny = b.y - a.y, nz = b.z - a.z; const d = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= d; ny /= d; nz /= d;
  const fix = (2 * R + 1e-9 - d) / 2; // undo rounding so they touch exactly
  a.x -= nx * fix; a.y -= ny * fix; b.x += nx * fix; b.y += ny * fix;
  const rx = a.vx - b.vx, ry = a.vy - b.vy, rz = a.vz - b.vz, vn = rx * nx + ry * ny + rz * nz;
  const sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
  let part = tb.eBall * vn; if (part < MIN_PART) part = MIN_PART;
  const jn = (vn + part) / 2;
  let tx = rx - vn * nx + R * (sy * nz - sz * ny), ty = ry - vn * ny + R * (sz * nx - sx * nz), tz = rz - vn * nz + R * (sx * ny - sy * nx);
  const s = Math.sqrt(tx * tx + ty * ty + tz * tz);
  let jt = 0;
  if (s > 1e-9) { tx /= s; ty /= s; tz /= s; jt = ballFriction(s) * jn; if (jt > s / 7) jt = s / 7; }
  const dx = jn * nx + jt * tx, dy = jn * ny + jt * ty, dz = jn * nz + jt * tz;
  a.vx -= dx; a.vy -= dy; a.vz -= dz; b.vx += dx; b.vy += dy; b.vz += dz;
  const k = (-2.5 * jt) / R, cx = k * (ny * tz - nz * ty), cy = k * (nz * tx - nx * tz), cz = k * (nx * ty - ny * tx);
  a.wx += cx; a.wy += cy; a.wz += cz; b.wx += cx; b.wy += cy; b.wz += cz;
  for (const q of [a, b]) if (q.m !== FALL && q.z <= 0) {
    q.z = 0;
    if (q.vz < 0) { const down = -q.vz; q.vz = down > 0.25 ? 0.4 * down : 0; slatePush(q, down + q.vz, tb); } else if (q.vz < 0.09) q.vz = 0;
  }
  return vn;
}

/** Slices of the normal push. More changes the answer by less than 1 part in 1,000. */
const PRESS = 40;
/**
 * A ball pressed into the rubber and pushed out again, in small slices. While it is pressed, the nose rubs on the ball and
 * holds it down, and the cloth under it rubs too. Doing all that in one step made check side too weak, and hard shots come off too wide.
 * Method: Mathavan, Jackson and Parkin (2010), which matched high-speed film for up to 2.5 m/s into the cushion.
 */
export function hitCushion(b: Pick<B, 'm' | 'z' | 'vx' | 'vy' | 'vz' | 'wx' | 'wy' | 'wz'>, hx: number, hy: number, tb: Table, jaw: boolean): number {
  const R = tb.ballR, onCloth = b.m !== FALL && b.z <= 0;
  let nz = b.m === FALL ? 0 : (b.z + R - tb.noseH) / R; if (nz > 0.95) nz = 0.95; // inside a pocket the jaw is a plain wall
  let f = Math.sqrt(1 - nz * nz), nx = hx * f, ny = hy * f, vn = -(b.vx * nx + b.vy * ny + b.vz * nz);
  if (vn <= 0) { nz = 0; f = 1; nx = hx; ny = hy; vn = -(b.vx * nx + b.vy * ny); } // hopping up past the point of a jaw: it meets the side of it
  // Rubber gives less back the harder it is hit. Jaws are backed by wood, so they are duller from the start.
  let e = tb.eCushion; if (jaw) e = (e - 0.2) * tb.jaw; else if (vn > 2.5) e -= 0.04 * (vn - 2.5); if (e < 0.55) e = 0.55;
  if (vn < MIN_PART) { const j = vn > -MIN_PART ? vn + MIN_PART : 0; b.vx += j * nx; b.vy += j * ny; b.vz += j * nz; if (onCloth) b.vz = 0; return vn; }
  let into = vn, stored = 0, give = -1, pressed = 0; const slice = vn / PRESS;
  for (let i = 0; i < 8 * PRESS; i++) {
    if (give < 0 && into <= slice * 1e-3) give = e * e * stored; // fully pressed in: this much energy comes back out
    let dp = slice;
    if (give >= 0) { const out = -into, s = Math.sqrt(out * out + 2 * give) - out; if (s <= dp) dp = s; } else if (into < dp) dp = into;
    if (!(dp > 1e-12)) break;
    const was = into;
    let tx = b.vx + into * nx - R * (b.wy * nz - b.wz * ny), ty = b.vy + into * ny - R * (b.wz * nx - b.wx * nz), tz = b.vz + into * nz - R * (b.wx * ny - b.wy * nx);
    const s = Math.sqrt(tx * tx + ty * ty + tz * tz);
    b.vx += dp * nx; b.vy += dp * ny; b.vz += dp * nz;
    if (s > 1e-9) {
      tx /= s; ty /= s; tz /= s; let jt = tb.muCushion * dp; const stick = (2 * s) / 7; if (jt > stick) jt = stick;
      b.vx -= jt * tx; b.vy -= jt * ty; b.vz -= jt * tz;
      const k = (2.5 * jt) / R; b.wx += k * (ny * tz - nz * ty); b.wy += k * (nz * tx - nx * tz); b.wz += k * (nx * ty - ny * tx);
    }
    if (onCloth && b.vz < 0) { const down = -b.vz; pressed += down; b.vz = 0; slatePush(b, down, tb); }
    into = -(b.vx * nx + b.vy * ny + b.vz * nz);
    const work = ((was + into) / 2) * dp; if (give < 0) stored += work; else { give += work; if (give <= 1e-12) break; }
  }
  if (onCloth) { if (pressed > 0.6) b.vz = 0.12 * pressed; else if (b.vz < 0.12) b.vz = 0; } // a hard hit squeezes the ball against the slate, and it hops a few millimetres
  return vn;
}

/** Positions as numbers, turned into a short fingerprint. Two devices that agree on it agree on every bit. */
function fingerprint(bs: B[]): string {
  const view = new DataView(new ArrayBuffer(8)); let h1 = 0x811c9dc5, h2 = 0x01000193;
  const add = (n: number) => { view.setFloat64(0, n + 0); for (let i = 0; i < 8; i++) { const c = view.getUint8(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ (c + 31), 2246822519) ^ (h2 >>> 13); } };
  for (const b of bs) { add(b.id); add(b.m); if (b.m < POCKETED) { add(b.x); add(b.y); } }
  return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

export interface SimOptions { maxTime?: number; maxEvents?: number; record?: boolean; stop?: (e: ShotEvent) => boolean }

/** Run the table until everything stops. Balls are handled in id order, so the result never depends on input order. */
export function simulate(balls: BallState[], tb: Table, o: SimOptions = {}): SimResult {
  const R = tb.ballR, D2 = 4 * R * R, maxT = o.maxTime ?? 90, maxE = o.maxEvents ?? 20000, record = o.record ?? true;
  const bs: B[] = balls.map((s) => ({ id: s.id, m: MOTIONS.indexOf(s.motion) >= POCKETED ? MOTIONS.indexOf(s.motion) : 0, t: 0, end: 0, x: s.pos.x, y: s.pos.y, z: s.pos.z, vx: s.vel.x, vy: s.vel.y, vz: s.vel.z, wx: s.spin.x, wy: s.spin.y, wz: s.spin.z, ax: 0, ay: 0, az: 0, bx: 0, by: 0, hole: -1 })).sort((p, q) => p.id - q.id);
  const n = bs.length, segments: Segment[] = [], events: ShotEvent[] = [];
  const pair = new Float64Array(n * n).fill(Infinity), wallT = new Float64Array(n).fill(Infinity), wallI = new Int32Array(n), pockT = new Float64Array(n).fill(Infinity), pockI = new Int32Array(n);
  const reachGround = Math.sqrt(R * R - (R - tb.noseH) * (R - tb.noseH));
  const c = [0, 0, 0, 0, 0];
  let now = 0;

  const note = (b: B) => { if (record) segments.push({ ball: b.id, t: b.t, motion: b.m, p: [b.x, b.y, b.z], v: [b.vx, b.vy, b.vz], w: [b.wx, b.wy, b.wz] }); };
  const seek = (i: number, j: number) => {
    const a = bs[i], b = bs[j], k = i < j ? i * n + j : j * n + i;
    pair[k] = Infinity;
    if (a.m >= POCKETED || b.m >= POCKETED || (a.m <= SPIN && b.m <= SPIN)) return;
    const da = now - a.t, db = now - b.t;
    const cx = b.x + b.vx * db + 0.5 * b.ax * db * db - a.x - a.vx * da - 0.5 * a.ax * da * da;
    const cy = b.y + b.vy * db + 0.5 * b.ay * db * db - a.y - a.vy * da - 0.5 * a.ay * da * da;
    const cz = b.z + b.vz * db + 0.5 * b.az * db * db - a.z - a.vz * da - 0.5 * a.az * da * da;
    const bx = b.vx + b.ax * db - a.vx - a.ax * da, by = b.vy + b.ay * db - a.vy - a.ay * da, bz = b.vz + b.az * db - a.vz - a.az * da;
    const ax = 0.5 * (b.ax - a.ax), ay = 0.5 * (b.ay - a.ay), az = 0.5 * (b.az - a.az);
    let h = (a.end < b.end ? a.end : b.end) - now; if (h > maxT) h = maxT; if (h <= 0) return;
    const c2 = cx * cx + cy * cy + cz * cz, span = Math.sqrt(bx * bx + by * by + bz * bz) * h + Math.sqrt(ax * ax + ay * ay + az * az) * h * h + 2 * R + 1e-6;
    if (c2 > span * span) return;
    c[4] = ax * ax + ay * ay + az * az; c[3] = 2 * (ax * bx + ay * by + az * bz); c[2] = bx * bx + by * by + bz * bz + 2 * (ax * cx + ay * cy + az * cz); c[1] = 2 * (bx * cx + by * cy + bz * cz); c[0] = c2 - D2;
    pair[k] = now + firstDrop(c, 4, h, 1e-11);
  };
  const seekWalls = (i: number) => {
    const b = bs[i]; wallT[i] = Infinity; pockT[i] = Infinity;
    if (b.m <= SPIN || b.m >= POCKETED) return;
    let h = b.end - now; if (h > maxT) h = maxT;
    const air = b.m === AIR, reach = Math.sqrt(b.vx * b.vx + b.vy * b.vy) * h + 0.5 * Math.sqrt(b.ax * b.ax + b.ay * b.ay) * h * h;
    // Nowhere near an edge before this motion ends
    const mx = b.x < 0 ? -b.x : b.x, my = b.y < 0 ? -b.y : b.y;
    if (b.m !== FALL && mx + reach < tb.length / 2 - 2 * R && my + reach < tb.width / 2 - 2 * R) return;
    let best = h, which = -1;
    const fall = b.m === FALL;
    const zc = b.z + R - tb.noseH;
    for (let r = 0; r < tb.rails.length; r++) {
      const w = tb.rails[r]; if (fall && !w.jaw) continue;
      const s0 = (b.x - w.ax) * w.nx + (b.y - w.ay) * w.ny, s1 = b.vx * w.nx + b.vy * w.ny, s2 = 0.5 * (b.ax * w.nx + b.ay * w.ny);
      if (s0 < -R || s0 - (s1 < 0 ? -s1 : s1) * h - (s2 < 0 ? -s2 : s2) * h * h > R) continue;
      let t: number;
      if (!air) { c[0] = s0 - reachGround; c[1] = s1; c[2] = s2; t = firstDrop(c, 2, best, 1e-10); }
      else {
        const z1 = b.vz, z2 = -G / 2;
        c[4] = s2 * s2 + z2 * z2; c[3] = 2 * (s1 * s2 + z1 * z2); c[2] = s1 * s1 + z1 * z1 + 2 * (s0 * s2 + zc * z2); c[1] = 2 * (s0 * s1 + zc * z1); c[0] = s0 * s0 + zc * zc - R * R;
        if (s0 < 0) continue;
        t = firstDrop(c, 4, best, 1e-11);
      }
      if (t >= best) continue;
      const u = (b.x + b.vx * t + 0.5 * b.ax * t * t - w.ax) * w.ux + (b.y + b.vy * t + 0.5 * b.ay * t * t - w.ay) * w.uy;
      if (u >= 0 && u <= w.len) { best = t; which = r; }
    }
    for (let r = 0; r < tb.tips.length; r++) {
      const w = tb.tips[r], dx = b.x - w.x, dy = b.y - w.y, rr = w.r + reachGround, far = rr + reach;
      if (dx * dx + dy * dy > far * far) continue;
      const hx = 0.5 * b.ax, hy = 0.5 * b.ay;
      c[4] = hx * hx + hy * hy; c[3] = 2 * (hx * b.vx + hy * b.vy); c[2] = b.vx * b.vx + b.vy * b.vy + 2 * (hx * dx + hy * dy); c[1] = 2 * (b.vx * dx + b.vy * dy); c[0] = dx * dx + dy * dy - rr * rr;
      const t = firstDrop(c, 4, best, 1e-11);
      if (t >= best) continue;
      if (air && b.z + b.vz * t - 0.5 * G * t * t > R * 0.9) continue; // flies over the tip
      best = t; which = 1000 + r;
    }
    if (air) {
      // Coming down on top of the cushion or rail: it is no longer on the table
      const drop = b.z + (b.vz * b.vz) / (2 * G) - tb.noseH;
      if (b.z > tb.noseH || (b.vz > 0 && drop > 0)) { const t = (b.vz + Math.sqrt(2 * G * drop)) / G; if (t < best) { const x = b.x + b.vx * t, y = b.y + b.vy * t; if (x > tb.length / 2 || x < -tb.length / 2 || y > tb.width / 2 || y < -tb.width / 2) { best = t; which = 2000; } } }
      else if (b.x > tb.length / 2 || b.x < -tb.length / 2 || b.y > tb.width / 2 || b.y < -tb.width / 2) { if (!tb.pockets.some((k) => (b.x - k.mouthX) * (b.x - k.mouthX) + (b.y - k.mouthY) * (b.y - k.mouthY) < 0.02)) { best = 0; which = 2000; } }
    }
    if (fall) {
      const w = tb.pockets[b.hole], dx = b.x - w.x, dy = b.y - w.y, hx = 0.5 * b.ax, hy = 0.5 * b.ay;
      // The back of the pocket
      c[0] = w.r - R - (dx * w.dirX + dy * w.dirY); c[1] = -(b.vx * w.dirX + b.vy * w.dirY); c[2] = -(hx * w.dirX + hy * w.dirY);
      const back = firstDrop(c, 2, best, 1e-10); if (back < best) { best = back; which = 3000; }
      // Coming back out over the edge of the slate
      c[2] = -(b.vx * b.vx + b.vy * b.vy); c[1] = -2 * (b.vx * dx + b.vy * dy); c[0] = w.r * w.r - dx * dx - dy * dy;
      const out = firstDrop(c, 2, best, 1e-11); if (out < best) { best = out; which = 3001; }
      if (which >= 0) { wallT[i] = now + best; wallI[i] = which; }
      return;
    }
    if (which >= 0) { wallT[i] = now + best; wallI[i] = which; }
    for (let r = 0; r < tb.pockets.length; r++) {
      const w = tb.pockets[r], dx = b.x - w.x, dy = b.y - w.y, far = w.r + reach;
      if (dx * dx + dy * dy > far * far) continue;
      const hx = 0.5 * b.ax, hy = 0.5 * b.ay;
      c[4] = hx * hx + hy * hy; c[3] = 2 * (hx * b.vx + hy * b.vy); c[2] = b.vx * b.vx + b.vy * b.vy + 2 * (hx * dx + hy * dy); c[1] = 2 * (b.vx * dx + b.vy * dy); c[0] = dx * dx + dy * dy - w.r * w.r;
      const t = c[0] < 0 ? 0 : firstDrop(c, 4, best, 0);
      if (t > best) continue;
      if (air && b.z + b.vz * t - 0.5 * G * t * t > R) continue;
      best = t; pockT[i] = now + t; pockI[i] = r;
    }
  };
  const refresh = (i: number) => { const b = bs[i]; accelerate(b, tb); b.end += now; b.t = now; note(b); seekWalls(i); for (let j = 0; j < n; j++) if (j !== i) seek(i, j); };
  const settle = (b: B) => { advance(b, now - b.t, tb); b.t = now; };

  /** Everything touching, or within half a millimetre of touching, this pair. Then near neighbours that could be reached while they squash. */
  const pack = (p: number, q: number): number[] => {
    const inIt = [p, q], where = (i: number) => { const b = bs[i], d = now - b.t, h = 0.5 * d * d; return [b.x + b.vx * d + b.ax * h, b.y + b.vy * d + b.ay * h, b.z]; };
    const grow = (gap: number) => { for (let k = 0; k < inIt.length; k++) { const u = where(inIt[k]); for (let i = 0; i < n; i++) if (bs[i].m < AIR && !inIt.includes(i)) { const w = where(i), dx = w[0] - u[0], dy = w[1] - u[1], dz = w[2] - u[2]; if (dx * dx + dy * dy + dz * dz < (2 * R + gap) * (2 * R + gap)) inIt.push(i); } } };
    grow(0.0003); if (inIt.length > 2) grow(0.008);
    return inIt.sort((x, y) => x - y);
  };
  for (let i = 0; i < n; i++) { const b = bs[i]; accelerate(b, tb); note(b); }
  for (let i = 0; i < n; i++) { seekWalls(i); for (let j = i + 1; j < n; j++) seek(i, j); }

  let count = 0, stopped = false;
  while (count++ < maxE && !stopped) {
    let best = Infinity, kind = 0, p = 0, q = 0;
    for (let i = 0; i < n; i++) {
      if (pockT[i] < best) { best = pockT[i]; kind = 1; p = i; }
      if (wallT[i] < best) { best = wallT[i]; kind = 2; p = i; }
      if (bs[i].end < best) { best = bs[i].end; kind = 3; p = i; }
      for (let j = i + 1; j < n; j++) if (pair[i * n + j] < best) { best = pair[i * n + j]; kind = 4; p = i; q = j; }
    }
    if (best > maxT) break;
    now = best;
    const b = bs[p]; settle(b);
    let ev: ShotEvent | null = null;
    if (kind === 1) {
      // Over the edge: it starts to drop, but it is not down yet
      b.m = FALL; b.hole = pockI[p]; if (b.z < 0) b.z = 0; refresh(p);
    } else if (kind === 2) {
      const w = wallI[p]; let hx: number, hy: number;
      if (w >= 3000) {
        const k = tb.pockets[b.hole];
        if (w === 3000) {
          // Leather or rubber at the back takes most of the speed
          const v = b.vx * k.dirX + b.vy * k.dirY; ev = { type: 'liner', t: now, ball: b.id, pocket: b.hole, speed: v };
          b.vx -= 1.2 * v * k.dirX; b.vy -= 1.2 * v * k.dirY; b.vx *= 0.9; b.vy *= 0.9; b.vz *= 0.8; b.wx *= 0.5; b.wy *= 0.5; b.wz *= 0.5;
        } else {
          let nx = b.x - k.x, ny = b.y - k.y; const l = Math.sqrt(nx * nx + ny * ny); nx /= l; ny /= l;
          const v2 = b.vx * b.vx + b.vy * b.vy, lift = b.z < 0 ? -2 * G * b.z : 0, vn = b.vx * nx + b.vy * ny;
          if (b.z > -tb.climb * R && v2 > lift * 1.6 + 0.0009) {
            const f = Math.sqrt((v2 - lift) / v2) * 0.92; b.vx *= f; b.vy *= f; b.z = 0; b.vz = 0; b.m = SLIDE; b.x = k.x + nx * (k.r + 1e-7); b.y = k.y + ny * (k.r + 1e-7); /* clear of the lip, so that it is out once and does not flicker in and out in the same instant */ ev = { type: 'rattle', t: now, ball: b.id, pocket: b.hole }; b.hole = -1;
          } else { b.vx -= 1.4 * vn * nx; b.vy -= 1.4 * vn * ny; if (vn < 0.05) { b.vx -= 0.03 * nx; b.vy -= 0.03 * ny; } }
        }
        refresh(p); if (ev) { events.push(ev); if (o.stop?.(ev)) stopped = true; } continue;
      }
      if (w === 2000) {
        const hole = tb.pockets.findIndex((k) => (b.x - k.x) * (b.x - k.x) + (b.y - k.y) * (b.y - k.y) < (k.r + 0.02) * (k.r + 0.02));
        if (hole >= 0) { ev = { type: 'pocket', t: now, ball: b.id, pocket: hole, speed: 0.5 }; b.m = POCKETED; } else { ev = { type: 'off', t: now, ball: b.id }; b.m = OFF; }
        refresh(p); events.push(ev); if (o.stop?.(ev)) stopped = true; continue;
      }
      if (w >= 1000) { const tip = tb.tips[w - 1000]; hx = b.x - tip.x; hy = b.y - tip.y; const l = Math.sqrt(hx * hx + hy * hy); hx /= l; hy /= l; } else { hx = tb.rails[w].nx; hy = tb.rails[w].ny; }
      const speed = hitCushion(b, hx, hy, tb, w >= 1000 || tb.rails[w].jaw);
      ev = { type: 'cushion', t: now, ball: b.id, rail: w, jaw: w >= 1000 || tb.rails[w].jaw, speed, x: b.x, y: b.y };
      refresh(p);
    } else if (kind === 3) {
      if (b.m === FALL) { ev = { type: 'pocket', t: now, ball: b.id, pocket: b.hole, speed: Math.sqrt(b.vx * b.vx + b.vy * b.vy) }; b.m = POCKETED; }
      else if (b.m === AIR) {
        const inside = b.x > -tb.length / 2 && b.x < tb.length / 2 && b.y > -tb.width / 2 && b.y < tb.width / 2;
        const hole = tb.pockets.findIndex((k) => (b.x - k.x) * (b.x - k.x) + (b.y - k.y) * (b.y - k.y) < k.r * k.r);
        if (hole >= 0) { ev = { type: 'pocket', t: now, ball: b.id, pocket: hole, speed: 0.5 }; b.m = POCKETED; }
        else if (!inside) { ev = { type: 'off', t: now, ball: b.id }; b.m = OFF; }
        else { ev = { type: 'land', t: now, ball: b.id, speed: -b.vz, x: b.x, y: b.y }; land(b, tb, tb.eSlate); }
      } else if (b.m === SLIDE) { b.wx = -b.vy / R; b.wy = b.vx / R; }
      else if (b.m === ROLL) { b.vx = b.vy = b.wx = b.wy = 0; }
      else if (b.m === SPIN) b.wz = 0;
      refresh(p);
    } else {
      const a = bs[q]; settle(a);
      const group = pack(p, q);
      if (group.length > 2) {
        for (const i of group) settle(bs[i]);
        for (const h of squeeze(group.map((i) => bs[i]), tb)) { const hit: ShotEvent = { type: 'ball', t: now, ...h }; events.push(hit); if (o.stop?.(hit)) stopped = true; }
        for (const i of group) refresh(i);
        for (const i of group) for (const j of group) if (j > i) seek(i, j);
        continue;
      }
      const speed = hitBalls(b, a, tb);
      ev = { type: 'ball', t: now, a: b.id, b: a.id, speed, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      refresh(p); refresh(q);
    }
    if (ev) { events.push(ev); if (o.stop?.(ev)) stopped = true; }
  }
  for (const b of bs) if (b.m > STILL && b.m < POCKETED) { settle(b); if (!stopped) { b.vx = b.vy = b.vz = b.wx = b.wy = b.wz = 0; b.z = 0; b.m = STILL; note(b); } }
  const final: BallState[] = bs.map((b) => ({ id: b.id, pos: { x: b.x, y: b.y, z: b.z }, vel: { x: b.vx, y: b.vy, z: b.vz }, spin: { x: b.wx, y: b.wy, z: b.wz }, motion: MOTIONS[b.m] }));
  return { segments, events, final, duration: now, checksum: fingerprint(bs), count };
}
