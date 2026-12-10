import { AssetImg } from '../../components/AssetImg';
import type { PlayerPublic } from '../../net/protocol';
import type { BluffOption, BluffReveal, BluffRevealOption } from '../types';
import { BLUFF_REVEAL } from './bluff';

export const playerNames = (players: PlayerPublic[], ids: string[]) =>
  ids.map((id) => players.find((p) => p.id === id)?.name ?? 'Someone').join(' & ');

/** Vote stage: the answer cards, dealt in. */
export function BluffCards({ options, class: cls = '' }: { options: BluffOption[]; class?: string }) {
  return (
    <div class={`fo-grid n${options.length} ${cls}`}>
      {options.map((o, i) => (
        <div class="fo-card" key={o.id} style={{ animationDelay: `${i * 0.08}s` }}>
          <AssetImg id="card_frame" alt="" class="fo-card-frame" />
          <span>{o.text}</span>
        </div>
      ))}
    </div>
  );
}

/** When the truth lands in the reveal (seconds), for anything else timed to it. */
export function truthAt(rev: BluffReveal) {
  const fooled = rev.options.filter((o) => !o.truth && o.voters.length).length;
  return (BLUFF_REVEAL.leadMs + fooled * BLUFF_REVEAL.perFakeMs) / 1000;
}

/**
 * Reveal, all timed in CSS from `--t`: each fake that fooled someone gets its moment
 * (fewest votes first), then the truth lands last.
 */
export function BluffRevealGrid({ rev, players, stamp, class: cls = '' }: {
  rev: BluffReveal;
  players: PlayerPublic[];
  stamp: (o: BluffRevealOption) => string;
  class?: string;
}) {
  const fooled = rev.options.filter((o) => !o.truth && o.voters.length);
  const tTruth = truthAt(rev);
  const timeOf = (o: BluffRevealOption) => {
    const i = fooled.indexOf(o);
    return i >= 0 ? (BLUFF_REVEAL.leadMs + i * BLUFF_REVEAL.perFakeMs) / 1000 : tTruth;
  };
  return (
    <div class={`fo-grid reveal n${rev.options.length} ${cls}`}>
      {rev.options.map((o) => {
        const kind = o.truth ? 'truth' : o.voters.length ? 'fooled' : 'ignored';
        return (
          <div class={`fo-rcell ${kind}`} key={o.id} style={{ ['--t' as string]: `${timeOf(o)}s` }}>
            <div class="fo-card">
              <AssetImg id="card_frame" alt="" class="fo-card-frame" />
              <span>{o.text}</span>
              {o.truth && <AssetImg id="sparkle" alt="" class="fo-sparkle" />}
            </div>
            <div class="fo-voters">
              {o.voters.map((id, i) => {
                const p = players.find((x) => x.id === id);
                return p ? <AssetImg id={p.avatar} alt={p.name} key={id} style={{ animationDelay: `calc(var(--t) + ${0.4 + i * 0.15}s)` }} /> : null;
              })}
            </div>
            <div class="fo-stamp">{stamp(o)}</div>
          </div>
        );
      })}
    </div>
  );
}
