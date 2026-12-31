import type { ShotInput } from '@rackhouse/physics';
import type { ChoiceId, MatchOptions, MatchState, Ruling } from '@rackhouse/rules';
export const PROTOCOL = 1;
export type LevelName = 'Rookie' | 'Casual' | 'Club' | 'Pro' | 'Master';
export type GuideName = 'Extended' | 'Full' | 'Short' | 'Contact only' | 'Off';
export interface Member { id: string; name: string; online: boolean; ai?: { level: LevelName; persona: string }; /** Side to play on, or null to watch. */ seat: number | null; wins: number; /** AI is playing for them until they come back. */ covered?: boolean; awaySince?: number; /** They chose to go, rather than dropping out. */ left?: boolean }
export interface Party { code: string; host: string; locked: boolean; phase: 'lobby' | 'match'; members: Member[]; options: Omit<MatchOptions, 'teams' | 'seed'>; guide: GuideName; stroke: 'Assisted' | 'Real stroke'; room: string; cover: LevelName; points: boolean }
export interface Aim { a: number; tip: { side: number; vertical: number }; elev: number; power: number; cue: ShotInput['cue']; ball?: { x: number; y: number } }
export type ToServer =
  | { t: 'hello'; v: number; code: string | null; name: string; token?: string }
  | { t: 'options'; options?: Partial<Party['options']>; guide?: GuideName; stroke?: Party['stroke']; room?: string; cover?: LevelName; points?: boolean }
  | { t: 'seat'; id: string; seat: number | null } | { t: 'addAi'; level: LevelName; persona: string } | { t: 'remove'; id: string } | { t: 'lock'; on: boolean } | { t: 'name'; name: string }
  | { t: 'start' } | { t: 'lobby' } | { t: 'next' } | { t: 'shoot'; shot: ShotInput; n: number } | { t: 'choose'; id: ChoiceId } | { t: 'chalk' } | { t: 'concede'; what: 'rack' | 'match' } | { t: 'aim'; a: Aim } | { t: 'point'; x: number; y: number } | { t: 'emote'; text: string } | { t: 'ping' } | { t: 'leave' };
export type ToClient =
  | { t: 'welcome'; you: string; token: string; party: Party; state: MatchState | null; clock: number | null }
  | { t: 'party'; party: Party } | { t: 'match'; state: MatchState } | { t: 'shot'; by: string; shot: ShotInput; chalk: number; state: MatchState; ruling: Ruling; checksum: string; n: number }
  | { t: 'state'; state: MatchState; ruling?: Ruling } | { t: 'aim'; from: string; a: Aim } | { t: 'point'; from: string; x: number; y: number } | { t: 'emote'; from: string; text: string } | { t: 'clock'; ms: number | null } | { t: 'error'; message: string } | { t: 'bye'; why: string } | { t: 'pong' };
export const EMOTE_LIST = ['Nice shot', 'Good luck', 'Unlucky', 'Well played', 'Oops', 'Wow', 'Close one', 'Thanks', 'Your turn', 'One sec', 'Rematch?', 'Good game'];
const ROUGH = /(f+u+c+k|s+h+i+t|c+u+n+t|n+i+g+g|f+a+g+(g|$)|r+a+p+e|h+i+t+l+e+r|b+i+t+c+h)/i;
/** Tidy a display name. Falls back to something neutral. */
export function cleanName(n: unknown): string { const s = String(n ?? '').normalize('NFKC').replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16); return !s || ROUGH.test(s.replace(/[\s._-]/g, '').replace(/0/g, 'o').replace(/1/g, 'i').replace(/3/g, 'e')) ? 'Player' : s; }
/** No letters or digits that look alike. */
export const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
