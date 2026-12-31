import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Table } from '@rackhouse/physics';
import type { Look, Quality } from './looks.ts';

export const FLOOR = -0.76, CW = 0.052, RW = 0.135;
const loader = new THREE.TextureLoader();
const cache = new Map<string, THREE.Texture>();
export function tex(url: string, srgb: boolean, rep = 1): THREE.Texture {
  const k = url + rep; let t = cache.get(k); if (!t) { t = loader.load(url); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(k, t); } return t;
}
/** Physics uses x along the table, y across it and z up. On screen, up is y. */
export const P = (x: number, y: number, z = 0) => new THREE.Vector3(x, z, -y);

export interface Table3D { group: THREE.Group; cloth: THREE.MeshStandardMaterial; marks: Marks; lamps: THREE.Group; railTop: number; liners: THREE.Mesh[]; headLine: THREE.Mesh; dispose(): void }

/** Chalk on the cloth: dots where shots are played, faint tracks where balls run. */
const TILE = 256;
export class Marks {
  readonly canvas = document.createElement('canvas'); readonly texture: THREE.CanvasTexture; private c: CanvasRenderingContext2D; private tb: Table; private s: number; private stale = new Set<number>(); private urgent: number[] = []; private tile = document.createElement('canvas'); private tileC: CanvasRenderingContext2D; private tileT: THREE.CanvasTexture; private lines: number[][] = []; private whole = true;
  constructor(tb: Table, big: boolean) {
    this.tb = tb; this.canvas.width = big ? 2048 : 1024; this.canvas.height = this.canvas.width / 2; this.s = this.canvas.width / (tb.length + 0.2); this.c = this.canvas.getContext('2d', { willReadFrequently: true })!; this.tile.width = this.tile.height = TILE; this.tileC = this.tile.getContext('2d', { willReadFrequently: true })!; this.tileT = new THREE.CanvasTexture(this.tile); this.tileT.colorSpace = THREE.SRGBColorSpace; this.tileT.generateMipmaps = false; this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 8; this.clear();
  }
  px(x: number, y: number): [number, number] { return [(x + this.tb.length / 2 + 0.1) * this.s, (this.tb.width / 2 + 0.05 - y) * this.s * ((this.canvas.height / this.s) / (this.tb.width + 0.1))]; }
  clear() {
    const { c, canvas: k, tb } = this; c.fillStyle = '#fff'; c.fillRect(0, 0, k.width, k.height);
    // slight unevenness, as cloth has
    for (let i = 0; i < 260; i++) { const g = c.createRadialGradient(0, 0, 0, 0, 0, 60 + Math.random() * 160); const d = Math.random() < 0.5; g.addColorStop(0, d ? 'rgba(0,0,0,.016)' : 'rgba(255,255,255,.03)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(Math.random() * k.width, Math.random() * k.height); c.fillStyle = g; c.fillRect(-220, -220, 440, 440); c.restore(); }
    const spot = (x: number, y: number, r = 0.006, a = 0.5) => { const [u, v] = this.px(x, y); c.beginPath(); c.arc(u, v, r * this.s, 0, 7); c.fillStyle = `rgba(12,10,8,${a})`; c.fill(); };
    if (tb.dRadius) {
      c.strokeStyle = 'rgba(255,255,255,.62)'; c.globalCompositeOperation = 'source-over'; c.lineWidth = 0.003 * this.s; const [hx, h0] = this.px(tb.headString, tb.width / 2), [, h1] = this.px(tb.headString, -tb.width / 2), [, hc] = this.px(tb.headString, 0);
      c.strokeStyle = '#d9efe0'; c.beginPath(); c.moveTo(hx, h0); c.lineTo(hx, h1); c.stroke(); c.beginPath(); c.arc(hx, hc, tb.dRadius * this.s, Math.PI / 2, -Math.PI / 2); c.stroke();
      for (const [x, y] of [[tb.headString, 0], [tb.headString, tb.dRadius], [tb.headString, -tb.dRadius], [0, 0], [tb.length / 4, 0], [tb.footSpot, 0]]) spot(x, y, 0.004);
    } else { spot(tb.footSpot, 0, 0.007); spot(tb.headString, 0, 0.004, 0.3); }
    this.stale.clear(); this.urgent = []; this.lines = []; this.whole = true; this.texture.needsUpdate = true;
  }
  private touch(u0: number, v0: number, u1: number, v1: number, now = false) { const n = this.canvas.width / TILE, m = this.canvas.height / TILE; for (let y = Math.max(0, Math.floor(v0 / TILE)); y <= Math.min(m - 1, Math.floor(v1 / TILE)); y++) for (let x = Math.max(0, Math.floor(u0 / TILE)); x <= Math.min(n - 1, Math.floor(u1 / TILE)); x++) { const i = y * n + x; if (now) this.urgent.push(i); else this.stale.add(i); } }
  dust(x: number, y: number, amount: number) {
    const c = this.c, [u, v] = this.px(x, y); for (let i = 0; i < 26; i++) { const a = Math.random() * 7, r = Math.random() ** 2 * 0.03 * this.s; c.beginPath(); c.ellipse(u + Math.cos(a) * r, v + Math.sin(a) * r, (0.6 + Math.random() * 2) * this.s * 0.0012, (0.6 + Math.random()) * this.s * 0.0012, a, 0, 7); c.fillStyle = `rgba(200,236,255,${0.12 * amount})`; c.fill(); }
    const g = c.createRadialGradient(u, v, 0, u, v, 0.02 * this.s); g.addColorStop(0, `rgba(215,240,255,${0.3 * amount})`); g.addColorStop(1, 'rgba(215,240,255,0)'); c.fillStyle = g; c.fillRect(u - 0.02 * this.s, v - 0.02 * this.s, 0.04 * this.s, 0.04 * this.s); const w = 0.035 * this.s; this.touch(u - w, v - w, u + w, v + w, true);
  }
  /** Remembered now, and drawn once the balls have stopped: a track is too faint to be worth slowing a shot for. */
  track(x0: number, y0: number, x1: number, y1: number, a: number) { if (this.lines.length < 4000) this.lines.push([x0, y0, x1, y1, a]); }
  /** Send what changed to the graphics chip, a small patch at a time. Sending the whole picture takes long enough to be seen. */
  flush(gl: THREE.WebGLRenderer, calm: boolean) {
    if (this.whole) { this.whole = false; return; } // the first picture goes over in one piece, before play
    if (calm && this.lines.length) { const c = this.c; c.lineCap = 'round'; c.lineWidth = 0.004 * this.s; for (const [x0, y0, x1, y1, a] of this.lines.splice(0, 160)) { const [u, v] = this.px(x0, y0), [m, n] = this.px(x1, y1), w = c.lineWidth; c.strokeStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.moveTo(u, v); c.lineTo(m, n); c.stroke(); this.touch(Math.min(u, m) - w, Math.min(v, n) - w, Math.max(u, m) + w, Math.max(v, n) + w); } }
    let i = this.urgent.pop(); if (i === undefined && calm && !this.lines.length) { const f = this.stale.values().next(); if (!f.done) { i = f.value; } } if (i === undefined) return; this.stale.delete(i); const n = this.canvas.width / TILE, x = (i % n) * TILE, y = Math.floor(i / n) * TILE; this.tileC.drawImage(this.canvas, x, y, TILE, TILE, 0, 0, TILE, TILE); this.tileT.needsUpdate = true; gl.copyTextureToTexture(this.tileT, this.texture, null, new THREE.Vector2(x, this.canvas.height - y - TILE));
  }
  dispose() { this.texture.dispose(); this.tileT.dispose(); }
}

export function buildTable(tb: Table, look: Look, q: Quality): Table3D {
  const g = new THREE.Group(), hx = tb.length / 2, hy = tb.width / 2, high = q === 'high', railTop = tb.noseH + 0.009, bin: { dispose(): void }[] = [], keep = <T extends { dispose(): void }>(x: T) => { bin.push(x); return x; };
  const wood = keep(new THREE.MeshPhysicalMaterial({ map: tex(`/tex/${look.wood}.webp`, true, 1.15), color: look.woodTint, roughness: 0.55, roughnessMap: tex(`/tex/${look.wood}_r.webp`, false, 1.15), normalMap: high ? tex(`/tex/${look.wood}_n.webp`, false, 1.15) : null, normalScale: new THREE.Vector2(0.35, 0.35), clearcoat: high ? 0.7 : 0, clearcoatRoughness: 0.12, envMapIntensity: 0.9 }));
  const low = keep(new THREE.MeshStandardMaterial({ map: tex(`/tex/${look.wood}.webp`, true, 1.15), color: look.woodTint, roughness: 0.5, envMapIntensity: 0.1, emissive: 0xffd9b0, emissiveMap: tex(`/tex/${look.wood}.webp`, true, 1.15), emissiveIntensity: 0.16 }));
  const marks = new Marks(tb, high); bin.push(marks);
  const weave = tex('/tex/cloth_n.webp', false, 1);
  const cloth = keep(new THREE.MeshStandardMaterial({ color: look.cloth, map: marks.texture, normalMap: weave, normalScale: new THREE.Vector2(0.55, 0.55), roughness: 0.96, envMapIntensity: 0.25 }));
  weave.repeat.set(1, 1);
  const rubber = keep(new THREE.MeshStandardMaterial({ color: look.cloth, normalMap: tex('/tex/cloth_n.webp', false, 9), normalScale: new THREE.Vector2(0.5, 0.5), roughness: 0.95, envMapIntensity: 0.25 }));
  const trim = keep(new THREE.MeshStandardMaterial({ color: look.trim, metalness: 1, roughness: 0.26, envMapIntensity: 1.3 })), black = keep(new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 0.8, envMapIntensity: 0.1, side: THREE.DoubleSide })), leather = keep(new THREE.MeshStandardMaterial({ color: 0x17110e, roughness: 0.48, envMapIntensity: 0.8 }));
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, cast = false) => { keep(geo); const o = new THREE.Mesh(geo, m); o.receiveShadow = true; o.castShadow = cast; g.add(o); return o; };

  // Cloth bed with real holes. uv covers the chalk layer; uv for the weave is a second scale of the same.
  const bed = new THREE.Shape(); const e = 0.165; bed.moveTo(-hx - e, -hy - e); bed.lineTo(hx + e, -hy - e); bed.lineTo(hx + e, hy + e); bed.lineTo(-hx - e, hy + e); bed.closePath();
  for (const p of tb.pockets) { const h = new THREE.Path(); h.absarc(p.x, p.y, p.r, 0, Math.PI * 2, true); bed.holes.push(h); }
  const bg = new THREE.ShapeGeometry(bed, 40); bg.rotateX(-Math.PI / 2); { const pos = bg.attributes.position, uv = bg.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + hx + 0.1) / (tb.length + 0.2), 1 - (hy + 0.05 + pos.getZ(i)) / (tb.width + 0.1)); }
  const bedMesh = add(bg, cloth); weave.repeat.set(1, 1);
  cloth.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>').replace('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, vNormalMapUv * vec2( 22.0, 11.0 ) )'); s.fragmentShader = s.fragmentShader.replace(/texture2D\( normalMap, vNormalMapUv \)/g, 'texture2D( normalMap, vNormalMapUv * vec2( 22.0, 11.0 ) )'); };
  bedMesh.name = 'bed';
  // The cut edge of the slate, wrapped in cloth
  for (const p of tb.pockets) { const lip = new THREE.CylinderGeometry(p.r, p.r * 0.98, 0.022, 40, 1, true); lip.translate(p.x, -0.0112, -p.y); add(lip, rubber).material = rubber; }

  // Cushions, from the same outline the balls bounce off
  const mains = tb.rails.filter((r) => !r.jaw);
  for (const m of mains) {
    const back = (x: number, y: number) => { const d = (x - m.ax) * -m.nx + (y - m.ay) * -m.ny; return d; };
    const jaws = tb.rails.filter((r) => r.jaw).sort((a, b) => Math.min(Math.hypot(a.ax - m.ax, a.ay - m.ay), Math.hypot(a.ax - m.bx, a.ay - m.by)) - Math.min(Math.hypot(b.ax - m.ax, b.ay - m.ay), Math.hypot(b.ax - m.bx, b.ay - m.by))).slice(0, 2);
    const near = (x: number, y: number) => jaws.reduce((a, b) => (Math.hypot(a.ax - x, a.ay - y) < Math.hypot(b.ax - x, b.ay - y) ? a : b));
    const end = (x: number, y: number): [number, number][] => { const j = near(x, y), k = CW / Math.max(0.2, j.ux * -m.nx + j.uy * -m.ny), tipc = tb.tips.reduce((a, b) => (Math.hypot(a.x - x, a.y - y) < Math.hypot(b.x - x, b.y - y) ? a : b)), pts: [number, number][] = []; let a0 = Math.atan2(y - tipc.y, x - tipc.x), a1 = Math.atan2(j.ay - tipc.y, j.ax - tipc.x); while (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; while (a1 - a0 < -Math.PI) a1 += 2 * Math.PI; const n = tb.dRadius ? 9 : 5; for (let i = 0; i <= n; i++) { const a = a0 + ((a1 - a0) * i) / n; pts.push([tipc.x + Math.cos(a) * tipc.r, tipc.y + Math.sin(a) * tipc.r]); } const s0 = back(j.ax, j.ay), L = (CW - s0) / (CW / k); for (let i = 1; i <= 3; i++) pts.push([j.ax + (j.ux * L * i) / 3, j.ay + (j.uy * L * i) / 3]); return pts; };
    const line = [...end(m.ax, m.ay).reverse(), ...end(m.bx, m.by)], pos: number[] = [], uv: number[] = [], idx: number[] = [], prof: [number, number][] = [[0.014, 0], [0.006, tb.noseH * 0.5], [0.0015, tb.noseH - 0.006], [0, tb.noseH - 0.001], [0.002, tb.noseH + 0.003], [0.007, tb.noseH + 0.005]];
    let run = 0; line.forEach(([x, y], i) => {
      if (i) run += Math.hypot(x - line[i - 1][0], y - line[i - 1][1]); const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; let ix = -ty / l, iy = tx / l; if (ix * -m.nx + iy * -m.ny < -0.01) { ix = -ix; iy = -iy; } const cx = (m.ax + m.bx) / 2 - m.nx * CW * 0.5 - x, cy = (m.ay + m.by) / 2 - m.ny * CW * 0.5 - y; if (ix * cx + iy * cy < 0) { ix = -ix; iy = -iy; }
      prof.forEach(([o, h], k) => { pos.push(x + ix * o, h, -(y + iy * o)); uv.push(run, h + k * 0.004); }); });
    const np = prof.length; for (let i = 0; i < line.length - 1; i++) for (let k = 0; k < np - 1; k++) { const a = i * np + k, b = a + np; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    { const nrm = geo.attributes.normal, mid = Math.floor(line.length / 2) * np + 2; if (nrm.getX(mid) * m.nx - nrm.getZ(mid) * m.ny < 0) { const ix = geo.index!; for (let i = 0; i < ix.count; i += 3) { const t = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, t); } geo.computeVertexNormals(); } }
    add(geo, rubber, true);
    // top, sloping gently up to the wood
    const rim = line.map((_, i) => { const o = (i * np + np - 1) * 3; return new THREE.Vector2(pos[o], -pos[o + 2]); }), tris = THREE.ShapeUtils.triangulateShape(rim, []), tp: number[] = [], tu: number[] = []; for (const r of rim) { const d = Math.max(0, back(r.x, r.y)); tp.push(r.x, tb.noseH + 0.005 + (d / CW) * 0.004, -r.y); tu.push(r.x, r.y); }
    const top = new THREE.BufferGeometry(); top.setAttribute('position', new THREE.Float32BufferAttribute(tp, 3)); top.setAttribute('uv', new THREE.Float32BufferAttribute(tu, 2)); top.setIndex(tris.flat()); top.computeVertexNormals(); if (top.attributes.normal.getY(0) < 0) { top.setIndex(tris.map((t) => [t[0], t[2], t[1]]).flat()); top.computeVertexNormals(); } add(top, rubber);
  }

  // Wooden rails, cut out around the pockets
  const ix = hx + CW - 0.001, iy = hy + CW - 0.001, ox = ix + RW, oy = iy + RW, outer = new THREE.Shape(), rr = 0.05;
  outer.moveTo(-ox + rr, -oy); outer.lineTo(ox - rr, -oy); outer.absarc(ox - rr, -oy + rr, rr, -Math.PI / 2, 0, false); outer.lineTo(ox, oy - rr); outer.absarc(ox - rr, oy - rr, rr, 0, Math.PI / 2, false); outer.lineTo(-ox + rr, oy); outer.absarc(-ox + rr, oy - rr, rr, Math.PI / 2, Math.PI, false); outer.lineTo(-ox, -oy + rr); outer.absarc(-ox + rr, -oy + rr, rr, Math.PI, Math.PI * 1.5, false);
  const inner: THREE.Vector2[] = [], N = 900; for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, cx = Math.cos(a), cy = Math.sin(a); let far = Math.min(ix / Math.max(1e-9, Math.abs(cx)), iy / Math.max(1e-9, Math.abs(cy))); for (const p of tb.pockets) { const r = p.r + 0.007, b = p.x * cx + p.y * cy, d = b * b - (p.x * p.x + p.y * p.y - r * r); if (d > 0 && b > 0) { const s = Math.sqrt(d); if (b - s < far + 0.004) far = Math.max(far, b + s); } } inner.push(new THREE.Vector2(cx * far, cy * far)); }
  outer.holes.push(new THREE.Path(inner.reverse()));
  const rail = new THREE.ExtrudeGeometry(outer, { depth: 0.048, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.005, bevelOffset: -0.005, bevelSegments: high ? 4 : 2, curveSegments: 10 }); rail.rotateX(-Math.PI / 2); rail.translate(0, railTop - 0.053, 0);
  { const pos = rail.attributes.position, uv = rail.attributes.uv; for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), end = Math.abs(x) > ix && Math.abs(x) - ix > Math.abs(z) - iy; if (end) uv.setXY(i, z * 0.9, x * 0.9); else uv.setXY(i, x * 0.9, z * 0.9 + pos.getY(i)); } }
  add(rail, wood, true).material = [wood, low] as never; // the outer edge must not mirror the cloth
  // Apron, trim and legs
  const slab = (w: number, h: number, d: number, y: number, m: THREE.Material) => { const geo = new THREE.BoxGeometry(w, h, d); const uv = geo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * 0.3); geo.translate(0, y, 0); return add(geo, m, true); };
  const fr = 0.03; for (const s of [-1, 1]) { const a = slab(2 * ox - 0.05, 0.2, fr, -0.118, low); a.position.z = s * (oy - 0.045); const b = slab(fr, 0.2, 2 * oy - 0.1, -0.118, low); b.position.x = s * (ox - 0.045); }
  for (const s of [-1, 1]) { const a = slab(2 * ox - 0.03, 0.012, 0.012, -0.012, trim); a.position.z = s * (oy - 0.02); const b = slab(0.012, 0.012, 2 * oy - 0.03, -0.012, trim); b.position.x = s * (ox - 0.02); }
  slab(2 * ox - 0.1, 0.02, 2 * oy - 0.1, -0.22, black);
  const legP = [[0.085, 0], [0.085, 0.05], [0.05, 0.08], [0.062, 0.24], [0.085, 0.38], [0.07, 0.44], [0.09, 0.47], [0.09, 0.56]].map(([r, y]) => new THREE.Vector2(r, y + FLOOR)), lg = keep(new THREE.LatheGeometry(legP, 28)); for (const sx of tb.id === 'snooker' ? [-1, 0, 1] : [-1, 1]) for (const sy of [-1, 1]) { const l = new THREE.Mesh(lg, low); l.position.set(sx * (hx - 0.18), 0, sy * (hy - 0.14)); l.castShadow = true; g.add(l); }

  // Pocket liners and leather
  const liners: THREE.Mesh[] = []; for (const p of tb.pockets) {
    const r = p.r + 0.006, a0 = Math.atan2(p.dirY, p.dirX), sweep = p.corner ? 2.25 : 1.5, tube = new THREE.CylinderGeometry(r, r * 0.86, 0.13, 40, 1, true, 0, Math.PI * 2); tube.translate(p.x, -0.0665, -p.y); liners.push(add(tube, black)); const bot = new THREE.CircleGeometry(r * 0.86, 28); bot.rotateX(-Math.PI / 2); bot.translate(p.x, -0.13, -p.y); add(bot, black);
    const wall = new THREE.CylinderGeometry(r, r, railTop + 0.004, 30, 1, true, Math.PI / 2 + a0 - sweep, sweep * 2); wall.translate(p.x, (railTop + 0.004) / 2 - 0.001, -p.y); add(wall, black);
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 24; i++) { const a = a0 - sweep + (sweep * 2 * i) / 24; pts.push(P(p.x + Math.cos(a) * (r + 0.004), p.y + Math.sin(a) * (r + 0.004), railTop + 0.001)); } add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.0085, 8), look.trim === 0xc9784a || look.trim === 0xc79a4b ? trim : leather, true);
  }
  // Sights
  const pearl = keep(new THREE.MeshStandardMaterial({ color: 0xf0eadc, roughness: 0.25, envMapIntensity: 1.2 })), dia = keep(new THREE.CircleGeometry(0.0085, 4)); dia.rotateX(-Math.PI / 2); const at: [number, number][] = []; for (const s of [-1, 1]) { for (const i of [-3, -2, -1, 1, 2, 3]) at.push([(i * hx) / 4, s * (iy + 0.055)]); for (const i of [-1, 0, 1]) at.push([s * (ix + 0.055), (i * hy) / 2]); } if (tb.id !== 'snooker') { const im = new THREE.InstancedMesh(dia, pearl, at.length), m4 = new THREE.Matrix4(); at.forEach(([x, y], i) => im.setMatrixAt(i, m4.makeTranslation(x, railTop + 0.0006, -y))); g.add(im); }

  // Lamps
  const lamps = new THREE.Group(), n = tb.id === 'snooker' ? 4 : 3, gap = tb.id === 'snooker' ? 0.86 : 0.8 * (tb.length / 2.54);
  if (look.lamp !== 'none') {
    const bulb = keep(new THREE.MeshBasicMaterial({ color: 0xfff0d2, toneMapped: false })), inside = keep(new THREE.MeshBasicMaterial({ color: 0xffe2b4, side: THREE.BackSide, toneMapped: false })), shell = keep(look.lamp === 'copper' ? new THREE.MeshStandardMaterial({ color: 0xc9784a, metalness: 1, roughness: 0.3 }) : new THREE.MeshPhysicalMaterial({ color: look.lamp === 'green' ? 0x0c4a2e : 0xe8e2d6, roughness: 0.2, clearcoat: high ? 1 : 0 })), prof = [[0.03, 0.2], [0.035, 0.17], [0.06, 0.15], [0.12, 0.09], [0.185, 0]].map(([r, y]) => new THREE.Vector2(r, y));
    const shade = keep(new THREE.LatheGeometry(prof, 40)), shadeIn = keep(new THREE.LatheGeometry(prof.map((v) => new THREE.Vector2(v.x - 0.003, v.y - 0.002)), 40)), ball = keep(new THREE.SphereGeometry(look.lamp === 'globe' ? 0.12 : 0.04, 20, 14)), rod = keep(new THREE.CylinderGeometry(0.004, 0.004, 1.3, 6));
    for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap, l = new THREE.Group(); l.position.set(x, look.lampY, 0); if (look.lamp === 'globe') l.add(new THREE.Mesh(ball, bulb)); else { l.add(new THREE.Mesh(shade, shell), new THREE.Mesh(shadeIn, inside)); const b = new THREE.Mesh(ball, bulb); b.position.y = 0.06; l.add(b); } const r = new THREE.Mesh(rod, trim); r.position.y = 0.85; l.add(r); lamps.add(l); }
    const bar = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.014, 0.014, gap * (n - 1) + 0.6, 12)), trim); bar.rotation.z = Math.PI / 2; bar.position.y = look.lampY + 0.3; lamps.add(bar); g.add(lamps);
  }
  const hl = keep(new THREE.PlaneGeometry(0.004, tb.width)); hl.rotateX(-Math.PI / 2); const headLine = new THREE.Mesh(hl, keep(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }))); headLine.userData.keep = true; headLine.position.set(tb.headString, 0.0012, 0); headLine.visible = false; g.add(headLine);
  joinUp(g, bin);
  return { group: g, cloth, marks, lamps, railTop, liners, headLine, dispose: () => bin.forEach((b) => b.dispose()) };
}

/** Pieces that never move and share a material become one, which saves the graphics chip most of its work. */
function joinUp(g: THREE.Group, bin: { dispose(): void }[]) {
  const sets = new Map<string, THREE.Mesh[]>(); for (const o of [...g.children]) { const m = o as THREE.Mesh; if (!m.isMesh || m.name || Array.isArray(m.material) || m.children.length || (m as THREE.InstancedMesh).isInstancedMesh || m.userData.keep || m.renderOrder || !m.visible) continue; const k = [(m.material as THREE.Material).uuid, m.castShadow, m.receiveShadow].join(); sets.set(k, [...(sets.get(k) ?? []), m]); }
  for (const l of sets.values()) { if (l.length < 2) continue; const geos = l.map((m) => { m.updateMatrix(); const q = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); for (const a of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(a)) q.deleteAttribute(a); if (!q.attributes.uv) q.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(q.attributes.position.count * 2), 2)); if (!q.attributes.normal) q.computeVertexNormals(); q.applyMatrix4(m.matrix); return q; }), all = mergeGeometries(geos); geos.forEach((q) => q.dispose()); if (!all) continue; bin.push(all); const o = new THREE.Mesh(all, l[0].material); o.castShadow = l[0].castShadow; o.receiveShadow = l[0].receiveShadow; l.forEach((m) => g.remove(m)); g.add(o); }
}
