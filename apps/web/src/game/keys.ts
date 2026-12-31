/** Keys a player can change. Numbers, arrows, Space, Shift and Esc always stay the same. */
export const KEY_NAMES = { left: 'Turn left', right: 'Turn right', raise: 'Raise the cue', lower: 'Lower the cue', clear: 'Clear spin and tilt', chalk: 'Chalk', cue: 'Change cue', view: 'Change view', fast: 'Fast forward', replay: 'Watch the last shot', undo: 'Undo, in practice', retry: 'Retry, in practice' } as const;
export type KeyAction = keyof typeof KEY_NAMES; export type KeyMap = Partial<Record<KeyAction, string>>;
export const KEY_DEFAULTS: Record<KeyAction, string> = { left: 'a', right: 'd', raise: 'q', lower: 'e', clear: 'c', chalk: 'k', cue: 'x', view: 'v', fast: 'f', replay: 't', undo: 'z', retry: 'r' };
const ACTIONS = Object.keys(KEY_NAMES) as KeyAction[];
export const keyFor = (m: KeyMap, a: KeyAction) => m[a] ?? KEY_DEFAULTS[a];
export const canUse = (k: string) => k.length === 1 && !/[\s0-9/?]/.test(k);
/** What the pressed key means, as the key it was originally. Anything that is not one of the changeable keys passes through. */
export function translate(m: KeyMap, k: string): string | null { const a = ACTIONS.find((x) => keyFor(m, x) === k); if (a) return KEY_DEFAULTS[a]; return ACTIONS.some((x) => KEY_DEFAULTS[x] === k) ? null : k; }
/** Give an action a key. Whoever had that key before takes the old one, so no two share. */
export function assign(m: KeyMap, a: KeyAction, k: string): KeyMap { if (!canUse(k)) return m; const other = ACTIONS.find((x) => x !== a && keyFor(m, x) === k), n: KeyMap = { ...m }; if (other) n[other] = keyFor(m, a); n[a] = k; for (const x of ACTIONS) if (n[x] === KEY_DEFAULTS[x]) delete n[x]; return n; }
