import * as THREE from 'three';
import type { Table } from '@rackhouse/physics';
export type ViewId = 'eye' | 'standing' | 'top' | 'side' | 'corner' | 'free' | 'follow' | 'pocket' | 'watch';
export const VIEWS: { id: ViewId; name: string }[] = [{ id: 'eye', name: 'Eye' }, { id: 'standing', name: 'Standing' }, { id: 'top', name: 'Top' }, { id: 'side', name: 'Side' }, { id: 'corner', name: 'Corner' }, { id: 'free', name: 'Free' }];
export interface ViewInput { view: ViewId; aim: { x: number; y: number }; cue: THREE.Vector3; aspect: number; look?: THREE.Vector3; pocket?: number; /** Where to watch someone else's turn from. */ seat?: THREE.Vector3; elev: number }
/** Where the camera wants to be, and the easing that gets it there. */
export class Views {
  readonly pos = new THREE.Vector3(0, 1.3, 2.4); readonly target = new THREE.Vector3(); readonly up = new THREE.Vector3(0, 1, 0); fov = 45; orbit = { yaw: 0.6, pitch: 0.55, dist: 2.7 }; zoom = 1; pitch = 0; cut = true; private tb: Table;
  /** The size of the picture, and how much of each edge the controls take up, in pixels. */
  pad = { l: 0, r: 0, t: 0, b: 0, w: 1600, h: 900 };
  /** Standing up to chalk: where the player's eyes are, and the tip they are looking at. */
  rise: { k: number; eyes: THREE.Vector3; tip: THREE.Vector3; flat: THREE.Vector3 } | null = null;
  constructor(tb: Table) { this.tb = tb; }
  setTable(tb: Table) { this.tb = tb; this.cut = true; }
  want(i: ViewInput) {
    const { tb } = this, f = new THREE.Vector3(i.aim.x, 0, -i.aim.y), r = new THREE.Vector3(i.aim.y, 0, i.aim.x), c = i.cue, p = new THREE.Vector3(), t = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), wide = Math.max(0.75, Math.min(1.35, 1.75 / i.aspect)); let fov = 44;
    switch (i.view) {
      case 'eye': p.copy(c).addScaledVector(f, -0.66 * this.zoom).add(new THREE.Vector3(0, 0.225 + this.pitch * 0.5 + i.elev * 0.22, 0)); t.copy(c).addScaledVector(f, 0.6).setY(-0.055 - this.pitch * 0.1); fov = 46; break;
      case 'standing': p.copy(c).addScaledVector(f, -1.18 * this.zoom).add(new THREE.Vector3(0, 0.86 + this.pitch * 0.5, 0)); t.copy(c).addScaledVector(f, 0.62).setY(0); fov = 48; break;
      case 'side': p.copy(c).addScaledVector(r, 0.92 * this.zoom).addScaledVector(f, -0.06).add(new THREE.Vector3(0, 0.2 + this.pitch * 0.5, 0)); t.copy(c).addScaledVector(f, 0.16).setY(0.02); fov = 46; break;
      case 'top': {
        // The table fills the space the controls leave free, so that none of them covers a pocket
        fov = 30; const { l, r: rt, t: tp, b: bt, w, h } = this.pad, half = Math.tan((fov * Math.PI) / 360), px = Math.min((w - l - rt) / (tb.length + 0.38), (h - tp - bt) / (tb.width + 0.38)), high = h / (2 * half * px), near = Math.max(0, Math.min(1, (1 - this.zoom) / 0.4)); /* closer in, it moves over to the cue ball */
        t.set(c.x * near - ((l - rt) / 2 / px) * this.zoom, 0, c.z * near - ((tp - bt) / 2 / px) * this.zoom); p.set(t.x, high * this.zoom, t.z + 0.0001); up.set(0, 0, -1); break;
      }
      case 'corner': p.set(-tb.length / 2 - 0.72, 1.12, tb.width / 2 + 0.72).multiplyScalar(this.zoom * wide); t.set(0.12, -0.05, 0); fov = 46; break;
      case 'free': { const o = this.orbit, d = o.dist * this.zoom; p.set(Math.cos(o.yaw) * Math.cos(o.pitch) * d, Math.sin(o.pitch) * d, Math.sin(o.yaw) * Math.cos(o.pitch) * d); t.set(0, 0.02, 0); fov = 46; break; }
      case 'follow': { const l = i.look ?? c; t.copy(l); p.copy(l).add(new THREE.Vector3(-0.55 * f.x, 0.42, -0.55 * f.z)); fov = 48; break; }
      case 'watch': { p.copy(i.seat ?? new THREE.Vector3(2.3, 1.38, 1.9)); t.copy(i.look ?? c).multiplyScalar(i.look ? 0.6 : 1).addScaledVector(f, i.look ? 0 : -0.3).setY(i.look ? 0 : 0.12); fov = 42; break; }
      case 'pocket': { const k = tb.pockets[i.pocket ?? 0]; p.set(k.x + k.dirX * 0.32, 0.3, -(k.y + k.dirY * 0.32)); t.copy(i.look ?? c).lerp(new THREE.Vector3(k.x, 0, -k.y), 0.35); fov = 50; break; }
    }
    // The close views get up with the player. From the others you can see them do it.
    if (this.rise && ['eye', 'standing', 'side', 'follow'].includes(i.view)) { const { k, eyes, tip, flat } = this.rise, to = eyes.clone(), see = tip.clone(); if (i.view === 'eye' || i.view === 'standing') { to.addScaledVector(flat, -0.14).add(new THREE.Vector3(0, 0.06, 0)); see.addScaledVector(flat, 0.1).add(new THREE.Vector3(0, -0.08, 0)); fov += (52 - fov) * k; } else { to.copy(tip).addScaledVector(new THREE.Vector3(-flat.z, 0, flat.x), 1.25).addScaledVector(flat, 0.55).add(new THREE.Vector3(0, 0.12, 0)); see.addScaledVector(flat, -0.16).add(new THREE.Vector3(0, -0.14, 0)); } p.lerp(to, k); t.lerp(see, k); }
    // The far views turn towards whoever has stood up, enough to keep them in the picture
    else if (this.rise && i.view === 'top') { const { k, eyes } = this.rise; const sx = eyes.x * 0.62 * k, sz = eyes.z * 0.62 * k; p.x += sx; t.x += sx; p.z += sz; t.z += sz; p.y *= 1 + 0.12 * k; }
    else if (this.rise && (i.view === 'corner' || i.view === 'free')) { const { k, eyes } = this.rise, d = p.clone().sub(eyes).setY(0), near = d.length(); t.lerp(eyes.clone().setY(0.25), 0.72 * k); if (near < 2.2) p.addScaledVector(near > 0.05 ? d.normalize() : d.set(1, 0, 0), (2.2 - near) * k); }
    if (p.y < 0.12) p.y = 0.12; const lim = 4.2; p.x = Math.max(-lim, Math.min(lim, p.x)); p.z = Math.max(-3.4, Math.min(3.4, p.z)); return { p, t, up, fov };
  }
  tick(cam: THREE.PerspectiveCamera, i: ViewInput, dt: number, calm: boolean) {
    const w = this.want(i), k = this.cut || calm ? 1 : 1 - Math.exp(-dt * (i.view === 'eye' || i.view === 'side' || i.view === 'standing' ? 9 : 5)); this.cut = false; this.pos.lerp(w.p, k); this.target.lerp(w.t, k); this.up.lerp(w.up, k); if (this.up.lengthSq() < 0.01) this.up.set(0, 0.3, -0.9); this.fov += (w.fov - this.fov) * k; cam.position.copy(this.pos); cam.up.copy(this.up).normalize(); cam.lookAt(this.target); const near = this.pos.y > 1.7 ? this.pos.y - 1.55 : 0.03; /* from above, look straight through the ceiling */ if (Math.abs(cam.fov - this.fov) > 0.01 || cam.aspect !== i.aspect || Math.abs(cam.near - near) > 0.001) { cam.near = near; cam.fov = this.fov; cam.aspect = i.aspect; cam.updateProjectionMatrix(); }
  }
}
