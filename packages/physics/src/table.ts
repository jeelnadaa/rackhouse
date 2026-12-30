import { sin, cos, PI } from './math.ts';

export type TableId = '7ft' | '8ft' | '9ft' | 'snooker';
export type PocketCut = 'forgiving' | 'standard' | 'tight';
export type ClothSpeed = 'slow' | 'medium' | 'fast';

/** A straight piece of cushion nose. (nx, ny) points into the open table. */
export interface Rail { ax: number; ay: number; bx: number; by: number; ux: number; uy: number; nx: number; ny: number; len: number; jaw: boolean }
/** The rounded tip where a cushion meets a pocket jaw. */
export interface Tip { x: number; y: number; r: number }
export interface Pocket { x: number; y: number; r: number; mouthX: number; mouthY: number; dirX: number; dirY: number; mouth: number; corner: boolean }

export interface Table {
  id: TableId; length: number; width: number;
  ballR: number; ballM: number; noseH: number;
  rails: Rail[]; tips: Tip[]; pockets: Pocket[];
  headString: number; footSpot: number;
  /** Radius of the D on a snooker table. */
  dRadius: number;
  muSlide: number; muRoll: number; spinDecel: number; eBall: number; eCushion: number; muCushion: number; eSlate: number;
  /** How lively the pocket jaws are next to the cushions, and how far a ball can sink (in ball radii) and still climb out. */
  jaw: number; climb: number;
}
export interface TableOptions { id?: TableId; pockets?: PocketCut; cloth?: ClothSpeed; seed?: number; jaw?: number; climb?: number; shelf?: number }

const SIZE: Record<TableId, [number, number]> = { '7ft': [1.98, 0.99], '8ft': [2.24, 1.12], '9ft': [2.54, 1.27], snooker: [3.569, 1.778] };
const CUT: Record<PocketCut, [number, number]> = { forgiving: [0.127, 0.137], standard: [0.1155, 0.1285], tight: [0.108, 0.121] };
const SNOOKER_CUT: Record<PocketCut, [number, number]> = { forgiving: [0.096, 0.106], standard: [0.087, 0.096], tight: [0.082, 0.09] };
const ROLL: Record<ClothSpeed, number> = { slow: 0.0125, medium: 0.01, fast: 0.0075 };

export function makeTable(o: TableOptions = {}): Table {
  const id = o.id ?? '9ft', cut = o.pockets ?? 'standard', snooker = id === 'snooker';
  const [L, W] = SIZE[id], [mc, ms] = (snooker ? SNOOKER_CUT : CUT)[cut];
  const R = snooker ? 0.02625 : 0.028575;
  const rails: Rail[] = [], tips: Tip[] = [], pockets: Pocket[] = [];
  const hx = L / 2, hy = W / 2, a = mc / Math.sqrt(2);
  const shelfC = o.shelf ?? (snooker ? 0.034 : 0.045), rc = snooker ? 0.047 : 0.06, rs = snooker ? 0.05 : 0.063, shelfS = 0.005;
  const depthC = mc * 0.5 - shelfC;
  const D = 1 / Math.sqrt(2);
  for (const sy of [-1, 1]) for (const sx of [-1, 0, 1]) {
    if (sx === 0) pockets.push({ x: 0, y: sy * (hy + shelfS + rs), r: rs, mouthX: 0, mouthY: sy * hy, dirX: 0, dirY: sy, mouth: ms, corner: false });
    else {
      const k = (rc - depthC) * D;
      pockets.push({ x: sx * (hx + k), y: sy * (hy + k), r: rc, mouthX: sx * (hx - a / 2), mouthY: sy * (hy - a / 2), dirX: sx * D, dirY: sy * D, mouth: mc, corner: true });
    }
  }
  const tipR = snooker ? 0.022 : 0.006;
  const jawC = (38 * PI) / 180, jawS = (76 * PI) / 180, back = 0.1;
  /** One cushion from p to q. n points into the table; each end turns away from the table by its jaw angle. */
  const cushion = (px: number, py: number, qx: number, qy: number, nx: number, ny: number, angP: number, angQ: number) => {
    const dx0 = qx - px, dy0 = qy - py, len0 = Math.sqrt(dx0 * dx0 + dy0 * dy0), ux = dx0 / len0, uy = dy0 / len0;
    let s0 = 0, s1 = len0;
    const end = (ex: number, ey: number, dirx: number, diry: number, ang: number, first: boolean) => {
      const c = cos(ang), s = sin(ang);
      const fx = dirx * c - nx * s, fy = diry * c - ny * s; // along the jaw, away from the table
      const t = tipR * (s / (1 + c)); // tangent length for a rounded corner
      if (first) s0 = t; else s1 = len0 - t;
      const jx = ex + fx * t, jy = ey + fy * t;
      let jnx = nx * c + dirx * s, jny = ny * c + diry * s; // jaw normal, facing the pocket opening
      const jl = Math.sqrt(jnx * jnx + jny * jny); jnx /= jl; jny /= jl;
      const reach = back / (s > 0.7 ? s : 0.62);
      rails.push({ ax: jx, ay: jy, bx: jx + fx * reach, by: jy + fy * reach, ux: fx, uy: fy, nx: jnx, ny: jny, len: reach, jaw: true });
      tips.push({ x: ex - dirx * t - nx * tipR, y: ey - diry * t - ny * tipR, r: tipR });
    };
    end(px, py, -ux, -uy, angP, true);
    end(qx, qy, ux, uy, angQ, false);
    rails.push({ ax: px + ux * s0, ay: py + uy * s0, bx: px + ux * s1, by: py + uy * s1, ux, uy, nx, ny, len: s1 - s0, jaw: false });
  };
  for (const sy of [-1, 1]) {
    cushion(-hx + a, sy * hy, -ms / 2, sy * hy, 0, -sy, jawC, jawS);
    cushion(ms / 2, sy * hy, hx - a, sy * hy, 0, -sy, jawS, jawC);
  }
  for (const sx of [-1, 1]) cushion(sx * hx, -hy + a, sx * hx, hy - a, -sx, 0, jawC, jawC);
  // Small, seeded differences between one table and the next. The same for everyone in the match.
  let f1 = 1, f2 = 1;
  if (o.seed !== undefined) { const s = (o.seed >>> 0) % 1000; f1 = 0.96 + (s / 1000) * 0.08; f2 = 0.985 + ((s * 7) % 1000) / 1000 * 0.03; }
  return {
    id, length: L, width: W, ballR: R, ballM: snooker ? 0.142 : 0.17, noseH: 1.27 * R, rails, tips, pockets,
    headString: snooker ? -hx + 0.737 : -L / 4, footSpot: snooker ? hx - 0.324 : L / 4, dRadius: snooker ? 0.292 : 0,
    muSlide: 0.2, muRoll: ROLL[o.cloth ?? 'medium'] * f1, spinDecel: 10, eBall: 0.95, eCushion: 0.95 * f2, muCushion: 0.2, eSlate: 0.6, jaw: o.jaw ?? 1, climb: o.climb ?? 0.55,
  };
}
