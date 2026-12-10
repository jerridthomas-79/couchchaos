import { AssetImg } from '../../components/AssetImg';
import type { PhoneController } from '../../phone/phoneController';
import type { PlayerPublic } from '../../net/protocol';
import { BluffVote, BluffWrite } from '../shared/BluffPhoneViews';
import type { FakeOutPublic } from '../types';
import { Fact } from './HostViews';

const REJECT_TEXT = {
  truth: 'Whoa, that’s actually the real answer! Shh… write a fake one.',
  rude: 'Keep it family-friendly! Try another.',
  empty: 'Type a fake answer first.',
};

export function FakeOutPhonePlay({ ctl, r, me, players, stepKey, deadline }: {
  ctl: PhoneController; r: FakeOutPublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; deadline: number | null;
}) {
  if (r.stage === 'vote')
    return <BluffVote ctl={ctl} game="fakeout" item={r.item} r={r} me={me} players={players} stepKey={stepKey} tag="Which one is the truth?" />;
  return (
    <BluffWrite
      ctl={ctl} game="fakeout" item={r.item} stage="write" r={r} me={me} players={players} stepKey={stepKey} deadline={deadline}
      tag="Write a fake answer" placeholder="Something that sounds true…" button="Lock in my fake" lockedTitle="Fake locked in!" rejectText={REJECT_TEXT}
    >
      <p class="fo-ph-fact">
        <Fact text={r.text} />
      </p>
    </BluffWrite>
  );
}

export function FakeOutPhoneReveal({ r, me }: { r: FakeOutPublic; me: PlayerPublic }) {
  const rev = r.reveal;
  if (!rev) return null;
  const pts = rev.points[me.id] ?? 0;
  const picked = rev.options.find((o) => o.voters.includes(me.id));
  const mine = rev.options.find((o) => o.authors.includes(me.id));
  const fooled = mine ? mine.voters.length : 0;
  const lines: string[] = [];
  if (picked?.truth) lines.push('You found the truth!');
  else if (picked) lines.push(`You fell for “${picked.text}”`);
  if (mine) lines.push(fooled ? `Your fake fooled ${fooled} ${fooled === 1 ? 'player' : 'players'}!` : 'Your fake fooled nobody');
  return (
    <div class="ph-stack ph-result">
      <p class="ph-note">The truth was</p>
      <div class="fo-ph-mine truth">{rev.answer}</div>
      {lines.map((l) => (
        <p class="ph-note" key={l}>{l}</p>
      ))}
      <h1 class={`ph-title ${pts ? 'win' : ''}`}>{pts ? `+${pts}!` : 'No points this time'}</h1>
      <AssetImg id={me.avatar} alt="" class="ph-result-avatar" />
    </div>
  );
}
