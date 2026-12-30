import { isFree, snookerSpots, still, type BallState, type Table } from '@rackhouse/physics';

const put = (bs: BallState[], id: number, x: number, y: number) => { const i = bs.findIndex((b) => b.id === id), s = still(id, x, y); if (i < 0) bs.push(s); else bs[i] = s; };
/** Put a ball back on the long string at the foot spot, or as close behind it as it fits, then in front of it. */
export function spotBall(bs: BallState[], id: number, tb: Table): void {
  const others = bs.filter((b) => b.id !== id), end = tb.length / 2 - tb.ballR;
  for (let x = tb.footSpot; x <= end; x += 0.0005) if (isFree(others, x, 0, tb)) return put(bs, id, x, 0);
  for (let x = tb.footSpot; x >= -end; x -= 0.0005) if (isFree(others, x, 0, tb)) return put(bs, id, x, 0);
}
/** A snooker colour goes on its own spot, else the highest free spot, else as near its own as it fits. */
export function spotColour(bs: BallState[], id: number, tb: Table): void {
  const spots = snookerSpots(tb), others = bs.filter((b) => b.id !== id);
  for (const k of [id, 21, 20, 19, 18, 17, 16]) { const [x, y] = spots[k]; if (isFree(others, x, y, tb)) return put(bs, id, x, y); }
  const [sx, sy] = spots[id], end = tb.length / 2 - tb.ballR;
  for (let x = sx; x <= end; x += 0.0005) if (isFree(others, x, sy, tb)) return put(bs, id, x, sy);
  for (let x = sx; x >= -end; x -= 0.0005) if (isFree(others, x, sy, tb)) return put(bs, id, x, sy);
}
/** Find somewhere legal for the cue ball, near where it is wanted. */
export function placeCue(bs: BallState[], x: number, y: number, tb: Table): void {
  const others = bs.filter((b) => b.id !== 0);
  for (let r = 0; r < 60; r++) for (const s of [1, -1]) { const yy = y + s * r * 0.01; if (isFree(others, x, yy, tb)) return put(bs, 0, x, yy); }
  put(bs, 0, x, y);
}
/** Can the cue ball roll straight at this ball and catch it on either edge? */
export function clearTo(bs: BallState[], target: number, on: number[], tb: Table, edges = true): boolean {
  const cue = bs.find((b) => b.id === 0), t = bs.find((b) => b.id === target); if (!cue || !t) return false;
  const R = tb.ballR, dx = t.pos.x - cue.pos.x, dy = t.pos.y - cue.pos.y, d = Math.sqrt(dx * dx + dy * dy); if (d <= 2 * R) return true;
  const ok = (off: number) => {
    const back = Math.sqrt(Math.max(0, 4 * R * R - off * off)), ux = dx / d, uy = dy / d, gx = t.pos.x - uy * off - ux * back, gy = t.pos.y + ux * off - uy * back, lx = gx - cue.pos.x, ly = gy - cue.pos.y, len = Math.sqrt(lx * lx + ly * ly) || 1;
    return bs.every((b) => { if (b.id === 0 || b.id === target || on.includes(b.id) || b.motion === 'pocketed' || b.motion === 'off') return true; const px = b.pos.x - cue.pos.x, py = b.pos.y - cue.pos.y, k = (px * lx + py * ly) / len; if (k < 0 || k > len) return true; return Math.abs(px * ly - py * lx) / len > 2 * R - 0.0005; });
  };
  return edges ? ok(1.98 * R) && ok(-1.98 * R) : ok(0) || ok(1.9 * R) || ok(-1.9 * R);
}
export { put };
