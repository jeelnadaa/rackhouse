// Only + - * / and Math.sqrt here. Browsers may round Math.sin and friends differently,
// and every device must get exactly the same shot.
export type Vec3 = { x: number; y: number; z: number };
export const PI = 3.141592653589793;

/** Sine by range reduction and a Taylor series. Accurate to about 1e-15 for the angles used here. */
export function sin(a: number): number {
  const turns = a / (2 * PI);
  let k = turns - (turns % 1);
  let x = a - k * 2 * PI;
  if (x > PI) x -= 2 * PI;
  if (x < -PI) x += 2 * PI;
  if (x > PI / 2) x = PI - x;
  if (x < -PI / 2) x = -PI - x;
  const q = x * x;
  let term = x, sum = x;
  for (k = 1; k < 12; k++) { term = (-term * q) / (2 * k * (2 * k + 1)); sum += term; }
  return sum;
}
export const cos = (a: number) => sin(a + PI / 2);

/** Seeded random numbers. Integer maths only, so it repeats exactly everywhere. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A root of c[0] + c[1] t + ... between lo and hi, where the values have opposite signs. */
function refine(c: number[], n: number, lo: number, hi: number, flo: number): number {
  let a = lo, b = hi, t = (lo + hi) / 2;
  for (let i = 0; i < 80; i++) {
    let f = c[n], d = 0;
    for (let k = n - 1; k >= 0; k--) { d = d * t + f; f = f * t + c[k]; }
    if (f === 0) return t;
    if (f > 0 === flo > 0) a = t; else b = t;
    let next = d !== 0 ? t - f / d : a;
    if (!(next > a && next < b)) next = (a + b) / 2;
    const step = next - t;
    t = next;
    if ((step < 0 ? -step : step) < 1e-15 + 1e-15 * t) break;
  }
  return t;
}
const value = (c: number[], n: number, t: number) => { let f = c[n]; for (let k = n - 1; k >= 0; k--) f = f * t + c[k]; return f; };

/** Every place in (0, h) where the polynomial changes sign. */
function crossings(c: number[], n: number, h: number, out: number[]): number {
  if (n === 1) {
    if (c[1] === 0) return 0;
    const t = -c[0] / c[1];
    if (t > 0 && t < h) { out[0] = t; return 1; }
    return 0;
  }
  if (n === 2) {
    const [q, b, a] = c;
    if (a === 0) return crossings(c, 1, h, out);
    const disc = b * b - 4 * a * q;
    if (disc <= 0) return 0;
    const r = Math.sqrt(disc), s = b >= 0 ? -0.5 * (b + r) : -0.5 * (b - r);
    let t1 = s / a, t2 = s !== 0 ? q / s : 0;
    if (t1 > t2) { const x = t1; t1 = t2; t2 = x; }
    let m = 0;
    if (t1 > 0 && t1 < h) out[m++] = t1;
    if (t2 > 0 && t2 < h) out[m++] = t2;
    return m;
  }
  const d: number[] = [], turn: number[] = [];
  for (let k = 1; k <= n; k++) d[k - 1] = c[k] * k;
  const m = crossings(d, n - 1, h, turn);
  let lo = 0, flo = c[0], count = 0;
  for (let i = 0; i <= m; i++) {
    const hi = i < m ? turn[i] : h, fhi = value(c, n, hi);
    if (flo > 0 !== fhi > 0) out[count++] = refine(c, n, lo, hi, flo);
    lo = hi; flo = fhi;
  }
  return count;
}

/** First time in [0, h] that the polynomial drops below zero, or Infinity. Starting at or below zero while falling counts as now. */
export function firstDrop(c: number[], n: number, h: number, tol: number): number {
  if (c[0] <= tol) {
    if (c[1] < 0) return 0;
    if (c[1] === 0 && c[2] < 0) return 0;
    // touching but moving apart: treat the start as clear and look for a later return
    if (c[0] <= 0) c[0] = 1e-18;
  }
  const d: number[] = [], turn: number[] = [];
  for (let k = 1; k <= n; k++) d[k - 1] = c[k] * k;
  const m = n > 1 ? crossings(d, n - 1, h, turn) : 0;
  let lo = 0, flo = c[0];
  for (let i = 0; i <= m; i++) {
    const hi = i < m ? turn[i] : h, fhi = value(c, n, hi);
    if (fhi < 0) return refine(c, n, lo, hi, flo);
    lo = hi; flo = fhi;
  }
  return Infinity;
}
