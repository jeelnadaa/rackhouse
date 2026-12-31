import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { ROOMS, type Quality, type RoomId } from './looks.ts';

interface MatLook { tex?: string; tint?: number[]; mix?: number; rough: number; bump?: number; sat?: number; val?: number; kind?: 'glow' | 'glass' | 'metal' | 'art' | 'gloss' | 'matt'; art?: number[][] | null; light: number }
const FLOOR = -0.76, C = THREE.ShaderChunk;
/** The room's own light is already baked in, so the table lamps must not light it a second time. */
const BAKED_BEGIN = C.lights_fragment_begin.replace(/NUM_(SPOT|POINT|DIR|RECT_AREA|HEMI)_LIGHTS/g, '0');
// The light picture knows nothing of the bumps in a surface. This tilts it by the angle between the bump and the flat wall.
const BAKED_MAPS = C.lights_fragment_maps.replace('vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;', 'vec3 toLamp = normalize( ( viewMatrix * vec4( -vRoomPos.x * 0.5, 1.6 - vRoomPos.y * 0.4, -vRoomPos.z * 0.5, 0.0 ) ).xyz ); float tilt = clamp( ( 0.45 + dot( normal, toLamp ) ) / max( 0.25, 0.45 + dot( nonPerturbedNormal, toLamp ) ), 0.35, 1.7 ); vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity * tilt * roomWhite; lightMapIrradiance /= 1.0 + max( lightMapIrradiance.r, max( lightMapIrradiance.g, lightMapIrradiance.b ) ) * 0.13;');
const NORMALS = C.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN; mapN.xy = texture2D( normalMap, vNormalMapUv ).rb * 2.0 - 1.0; mapN.z = sqrt( max( 0.0, 1.0 - dot( mapN.xy, mapN.xy ) ) );');
/** A real room: about a dozen meshes, sharp tiled materials, and light worked out ahead of time by a path tracer. */
export class Room3D {
  readonly group = new THREE.Group(); id: RoomId; sky?: THREE.Texture; private bin: { dispose(): void }[] = [];
  constructor(id: RoomId) { this.id = id; }
  async load(q: Quality, base = ''): Promise<void> {
    const low = q === 'low', tl = new THREE.TextureLoader(), keep = <T extends { dispose(): void }>(x: T) => { this.bin.push(x); return x; }, tex = async (u: string, srgb: boolean) => { const t = keep(await tl.loadAsync(base + u)); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = low ? 2 : 8; return t; };
    const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); const [gltf, light] = await Promise.all([loader.loadAsync(`${base}/rooms/${this.id}${low ? '_s' : ''}.glb`), tex(`/rooms/${this.id}_l${low ? 's' : ''}.webp`, false)]);
    // Stored as a 2.2 power, which the sRGB curve undoes closely enough for light
    light.colorSpace = THREE.SRGBColorSpace; light.channel = 1; light.wrapS = light.wrapT = THREE.ClampToEdgeWrapping; light.anisotropy = 1; light.generateMipmaps = false; light.minFilter = THREE.LinearFilter;
    const jobs: Promise<void>[] = [], look = ROOMS[this.id]; if (this.id === 'rooftop') jobs.push(tex(`/rooms/rooftop_sky${low ? 's' : ''}.webp`, true).then((t) => { t.mapping = THREE.EquirectangularReflectionMapping; t.flipY = true; t.needsUpdate = true; t.wrapT = THREE.ClampToEdgeWrapping; this.sky = t; }));
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh) return; keep(m.geometry); const l = (m.material as THREE.Material).userData.look as MatLook; (m.material as THREE.Material).dispose(); m.castShadow = m.receiveShadow = false; m.matrixAutoUpdate = false; const power = Math.PI * l.light * look.room;
      jobs.push((async () => {
        if (l.kind === 'glow') { m.material = keep(new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.4, 2.4, 2.4) })); return; }
        const [map, nrm] = l.tex ? await Promise.all([tex(`/mats/${l.tex}_${Math.round((l.sat ?? 1) * 100)}.webp`, true), low ? null : tex(`/mats/${l.tex}_n.webp`, false)]) : [l.kind === 'art' ? keep(painting(l.art!)) : null, null], colour = new THREE.Color(1, 1, 1); if (l.tint) { const k = l.mix ?? 1, v = l.val ?? 1; colour.setRGB(...(l.tint.map((c) => (1 - k + c * k) * v) as [number, number, number])); }
        if (low && l.kind !== 'metal' && l.kind !== 'glass') { const b = (m.material = keep(new THREE.MeshBasicMaterial({ map, color: colour.multiply(new THREE.Color(...look.white)), vertexColors: !l.tex && l.kind !== 'art', lightMap: light, lightMapIntensity: power }))); b.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;', 'vec3 lit = lightMapTexel.rgb * lightMapIntensity; lit /= 1.0 + max( lit.r, max( lit.g, lit.b ) ) * 0.13; reflectedLight.indirectDiffuse += lit * RECIPROCAL_PI;'); }; b.customProgramCacheKey = () => 'room-low'; return; }
        const metal = l.kind === 'metal', glass = l.kind === 'glass', mat = keep(new THREE.MeshStandardMaterial({ map, color: colour, vertexColors: !l.tex && l.kind !== 'art', lightMap: light, lightMapIntensity: power, metalness: metal ? 1 : 0, roughness: l.tex ? Math.min(1, l.rough) : metal ? 0.36 : glass ? 0.05 : l.kind === 'gloss' ? 0.3 : l.kind === 'art' ? 0.5 : 0.85, roughnessMap: nrm, normalMap: nrm, normalScale: new THREE.Vector2(l.bump ?? 1, l.bump ?? 1), envMapIntensity: metal ? 0.8 : l.kind === 'gloss' ? 0.4 : 0.1, transparent: glass, opacity: glass ? 0.3 : 1, depthWrite: !glass }));
        mat.onBeforeCompile = (s) => { s.uniforms.roomWhite = { value: new THREE.Vector3(...look.white) }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoomPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoomPos; uniform vec3 roomWhite;').replace('#include <lights_fragment_begin>', BAKED_BEGIN).replace('#include <lights_fragment_maps>', BAKED_MAPS).replace('#include <normal_fragment_maps>', NORMALS); }; mat.customProgramCacheKey = () => 'room'; m.material = mat; if (glass) m.renderOrder = 2;
      })());
    });
    await Promise.all(jobs); this.group.add(gltf.scene); this.group.position.y = FLOOR; this.group.updateMatrixWorld(true);
  }
  dispose() { this.bin.forEach((b) => b.dispose()); }
}
/** A small framed print in the frame's own colours. */
function painting(cols: number[][]): THREE.Texture {
  const k = document.createElement('canvas'); k.width = 192; k.height = 256; const c = k.getContext('2d')!, css = cols.map((v) => `#${new THREE.Color(v[0], v[1], v[2]).getHexString()}`); let s = Math.round(cols.flat().reduce((a, b) => a * 31 + b * 997, 7)) >>> 0; const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) >>> 8) / 16777216; c.fillStyle = css[0]; c.fillRect(0, 0, 192, 256);
  for (let i = 0; i < 7; i++) { c.fillStyle = css[1 + (i % (css.length - 1))]; c.beginPath(); if (rnd() < 0.5) c.arc(rnd() * 192, rnd() * 256, 18 + rnd() * 46, 0, rnd() < 0.5 ? Math.PI : 7); else c.rect(rnd() * 150, rnd() * 220, 14 + rnd() * 80, 10 + rnd() * 70); c.fill(); } const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; return t;
}
