import type { BallState, ShotInput, ShotResult, Table, TableOptions } from '@rackhouse/physics';

export type ModeId = '8ball' | '9ball' | '10ball' | 'straight' | 'snooker' | 'cutthroat' | 'killer';
export const MODES: Record<ModeId, { name: string; min: number; max: number; solo: boolean; blurb: string }> = {
  '8ball': { name: '8-ball', min: 2, max: 2, solo: false, blurb: 'Solids or stripes, then the 8.' },
  '9ball': { name: '9-ball', min: 2, max: 2, solo: false, blurb: 'Lowest ball first. Sink the 9 to win.' },
  '10ball': { name: '10-ball', min: 2, max: 2, solo: false, blurb: 'Lowest first, every shot called, 10 last.' },
  straight: { name: 'Straight pool', min: 2, max: 2, solo: false, blurb: 'One point a ball, first to the target.' },
  snooker: { name: 'Snooker', min: 2, max: 2, solo: false, blurb: 'Red, colour, red. Most points wins.' },
  cutthroat: { name: 'Cutthroat', min: 3, max: 5, solo: true, blurb: 'Sink everyone else’s balls. Last one standing.' },
  killer: { name: 'Killer', min: 3, max: 8, solo: true, blurb: 'One shot each. Miss and lose a life.' },
};
export type CueBallRule = 'inPlace' | 'inHand' | 'behindHeadString' | 'inD';
export interface House {
  /** Call ball and pocket on every shot. Off: only the 8 is called. */
  callAll: boolean;
  kitchenAfterFoul: boolean; groupsOnBreak: boolean; eightOnBreakWins: boolean; eightInLastPocket: boolean;
  threeBallBreak: boolean; threeFouls: boolean; doubleHit: boolean; missRule: boolean; revive: boolean; bonusLife: boolean;
}
export const OFFICIAL: House = { callAll: true, kitchenAfterFoul: false, groupsOnBreak: false, eightOnBreakWins: false, eightInLastPocket: false, threeBallBreak: true, threeFouls: true, doubleHit: true, missRule: true, revive: true, bonusLife: false };
export const HOUSE: House = { ...OFFICIAL, callAll: false, threeBallBreak: false, doubleHit: false, missRule: false };

export interface MatchOptions {
  mode: ModeId; table: TableOptions; house: House;
  /** Player ids by team. In free-for-all games every team has one player. */
  teams: string[][];
  raceTo: number; breaks: 'alternate' | 'winner' | 'loser'; turnStyle: 'shot' | 'turn'; first: 'lag' | 'coin' | number;
  seed: number; target: number; lives: number; reds: 6 | 10 | 15; shotClock: 0 | 20 | 35 | 60;
}
export type Phase = 'lag' | 'break' | 'play' | 'choice' | 'rackOver' | 'matchOver';
export interface Choice { team: number; player: string; options: ChoiceId[] }
export type ChoiceId = 'accept' | 'kitchen' | 'rebreakSelf' | 'rebreakOther' | 'spot8' | 'spot8Kitchen' | 'rebreak' | 'shoot' | 'passBack' | 'handBack' | 'playOn' | 'putBack' | 'replace' | 'freeBall';
export const CHOICE_TEXT: Record<ChoiceId, string> = {
  accept: 'Play it as it lies', kitchen: 'Ball in hand behind the line', rebreakSelf: 'Re-rack, I break', rebreakOther: 'Re-rack, they break again',
  spot8: 'Put the 8 back and carry on', spot8Kitchen: 'Put the 8 back, ball in hand behind the line', rebreak: 'Break again', shoot: 'I’ll shoot', passBack: 'They shoot',
  handBack: 'Hand it back', playOn: 'Play from here', putBack: 'Make them play again', replace: 'Put the balls back, they replay it', freeBall: 'Take the free ball',
};
export interface Foul { code: FoulCode; message: string }
export type FoulCode = 'scratch' | 'cueOff' | 'wrongBall' | 'noHit' | 'noRail' | 'ballOff' | 'doubleHit' | 'headString' | 'breakRails' | 'clock' | 'wrongPot';
export interface Ruling {
  legal: boolean; fouls: Foul[]; spotted: number[]; potted: number[]; points: number[];
  /** One plain sentence for the banner. */
  title: string; detail: string;
  shooter: { team: number; player: string }; next: { team: number; player: string; cueBall: CueBallRule };
  keeps: boolean; choice?: Choice; rackWinner?: number; matchWinner?: number;
}
export interface ModeState {
  groups?: (null | 'solids' | 'stripes')[]; pushAllowed?: boolean; lastPocket?: (number | null)[];
  opening?: boolean; expect?: 'red' | 'colour' | 'clear'; free?: boolean; lives?: number[]; owned?: number[][]; points?: number[]; run?: number; before?: BallState[]; beforeRule?: CueBallRule;
}
export interface MatchState {
  v: 1; options: MatchOptions; phase: Phase; rackNo: number; balls: BallState[]; team: number; player: string; cueBall: CueBallRule;
  pos: number[]; breakPos: number[]; breaker: number; score: number[]; fouls: number[]; m: ModeState; choice?: Choice; winner?: number; rackWinner?: number;
  shots: number; chalk: Record<string, number>; lag: (number | null)[]; last?: Ruling;
}
/** What happened on a shot, boiled down to what a referee needs. */
export interface Facts {
  first: number | null; railAfter: boolean; potted: { ball: number; pocket: number }[]; cuePotted: boolean; cueOff: boolean; off: number[];
  railed: number; crossed: number; doubleHit: boolean; headString: boolean;
}
export type { BallState, ShotInput, ShotResult, Table };
