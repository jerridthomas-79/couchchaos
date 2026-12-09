import { useEffect, useRef, useState } from 'preact/hooks';
import { AssetImg } from '../../components/AssetImg';
import type { PhoneController } from '../../phone/phoneController';
import type { PlayerPublic } from '../../net/protocol';
import type { FakeOutPublic } from '../types';
import { FAKE_MAX, cleanFake } from './host';
import { Fact } from './HostViews';

const REJECT_TEXT = {
  truth: 'Whoa, that’s actually the real answer! Shh… write a fake one.',
  rude: 'Keep it family-friendly! Try another.',
  empty: 'Type a fake answer first.',
};

function Waiting({ r, players, big, title }: { r: FakeOutPublic; players: PlayerPublic[]; big: string; title: string }) {
  const waiting = players.filter((p) => !r.locked.includes(p.id) && p.connected).length;
  return (
    <div class="ph-stack ph-locked">
      <div class="fo-ph-mine">{big}</div>
      <h1 class="ph-title">{title}</h1>
      <p class="ph-note">{waiting > 0 ? `Waiting for ${waiting} more…` : 'Everyone’s in!'}</p>
      <p class="ph-hint ph-center">Look at the TV</p>
    </div>
  );
}

export function FakeOutPhonePlay({ ctl, r, me, players, stepKey, deadline }: {
  ctl: PhoneController; r: FakeOutPublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; deadline: number | null;
}) {
  return r.stage === 'write' ? (
    <FakeOutWrite ctl={ctl} r={r} me={me} players={players} stepKey={stepKey} deadline={deadline} />
  ) : (
    <FakeOutVote ctl={ctl} r={r} me={me} players={players} stepKey={stepKey} />
  );
}

function FakeOutWrite({ ctl, r, me, players, stepKey, deadline }: {
  ctl: PhoneController; r: FakeOutPublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; deadline: number | null;
}) {
  const [text, setText] = useState('');
  const textRef = useRef(text);
  textRef.current = text;
  const rejected = r.rejected[me.id];
  const locked = r.locked.includes(me.id);
  const sent = ctl.v.submittedFor === stepKey;
  // The host bounced our fake (each bounce bumps `n`): show why and let them try again.
  const [handled, setHandled] = useState(0);
  useEffect(() => {
    if (rejected && rejected.n !== handled) {
      setHandled(rejected.n);
      ctl.clearSubmitted();
    }
  }, [rejected?.n]);
  const bounced = rejected && rejected.n === handled && !sent ? rejected.why : null;

  const send = (auto = false) => {
    const t = cleanFake(textRef.current);
    if (!t) return;
    ctl.submit('fakeout', r.item, { stage: 'write', text: t }, auto);
  };

  // Time's up: send whatever they've typed.
  useEffect(() => {
    if (deadline === null || locked) return;
    const t = setTimeout(() => send(true), Math.max(0, deadline - Date.now() - 250));
    return () => clearTimeout(t);
  }, [deadline, locked, stepKey]);

  if (locked || sent) return <Waiting r={r} players={players} big={`“${cleanFake(text) || '…'}”`} title="Fake locked in!" />;

  return (
    <form
      class="ph-stack fo-write"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div class="ht-phone-tag">Write a fake answer</div>
      <p class="fo-ph-fact">
        <Fact text={r.text} />
      </p>
      <input
        class="ph-input fo-input"
        value={text}
        maxLength={FAKE_MAX}
        placeholder="Something that sounds true…"
        autoComplete="off"
        autoCorrect="on"
        enterKeyHint="done"
        onInput={(e) => setText(e.currentTarget.value.slice(0, FAKE_MAX))}
        aria-label="Your fake answer"
      />
      {bounced ? <div class="ph-error">{REJECT_TEXT[bounced]}</div> : null}
      <button class="btn btn-big" type="submit" disabled={!cleanFake(text)}>Lock in my fake</button>
    </form>
  );
}

function FakeOutVote({ ctl, r, me, players, stepKey }: { ctl: PhoneController; r: FakeOutPublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string }) {
  const [picked, setPicked] = useState('');
  const mine = r.own[me.id];
  const choices = r.options.filter((o) => o.id !== mine);
  const locked = r.locked.includes(me.id) || ctl.v.submittedFor === stepKey;
  if (locked) {
    const text = r.options.find((o) => o.id === picked)?.text;
    return <Waiting r={r} players={players} big={text ? `“${text}”` : '✓'} title="Vote locked in!" />;
  }
  return (
    <div class="ph-stack fo-vote">
      <div class="ht-phone-tag">Which one is the truth?</div>
      <div class={`fo-choices n${choices.length}`}>
        {choices.map((o) => (
          <button
            class="fo-choice"
            key={o.id}
            onClick={() => {
              setPicked(o.id);
              ctl.submit('fakeout', r.item, { stage: 'vote', option: o.id });
            }}
          >
            {o.text}
          </button>
        ))}
      </div>
      {mine && <p class="ph-hint ph-center">Your fake is hidden from you</p>}
    </div>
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
