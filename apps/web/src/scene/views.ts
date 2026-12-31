import * as THREE from 'three';
import type { Table } from '@rackhouse/physics';
export type ViewId = 'eye' | 'standing' | 'top' | 'side' | 'corner' | 'free' | 'follow' | 'pocket';
export const VIEWS: { id: ViewId; name: string }[] = [{ id: 'eye', name: 'Eye' }, { id: 'standing', name: 'Standing' }, { id: 'top', name: 'Top' }, { id: 'side', name: 'Side' }, { id: 'corner', name: 'Corner' }, { id: 'free', name: 'Free' }];
export interface ViewInput { view: ViewId; aim: { x: number; y: number }; cue: THREE.Vector3; aspect: number; look?: THREE.Vector3; pocket?: number; elev: number }
/** Where the camera wants to be, and the easing that gets it there. */
export class Views {
  readonly pos = new THREE.Vector3(0, 1.3, 2.4); readonly target = new THREE.Vector3(); readonly up = new THREE.Vector3(0, 1, 0); fov = 45; orbit = { yaw: 0.6, pitch: 0.55, dist: 2.7 }; zoom = 1; pitch = 0; cut = true; private tb: Table;
  constructor(tb: Table) { this.tb = tb; }
  setTable(tb: Table) { this.tb = tb; this.cut = true; }
  want(i: ViewInput) {
    const { tb } = this, f = new THREE.Vector3(i.aim.x, 0, -i.aim.y), r = new THREE.Vector3(i.aim.y, 0, i.aim.x), c = i.cue, p = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), wide = Math.max(0.75, Math.min(1.35, 1.75 / i.aspect)); let fov = 44;
    switch (i.view) {
      case 'eye': p.copy(c).addScaledVector(f, -0.66 * this.zoom).add(new THREE.Vector3(0, 0.225 + this.pitch * 0.5 + i.elev * 0.22, 0)); t.copy(c).addScaledVector(f, 0.6).setY(-0.055 - this.pitch * 0.1); fov = 46; break;
      case 'standing': p.copy(c).addScaledVector(f, -1.18 * this.zoom).add(new THREE.Vector3(0, 0.86 + this.pitch * 0.5, 0)); t.copy(c).addScaledVector(f, 0.62).setY(0); fov = 48; break;
      case 'side': p.copy(c).addScaledVector(r, 0.92 * this.zoom).addScaledVector(f, -0.06).add(new THREE.Vector3(0, 0.2 + this.pitch * 0.5, 0)); t.copy(c).addScaledVector(f, 0.16).setY(0.02); fov = 46; break;
      case 'top': { fov = 30; const half = Math.tan((fov * Math.PI) / 360), need = Math.max((tb.width / 2 + 0.24) / half, (tb.length / 2 + 0.26) / half / i.aspect); p.set(0, need * this.zoom, 0.0001); t.set(0, 0, 0); up.set(0, 0, -1); break; }
      case 'corner': p.set(-tb.length / 2 - 0.72, 1.12, tb.width / 2 + 0.72).multiplyScalar(this.zoom * wide); t.set(0.12, -0.05, 0); fov = 46; break;
      case 'free': { const o = this.orbit, d = o.dist * this.zoom; p.set(Math.cos(o.yaw) * Math.cos(o.pitch) * d, Math.sin(o.pitch) * d, Math.sin(o.yaw) * Math.cos(o.pitch) * d); t.set(0, 0.02, 0); fov = 46; break; }
      case 'follow': { const l = i.look ?? c; t.copy(l); p.copy(l).add(new THREE.Vector3(-0.55 * f.x, 0.42, -0.55 * f.z)); fov = 48; break; }
      case 'pocket': { const k = tb.pockets[i.pocket ?? 0]; p.set(k.x + k.dirX * 0.32, 0.3, -(k.y + k.dirY * 0.32)); t.copy(i.look ?? c).lerp(new THREE.Vector3(k.x, 0, -k.y), 0.35); fov = 50; break; }
    }
    if (p.y < 0.12) p.y = 0.12; const lim = 4.2; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-3.4, Math.min(3.4, p.z)); return { p, t, up, fov };
  }
  tick(cam: THREE.PerspectiveCamera, i: ViewInput, dt: number, calm: boolean) {
    const w = this.want(i), k = this.cut || calm ? 1 : 1 - Math.exp(-dt * (i.view === 'eye' || i.view === 'side' || i.view === 'standing' ? 9 : 5)); this.cut = false; this.pos.lerp(w.p, k); this.target.lerp(w.t, k); this.up.lerp(w.up, k); if (this.up.lengthSq() < 0.01) this.up.set(0, 0.3, -0.9); this.fov += (w.fov - this.fov) * k; cam.position.copy(this.pos); cam.up.copy(this.up).normalize(); cam.lookAt(this.target); const near = this.pos.y > 1.7 ? this.pos.y - 1.55 : 0.03; /* from above, look straight through the ceiling */ if (Math.abs(cam.fov - this.fov) > 0.01 || cam.aspect !== i.aspect || Math.abs(cam.near - near) > 0.001) { cam.near = near; cam.fov = this.fov; cam.aspect = i.aspect; cam.updateProjectionMatrix(); }
  }
}
