import content from '../../content/fakeout.json';
import { isRude } from '../../lib/nameFilter';
import type { MiniGameContext, MiniGameHost } from '../miniGame';
import { shuffle } from '../miniGame';
import type { FakeOutOption, FakeOutPublic, FakeOutReject, FakeOutRevealOption, FakeOutStage } from '../types';

export const FAKEOUT_ITEMS = 2;
export const FAKEOUT_POINTS = { truth: 500, perFooled: 250 };
export const FAKE_MAX = 32;
/** Words the name filter blocks that are fine inside a silly fake answer. */
const FAKE_ALLOW = ['poop', 'die', 'weed', 'crap'];

interface Fact {
  id: string;
  kid: boolean;
  text: string;
  answer: string;
  alts: string[];
  lies: string[];
}
const ALL: Fact[] = content.facts;
const used = new Set<string>();

/** Comparison key: lowercase, no accents/punctuation/articles, no plural "s". */
export function answerKey(s: string) {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/)
    .filter((w) => w && !['a', 'an', 'the'].includes(w))
    .map((w) => (w.length > 3 ? w.replace(/(es|s)$/, '') : w))
    .join('');
}

export function cleanFake(raw: string) {
  return raw.replace(/[^\p{L}\p{N} '\-.,!?&]/gu, '').replace(/\s+/g, ' ').trim().slice(0, FAKE_MAX);
}

/** Pure scoring, exported for tests. `votes` maps voter → option id. */
export function scoreFakeOut(options: FakeOutRevealOption[], votes: Map<string, string>) {
  const points: Record<string, number> = {};
  const add = (id: string, p: number) => (points[id] = (points[id] ?? 0) + p);
  for (const [voter, optionId] of votes) {
    const o = options.find((x) => x.id === optionId);
    if (!o) continue;
    o.voters.push(voter);
    if (o.truth) add(voter, FAKEOUT_POINTS.truth);
    else for (const a of o.authors) if (a !== voter) add(a, FAKEOUT_POINTS.perFooled);
  }
  return points;
}

export class FakeOutHost implements MiniGameHost {
  readonly id = 'fakeout' as const;
  itemIndex = -1;
  private stageName: FakeOutStage = 'write';
  private facts: Fact[] = [];
  private fakes = new Map<string, string>(); // player → fake text
  private rejected: FakeOutPublic['rejected'] = {};
  private options: FakeOutRevealOption[] = []; // built when voting starts
  private votes = new Map<string, string>();
  private reveal: FakeOutPublic['reveal'] = null;

  constructor(private ctx: MiniGameContext) {
    const kid = ctx.settings().kidMode;
    let pool = ALL.filter((f) => !kid || f.kid);
    if (pool.filter((f) => !used.has(f.id)).length < FAKEOUT_ITEMS) pool.forEach((f) => used.delete(f.id));
    pool = shuffle(pool.filter((f) => !used.has(f.id)), ctx.rand);
    this.facts = pool.slice(0, FAKEOUT_ITEMS);
    this.facts.forEach((f) => used.add(f.id));
  }

  get stage() {
    return this.stageName === 'write' ? 0 : 1;
  }
  private get fact() {
    return this.facts[this.itemIndex];
  }
  private relaxed() {
    return this.ctx.settings().timer === 'relaxed';
  }

  nextItem() {
    this.itemIndex++;
    this.stageName = 'write';
    this.fakes.clear();
    this.rejected = {};
    this.options = [];
    this.votes.clear();
    this.reveal = null;
    return { durationMs: this.relaxed() ? 70_000 : 45_000 };
  }

  nextStage() {
    if (this.stageName !== 'write') return null;
    this.stageName = 'vote';
    this.buildOptions();
    return { durationMs: this.relaxed() ? 40_000 : 25_000 };
  }

  private isTruth(key: string) {
    const f = this.fact;
    return [f.answer, ...f.alts].some((a) => answerKey(a) === key);
  }

  input(playerId: string, data: unknown, auto: boolean) {
    if (!this.ctx.players().some((p) => p.id === playerId) || this.reveal) return false;
    const d = data as { stage?: string; text?: unknown; option?: unknown };
    if (d?.stage !== this.stageName) return false; // a late message from the previous stage

    if (this.stageName === 'write') {
      if (this.fakes.has(playerId)) return true;
      const text = cleanFake(String(d.text ?? ''));
      const key = answerKey(text);
      const why: FakeOutReject | null = !key ? 'empty' : this.isTruth(key) ? 'truth' : isRude(text, FAKE_ALLOW) ? 'rude' : null;
      if (why) {
        // Time's up and it was no good: they just sit this one out.
        if (!auto) this.rejected[playerId] = { why, n: (this.rejected[playerId]?.n ?? 0) + 1 };
        return true; // state changed (or nothing to do); the phone sees `rejected`
      }
      this.fakes.set(playerId, text);
      return true;
    }

    if (this.votes.has(playerId)) return true;
    const option = String(d.option ?? '');
    const o = this.options.find((x) => x.id === option);
    if (!o || o.authors.includes(playerId)) return false; // can't vote for your own fake
    this.votes.set(playerId, option);
    return true;
  }

  private buildOptions() {
    const f = this.fact;
    const groups = new Map<string, { text: string; authors: string[] }>();
    for (const [pid, text] of this.fakes) {
      const k = answerKey(text);
      const g = groups.get(k);
      if (g) g.authors.push(pid);
      else groups.set(k, { text, authors: [pid] });
    }
    const opts: Omit<FakeOutRevealOption, 'id'>[] = [...groups.values()].map((g) => ({ ...g, truth: false, house: false, voters: [] }));
    // House fakes: always one (so nobody can work out the truth by elimination), and enough for 3 fakes total.
    const lies = shuffle(f.lies.filter((l) => !groups.has(answerKey(l))), this.ctx.rand);
    const houseCount = Math.max(1, 3 - opts.length);
    for (const text of lies.slice(0, houseCount)) opts.push({ text, authors: [], truth: false, house: true, voters: [] });
    opts.push({ text: f.answer, authors: [], truth: true, house: false, voters: [] });
    this.options = shuffle(opts, this.ctx.rand).map((o, i) => ({ ...o, id: `o${i}` }));
  }

  private votersLeft() {
    // Everyone who's here and has something to vote for.
    return this.ctx.players().filter((p) => (p.connected || p.bot) && this.options.some((o) => !o.authors.includes(p.id)));
  }

  allIn() {
    if (this.stageName === 'write') return this.ctx.players().every((p) => this.fakes.has(p.id) || (!p.connected && !p.bot));
    return this.votersLeft().every((p) => this.votes.has(p.id));
  }

  finishItem() {
    const options = this.options.map((o) => ({ ...o, voters: [] as string[] }));
    const points = scoreFakeOut(options, this.votes);
    const fakes = options.filter((o) => !o.truth);
    const fooled = fakes.filter((o) => o.voters.length).sort((a, b) => a.voters.length - b.voters.length);
    const ignored = fakes.filter((o) => !o.voters.length && !o.house);
    const truth = options.filter((o) => o.truth);
    this.reveal = { answer: this.fact.answer, options: [...fooled, ...ignored, ...truth], points };
    return points;
  }

  revealMs() {
    const fooled = this.reveal?.options.filter((o) => !o.truth && o.voters.length).length ?? 0;
    return fakeOutRevealMs(fooled);
  }

  hasMoreItems() {
    return this.itemIndex < this.facts.length - 1;
  }

  publicState(): FakeOutPublic {
    const voting = this.stageName === 'vote' && !this.reveal;
    const own: Record<string, string> = {};
    for (const o of this.options) for (const a of o.authors) own[a] = o.id;
    return {
      game: 'fakeout',
      item: this.itemIndex,
      total: this.facts.length,
      stage: this.stageName,
      text: this.fact.text,
      locked: this.stageName === 'write' ? [...this.fakes.keys()] : [...this.votes.keys()],
      rejected: this.stageName === 'write' ? Object.fromEntries(Object.entries(this.rejected).filter(([id]) => !this.fakes.has(id))) : {},
      options: voting || this.reveal ? this.options.map(({ id, text }): FakeOutOption => ({ id, text })) : [],
      own,
      reveal: this.reveal,
    };
  }

  botInput(botId: string) {
    if (this.stageName === 'write') {
      const taken = new Set([...this.fakes.values()].map(answerKey));
      const lie = this.fact.lies.find((l) => !taken.has(answerKey(l))) ?? `${['sparkly', 'secret', 'tiny', 'giant'][Math.floor(this.ctx.rand() * 4)]} socks`;
      return { stage: 'write', text: lie };
    }
    const choices = this.options.filter((o) => !o.authors.includes(botId));
    const truth = choices.find((o) => o.truth);
    const pick = truth && this.ctx.rand() < 0.35 ? truth : choices[Math.floor(this.ctx.rand() * choices.length)];
    return pick ? { stage: 'vote', option: pick.id } : null;
  }
}

/** Reveal timing, shared with the TV animation: intro, one beat per fake that fooled someone, then the truth. */
export const FAKEOUT_REVEAL = { leadMs: 1500, perFakeMs: 3200, truthMs: 6500 };
export function fakeOutRevealMs(fooled: number) {
  return FAKEOUT_REVEAL.leadMs + fooled * FAKEOUT_REVEAL.perFakeMs + FAKEOUT_REVEAL.truthMs;
}
