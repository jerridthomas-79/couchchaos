import { UsedPrompts } from '../../lib/usedPrompts';
import prompts from '../../content/hottake.json';
import type { MiniGameContext, MiniGameHost } from '../miniGame';
import { shuffle } from '../miniGame';
import type { HotTakePublic } from '../types';

export const HOTTAKE_ITEMS = 3;
export const HOTTAKE_POINTS = { closest: 300, within1: 150, spotlightPerExact: 100 };

interface Prompt {
  id: string;
  kid: boolean;
  text: string;
  self: string;
  low: string;
  high: string;
}
const ALL: Prompt[] = prompts.prompts;

// Prompts already used on this TV (kept across reloads), so new games don't repeat them.
const used = new UsedPrompts('couchchaos.used.hottake');

/** Pure scoring, exported for tests. */
export function scoreHotTake(answer: number, guesses: Map<string, number>, spotlightId: string) {
  const diffs = [...guesses.entries()].map(([id, v]) => ({ id, v, d: Math.abs(v - answer) }));
  const min = diffs.length ? Math.min(...diffs.map((x) => x.d)) : Infinity;
  const points: Record<string, number> = {};
  let exact = 0;
  const out = diffs.map(({ id, v, d }) => {
    const p = d === min ? HOTTAKE_POINTS.closest : d <= 1 ? HOTTAKE_POINTS.within1 : 0;
    if (d === 0) exact++;
    points[id] = p;
    return { playerId: id, value: v, points: p };
  });
  const spotlightPoints = exact * HOTTAKE_POINTS.spotlightPerExact;
  points[spotlightId] = (points[spotlightId] ?? 0) + spotlightPoints;
  return { guesses: out, spotlightPoints, points };
}

export class HotTakeHost implements MiniGameHost {
  readonly id = 'hottake' as const;
  itemIndex = -1;
  private items: { prompt: Prompt; spotlightId: string }[] = [];
  private answers = new Map<string, number>(); // includes the spotlight's real value
  private autoAnswer = false;
  private reveal: HotTakePublic['reveal'] = null;

  constructor(private ctx: MiniGameContext) {
    const kid = ctx.settings().kidMode;
    let pool = ALL.filter((p) => !kid || p.kid);
    if (pool.filter((p) => !used.has(p.id)).length < HOTTAKE_ITEMS) pool.forEach((p) => used.delete(p.id));
    pool = shuffle(pool.filter((p) => !used.has(p.id)), ctx.rand);
    // Spotlight rotates: different players, humans first, random order.
    const players = ctx.players();
    const humans = shuffle(players.filter((p) => !p.bot), ctx.rand);
    const bots = shuffle(players.filter((p) => p.bot), ctx.rand);
    const order = [...humans, ...bots];
    for (let i = 0; i < HOTTAKE_ITEMS; i++) {
      const prompt = pool[i % pool.length];
      used.add(prompt.id);
      this.items.push({ prompt, spotlightId: order[i % order.length].id });
    }
  }

  private get cur() {
    return this.items[this.itemIndex];
  }

  /** Spotlight may have left: fall back to someone still here. */
  private spotlightId() {
    const players = this.ctx.players();
    const id = this.cur.spotlightId;
    if (players.some((p) => p.id === id)) return id;
    const fallback = players[this.itemIndex % players.length];
    if (fallback) this.cur.spotlightId = fallback.id;
    return this.cur.spotlightId;
  }

  nextItem() {
    this.itemIndex++;
    this.answers.clear();
    this.reveal = null;
    this.autoAnswer = false;
    return { durationMs: this.ctx.settings().timer === 'relaxed' ? 45_000 : 30_000 };
  }

  input(playerId: string, data: unknown) {
    if (!this.ctx.players().some((p) => p.id === playerId) || this.reveal) return false;
    if (this.answers.has(playerId)) return true; // first answer wins (retries are fine)
    const v = Number((data as { value?: unknown })?.value);
    if (!Number.isFinite(v)) return false;
    this.answers.set(playerId, Math.max(0, Math.min(10, Math.round(v))));
    return true;
  }

  allIn() {
    return this.ctx.players().every((p) => this.answers.has(p.id) || (!p.connected && !p.bot));
  }

  finishItem() {
    const spot = this.spotlightId();
    let answer = this.answers.get(spot);
    if (answer === undefined) {
      answer = Math.round(this.ctx.rand() * 10);
      this.autoAnswer = true;
    }
    const guesses = new Map([...this.answers].filter(([id]) => id !== spot));
    const r = scoreHotTake(answer, guesses, spot);
    this.reveal = { answer, auto: this.autoAnswer, guesses: r.guesses, spotlightPoints: r.spotlightPoints };
    return r.points;
  }

  revealMs() {
    return 10_000;
  }
  hasMoreItems() {
    return this.itemIndex < this.items.length - 1;
  }

  publicState(): HotTakePublic {
    const spot = this.spotlightId();
    const name = this.ctx.players().find((p) => p.id === spot)?.name ?? 'someone';
    const { prompt } = this.cur;
    return {
      game: 'hottake',
      item: this.itemIndex,
      total: this.items.length,
      spotlightId: spot,
      text: prompt.text.replace(/\{name\}/g, name),
      selfText: prompt.self,
      low: prompt.low,
      high: prompt.high,
      locked: [...this.answers.keys()],
      reveal: this.reveal,
    };
  }

  botInput() {
    return { value: Math.round(this.ctx.rand() * 10) };
  }
}
