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

export type RoundPublic = HotTakePublic;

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
