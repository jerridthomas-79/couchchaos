import { UsedPrompts } from '../../lib/usedPrompts';
import content from '../../content/doodledash.json';
import type { MiniGameContext, MiniGameHost } from '../miniGame';
import { shuffle } from '../miniGame';
import { BluffRound, FAKE_MAX, answerKey, bluffRevealMs } from '../shared/bluff';
import type { DoodlePublic, DoodleStage } from '../types';

export const DOODLE_POINTS = { truth: 400, perFooled: 150, artistPerCorrect: 200 };
/** Drawings arrive as PNG data URLs; the phone keeps them under ~100 KB. */
export const DOODLE_MAX_CHARS = 140_000;
const PNG_URL = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

interface Prompt {
  id: string;
  kid: boolean;
  text: string;
}
const ALL: Prompt[] = content.prompts;
const used = new UsedPrompts('couchchaos.used.doodledash');

/**
 * Drawings live only on the host (they're too big to rebroadcast with every state update).
 * The TV view reads them from here by artist id.
 */
export const doodleImages = new Map<string, string>();

export class DoodleHost implements MiniGameHost {
  readonly id = 'doodledash' as const;
  itemIndex = -1;
  private stageName: DoodleStage = 'draw';
  private prompts = new Map<string, string>(); // player → secret prompt
  private spare: string[] = []; // unused prompts, for the game's own fake titles
  private order: string[] = []; // artists, in showing order
  private bluff: BluffRound;
  private reveal: DoodlePublic['reveal'] = null;

  constructor(private ctx: MiniGameContext) {
    doodleImages.clear();
    const kid = ctx.settings().kidMode;
    const players = ctx.players();
    let pool = ALL.filter((p) => !kid || p.kid);
    if (pool.filter((p) => !used.has(p.id)).length < players.length) pool.forEach((p) => used.delete(p.id));
    pool = shuffle(pool.filter((p) => !used.has(p.id)), ctx.rand);
    players.forEach((p, i) => {
      const prompt = pool[i % pool.length];
      used.add(prompt.id);
      this.prompts.set(p.id, prompt.text);
    });
    // Fake titles from the game have to fit the same length limit players type within.
    this.spare = pool.slice(players.length).map((p) => p.text).filter((t) => t.length <= FAKE_MAX);
    this.bluff = new BluffRound(ctx.rand);
  }

  get stage() {
    return ['draw', 'title', 'vote'].indexOf(this.stageName);
  }
  private get artistId() {
    return this.order[this.itemIndex] ?? '';
  }
  private relaxed() {
    return this.ctx.settings().timer === 'relaxed';
  }
  private titleMs() {
    return this.relaxed() ? 60_000 : 40_000;
  }

  nextItem() {
    if (this.itemIndex < 0) {
      this.itemIndex = 0;
      this.stageName = 'draw';
      return { durationMs: this.relaxed() ? 90_000 : 60_000 };
    }
    this.itemIndex++;
    this.startTitles();
    return { durationMs: this.titleMs() };
  }

  private startTitles() {
    this.stageName = 'title';
    this.bluff = new BluffRound(this.ctx.rand);
    this.reveal = null;
  }

  nextStage() {
    if (this.stageName === 'draw') {
      this.order = shuffle([...doodleImages.keys()], this.ctx.rand);
      if (!this.order.length) return null; // nobody drew anything
      this.startTitles();
      return { durationMs: this.titleMs() };
    }
    if (this.stageName === 'title') {
      this.stageName = 'vote';
      this.bluff.startVoting(this.prompts.get(this.artistId) ?? '', this.spare);
      return { durationMs: this.relaxed() ? 40_000 : 25_000 };
    }
    return null;
  }

  input(playerId: string, data: unknown, auto: boolean) {
    if (!this.ctx.players().some((p) => p.id === playerId) || this.reveal) return false;
    const d = data as { stage?: string; image?: unknown; text?: unknown; option?: unknown };
    if (d?.stage !== this.stageName) return false; // a late message from the previous stage
    if (this.stageName === 'draw') {
      if (doodleImages.has(playerId)) return true;
      const img = String(d.image ?? '');
      if (img.length > DOODLE_MAX_CHARS || !PNG_URL.test(img)) return false;
      doodleImages.set(playerId, img);
      return true;
    }
    if (playerId === this.artistId) return false; // the artist sits out titles and votes
    if (this.stageName === 'title') return this.bluff.write(playerId, d.text, auto, [this.prompts.get(this.artistId) ?? '']);
    return this.bluff.vote(playerId, d.option);
  }

  private here() {
    return this.ctx.players().filter((p) => p.connected || p.bot);
  }

  allIn() {
    if (this.stageName === 'draw') return this.here().every((p) => doodleImages.has(p.id));
    const others = this.here().filter((p) => p.id !== this.artistId);
    if (this.stageName === 'title') return others.every((p) => this.bluff.fakes.has(p.id));
    return others.filter((p) => this.bluff.canVote(p.id)).every((p) => this.bluff.votes.has(p.id));
  }

  finishItem() {
    if (!this.order.length) {
      this.reveal = { answer: '', options: [], points: {}, artistPoints: 0, empty: true };
      return {};
    }
    const rev = this.bluff.finish(this.prompts.get(this.artistId) ?? '', DOODLE_POINTS);
    const correct = rev.options.find((o) => o.truth)?.voters.length ?? 0;
    const artistPoints = correct * DOODLE_POINTS.artistPerCorrect;
    if (artistPoints) rev.points[this.artistId] = (rev.points[this.artistId] ?? 0) + artistPoints;
    this.reveal = { ...rev, artistPoints };
    return rev.points;
  }

  revealMs() {
    return this.reveal?.empty ? 5000 : bluffRevealMs(this.reveal) + 1000;
  }

  hasMoreItems() {
    return this.itemIndex < this.order.length - 1;
  }

  publicState(): DoodlePublic {
    const drawing = this.stageName === 'draw';
    const bluff = this.bluff.publicFields(!!this.reveal);
    return {
      game: 'doodledash',
      item: this.itemIndex,
      total: this.order.length || this.prompts.size,
      stage: this.stageName,
      prompts: drawing ? Object.fromEntries(this.prompts) : {},
      drawn: [...doodleImages.keys()],
      artistId: drawing ? '' : this.artistId,
      ...bluff,
      locked: drawing ? [...doodleImages.keys()] : bluff.locked,
      reveal: this.reveal,
    };
  }

  botInput(botId: string) {
    if (this.stageName === 'draw') return { stage: 'draw', image: botScribble(this.ctx.rand) };
    if (botId === this.artistId) return null;
    if (this.stageName === 'title') {
      const taken = new Set([...this.bluff.fakes.values()].map(answerKey));
      const pick = shuffle(this.spare, this.ctx.rand).find((t) => !taken.has(answerKey(t)));
      return pick ? { stage: 'title', text: pick } : null;
    }
    const option = this.bluff.botVote(botId, this.ctx.rand);
    return option ? { stage: 'vote', option } : null;
  }
}

/** Dev bots: a few random squiggles, as a small PNG. */
function botScribble(rand: () => number) {
  const c = document.createElement('canvas');
  c.width = c.height = 240;
  const g = c.getContext('2d')!;
  g.fillStyle = '#FFF4E0';
  g.fillRect(0, 0, 240, 240);
  g.lineCap = g.lineJoin = 'round';
  for (const color of ['#1B1530', '#FF4F9A', '#3FA9F5']) {
    g.strokeStyle = color;
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(30 + rand() * 180, 30 + rand() * 180);
    for (let i = 0; i < 4; i++) g.quadraticCurveTo(rand() * 240, rand() * 240, 30 + rand() * 180, 30 + rand() * 180);
    g.stroke();
  }
  return c.toDataURL('image/png');
}
