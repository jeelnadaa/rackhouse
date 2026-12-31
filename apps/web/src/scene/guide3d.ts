import * as THREE from 'three';
export interface GuidePath { pts: { x: number; y: number; z?: number }[]; colour: number; dash?: boolean; width?: number; alpha?: number; fade?: boolean }
export interface GuideData { paths: GuidePath[]; ghost?: { x: number; y: number; bad: boolean } | null; land?: { x: number; y: number } | null }
/** Aiming lines drawn flat on the cloth, so they read from any view. */
export class Guide3D {
  readonly group = new THREE.Group(); private geo = new THREE.BufferGeometry(); private mesh: THREE.Mesh; private ring: THREE.Mesh; private ball: THREE.Mesh; private cross: THREE.Group; private landing: THREE.Mesh;
  constructor(R: number) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }); this.mesh = new THREE.Mesh(this.geo, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; const w = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); const flat = (g: THREE.BufferGeometry) => { g.rotateX(-Math.PI / 2); return g; };
    this.ring = new THREE.Mesh(flat(new THREE.RingGeometry(R * 0.9, R, 40)), w); this.ball = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 18), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2, depthWrite: false, toneMapped: false })); this.ball.position.y = R; this.ball.renderOrder = 5; this.cross = new THREE.Group(); const red = w.clone(); red.color.set(0xff8a6a); for (const a of [1, -1]) { const b = new THREE.Mesh(flat(new THREE.PlaneGeometry(R * 1.9, R * 0.2)), red); b.rotation.y = (a * Math.PI) / 4; this.cross.add(b); } this.landing = new THREE.Mesh(flat(new THREE.RingGeometry(R * 0.35, R * 0.55, 24)), w); for (const o of [this.ring, this.cross, this.landing]) { o.renderOrder = 4; o.position.y = 0.0016; } this.group.add(this.mesh, this.ring, this.ball, this.cross, this.landing); this.group.visible = false;
  }
  set(d: GuideData | null) {
    this.group.visible = !!d; if (!d) return; const pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (const p of d.paths) {
      const w = (p.width ?? 0.0045) / 2, a = p.alpha ?? 0.85; c.set(p.colour); let run = 0, total = 0; for (let i = 1; i < p.pts.length; i++) total += Math.hypot(p.pts[i].x - p.pts[i - 1].x, p.pts[i].y - p.pts[i - 1].y); total = Math.max(total, 1e-6);
      for (let i = 1; i < p.pts.length; i++) {
        const A = p.pts[i - 1], B = p.pts[i], L = Math.hypot(B.x - A.x, B.y - A.y); if (L < 1e-6) continue; const ux = (B.x - A.x) / L, uy = (B.y - A.y) / L, step = p.dash ? 0.028 : L, fill = p.dash ? 0.016 : L; let s = p.dash ? (step - (run % step)) % step : 0;
        for (; s < L; s += step) { const e = Math.min(L, s + fill), k = pos.length / 3, f = (q: number) => a * (p.fade ? Math.max(0.05, 1 - ((run + q) / total) ** 1.6) : 1); for (const [q, side] of [[s, 1], [s, -1], [e, 1], [e, -1]] as const) { const h = (A.z ?? 0) + (((B.z ?? 0) - (A.z ?? 0)) * q) / L; pos.push(A.x + ux * q - uy * w * side, 0.0014 + h, -(A.y + uy * q + ux * w * side)); col.push(c.r, c.g, c.b, f(q)); } idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } run += L;
      }
    }
    this.geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); this.geo.setIndex(idx); this.ring.visible = this.ball.visible = !!d.ghost && !d.ghost.bad; this.cross.visible = !!d.ghost?.bad; if (d.ghost) for (const o of [this.ring, this.ball, this.cross]) { o.position.x = d.ghost.x; o.position.z = -d.ghost.y; } this.landing.visible = !!d.land; if (d.land) { this.landing.position.x = d.land.x; this.landing.position.z = -d.land.y; }
  }
  dispose() { this.geo.dispose(); for (const o of [this.mesh, this.ring, this.ball, this.landing, ...this.cross.children]) { (o as THREE.Mesh).geometry.dispose(); ((o as THREE.Mesh).material as THREE.Material).dispose(); } }
}
