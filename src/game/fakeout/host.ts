import { UsedPrompts } from '../../lib/usedPrompts';
import content from '../../content/fakeout.json';
import type { MiniGameContext, MiniGameHost } from '../miniGame';
import { shuffle } from '../miniGame';
import { BluffRound, answerKey, bluffRevealMs } from '../shared/bluff';
import type { FakeOutPublic } from '../types';

export const FAKEOUT_ITEMS = 2;
export const FAKEOUT_POINTS = { truth: 500, perFooled: 250 };

interface Fact {
  id: string;
  kid: boolean;
  text: string;
  answer: string;
  alts: string[];
  lies: string[];
}
const ALL: Fact[] = content.facts;
const used = new UsedPrompts('couchchaos.used.fakeout');

export class FakeOutHost implements MiniGameHost {
  readonly id = 'fakeout' as const;
  itemIndex = -1;
  private facts: Fact[] = [];
  private bluff: BluffRound;
  private reveal: FakeOutPublic['reveal'] = null;

  constructor(private ctx: MiniGameContext) {
    const kid = ctx.settings().kidMode;
    let pool = ALL.filter((f) => !kid || f.kid);
    if (pool.filter((f) => !used.has(f.id)).length < FAKEOUT_ITEMS) pool.forEach((f) => used.delete(f.id));
    pool = shuffle(pool.filter((f) => !used.has(f.id)), ctx.rand);
    this.facts = pool.slice(0, FAKEOUT_ITEMS);
    this.facts.forEach((f) => used.add(f.id));
    this.bluff = new BluffRound(ctx.rand);
  }

  get stage() {
    return this.bluff.voting ? 1 : 0;
  }
  private get fact() {
    return this.facts[this.itemIndex];
  }
  private relaxed() {
    return this.ctx.settings().timer === 'relaxed';
  }

  nextItem() {
    this.itemIndex++;
    this.bluff = new BluffRound(this.ctx.rand);
    this.reveal = null;
    return { durationMs: this.relaxed() ? 70_000 : 45_000 };
  }

  nextStage() {
    if (this.bluff.voting) return null;
    this.bluff.startVoting(this.fact.answer, this.fact.lies);
    return { durationMs: this.relaxed() ? 40_000 : 25_000 };
  }

  input(playerId: string, data: unknown, auto: boolean) {
    if (!this.ctx.players().some((p) => p.id === playerId) || this.reveal) return false;
    const d = data as { stage?: string; text?: unknown; option?: unknown };
    if (d?.stage !== (this.bluff.voting ? 'vote' : 'write')) return false; // a late message from the previous stage
    return this.bluff.voting ? this.bluff.vote(playerId, d.option) : this.bluff.write(playerId, d.text, auto, [this.fact.answer, ...this.fact.alts]);
  }

  allIn() {
    const here = this.ctx.players().filter((p) => p.connected || p.bot);
    if (!this.bluff.voting) return here.every((p) => this.bluff.fakes.has(p.id));
    return here.filter((p) => this.bluff.canVote(p.id)).every((p) => this.bluff.votes.has(p.id));
  }

  finishItem() {
    this.reveal = this.bluff.finish(this.fact.answer, FAKEOUT_POINTS);
    return this.reveal.points;
  }

  revealMs() {
    return bluffRevealMs(this.reveal);
  }

  hasMoreItems() {
    return this.itemIndex < this.facts.length - 1;
  }

  publicState(): FakeOutPublic {
    return {
      game: 'fakeout',
      item: this.itemIndex,
      total: this.facts.length,
      stage: this.bluff.voting ? 'vote' : 'write',
      text: this.fact.text,
      ...this.bluff.publicFields(!!this.reveal),
      reveal: this.reveal,
    };
  }

  botInput(botId: string) {
    if (!this.bluff.voting) {
      const taken = new Set([...this.bluff.fakes.values()].map(answerKey));
      const lie = this.fact.lies.find((l) => !taken.has(answerKey(l))) ?? `${['sparkly', 'secret', 'tiny', 'giant'][Math.floor(this.ctx.rand() * 4)]} socks`;
      return { stage: 'write', text: lie };
    }
    const option = this.bluff.botVote(botId, this.ctx.rand);
    return option ? { stage: 'vote', option } : null;
  }
}
