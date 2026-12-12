import type { InputMsg, PlayerPublic, RoomSettings } from '../net/protocol';
import { readyGames } from './catalog';
import { shuffle, type MiniGameContext, type MiniGameHost } from './miniGame';
import type { GameState, GameStep, MiniGameId } from './types';
import { HotTakeHost } from './hottake/host';
import { FakeOutHost } from './fakeout/host';
import { DoodleHost } from './doodledash/host';

/** What the engine needs from the host controller. */
export interface EngineHost {
  players(): PlayerPublic[];
  settings(): RoomSettings;
  /** Commit new game state (and optionally new players/scores) and broadcast. */
  commit(game: GameState | null, players?: PlayerPublic[]): void;
}

const FACTORIES: Record<MiniGameId, ((ctx: MiniGameContext) => MiniGameHost) | null> = {
  hottake: (ctx) => new HotTakeHost(ctx),
  fakeout: (ctx) => new FakeOutHost(ctx),
  doodledash: (ctx) => new DoodleHost(ctx),
};

/** `?fast=1` (dev testing): everything runs at ~1/3 speed so a full game takes a minute or two. */
const SPEED = typeof location !== 'undefined' && new URLSearchParams(location.search).get('fast') === '1' ? 0.3 : 1;

const TIMING = {
  introMs: 7000,
  scoresMs: 9000,
  allInDelayMs: 900, // small pause after the last answer so it doesn't feel abrupt
  autoGraceMs: 1500, // after the timer ends, wait for phones' auto-submits
  botMinMs: 2500,
  botMaxMs: 9000,
};

/**
 * Host-authoritative game state machine:
 *   intro → (play → reveal) × items → scores → next round … → finale
 */
/** Rounds in a normal game. */
export const ROUNDS = 4;
/** Long mini-games go last when a new cycle starts, so extra rounds use the quick ones first. */
const LONG_GAMES: MiniGameId[] = ['doodledash'];

/**
 * Plan `total` rounds in cycles: every mini-game plays once before any game repeats, and the
 * same game never plays twice in a row. With 3 games and 4 rounds: all three, then one quick
 * game (Hot Take or Fake Out) as round 4.
 */
export function planRounds(games: MiniGameId[], total: number, rand: () => number): MiniGameId[] {
  const rounds: MiniGameId[] = [];
  while (rounds.length < total && games.length) {
    const cycle = rounds.length
      ? [...shuffle(games.filter((g) => !LONG_GAMES.includes(g)), rand), ...shuffle(games.filter((g) => LONG_GAMES.includes(g)), rand)]
      : shuffle(games, rand);
    if (cycle.length > 1 && cycle[0] === rounds[rounds.length - 1]) [cycle[0], cycle[1]] = [cycle[1], cycle[0]];
    rounds.push(...cycle);
  }
  return rounds.slice(0, total);
}

export class GameEngine {
  private game: GameState | null = null;
  private mg: MiniGameHost | null = null;
  private timer: number | undefined;
  private botTimers: number[] = [];
  private finishing = false;
  private itemDurationMs = 0;
  private ctx: MiniGameContext;

  constructor(private host: EngineHost) {
    this.ctx = { players: () => host.players(), settings: () => host.settings(), rand: Math.random };
  }

  get state() {
    return this.game;
  }

  start() {
    this.clearTimers();
    // `?only=fakeout` (or a comma list) plays just those mini-games: handy for testing one game.
    const only = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('only')?.split(',') : undefined;
    const pick = readyGames().filter((id) => !only || only.includes(id));
    const rounds = only && pick.length ? shuffle(pick, Math.random) : planRounds(readyGames(), ROUNDS, Math.random);
    const players = this.host.players().map((p) => ({ ...p, score: 0 }));
    this.game = {
      rounds,
      roundIndex: 0,
      step: 'intro',
      stepKey: '',
      timer: null,
      round: null,
      roundPoints: {},
      scoresBefore: {},
    };
    this.host.commit(this.game, players);
    this.beginRound();
  }

  stop() {
    this.clearTimers();
    this.game = null;
    this.mg = null;
  }

  /** VIP "Play again": same players, scores reset, straight into a new game. */
  playAgain() {
    this.start();
  }

  input(msg: InputMsg) {
    const g = this.game;
    if (!g || !this.mg || g.step !== 'play' || this.finishing) return;
    if (msg.game !== this.mg.id || msg.item !== this.mg.itemIndex) return;
    if (!this.mg.input(msg.playerId, msg.data, !!msg.auto)) return;
    this.refresh();
    this.checkAllIn();
  }

  /** Players joined/left/reconnected: someone leaving may mean everyone left is done. */
  playersChanged() {
    if (this.game?.step === 'play') {
      this.refresh();
      this.checkAllIn();
    }
  }

  // ---------------- flow ----------------

  private beginRound() {
    const g = this.game!;
    const id = g.rounds[g.roundIndex];
    const factory = FACTORIES[id];
    if (!factory) throw new Error(`Mini-game ${id} is not implemented`);
    this.mg = factory(this.ctx);
    g.roundPoints = {};
    g.scoresBefore = Object.fromEntries(this.host.players().map((p) => [p.id, p.score]));
    this.itemDurationMs = this.mg.nextItem().durationMs; // item 0 is ready during the intro
    this.setStep('intro', TIMING.introMs, () => this.startPlay(true));
  }

  private startPlay(firstItem = false) {
    const mg = this.mg!;
    const durationMs = firstItem ? this.itemDurationMs : mg.nextItem().durationMs;
    this.finishing = false;
    this.setStep('play', durationMs + TIMING.autoGraceMs, () => this.endPlay(), durationMs);
    this.scheduleBots();
  }

  private endPlay() {
    if (this.finishing || !this.mg || !this.game) return;
    this.clearBots();
    const next = this.mg.nextStage?.();
    if (next) {
      // Same item, next stage (e.g. Fake Out: writing → voting).
      this.setStep('play', next.durationMs + TIMING.autoGraceMs, () => this.endPlay(), next.durationMs);
      this.scheduleBots();
      return;
    }
    this.finishing = true;
    const points = this.mg.finishItem();
    const g = this.game;
    for (const [id, p] of Object.entries(points)) g.roundPoints[id] = (g.roundPoints[id] ?? 0) + p;
    const players = this.host.players().map((p) => ({ ...p, score: p.score + (points[p.id] ?? 0) }));
    this.host.commit(g, players);
    this.setStep('reveal', this.mg.revealMs(), () => {
      if (this.mg!.hasMoreItems()) this.startPlay();
      else this.showScores();
    });
  }

  private showScores() {
    this.setStep('scores', TIMING.scoresMs, () => {
      const g = this.game!;
      if (g.roundIndex < g.rounds.length - 1) {
        g.roundIndex++;
        this.beginRound();
      } else {
        this.mg = null;
        this.setStep('finale', 0, null);
      }
    });
  }

  private checkAllIn() {
    if (this.game?.step === 'play' && !this.finishing && this.mg?.allIn()) {
      clearTimeout(this.timer);
      this.timer = window.setTimeout(() => this.endPlay(), TIMING.allInDelayMs);
    }
  }

  /**
   * Enter a step. `durationMs` is how long until `next` runs; `shownMs` is what the on-screen
   * timer counts down from (play steps hide the auto-submit grace period).
   */
  private setStep(step: GameStep, durationMs: number, next: (() => void) | null, shownMs = durationMs) {
    const g = this.game!;
    clearTimeout(this.timer);
    if (SPEED !== 1) {
      // Fast mode leaves reveals alone: their animations are timed.
      if (step !== 'reveal') {
        durationMs *= SPEED;
        shownMs *= SPEED;
      }
    }
    g.step = step;
    g.stepKey = `${g.roundIndex}:${this.mg?.itemIndex ?? 0}:${this.mg?.stage ?? 0}:${step}`;
    g.timer = shownMs > 0 ? { totalMs: shownMs, endsAt: Date.now() + shownMs, remainingMs: shownMs } : null;
    this.refresh();
    if (next) this.timer = window.setTimeout(next, durationMs);
  }

  private refresh() {
    const g = this.game;
    if (!g) return;
    g.round = this.mg ? this.mg.publicState() : g.round;
    this.host.commit({ ...g });
  }

  private scheduleBots() {
    this.clearBots();
    const mg = this.mg!;
    for (const bot of this.host.players().filter((p) => p.bot)) {
      const delay = (TIMING.botMinMs + Math.random() * (TIMING.botMaxMs - TIMING.botMinMs)) * SPEED;
      this.botTimers.push(
        window.setTimeout(() => {
          const data = mg.botInput(bot.id);
          if (data !== null) this.input({ playerId: bot.id, game: mg.id, item: mg.itemIndex, data });
        }, delay),
      );
    }
  }

  private clearBots() {
    this.botTimers.forEach((t) => clearTimeout(t));
    this.botTimers = [];
  }

  private clearTimers() {
    clearTimeout(this.timer);
    this.clearBots();
  }
}
