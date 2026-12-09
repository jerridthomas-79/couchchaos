import { AssetImg } from '../../components/AssetImg';
import type { PlayerPublic } from '../../net/protocol';
import type { FakeOutPublic, FakeOutRevealOption } from '../types';
import { HostTopBar } from '../views/HostTopBar';
import { LockedRow } from '../views/LockedRow';
import { FAKEOUT_POINTS, FAKEOUT_REVEAL } from './host';

const names = (players: PlayerPublic[], ids: string[]) =>
  ids.map((id) => players.find((p) => p.id === id)?.name ?? 'Someone').join(' & ');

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
      <div class={`fo-grid n${r.options.length}`}>
        {r.options.map((o, i) => (
          <div class="fo-card" key={o.id} style={{ animationDelay: `${i * 0.08}s` }}>
            <AssetImg id="card_frame" alt="" class="fo-card-frame" />
            <span>{o.text}</span>
          </div>
        ))}
      </div>
      <p class="fo-howto low">One of these is true. Pick it on your phone! (You can’t pick your own.)</p>
      <LockedRow players={players} locked={r.locked} />
    </div>
  );
}

/**
 * Reveal, all timed in CSS from `--t`: each fake that fooled someone gets its moment
 * (fewest votes first), then the truth lands last.
 */
export function FakeOutHostReveal({ r, players }: { r: FakeOutPublic; players: PlayerPublic[] }) {
  const rev = r.reveal;
  if (!rev) return null;
  const sec = (ms: number) => ms / 1000;
  const fooled = rev.options.filter((o) => !o.truth && o.voters.length);
  const truthAt = sec(FAKEOUT_REVEAL.leadMs + fooled.length * FAKEOUT_REVEAL.perFakeMs);
  const timeOf = (o: FakeOutRevealOption) => {
    const i = fooled.indexOf(o);
    return i >= 0 ? sec(FAKEOUT_REVEAL.leadMs + i * FAKEOUT_REVEAL.perFakeMs) : truthAt;
  };

  return (
    <div class="fo fo-reveal">
      <HostTopBar title="Fake Out" sub={`Fact ${r.item + 1} of ${r.total}`} deadline={null} totalMs={0} />
      <h1 class="fo-fact small">
        <Fact text={r.text} answer={rev.answer} fillAt={truthAt} />
      </h1>
      <div class={`fo-grid reveal n${rev.options.length}`}>
        {rev.options.map((o) => {
          const kind = o.truth ? 'truth' : o.voters.length ? 'fooled' : 'ignored';
          return (
            <div class={`fo-rcell ${kind}`} key={o.id} style={{ ['--t' as string]: `${timeOf(o)}s` }}>
              <div class="fo-card">
                <AssetImg id="card_frame" alt="" class="fo-card-frame" />
                <span>{o.text}</span>
              </div>
              <div class="fo-voters">
                {o.voters.map((id, i) => {
                  const p = players.find((x) => x.id === id);
                  return p ? <AssetImg id={p.avatar} alt={p.name} key={id} style={{ animationDelay: `calc(var(--t) + ${0.4 + i * 0.15}s)` }} /> : null;
                })}
              </div>
              <div class="fo-stamp">
                {o.truth
                  ? o.voters.length
                    ? `THE TRUTH! +${FAKEOUT_POINTS.truth} each`
                    : 'THE TRUTH! Nobody found it!'
                  : o.house
                    ? 'Fake from the game'
                    : o.voters.length
                      ? `${names(players, o.authors)} +${FAKEOUT_POINTS.perFooled * o.voters.length}`
                      : `${names(players, o.authors)} fooled nobody`}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
