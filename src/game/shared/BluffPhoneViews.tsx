import type { ComponentChildren } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { PhoneController } from '../../phone/phoneController';
import type { PlayerPublic } from '../../net/protocol';
import type { BluffPublic, BluffReject, MiniGameId } from '../types';
import { FAKE_MAX, cleanFake } from './bluff';

/** "Locked in" screen with a count of who we're still waiting for. */
export function Waiting({ locked, players, big, title, note }: { locked: string[]; players: PlayerPublic[]; big: string; title: string; note?: string }) {
  const waiting = players.filter((p) => !locked.includes(p.id) && p.connected).length;
  return (
    <div class="ph-stack ph-locked">
      <div class="fo-ph-mine">{big}</div>
      <h1 class="ph-title">{title}</h1>
      <p class="ph-note">{note ?? (waiting > 0 ? `Waiting for ${waiting} more…` : 'Everyone’s in!')}</p>
      <p class="ph-hint ph-center">Look at the TV</p>
    </div>
  );
}

interface WriteProps {
  ctl: PhoneController;
  game: MiniGameId;
  item: number;
  stage: string; // sent with the input so late messages from another stage are ignored
  r: BluffPublic;
  me: PlayerPublic;
  players: PlayerPublic[];
  stepKey: string;
  deadline: number | null;
  tag: string;
  placeholder: string;
  button: string;
  lockedTitle: string;
  rejectText: Record<BluffReject, string>;
  children?: ComponentChildren; // the question, shown above the field
}

/** Type a fake answer. The host may bounce it (too true, rude); then the player tries again. */
export function BluffWrite(p: WriteProps) {
  const { ctl, r, me, stepKey, deadline } = p;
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
    ctl.submit(p.game, p.item, { stage: p.stage, text: t }, auto);
  };

  // Time's up: send whatever they've typed.
  useEffect(() => {
    if (deadline === null || locked) return;
    const t = setTimeout(() => send(true), Math.max(0, deadline - Date.now() - 250));
    return () => clearTimeout(t);
  }, [deadline, locked, stepKey]);

  if (locked || sent) return <Waiting locked={r.locked} players={p.players} big={`“${cleanFake(text) || '…'}”`} title={p.lockedTitle} />;

  return (
    <form
      class="ph-stack fo-write"
      onSubmit={(e) => {
        e.preventDefault();
        send();
      }}
    >
      <div class="ht-phone-tag">{p.tag}</div>
      {p.children}
      <input
        class="ph-input fo-input"
        value={text}
        maxLength={FAKE_MAX}
        placeholder={p.placeholder}
        autoComplete="off"
        autoCorrect="on"
        enterKeyHint="done"
        onInput={(e) => setText(e.currentTarget.value.slice(0, FAKE_MAX))}
        aria-label={p.tag}
      />
      {bounced ? <div class="ph-error">{p.rejectText[bounced]}</div> : null}
      <button class="btn btn-big" type="submit" disabled={!cleanFake(text)}>{p.button}</button>
    </form>
  );
}

/** Tap the answer you think is real (your own fake isn't offered). */
export function BluffVote({ ctl, game, item, r, me, players, stepKey, tag }: {
  ctl: PhoneController; game: MiniGameId; item: number; r: BluffPublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; tag: string;
}) {
  const [picked, setPicked] = useState('');
  const mine = r.own[me.id];
  const choices = r.options.filter((o) => o.id !== mine);
  const locked = r.locked.includes(me.id) || ctl.v.submittedFor === stepKey;
  if (locked) {
    const text = r.options.find((o) => o.id === picked)?.text;
    return <Waiting locked={r.locked} players={players} big={text ? `“${text}”` : '✓'} title="Vote locked in!" />;
  }
  return (
    <div class="ph-stack fo-vote">
      <div class="ht-phone-tag">{tag}</div>
      <div class={`fo-choices n${choices.length}`}>
        {choices.map((o) => (
          <button
            class="fo-choice"
            key={o.id}
            onClick={() => {
              setPicked(o.id);
              ctl.submit(game, item, { stage: 'vote', option: o.id });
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
