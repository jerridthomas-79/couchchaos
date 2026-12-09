// Shared game-state types (host builds them, phones render them).

export type MiniGameId = 'hottake' | 'fakeout' | 'doodledash';
export type GameStep = 'intro' | 'play' | 'reveal' | 'scores' | 'finale';

export interface TimerState {
  totalMs: number;
  /** Host clock. Only meaningful on the host. */
  endsAt: number;
  /** Filled in right before each broadcast; phones turn it into a local deadline. */
  remainingMs: number;
}

// ---------------- Hot Take Meter ----------------
export interface HotTakeGuess {
  playerId: string;
  value: number;
  points: number;
}
export interface HotTakePublic {
  game: 'hottake';
  item: number; // 0-based prompt index within the round
  total: number;
  spotlightId: string;
  text: string; // "How much does Dad like pineapple on pizza?"
  selfText: string; // "How much do YOU like pineapple on pizza?"
  low: string; // label for 0
  high: string; // label for 10
  locked: string[]; // player ids that have locked in
  reveal: null | {
    answer: number;
    auto: boolean; // spotlight never answered, so we picked
    guesses: HotTakeGuess[];
    spotlightPoints: number;
  };
}
export interface HotTakeInput {
  value: number; // 0..10
}

// ---------------- Fake Out ----------------
export type FakeOutStage = 'write' | 'vote';
export type FakeOutReject = 'truth' | 'rude' | 'empty';
export interface FakeOutOption {
  id: string;
  text: string;
}
export interface FakeOutRevealOption extends FakeOutOption {
  truth: boolean;
  house: boolean; // a fake the game added (nobody gets points for it)
  authors: string[]; // players who wrote this fake (several if they wrote the same thing)
  voters: string[];
}
export interface FakeOutPublic {
  game: 'fakeout';
  item: number;
  total: number;
  stage: FakeOutStage;
  /** The fact with one "____" blank. */
  text: string;
  /** Players done with the current stage. */
  locked: string[];
  /** Write stage: fakes the host bounced back, so the player writes another. `n` counts bounces. */
  rejected: Record<string, { why: FakeOutReject; n: number }>;
  /** Vote stage: the shuffled answers (truth hidden among them). */
  options: FakeOutOption[];
  /** Vote stage: which option each player wrote, so phones hide it. */
  own: Record<string, string>;
  reveal: null | {
    answer: string;
    /** Display order for the reveal: fakes that fooled people first, the truth last. */
    options: FakeOutRevealOption[];
    points: Record<string, number>;
  };
}
export type FakeOutInput = { stage: 'write'; text: string } | { stage: 'vote'; option: string };

export type RoundPublic = HotTakePublic | FakeOutPublic;

export interface GameState {
  rounds: MiniGameId[];
  roundIndex: number;
  step: GameStep;
  /** Changes whenever phones should reset their local input UI. */
  stepKey: string;
  timer: TimerState | null;
  round: RoundPublic | null;
  /** Points each player earned in the current round (for the scores screen). */
  roundPoints: Record<string, number>;
  /** Scores before the current round, for count-up animations. */
  scoresBefore: Record<string, number>;
}
