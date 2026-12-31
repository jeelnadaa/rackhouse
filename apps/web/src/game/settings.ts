import type { KeyMap } from './keys.ts';
import type { ViewId } from '../scene/views.ts';
import type { Quality, RoomId } from '../scene/looks.ts';

export type GuideLevel = 'Extended' | 'Full' | 'Short' | 'Contact only' | 'Off';
export const GUIDES: GuideLevel[] = ['Extended', 'Full', 'Short', 'Contact only', 'Off'];
export interface Settings {
  quality: 'Auto' | 'Low' | 'Medium' | 'High'; people: 'Off' | 'Simple' | 'Full'; fps: '30' | '60' | 'No limit'; saver: boolean;
  master: number; fx: number; amb: number; music: number; buzz: boolean; sens: number; stroke: 'Assisted' | 'Real stroke'; chalk: boolean; hand: 'Left' | 'Right'; view: ViewId; cam: boolean;
  room: RoomId; tone: number; body: 'A' | 'B'; keys: KeyMap; talk: boolean; text: 'Small' | 'Medium' | 'Large'; units: 'Feet' | 'Metres'; hints: boolean;
  balls: boolean; outline: boolean; motion: boolean; contrast: boolean; speak: boolean; caps: boolean; name: string; track: string; picked: Quality;
}
export type Device = 'phone' | 'tablet' | 'computer';
/** Touch and screen size say what kind of device this is. Nothing is sent anywhere. */
export function detectDevice(): Device { const short = Math.min(screen.width, screen.height), touch = matchMedia('(pointer: coarse)').matches; return !touch ? 'computer' : short < 540 ? 'phone' : 'tablet'; }
export function guessQuality(d: Device): Quality {
  const n = navigator as Navigator & { deviceMemory?: number }, cores = n.hardwareConcurrency, mem = n.deviceMemory; if (d === 'phone') return 'low'; let gpu = ''; try { const c = document.createElement('canvas').getContext('webgl2'), e = c?.getExtension('WEBGL_debug_renderer_info'); gpu = e ? String(c!.getParameter(e.UNMASKED_RENDERER_WEBGL)) : ''; c?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* unknown is not weak */ }
  if (/swiftshader|llvmpipe|software|basic render/i.test(gpu)) return 'low'; if (d === 'tablet') return (cores !== undefined && cores < 4) || (mem !== undefined && mem < 3) ? 'low' : 'medium'; if (/nvidia|geforce|rtx|radeon rx|radeon pro|arc a|apple m\d/i.test(gpu)) return 'high'; return (cores !== undefined && cores < 4) || (mem !== undefined && mem < 4) ? 'low' : 'medium';
}
export function defaults(d: Device, q: Quality): Settings {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  return { quality: 'Auto', picked: q, people: d !== 'computer' ? 'Off' : q === 'high' ? 'Full' : 'Simple', fps: '60', saver: d === 'phone', master: 80, fx: 90, amb: 45, music: 30, buzz: true, sens: 50, stroke: 'Assisted', chalk: true, hand: 'Right', view: d === 'phone' ? 'top' : 'eye', cam: false, room: 'rackhouse', tone: 2, body: 'A', keys: {}, talk: true, text: 'Medium', units: 'Feet', hints: d === 'computer', balls: false, outline: false, motion: calm, contrast: matchMedia('(prefers-contrast: more)').matches, speak: false, caps: false, name: '', track: 'Off' };
}
const KEY = 'rackhouse.settings';
export const device: Device = detectDevice();
let cur: Settings; const subs = new Set<() => void>();
{ const base = defaults(device, guessQuality(device)); try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); cur = { ...base, ...s, picked: s.picked ?? base.picked }; } catch { cur = base; } }
export const settings = { get: () => cur, set(p: Partial<Settings>) { cur = { ...cur, ...p }; try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* private mode */ } subs.forEach((f) => f()); }, on(f: () => void) { subs.add(f); return () => { subs.delete(f); }; }, reset(keys: (keyof Settings)[]) { const d = defaults(device, guessQuality(device)); settings.set(Object.fromEntries(keys.map((k) => [k, d[k]]))); }, wipe() { try { for (const k of Object.keys(localStorage)) if (k.startsWith('rackhouse')) localStorage.removeItem(k); } catch { /* nothing stored */ } cur = defaults(device, guessQuality(device)); subs.forEach((f) => f()); } };
export const quality = (): Quality => (cur.quality === 'Auto' ? cur.picked : (cur.quality.toLowerCase() as Quality));
