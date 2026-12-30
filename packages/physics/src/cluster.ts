import type { Table } from './table.ts';
/** The parts of a ball that a squeeze between balls can change. */
export interface Body { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; wx: number; wy: number; wz: number }
export interface Contact { a: number; b: number; speed: number; x: number; y: number }

const K = 5.1e8; // contact stiffness of a phenolic ball, N/m^1.5
const DT = 1e-6, MAX = 4000;

/**
 * Balls that touch, or nearly touch, squash together for a few tenths of a millisecond and share the hit.
 * Taking hits one at a time gets a tight rack wrong, so a group is solved with real contact forces in microsecond steps.
 */
export function squeeze(bs: Body[], tb: Table): Contact[] {
  const n = bs.length, R = tb.ballR, m = tb.ballM, D = 2 * R, e2 = tb.eBall * tb.eBall, out: Contact[] = [];
  const pa: number[] = [], pb: number[] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const dx = bs[j].x - bs[i].x, dy = bs[j].y - bs[i].y; if (dx * dx + dy * dy < (D + 0.03) * (D + 0.03)) { pa.push(i); pb.push(j); } }
  const np = pa.length, touch = new Uint8Array(np), f = new Float64Array(n * 6);
  let quiet = 0;
  for (let step = 0; step < MAX && quiet < 12; step++) {
    f.fill(0); let any = false;
    for (let k = 0; k < np; k++) {
      const a = bs[pa[k]], b = bs[pb[k]], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d2 = dx * dx + dy * dy + dz * dz;
      if (d2 >= D * D) { continue; }
      const d = Math.sqrt(d2), s = D - d, nx = dx / d, ny = dy / d, nz = dz / d;
      const rx = a.vx - b.vx, ry = a.vy - b.vy, rz = a.vz - b.vz, vn = rx * nx + ry * ny + rz * nz;
      if (!touch[k]) { touch[k] = 1; if (vn > 0.005) out.push({ a: a.id, b: b.id, speed: vn, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); }
      any = true;
      const push = K * s * Math.sqrt(s) * (vn > 0 ? 1 : e2);
      const sx = a.wx + b.wx, sy = a.wy + b.wy, sz = a.wz + b.wz;
      let tx = rx - vn * nx + R * (sy * nz - sz * ny), ty = ry - vn * ny + R * (sz * nx - sx * nz), tz = rz - vn * nz + R * (sx * ny - sy * nx);
      const sl = Math.sqrt(tx * tx + ty * ty + tz * tz), mu = (0.03 + 0.05 / (1 + 1.2 * sl * sl)) * push / (sl + 0.01);
      tx *= mu; ty *= mu; tz *= mu;
      const fx = push * nx + tx, fy = push * ny + ty, fz = push * nz + tz, i = pa[k] * 6, j = pb[k] * 6;
      f[i] -= fx; f[i + 1] -= fy; f[i + 2] -= fz; f[j] += fx; f[j + 1] += fy; f[j + 2] += fz;
      const qx = -R * (ny * tz - nz * ty), qy = -R * (nz * tx - nx * tz), qz = -R * (nx * ty - ny * tx);
      f[i + 3] += qx; f[i + 4] += qy; f[i + 5] += qz; f[j + 3] += qx; f[j + 4] += qy; f[j + 5] += qz;
    }
    quiet = any ? 0 : quiet + 1;
    const km = DT / m, ki = DT / (0.4 * m * R * R);
    for (let i = 0; i < n; i++) {
      const b = bs[i], o = i * 6;
      b.vx += f[o] * km; b.vy += f[o + 1] * km; b.vz += f[o + 2] * km; b.wx += f[o + 3] * ki; b.wy += f[o + 4] * ki; b.wz += f[o + 5] * ki;
      if (b.z <= 0 && b.vz < 0) b.vz = 0; // the slate holds it up
      b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
    }
  }
  // Anything still pressed together is eased apart
  for (let r = 0; r < 20; r++) { let moved = false; for (let k = 0; k < np; k++) { const a = bs[pa[k]], b = bs[pb[k]], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), s = D + 2e-9 - d; if (s > 0) { moved = true; const h = s / (2 * d); a.x -= dx * h; a.y -= dy * h; b.x += dx * h; b.y += dy * h; } } if (!moved) break; }
  for (const b of bs) if (b.z < 1e-5 && b.vz < 0.09) { b.z = 0; b.vz = 0; }
  return out;
}
