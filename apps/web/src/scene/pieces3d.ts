import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { buildPiece, jointAngle, type Block, type Built, type Look, type Piece } from '@rackhouse/physics';
import { tex } from './table3d.ts';

const at = (v: readonly number[]) => new THREE.Vector3(v[0], v[2], -v[1]);
/** Fun Table pieces, drawn from the very blocks the balls bounce off. */
export class Pieces3D {
  readonly group = new THREE.Group(); built: Built[] = []; private pieces: Piece[] = []; private mats: Record<Look, THREE.MeshStandardMaterial>; private made: { g: THREE.Group; joints: THREE.Group[]; geos: THREE.BufferGeometry[]; key: string }[] = []; private plain: boolean; private pick = new THREE.Group(); private bin: { dispose(): void }[] = []; private glow: THREE.MeshBasicMaterial; private ring?: THREE.Mesh;
  constructor(low: boolean) {
    this.plain = low; const m = (o: THREE.MeshStandardMaterialParameters) => { const x = new THREE.MeshStandardMaterial({ envMapIntensity: 0.6, ...o }); this.bin.push(x); return x; };
    this.mats = { wood: m({ map: tex('/tex/oak.webp', true, 3), color: 0xf0dcc0, roughness: 0.5 }), dark: m({ map: tex('/tex/dark.webp', true, 3), color: 0xd8c8b8, roughness: 0.5 }), brass: m({ color: 0xd9b36a, metalness: 1, roughness: 0.24, envMapIntensity: 1.3 }), rubber: m({ color: 0x1f2c34, roughness: 0.75 }), blue: m({ color: 0x2f86bd, roughness: 0.32 }), red: m({ color: 0xc03a28, roughness: 0.3 }), cream: m({ color: 0xeee2cc, roughness: 0.45 }) };
    this.glow = new THREE.MeshBasicMaterial({ color: 0x7cc0e8, transparent: true, opacity: 0.9, depthTest: false, toneMapped: false }); this.bin.push(this.glow); this.group.add(this.pick);
  }
  private box(b: Block): THREE.BufferGeometry { const big = !this.plain && Math.min(...b.h) > 0.004 && b.h[0] > 0.02, r = Math.min(0.004, Math.min(...b.h) * 0.6), g: THREE.BufferGeometry = big ? new RoundedBoxGeometry(b.h[0] * 2, b.h[2] * 2, b.h[1] * 2, 2, r) : new THREE.BoxGeometry(b.h[0] * 2, b.h[2] * 2, b.h[1] * 2); const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose(); n.applyMatrix4(new THREE.Matrix4().makeBasis(at(b.m[0]), at(b.m[2]), at(b.m[1]).negate()).setPosition(at(b.c))); return n; }
  /** Show these pieces. Only what changed is rebuilt. */
  set(pieces: Piece[]) {
    pieces.forEach((p, i) => { const key = JSON.stringify(p); if (this.made[i]?.key === key) return; this.drop(i); this.made[i] = this.make(p, (this.built[i] = buildPiece(p)), key); this.group.add(this.made[i].g); }); while (this.made.length > pieces.length) { this.drop(this.made.length - 1); this.made.pop(); this.built.pop(); } this.pieces = pieces;
  }
  private drop(i: number) { const m = this.made[i]; if (!m) return; this.group.remove(m.g); m.geos.forEach((g) => g.dispose()); }
  private make(p: Piece, b: Built, key: string) {
    const g = new THREE.Group(), geos: THREE.BufferGeometry[] = [], joints = b.joints.map((j) => { const q = new THREE.Group(); q.position.copy(at(j.at)); g.add(q); return q; }), put = (list: Block[], to: THREE.Object3D, off: THREE.Vector3) => { const by = new Map<Look, THREE.BufferGeometry[]>(); for (const x of list) { const q = this.box(x); q.translate(-off.x, -off.y, -off.z); by.set(x.look, [...(by.get(x.look) ?? []), q]); } for (const [look, l] of by) { const m = mergeGeometries(l)!; l.forEach((q) => q.dispose()); geos.push(m); const o = new THREE.Mesh(m, this.mats[look]); o.castShadow = o.receiveShadow = !this.plain; to.add(o); } };
    const round = p.k === 'bumper' || p.k === 'bell'; put(b.blocks.filter((x) => x.joint === undefined && !(round && (x.look === 'red' || (p.k === 'bell' && x.look === 'brass')))), g, new THREE.Vector3()); b.joints.forEach((j, i) => put(b.blocks.filter((x) => x.joint === i), joints[i], at(j.at)));
    const add = (q: THREE.BufferGeometry, m: THREE.Material, y: number, h = p.h ?? 0) => { geos.push(q); const o = new THREE.Mesh(q, m); o.position.set(p.x, y + h, -p.y); o.castShadow = !this.plain; g.add(o); return o; }, s = p.s ?? 1;
    if (p.k === 'bumper') { add(new THREE.CylinderGeometry(0.0425 * s, 0.0425 * s, 0.052, 40), this.mats.red, 0.026); add(new THREE.TorusGeometry(0.0425 * s, 0.005, 10, 40).rotateX(Math.PI / 2), this.mats.cream, 0.028); }
    if (p.k === 'bell') { const c = b.bell!.c[2]; add(new THREE.LatheGeometry([[0.001, 0.02], [0.012, 0.018], [0.018, 0.004], [0.024, -0.014], [0.03, -0.02], [0.028, -0.02], [0.001, -0.012]].map(([x, y]) => new THREE.Vector2(x, y)), 32), this.mats.brass, c, 0); }
    if (p.k === 'pocket') { const r = b.hole!.r, d = new THREE.MeshBasicMaterial({ color: 0x020202 }); this.bin.push(d); add(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), d, 0.0014, 0).castShadow = false; add(new THREE.TorusGeometry(r + 0.003, 0.005, 10, 48).rotateX(Math.PI / 2), this.mats.brass, 0.002, 0); }
    return { g, joints, geos, key };
  }
  private axis = new THREE.Vector3();
  /** Turn the moving parts, from a shot being played or from the clock. */
  move(angles: Float32Array | null, clock: number) { let n = 0; this.built.forEach((b, i) => b.joints.forEach((j, k) => { const a = angles ? angles[n] : jointAngle(j, clock); n++; this.axis.copy(at(j.axis)); this.made[i].joints[k].quaternion.setFromAxisAngle(this.axis, a); })); }
  /** Ring round the chosen piece: blue when it can stand there, red when it cannot. */
  choose(i: number | null, ok = true) { if (this.ring) { this.pick.remove(this.ring); this.ring.geometry.dispose(); this.ring = undefined; } if (i === null || !this.pieces[i]) return; const p = this.pieces[i], r = Math.max(0.07, Math.min(0.5, this.built[i].reach * 0.82)); this.glow.color.set(ok ? 0x7cc0e8 : 0xff5a3c); this.ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.007, 72).rotateX(-Math.PI / 2), this.glow); this.ring.position.set(p.x, 0.003, -p.y); this.ring.renderOrder = 6; this.pick.add(this.ring); }
  dispose() { this.made.forEach((_, i) => this.drop(i)); this.ring?.geometry.dispose(); this.bin.forEach((b) => b.dispose()); }
}
