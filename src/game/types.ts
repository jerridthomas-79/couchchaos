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

// ---------------- shared: write a fake, then find the real one ----------------
export type BluffReject = 'truth' | 'rude' | 'empty';
export interface BluffOption {
  id: string;
  text: string;
}
export interface BluffRevealOption extends BluffOption {
  truth: boolean;
  house: boolean; // a fake the game added (nobody gets points for it)
  authors: string[]; // players who wrote this fake (several if they wrote the same thing)
  voters: string[];
}
/** Fields every write-then-vote game puts in its public state. */
export interface BluffPublic {
  /** Players done with the current stage. */
  locked: string[];
  /** Write stage: fakes the host bounced back, so the player writes another. `n` counts bounces. */
  rejected: Record<string, { why: BluffReject; n: number }>;
  /** Vote stage: the shuffled answers (truth hidden among them). */
  options: BluffOption[];
  /** Vote stage: which option each player wrote, so phones hide it. */
  own: Record<string, string>;
}
export interface BluffReveal {
  answer: string;
  /** Display order for the reveal: fakes that fooled people first, ignored fakes, the truth last. */
  options: BluffRevealOption[];
  points: Record<string, number>;
}

// ---------------- Fake Out ----------------
export type FakeOutStage = 'write' | 'vote';
export interface FakeOutPublic extends BluffPublic {
  game: 'fakeout';
  item: number;
  total: number;
  stage: FakeOutStage;
  /** The fact with one "____" blank. */
  text: string;
  reveal: null | BluffReveal;
}

// ---------------- Doodle Dash ----------------
export type DoodleStage = 'draw' | 'title' | 'vote';
export interface DoodlePublic extends BluffPublic {
  game: 'doodledash';
  /** Which drawing is being shown (0-based; the draw stage counts as item 0). */
  item: number;
  total: number;
  stage: DoodleStage;
  /** Draw stage only: each player's secret prompt (phones show only their own). */
  prompts: Record<string, string>;
  /** Players who handed in a drawing. */
  drawn: string[];
  /** Artist of the drawing on screen ('' during the draw stage). The image itself stays on the host. */
  artistId: string;
  reveal: null | (BluffReveal & { artistPoints: number; empty?: boolean });
}
export interface DoodleInput {
  stage: DoodleStage;
  image?: string; // PNG data URL (draw)
  text?: string; // fake title (title)
  option?: string; // vote
}

export type RoundPublic = HotTakePublic | FakeOutPublic | DoodlePublic;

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
