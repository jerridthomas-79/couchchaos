// Shared "write a fake answer, then find the real one" logic (Fake Out, Doodle Dash titles).
import { isRude } from '../../lib/nameFilter';
import { shuffle } from '../miniGame';
import type { BluffPublic, BluffReject, BluffReveal, BluffRevealOption } from '../types';

export const FAKE_MAX = 32;
/** Words the name filter blocks that are fine inside a silly fake answer. */
const FAKE_ALLOW = ['poop', 'die', 'weed', 'crap'];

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

export interface BluffPoints {
  /** Each voter who finds the truth. */
  truth: number;
  /** Each author, per player their fake fooled. */
  perFooled: number;
}

/** Pure scoring, exported for tests. `votes` maps voter → option id; fills in `voters`. */
export function scoreBluff(options: BluffRevealOption[], votes: Map<string, string>, pts: BluffPoints) {
  const points: Record<string, number> = {};
  const add = (id: string, p: number) => (points[id] = (points[id] ?? 0) + p);
  for (const [voter, optionId] of votes) {
    const o = options.find((x) => x.id === optionId);
    if (!o) continue;
    o.voters.push(voter);
    if (o.truth) add(voter, pts.truth);
    else for (const a of o.authors) if (a !== voter) add(a, pts.perFooled);
  }
  return points;
}

/** One write → vote → reveal cycle. */
export class BluffRound {
  readonly fakes = new Map<string, string>(); // player → fake text
  private rejected: BluffPublic['rejected'] = {};
  options: BluffRevealOption[] = [];
  readonly votes = new Map<string, string>();
  voting = false;

  constructor(private rand: () => number) {}

  /**
   * A typed fake. Returns false only for messages that make no sense; bounced fakes
   * (too true, rude, empty) return true and show up in `rejected` for the phone.
   */
  write(playerId: string, raw: unknown, auto: boolean, truths: string[]) {
    if (this.voting) return false;
    if (this.fakes.has(playerId)) return true; // first fake wins (retries are fine)
    const text = cleanFake(String(raw ?? ''));
    const key = answerKey(text);
    const why: BluffReject | null = !key ? 'empty' : truths.some((t) => answerKey(t) === key) ? 'truth' : isRude(text, FAKE_ALLOW) ? 'rude' : null;
    if (why) {
      // Time's up and it was no good: they just sit this one out.
      if (!auto) this.rejected[playerId] = { why, n: (this.rejected[playerId]?.n ?? 0) + 1 };
      return true;
    }
    this.fakes.set(playerId, text);
    return true;
  }

  /** Close writing and deal the cards: player fakes (merged when equal), house fakes, the truth. */
  startVoting(truth: string, houseLies: string[]) {
    this.voting = true;
    const groups = new Map<string, { text: string; authors: string[] }>();
    for (const [pid, text] of this.fakes) {
      const k = answerKey(text);
      const g = groups.get(k);
      if (g) g.authors.push(pid);
      else groups.set(k, { text, authors: [pid] });
    }
    const opts: Omit<BluffRevealOption, 'id'>[] = [...groups.values()].map((g) => ({ ...g, truth: false, house: false, voters: [] }));
    // House fakes: always one (so nobody can work out the truth by elimination), and enough for 3 fakes total.
    const truthKey = answerKey(truth);
    const lies = shuffle(
      houseLies.filter((l) => !groups.has(answerKey(l)) && answerKey(l) !== truthKey),
      this.rand,
    );
    const houseCount = Math.max(1, 3 - opts.length);
    for (const text of lies.slice(0, houseCount)) opts.push({ text, authors: [], truth: false, house: true, voters: [] });
    opts.push({ text: truth, authors: [], truth: true, house: false, voters: [] });
    this.options = shuffle(opts, this.rand).map((o, i) => ({ ...o, id: `o${i}` }));
  }

  canVote(playerId: string) {
    return this.options.some((o) => !o.authors.includes(playerId));
  }

  vote(playerId: string, raw: unknown) {
    if (!this.voting) return false;
    if (this.votes.has(playerId)) return true;
    const o = this.options.find((x) => x.id === String(raw ?? ''));
    if (!o || o.authors.includes(playerId)) return false; // can't vote for your own fake
    this.votes.set(playerId, o.id);
    return true;
  }

  /** Score and order the cards for the reveal. */
  finish(answer: string, pts: BluffPoints): BluffReveal {
    const options = this.options.map((o) => ({ ...o, voters: [] as string[] }));
    const points = scoreBluff(options, this.votes, pts);
    const fakes = options.filter((o) => !o.truth);
    const fooled = fakes.filter((o) => o.voters.length).sort((a, b) => a.voters.length - b.voters.length);
    const ignored = fakes.filter((o) => !o.voters.length && !o.house);
    return { answer, options: [...fooled, ...ignored, ...options.filter((o) => o.truth)], points };
  }

  publicFields(revealed: boolean): BluffPublic {
    const own: Record<string, string> = {};
    for (const o of this.options) for (const a of o.authors) own[a] = o.id;
    return {
      locked: this.voting ? [...this.votes.keys()] : [...this.fakes.keys()],
      rejected: this.voting ? {} : Object.fromEntries(Object.entries(this.rejected).filter(([id]) => !this.fakes.has(id))),
      options: this.voting || revealed ? this.options.map(({ id, text }) => ({ id, text })) : [],
      own,
    };
  }

  /** Dev bots: a vote that finds the truth now and then. */
  botVote(botId: string, rand: () => number) {
    const choices = this.options.filter((o) => !o.authors.includes(botId));
    const truth = choices.find((o) => o.truth);
    const pick = truth && rand() < 0.35 ? truth : choices[Math.floor(rand() * choices.length)];
    return pick?.id ?? null;
  }
}

/** Reveal timing, shared with the TV animation: intro, one beat per fake that fooled someone, then the truth. */
export const BLUFF_REVEAL = { leadMs: 1500, perFakeMs: 3200, truthMs: 6500 };
export function bluffRevealMs(reveal: BluffReveal | null) {
  const fooled = reveal?.options.filter((o) => !o.truth && o.voters.length).length ?? 0;
  return BLUFF_REVEAL.leadMs + fooled * BLUFF_REVEAL.perFakeMs + BLUFF_REVEAL.truthMs;
}
