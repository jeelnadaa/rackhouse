import { describe, expect, it } from 'vitest';
import { assign, canUse, KEY_DEFAULTS, keyFor, translate, type KeyAction, type KeyMap } from '../src/game/keys.ts';
describe('changeable keys', () => {
  it('a new key does the job and the old one stops', () => { const m = assign({}, 'left', 'j'); expect(translate(m, 'j')).toBe('a'); expect(translate(m, 'a')).toBeNull(); expect(translate(m, 'd')).toBe('d'); expect(translate(m, ' ')).toBe(' '); expect(translate(m, 'Escape')).toBe('Escape'); });
  it('taking a used key swaps the two', () => { const m = assign({}, 'left', 'd'); expect(translate(m, 'd')).toBe('a'); expect(translate(m, 'a')).toBe('d'); expect(assign(m, 'left', 'a')).toEqual({}); });
  it('no two actions ever share a key, whatever is pressed', () => { let m: KeyMap = {}; const all = Object.keys(KEY_DEFAULTS) as KeyAction[], ks = 'abcdefghijklmnopqrstuvwxyz;,.é'; for (let i = 0; i < 4000; i++) { m = assign(m, all[(i * 7) % all.length], ks[(i * 13 + (i >> 3)) % ks.length]); expect(new Set(all.map((a) => keyFor(m, a))).size).toBe(all.length); } });
  it('refuses keys the game needs', () => { for (const k of [' ', '1', '/', '?', 'Enter', 'Shift', '']) { expect(canUse(k)).toBe(false); expect(assign({}, 'left', k)).toEqual({}); } });
});
