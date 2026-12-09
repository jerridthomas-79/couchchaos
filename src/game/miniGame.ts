import type { PlayerPublic, RoomSettings } from '../net/protocol';
import type { MiniGameId, RoundPublic } from './types';

export interface MiniGameContext {
  players(): PlayerPublic[];
  settings(): RoomSettings;
  rand(): number;
}

/**
 * Host-side logic for one round of a mini-game. A round is a series of items
 * (prompts); each item is one or more "play" stages followed by a "reveal" step.
 */
export interface MiniGameHost {
  readonly id: MiniGameId;
  /** Advance to the next item and return how long players get to answer. */
  nextItem(): { durationMs: number };
  readonly itemIndex: number;
  /**
   * Optional multi-stage items (e.g. write → vote). Called when a play stage ends: return the
   * next stage's duration to keep playing, or null to finish the item.
   */
  nextStage?(): { durationMs: number } | null;
  /** Current stage within the item (0 for single-stage games). */
  readonly stage?: number;
  /** Validate and store a player's input. Return true if it was accepted (or already stored). */
  input(playerId: string, data: unknown, auto: boolean): boolean;
  /** True once every player who should answer has answered. */
  allIn(): boolean;
  /** Close answers, compute the reveal, and return the points earned this item. */
  finishItem(): Record<string, number>;
  /** How long the reveal should stay on screen. */
  revealMs(): number;
  hasMoreItems(): boolean;
  publicState(): RoundPublic;
  /** Dev bots: a random-but-plausible answer for this bot, or null if it shouldn't answer. */
  botInput(botId: string): unknown | null;
}

export function shuffle<T>(arr: T[], rand: () => number): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
