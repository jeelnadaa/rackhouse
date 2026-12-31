import * as THREE from 'three';
import type { Table } from '@rackhouse/physics';
import { Balls3D } from './balls3d.ts';
import { Cue3D, Dust, chalkCube } from './cue3d.ts';
import { Guide3D } from './guide3d.ts';
import { ROOMS, type Quality, type RoomId } from './looks.ts';
import { Room3D } from './room3d.ts';
import { buildTable, P, type Table3D } from './table3d.ts';
import { Views } from './views.ts';

export interface StageOptions { quality: Quality; room: RoomId; clearBalls: boolean; snooker: boolean; ids: number[] }
/** Solid things cast the same shadow whatever is painted on them. Left on, a texture needs a shadow shader of its own, and the first cue to come into view in mid-shot made the picture hitch while that was built. */
THREE.Mesh.prototype.onBeforeShadow = (_r, _o, _c, _s, _g, depth) => { const m = depth as THREE.MeshDepthMaterial; if (!m.alphaTest) m.map = null; };
/** Everything you can see, and nothing about the rules. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly camera = new THREE.PerspectiveCamera(45, 1, 0.03, 90); readonly views: Views; readonly cue = new Cue3D(true); readonly dust: Dust; readonly chalk = chalkCube();
  tb: Table; table!: Table3D; balls!: Balls3D; guide!: Guide3D; room!: Room3D; o: StageOptions; private lights: THREE.Light[] = []; private env?: THREE.WebGLRenderTarget; width = 1; height = 1; canvas: HTMLCanvasElement; extras = new THREE.Group(); onLost?: () => void; /** Nothing is rolling, so there is time for small jobs. */ calm = true; /** Somebody is getting up or down, or a stroke is being played. */ moving = false; /** Called right after each picture is drawn, while it can still be copied. */ onRender?: () => void; private scaleCap: number;
  constructor(canvas: HTMLCanvasElement, tb: Table, o: StageOptions) {
    this.canvas = canvas; this.tb = tb; this.o = o; this.renderer = new THREE.WebGLRenderer({ canvas, antialias: o.quality !== 'low' || devicePixelRatio < 2, powerPreference: 'high-performance', preserveDrawingBuffer: false }); this.renderer.toneMapping = THREE.NeutralToneMapping; this.renderer.toneMappingExposure = 1; this.renderer.shadowMap.enabled = o.quality !== 'low'; this.renderer.shadowMap.type = THREE.PCFShadowMap; this.scene.background = new THREE.Color(0x070605); this.views = new Views(tb); this.dust = new Dust(o.quality === 'low' ? 90 : 320); this.scaleCap = o.quality === 'low' ? 1.25 : o.quality === 'medium' ? 1.5 : 2; this.scene.add(this.dust.points, this.cue.group, this.chalk, this.extras); canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.onLost?.(); }); this.build();
  }
  /** Have the graphics chip prepare everything here before it is needed. Left until something first comes into view, each kind of surface stops the picture for a quarter of a second. */
  async ready(o: THREE.Object3D) { this.applyEnv(o); try { await this.renderer.compileAsync(o, this.camera, o === this.scene ? null : this.scene); } catch { /* it will be prepared when first drawn */ }
    // Pictures too, a few at a time so that loading does not stutter either
    const seen = new Set<THREE.Texture>(); o.traverse((x) => { const m = (x as THREE.Mesh).material; for (const q of Array.isArray(m) ? m : m ? [m] : []) for (const v of Object.values(q)) if (v instanceof THREE.Texture && v.image && !(v as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture && v !== this.env?.texture) seen.add(v); }); let t = performance.now(); for (const x of seen) { this.renderer.initTexture(x); if (performance.now() - t > 6) { await new Promise((r) => requestAnimationFrame(r)); t = performance.now(); } } }
  /** Loads the room picture. The table can be played before it arrives. */
  async loadRoom(id: RoomId): Promise<void> { const r = new Room3D(id); await r.load(this.o.quality); if (this.o.quality !== 'low') r.live(); await this.ready(r.group); if (this.room) { this.scene.remove(this.room.group); this.room.dispose(); } this.room = r; this.scene.add(r.group); this.scene.background = r.sky ?? null; this.makeEnv(); await this.ready(this.scene); }
  private lampSpots() { const l = ROOMS[this.o.room], n = this.tb.id === 'snooker' ? 4 : 3, gap = this.tb.id === 'snooker' ? 0.86 : 0.8 * (this.tb.length / 2.54); return { x: Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap), y: l.lampY + 0.02 }; }
  private build() {
    const look = ROOMS[this.o.room], q = this.o.quality, sp = this.lampSpots(); this.table = buildTable(this.tb, look, q); this.balls = new Balls3D(this.o.ids, this.tb.ballR, this.o.snooker, this.o.clearBalls, q, { x: sp.x, y: sp.y }); this.guide = new Guide3D(this.tb.ballR); this.scene.add(this.table.group, this.balls.group, this.guide.group);
    const c = new THREE.Color(look.light); this.lights = []; sp.x.forEach((x, i) => { const s = new THREE.SpotLight(c, 3.3 * look.lightPower * (look.lampY + 0.15) ** 1.6 * (3 / sp.x.length), 6, 1.0, 1, 1.9); s.position.set(x, sp.y, 0); s.target.position.set(x, -0.5, 0); if (q !== 'low' && i === Math.floor(sp.x.length / 2)) { s.castShadow = true; s.shadow.mapSize.set(q === 'high' ? 2048 : 1024, q === 'high' ? 2048 : 1024); s.shadow.camera.near = 0.3; s.shadow.camera.far = 3; s.shadow.bias = -0.0006; s.shadow.normalBias = 0.004; s.shadow.radius = 4; } this.lights.push(s); this.scene.add(s, s.target); }); const h = new THREE.HemisphereLight(0xffe4c8, 0x3a2a1e, 0.55); this.lights.push(h); this.scene.add(h);
    this.chalk.position.copy(P(-this.tb.length / 4 - 0.08, -this.tb.width / 2 - 0.12, this.table.railTop)); this.chalk.rotation.y = 0.5;
    this.makeEnv();
  }
  /** What the balls and polished wood reflect: the room, and the lamps far brighter than any picture can store. */
  private makeEnv() {
    const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(this.renderer), sp = this.lampSpots(), look = ROOMS[this.o.room], own: THREE.Object3D[] = []; if (this.room) { s.add(this.room.group); s.background = this.room.sky ?? null; } else s.background = new THREE.Color(0x1c130d);
    const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.light).multiplyScalar(26) }), rim = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.light).multiplyScalar(5) }), g = new THREE.CircleGeometry(0.085, 24), g2 = new THREE.RingGeometry(0.085, 0.18, 24), cl = new THREE.MeshBasicMaterial({ color: new THREE.Color(look.cloth).multiplyScalar(0.5) }), fl = new THREE.PlaneGeometry(this.tb.length, this.tb.width); for (const x of sp.x) for (const [geo, m] of [[g, lit], [g2, rim]] as const) { const d = new THREE.Mesh(geo, m); d.rotation.x = Math.PI / 2; d.position.set(x, sp.y, 0); s.add(d); own.push(d); } const f = new THREE.Mesh(fl, cl); f.rotation.x = -Math.PI / 2; f.position.y = -0.03; s.add(f);
    const old = this.env; this.env = pm.fromScene(s, 0, 0.02, 60, { position: new THREE.Vector3(0, 0.05, 0), size: this.o.quality === 'low' ? 128 : 256 } as never); if (this.room) this.scene.add(this.room.group); this.applyEnv(); old?.dispose(); pm.dispose(); [g, g2, fl, lit, rim, cl].forEach((x) => x.dispose());
  }
  /** Set on each material, because a scene-wide environment ignores per-material strength. */
  applyEnv(root: THREE.Object3D = this.scene) { const t = this.env?.texture ?? null; root.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of Array.isArray(m) ? m : m ? [m] : []) if (x instanceof THREE.MeshStandardMaterial && x.envMap !== t) { x.envMap = t; x.needsUpdate = true; } }); }
  /** Swap the table, balls or look without rebuilding the renderer. */
  reset(tb: Table, o: Partial<StageOptions>) { this.scene.remove(this.table.group, this.balls.group, this.guide.group, ...this.lights, ...this.lights.flatMap((l) => ('target' in l ? [(l as THREE.SpotLight).target] : []))); this.table.dispose(); this.balls.dispose(); this.lights.forEach((l) => l.dispose()); this.tb = tb; this.o = { ...this.o, ...o }; this.views.setTable(tb); this.build(); }
  /** 1 is full sharpness. Lowered a little when the device cannot keep up, since smooth matters more than crisp. */
  sharp = 1; private frame = 0;
  soften(to: number) { this.sharp = to; this.size(this.width, this.height); }
  /** Remembered for this screen and quality, so that the next table starts out smooth. It tries a little more each time, in case the computer was only busy. */
  private get key() { return `${this.o.quality} ${Math.round((this.width * this.height) / 1e5)}`; }
  recall() { try { const s = JSON.parse(localStorage.getItem('rackhouse.sharp') ?? '{}')[this.key]; if (s > 0.5 && s < 1) this.soften(Math.min(1, s + 0.06)); } catch { /* nothing kept */ } }
  keep() { try { localStorage.setItem('rackhouse.sharp', JSON.stringify({ ...JSON.parse(localStorage.getItem('rackhouse.sharp') ?? '{}'), [this.key]: +this.sharp.toFixed(2) })); } catch { /* private window */ } }
  cap(v: number) { this.scaleCap = v; this.size(this.width, this.height); }
  size(w: number, h: number) { this.width = Math.max(1, w); this.height = Math.max(1, h); this.renderer.setPixelRatio(Math.min(devicePixelRatio || 1, this.scaleCap) * this.sharp); this.renderer.setSize(this.width, this.height, false); this.dust.scale(this.height * this.renderer.getPixelRatio()); }
  render() { this.table.lamps.visible = this.camera.position.y < ROOMS[this.o.room].lampY - 0.02 || this.camera.position.length() > 3.4 && this.camera.position.y < 1.4; this.table.marks.flush(this.renderer, this.calm); this.balls.shade(this.camera, this.height * this.renderer.getPixelRatio()); const sh = this.renderer.shadowMap; sh.autoUpdate = false; sh.needsUpdate = this.frame++ % (this.moving ? 2 : 3) === 0; /* only people, cues and the table are in it: the balls have soft shadows of their own */ this.renderer.render(this.scene, this.camera); this.onRender?.(); }
  private ray = new THREE.Raycaster(); private plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  /** The spot on the cloth under a point on the screen, in table coordinates. */
  pick(px: number, py: number, h = 0): { x: number; y: number } | null { this.ray.setFromCamera(new THREE.Vector2((px / this.width) * 2 - 1, 1 - (py / this.height) * 2), this.camera); this.plane.constant = -h; const v = this.ray.ray.intersectPlane(this.plane, new THREE.Vector3()); return v ? { x: v.x, y: -v.z } : null; }
  /** Where a table point is on the screen. */
  project(x: number, y: number, z = 0): { x: number; y: number; ahead: boolean } { const v = P(x, y, z).project(this.camera); return { x: ((v.x + 1) / 2) * this.width, y: ((1 - v.y) / 2) * this.height, ahead: v.z < 1 }; }
  dispose() { this.table.dispose(); this.balls.dispose(); this.cue.dispose(); this.dust.dispose(); this.room?.dispose(); this.env?.dispose(); this.renderer.dispose(); }
}
