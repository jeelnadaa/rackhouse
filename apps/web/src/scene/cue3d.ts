import * as THREE from 'three';
import type { CueId } from '@rackhouse/physics';
import { tex } from './table3d.ts';

const LOOKS: Record<CueId, { len: number; tip: number; butt: number; wood: number; wrap: number; ring: number; shaft: number }> = {
  standard: { len: 1.47, tip: 0.0065, butt: 0.0147, wood: 0x5a2f1a, wrap: 0x1c1a18, ring: 0xd9b36a, shaft: 0xe9cf9f },
  lowSquirt: { len: 1.47, tip: 0.0059, butt: 0.0147, wood: 0x15181c, wrap: 0x2a2f36, ring: 0xb9c2ca, shaft: 0x23262a },
  break: { len: 1.47, tip: 0.0067, butt: 0.0152, wood: 0x7a1c16, wrap: 0x141212, ring: 0xc9784a, shaft: 0xdcc090 },
  jump: { len: 1.03, tip: 0.0068, butt: 0.0145, wood: 0x1f4a63, wrap: 0x16181a, ring: 0xd8dcdf, shaft: 0xe9cf9f },
};
/** The cue points along -z, with its tip at the origin. */
export class Cue3D {
  readonly group = new THREE.Group(); private mats: THREE.Material[] = []; private geos: THREE.BufferGeometry[] = []; private tip!: THREE.MeshStandardMaterial; id: CueId = 'standard'; private fadeTo = 1; private fadeNow = 1;
  private built = new Map<CueId, { parts: THREE.Object3D[]; mats: THREE.Material[]; geos: THREE.BufferGeometry[]; tip: THREE.MeshStandardMaterial }>();
  /** all: make every cue now, so that changing cue in play costs nothing. */
  constructor(all = false) { if (all) for (const id of ['lowSquirt', 'break', 'jump'] as const) this.set(id); this.set('standard'); }
  /** Cues are kept once made. Throwing one away makes the graphics chip prepare it again, which can be seen as a hitch. */
  set(id: CueId) {
    this.id = id; let b = this.built.get(id); if (!b) { this.make(id); b = { parts: [...this.group.children].filter((o) => ![...this.built.values()].some((q) => q.parts.includes(o))), mats: this.mats, geos: this.geos, tip: this.tip }; this.built.set(id, b); } for (const [k, q] of this.built) for (const o of q.parts) o.visible = k === id; this.mats = b.mats; this.geos = b.geos; this.tip = b.tip; for (const m of this.mats) m.opacity = this.fadeNow;
  }
  private make(id: CueId) {
    this.mats = []; this.geos = []; const L = LOOKS[id], at = (t: number) => L.tip + (L.butt - L.tip) * t ** 0.85;
    const part = (a: number, b: number, m: THREE.Material, swell = 0) => { const p: THREE.Vector2[] = []; for (let i = 0; i <= 10; i++) { const t = a + ((b - a) * i) / 10; p.push(new THREE.Vector2(at(t) + swell, t * L.len)); } const g = new THREE.LatheGeometry(p, 20); g.rotateX(Math.PI / 2); this.geos.push(g); const o = new THREE.Mesh(g, m); o.castShadow = true; this.group.add(o); };
    const mat = (o: THREE.MeshStandardMaterialParameters) => { const m = new THREE.MeshStandardMaterial({ transparent: true, ...o }); this.mats.push(m); return m; };
    this.tip = mat({ color: 0x4f9fd0, roughness: 1 }); const cap = new THREE.SphereGeometry(L.tip, 16, 8, 0, 7, 0, Math.PI / 2); cap.scale(1, 0.45, 1); cap.rotateX(-Math.PI / 2); cap.translate(0, 0, L.tip * 0.45); this.geos.push(cap); this.group.add(new THREE.Mesh(cap, this.tip));
    part(L.tip * 0.45 / L.len, 0.009, this.tip); part(0.009, 0.026, mat({ color: 0xf4eee0, roughness: 0.3 })); part(0.026, 0.52, mat({ color: L.shaft, roughness: 0.28, map: tex('/tex/oak_n.webp', true, 1), envMapIntensity: 0.9 })); (this.mats[this.mats.length - 1] as THREE.MeshStandardMaterial).map = null;
    const ring = mat({ color: L.ring, metalness: 1, roughness: 0.22 }); part(0.52, 0.528, ring, 0.0003); part(0.528, 0.68, mat({ color: L.wood, roughness: 0.22, map: tex('/tex/dark.webp', true, 2) })); part(0.68, 0.686, ring, 0.0004); part(0.686, 0.88, mat({ color: L.wrap, roughness: 0.9, normalMap: tex('/tex/cloth_n.webp', false, 6) }), 0.0003); part(0.88, 0.886, ring, 0.0004); part(0.886, 0.985, this.mats[4]); part(0.985, 1, mat({ color: 0x0c0b0a, roughness: 0.7 }), 0.0002);
    const end = new THREE.CircleGeometry(L.butt, 18); end.translate(0, 0, L.len); this.geos.push(end); this.group.add(new THREE.Mesh(end, this.mats[this.mats.length - 1]));
  }
  /** Change cue only when it is a different one. */
  set2(id: CueId) { if (id === this.id) return false; this.set(id); return true; }
  get length() { return LOOKS[this.id].len; }
  chalk(v: number) { this.tip.color.setRGB(0.3 - 0.16 * v + (1 - v) * 0.12, 0.33 + 0.2 * v, 0.33 + 0.42 * v); }
  /** aim is a unit vector in table space. back is how far the tip is behind the ball's surface. */
  place(ball: THREE.Vector3, aim: { x: number; y: number }, side: number, vertical: number, elev: number, back: number, R: number) {
    const f = new THREE.Vector3(aim.x * Math.cos(elev), -Math.sin(elev), -aim.y * Math.cos(elev)), s = new THREE.Vector3(aim.y, 0, aim.x), u = new THREE.Vector3().crossVectors(s, f).normalize(), depth = Math.sqrt(Math.max(0, 1 - side * side - vertical * vertical));
    this.group.position.copy(ball).addScaledVector(s, side * R).addScaledVector(u, vertical * R).addScaledVector(f, -(depth * R + back)); this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), f);
  }
  fade(v: number) { this.fadeTo = v; }
  tick(dt: number) { this.fadeNow += (this.fadeTo - this.fadeNow) * Math.min(1, dt * 14); this.group.visible = this.fadeNow > 0.02; for (const m of this.mats) m.opacity = this.fadeNow; }
  dispose() { for (const b of this.built.values()) { b.mats.forEach((m) => m.dispose()); b.geos.forEach((g) => g.dispose()); } this.built.clear(); }
}
/** The cube of chalk on the rail. */
export function chalkCube(): THREE.Group {
  const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(0.023, 0.021, 0.023), new THREE.MeshStandardMaterial({ color: 0x2b5f86, roughness: 0.75 })), t = new THREE.Mesh(new THREE.CylinderGeometry(0.0095, 0.0105, 0.0016, 24), new THREE.MeshStandardMaterial({ color: 0x5aa9d8, roughness: 1 })), top = new THREE.Mesh(new THREE.BoxGeometry(0.0226, 0.001, 0.0226), new THREE.MeshStandardMaterial({ color: 0x4a98c8, roughness: 1 })); b.position.y = 0.0105; top.position.y = 0.0212; t.position.y = 0.0212; b.castShadow = true; g.add(b, top, t); return g;
}
/** Chalk dust: thrown by the tip, lit by the lamp, settling on the cloth. */
export class Dust {
  readonly points: THREE.Points; private n: number; private p: Float32Array; private v: Float32Array; private life: Float32Array; private a: Float32Array; private head = 0; private geo = new THREE.BufferGeometry(); private mat: THREE.ShaderMaterial; private live = 0;
  constructor(n: number) {
    this.n = n; this.p = new Float32Array(n * 3).fill(-9); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); this.a = new Float32Array(n * 2); this.geo.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.geo.setAttribute('a', new THREE.BufferAttribute(this.a, 2));
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { col: { value: new THREE.Color(0x9fd4f2) }, px: { value: 1 } }, vertexShader: 'attribute vec2 a; varying float o; uniform float px; void main(){ o=a.x; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(a.y*px/-m.z,1.,64.); }', fragmentShader: 'varying float o; uniform vec3 col; void main(){ float d=length(gl_PointCoord-.5)*2.; float k=smoothstep(1.,.0,d); gl_FragColor=vec4(col,k*o); }' });
    this.points = new THREE.Points(this.geo, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 5;
  }
  scale(h: number) { this.mat.uniforms.px.value = h; }
  burst(at: THREE.Vector3, dir: THREE.Vector3, count: number, speed: number, spread: number, size = 0.008) {
    for (let k = 0; k < count; k++) { const i = this.head = (this.head + 1) % this.n, r = () => (Math.random() - 0.5) * 2; this.p.set([at.x + r() * 0.004, at.y + r() * 0.004, at.z + r() * 0.004], i * 3); const s = speed * (0.2 + Math.random()); this.v.set([dir.x * s + r() * spread, dir.y * s + Math.abs(r()) * spread * 0.9, dir.z * s + r() * spread], i * 3); this.life[i] = 0.7 + Math.random() * 1.5; this.a[i * 2 + 1] = size * (0.5 + Math.random() * 1.8); } this.live = 2.5;
  }
  tick(dt: number) {
    if (this.live <= 0) return; this.live -= dt; for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) { this.a[i * 2] = 0; continue; } this.life[i] -= dt; const j = i * 3, drag = Math.exp(-dt * 5.5); this.v[j] *= drag; this.v[j + 2] *= drag; this.v[j + 1] = this.v[j + 1] * drag - 0.22 * dt; this.p[j] += this.v[j] * dt; this.p[j + 1] = Math.max(0.001, this.p[j + 1] + this.v[j + 1] * dt); this.p[j + 2] += this.v[j + 2] * dt; this.a[i * 2] = Math.min(0.55, this.life[i] * 0.45); this.a[i * 2 + 1] *= 1 + dt * 0.7; }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.a.needsUpdate = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); }
}
