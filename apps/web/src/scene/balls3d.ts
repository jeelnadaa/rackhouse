import * as THREE from 'three';
import type { Quality } from './looks.ts';

const POOL: Record<number, string> = { 1: '#f2b90f', 2: '#153f9e', 3: '#c81f1a', 4: '#4b2280', 5: '#ea6212', 6: '#0c6a3c', 7: '#7a1620', 8: '#0d0d0f' };
// Chosen to stay apart for the common kinds of colour blindness, with a mark for each as well
const CLEAR: Record<number, string> = { 1: '#f0e442', 2: '#0072b2', 3: '#d55e00', 4: '#5b2a86', 5: '#e69f00', 6: '#009e73', 7: '#8a3b52', 8: '#0d0d0f' };
const SNOOKER: Record<number, string> = { 16: '#f5c518', 17: '#0a6b3d', 18: '#6b3a1c', 19: '#154fb0', 20: '#ee7fa0', 21: '#0c0c0e' };
const IVORY = '#f9f6ee';
export const ballColour = (id: number, snooker = false, clear = false) => (id === 0 ? IVORY : snooker ? (id <= 15 ? '#b5161c' : SNOOKER[id]) : (clear ? CLEAR : POOL)[id > 8 ? id - 8 : id]);
export const isStriped = (id: number) => id > 8;

export function ballCanvas(id: number, snooker: boolean, clear: boolean, w = 1024): HTMLCanvasElement {
  const k = document.createElement('canvas'), h = w / 2, c = k.getContext('2d')!; k.width = w; k.height = h; const col = ballColour(id, snooker, clear), striped = !snooker && isStriped(id);
  c.fillStyle = striped || id === 0 ? IVORY : col; c.fillRect(0, 0, w, h);
  if (id === 0) { c.fillStyle = '#b3261e'; const dot = (u: number, v: number, sx = 1) => { c.beginPath(); c.ellipse(u * w, v * h, 0.012 * w * sx, 0.012 * w, 0, 0, 7); c.fill(); }; for (const u of [0.125, 0.375, 0.625, 0.875]) dot(u, 0.5); c.fillRect(0, 0, w, h * 0.028); c.fillRect(0, h * 0.972, w, h * 0.028); return k; }
  if (striped) { c.fillStyle = col; c.fillRect(0, h * 0.29, w, h * 0.42); }
  if (snooker) return k;
  for (const u of [0.25, 0.75]) {
    c.beginPath(); c.arc(u * w, h / 2, h * 0.118, 0, 7); c.fillStyle = IVORY; c.fill(); c.fillStyle = '#121214'; c.font = `700 ${h * 0.145}px "Instrument Sans", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(`${id}`, u * w, h * 0.506); if (id === 6 || id === 9) c.fillRect(u * w - h * 0.042, h * 0.567, h * 0.084, h * 0.01);
    if (clear) { c.fillStyle = striped ? col : IVORY; c.strokeStyle = IVORY; for (const du of [-0.11, 0.11]) { const x = (u + du) * w, y = h / 2, s = h * 0.05, m = (id > 8 ? id - 8 : id) % 4; c.fillStyle = IVORY; c.beginPath(); if (m === 0) c.arc(x, y, s, 0, 7); else if (m === 1) c.rect(x - s, y - s, 2 * s, 2 * s); else if (m === 2) { c.moveTo(x, y - s * 1.2); c.lineTo(x + s * 1.2, y + s); c.lineTo(x - s * 1.2, y + s); } else { c.rect(x - s * 1.3, y - s * 0.35, s * 2.6, s * 0.7); c.rect(x - s * 0.35, y - s * 1.3, s * 0.7, s * 2.6); } c.fill(); } }
  }
  return k;
}
export interface Ball3D { mesh: THREE.Mesh; id: number; canvas: HTMLCanvasElement; texture: THREE.CanvasTexture; drop: number }
const q0 = new THREE.Quaternion(), ax = new THREE.Vector3();
/** Roll the picture on the ball by its real spin. */
export function spinBall(o: THREE.Object3D, wx: number, wy: number, wz: number, dt: number) { const a = Math.hypot(wx, wy, wz); if (a < 1e-4) return; ax.set(wx / a, wz / a, -wy / a); q0.setFromAxisAngle(ax, a * dt); o.quaternion.premultiply(q0).normalize(); }

export class Balls3D {
  readonly group = new THREE.Group(); readonly list = new Map<number, Ball3D>(); private shadows: THREE.InstancedMesh; private m = new THREE.Matrix4(); private bin: { dispose(): void }[] = []; private R: number; private lampX: number[]; private lampY: number;
  constructor(ids: number[], R: number, snooker: boolean, clear: boolean, q: Quality, lamps: { x: number[]; y: number }) {
    this.R = R; this.lampX = lamps.x; this.lampY = lamps.y; const seg = q === 'high' ? [56, 36] : q === 'medium' ? [40, 26] : [28, 18], geo = new THREE.SphereGeometry(R, seg[0], seg[1]); this.bin.push(geo);
    for (const id of ids) {
      const canvas = ballCanvas(id, snooker, clear, q === 'low' ? 512 : 1024), texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = q === 'low' ? 2 : 8;
      const mat = q === 'high' ? new THREE.MeshPhysicalMaterial({ map: texture, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1, ior: 1.6 }) : new THREE.MeshStandardMaterial({ map: texture, roughness: 0.09, envMapIntensity: 1.05 });
      const mesh = new THREE.Mesh(geo, mat); mesh.quaternion.random(); this.bin.push(texture, mat); this.group.add(mesh); this.list.set(id, { mesh, id, canvas, texture, drop: 0 });
    }
    const k = document.createElement('canvas'); k.width = k.height = 128; const c = k.getContext('2d')!, g = c.createRadialGradient(64, 64, 4, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.42, 'rgba(0,0,0,.72)'); g.addColorStop(0.72, 'rgba(0,0,0,.2)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(k), pg = new THREE.PlaneGeometry(1, 1), pm = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, opacity: 0.34, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); pg.rotateX(-Math.PI / 2); this.bin.push(t, pg, pm);
    this.shadows = new THREE.InstancedMesh(pg, pm, ids.length * (this.lampX.length + 2)); this.shadows.frustumCulled = false; this.shadows.renderOrder = 1; this.group.add(this.shadows);
  }
  /** Soft shadows thrown by each lamp, plus the dark spot where the ball touches the cloth. */
  shade() {
    let i = 0; const R = this.R, hide = this.m.makeScale(0, 0, 0).clone();
    for (const b of this.list.values()) {
      const p = b.mesh.position, up = p.y - R, on = b.mesh.visible && up > -0.004; const put = (x: number, z: number, s: number, sx = 1) => { this.m.makeScale(s * sx, 1, s); this.m.setPosition(x, 0.0009 + i * 1e-6, z); this.shadows.setMatrixAt(i++, this.m); };
      if (!on) { for (let k = 0; k < this.lampX.length + 2; k++) this.shadows.setMatrixAt(i++, hide); continue; }
      const f = R * 3.1 * (1 + up * 3); for (const lx of this.lampX) { const k = (p.y + R * 0.2) / (this.lampY - p.y); put(p.x + (p.x - lx) * k, p.z + p.z * k, f, 1); } const s = Math.max(0, 1 - up * 14); put(p.x, p.z, R * 1.75 * s); put(p.x, p.z, R * 1.2 * s);
    }
    this.shadows.instanceMatrix.needsUpdate = true;
  }
  smudge(dir: THREE.Vector3) { // chalk where the tip hit the cue ball
    const b = this.list.get(0); if (!b) return; const v = dir.clone().applyQuaternion(b.mesh.quaternion.clone().invert()).normalize(), u = (Math.atan2(v.z, -v.x) / (2 * Math.PI) + 1) % 1, w = 0.5 - Math.asin(v.y) / Math.PI, c = b.canvas.getContext('2d')!, x = u * b.canvas.width, y = w * b.canvas.height, r = b.canvas.width * 0.022;
    c.fillStyle = 'rgba(243,236,220,.18)'; c.globalCompositeOperation = 'source-atop'; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(70,150,205,.85)'); g.addColorStop(0.6, 'rgba(90,165,215,.45)'); g.addColorStop(1, 'rgba(110,180,225,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r); c.globalCompositeOperation = 'source-over'; b.texture.needsUpdate = true;
  }
  clean() { const b = this.list.get(0); if (!b) return; b.canvas.getContext('2d')!.drawImage(ballCanvas(0, false, false, b.canvas.width), 0, 0); b.texture.needsUpdate = true; }
  dispose() { this.bin.forEach((b) => b.dispose()); this.shadows.dispose(); }
}
