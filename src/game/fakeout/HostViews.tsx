import type { PlayerPublic } from '../../net/protocol';
import type { BluffRevealOption, FakeOutPublic } from '../types';
import { BluffCards, BluffRevealGrid, playerNames, truthAt } from '../shared/BluffHostViews';
import { HostTopBar } from '../views/HostTopBar';
import { LockedRow } from '../views/LockedRow';
import { FAKEOUT_POINTS } from './host';

/** The fact with its blank; pass `answer` to fill it in. */
export function Fact({ text, answer, fillAt }: { text: string; answer?: string; fillAt?: number }) {
  const [before, after = ''] = text.split('____');
  const punct = after.match(/^\S*/)?.[0] ?? ''; // keep "____." together on one line
  return (
    <>
      {before}
      <span class="fo-nowrap">
        <span class={`fo-blank ${answer ? 'filled' : ''}`} style={fillAt !== undefined ? { ['--t' as string]: `${fillAt}s` } : undefined}>
          {answer ? <span class="fo-blank-ans">{answer}</span> : '\u00a0'}
        </span>
        {punct}
      </span>
      {after.slice(punct.length)}
    </>
  );
}

export function FakeOutHostPlay({ r, players, deadline, totalMs }: { r: FakeOutPublic; players: PlayerPublic[]; deadline: number | null; totalMs: number }) {
  const sub = `Fact ${r.item + 1} of ${r.total}`;
  if (r.stage === 'write')
    return (
      <div class="fo">
        <HostTopBar title="Fake Out" sub={`${sub} · Write a fake`} deadline={deadline} totalMs={totalMs} />
        <h1 class="fo-fact">
          <Fact text={r.text} />
        </h1>
        <p class="fo-howto">
          Write a <b>fake</b> answer on your phone that sounds true. Fool your friends!
        </p>
        <LockedRow players={players} locked={r.locked} />
      </div>
    );
  return (
    <div class="fo">
      <HostTopBar title="Fake Out" sub={`${sub} · Find the truth`} deadline={deadline} totalMs={totalMs} />
      <h1 class="fo-fact small">
        <Fact text={r.text} />
      </h1>
      <BluffCards options={r.options} />
      <p class="fo-howto low">One of these is true. Pick it on your phone! (You can’t pick your own.)</p>
      <LockedRow players={players} locked={r.locked} />
    </div>
  );
}

export function FakeOutHostReveal({ r, players }: { r: FakeOutPublic; players: PlayerPublic[] }) {
  const rev = r.reveal;
  if (!rev) return null;
  const stamp = (o: BluffRevealOption) =>
    o.truth
      ? o.voters.length
        ? `THE TRUTH! +${FAKEOUT_POINTS.truth} each`
        : 'THE TRUTH! Nobody found it!'
      : o.house
        ? 'Fake from the game'
        : o.voters.length
          ? `${playerNames(players, o.authors)} +${FAKEOUT_POINTS.perFooled * o.voters.length}`
          : `${playerNames(players, o.authors)} fooled nobody`;
  return (
    <div class="fo fo-reveal">
      <HostTopBar title="Fake Out" sub={`Fact ${r.item + 1} of ${r.total}`} deadline={null} totalMs={0} />
      <h1 class="fo-fact small">
        <Fact text={r.text} answer={rev.answer} fillAt={truthAt(rev)} />
      </h1>
      <BluffRevealGrid rev={rev} players={players} stamp={stamp} />
    </div>
  );
}
