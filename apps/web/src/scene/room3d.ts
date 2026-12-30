import * as THREE from 'three';
import type { Quality, RoomId } from './looks.ts';

/** A room is a rendered 360° picture wrapped onto its own depth, so it has real parallax for the price of one texture. */
export class Room3D {
  readonly mesh: THREE.Mesh; private mat: THREE.MeshBasicMaterial; private geo: THREE.BufferGeometry; private tex?: THREE.Texture; id: RoomId;
  constructor(id: RoomId) { this.id = id; this.mat = new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.FrontSide }); this.geo = new THREE.BufferGeometry(); this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.renderOrder = -10; this.mesh.frustumCulled = false; this.mesh.visible = false; }
  async load(q: Quality, base = ''): Promise<void> {
    const img = (u: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load ' + u)); i.src = base + u; });
    const [colour, depth] = await Promise.all([img(`/rooms/${this.id}${q === 'low' ? '_s' : ''}.webp`), img(`/rooms/${this.id}_d.png`)]);
    const k = document.createElement('canvas'), w = 1024, h = 512; k.width = w; k.height = h; const c = k.getContext('2d', { willReadFrequently: true })!; c.drawImage(depth, 0, 0, w, h); const d = c.getImageData(0, 0, w, h).data;
    const nx = q === 'high' ? 720 : q === 'medium' ? 256 : 128, ny = nx / 2, pos = new Float32Array((nx + 1) * (ny + 1) * 3), uv = new Float32Array((nx + 1) * (ny + 1) * 2), idx = new Uint32Array(nx * ny * 6); let p = 0, n = 0;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const u = i / nx, v = j / ny, sx = Math.min(w - 1, Math.floor((u % 1) * w)), sy = Math.min(h - 1, Math.floor(v * h)), o = (sy * w + sx) * 4, g = Math.max(0.09, (d[o] * 256 + d[o + 1]) / 65535), r = Math.min(60, 0.6 / (g * g)), a = (u - 0.5) * 2 * Math.PI, b = (0.5 - v) * Math.PI;
      pos[p * 3] = Math.sin(a) * Math.cos(b) * r; pos[p * 3 + 1] = Math.sin(b) * r + 0.59; pos[p * 3 + 2] = -Math.cos(a) * Math.cos(b) * r; uv[p * 2] = u; uv[p * 2 + 1] = 1 - v; p++;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + nx + 1; idx[n++] = a; idx[n++] = b; idx[n++] = a + 1; idx[n++] = b; idx[n++] = b + 1; idx[n++] = a + 1; }
    this.geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); this.geo.setIndex(new THREE.BufferAttribute(idx, 1));
    this.tex = new THREE.Texture(colour); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.tex.needsUpdate = true; this.mat.map = this.tex; this.mat.needsUpdate = true; this.mesh.visible = true;
  }
  dispose() { this.geo.dispose(); this.mat.dispose(); this.tex?.dispose(); }
}
