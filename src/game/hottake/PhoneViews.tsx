import { useEffect, useRef, useState } from 'preact/hooks';
import { AssetImg } from '../../components/AssetImg';
import type { PhoneController } from '../../phone/phoneController';
import type { PlayerPublic } from '../../net/protocol';
import type { HotTakePublic } from '../types';

export function HotTakePhonePlay({ ctl, r, me, players, stepKey, deadline }: {
  ctl: PhoneController; r: HotTakePublic; me: PlayerPublic; players: PlayerPublic[]; stepKey: string; deadline: number | null;
}) {
  const [value, setValue] = useState(5);
  const valueRef = useRef(value);
  valueRef.current = value;
  const spotlight = r.spotlightId === me.id;
  const spotName = players.find((p) => p.id === r.spotlightId)?.name ?? 'them';
  const locked = r.locked.includes(me.id) || ctl.v.submittedFor === stepKey;
  const submit = (auto = false) => ctl.submit('hottake', r.item, { value: valueRef.current }, auto);

  // Time's up: send whatever the slider says.
  useEffect(() => {
    if (deadline === null || locked) return;
    const t = setTimeout(() => submit(true), Math.max(0, deadline - Date.now() - 250));
    return () => clearTimeout(t);
  }, [deadline, locked, stepKey]);

  if (locked) {
    const waiting = players.filter((p) => !r.locked.includes(p.id) && p.connected).length;
    return (
      <div class="ph-stack ph-locked">
        <div class="ph-bignum">{value}</div>
        <h1 class="ph-title">Locked in!</h1>
        <p class="ph-note">{waiting > 0 ? `Waiting for ${waiting} more…` : 'Everyone’s in!'}</p>
        <p class="ph-hint ph-center">Look at the TV</p>
      </div>
    );
  }

  return (
    <div class="ph-stack ht-phone">
      {spotlight ? (
        <div class="ht-phone-tag spot">You’re in the spotlight! Answer for real, it’s secret.</div>
      ) : (
        <div class="ht-phone-tag">Guess {spotName}’s answer</div>
      )}
      <p class="ht-phone-q">{spotlight ? r.selfText : r.text}</p>
      <div class="ph-bignum">{value}</div>
      <div class="ht-slider-row">
        <button class="ht-step" onClick={() => setValue((v) => Math.max(0, v - 1))} aria-label="Less">−</button>
        <input
          type="range"
          class="ht-slider"
          min={0}
          max={10}
          step={1}
          value={value}
          onInput={(e) => setValue(Number(e.currentTarget.value))}
          aria-label="Your answer from 0 to 10"
        />
        <button class="ht-step" onClick={() => setValue((v) => Math.min(10, v + 1))} aria-label="More">+</button>
      </div>
      <div class="ht-ends">
        <span>0 · {r.low}</span>
        <span>{r.high} · 10</span>
      </div>
      <button class="btn btn-big" onClick={() => submit()}>{spotlight ? 'Lock in my answer' : 'Lock in my guess'}</button>
    </div>
  );
}

export function HotTakePhoneReveal({ r, me }: { r: HotTakePublic; me: PlayerPublic }) {
  const rev = r.reveal;
  if (!rev) return null;
  if (r.spotlightId === me.id)
    return (
      <div class="ph-stack ph-result">
        <div class="ph-bignum">{rev.answer}</div>
        <h1 class="ph-title">{rev.spotlightPoints > 0 ? `+${rev.spotlightPoints} for perfect guesses!` : 'Nobody got it exactly!'}</h1>
        <p class="ph-hint ph-center">Look at the TV</p>
      </div>
    );
  const mine = rev.guesses.find((g) => g.playerId === me.id);
  return (
    <div class="ph-stack ph-result">
      <p class="ph-note">The answer was</p>
      <div class="ph-bignum">{rev.answer}</div>
      {mine ? (
        <>
          <p class="ph-note">You guessed {mine.value}</p>
          <h1 class={`ph-title ${mine.points ? 'win' : ''}`}>{mine.points ? `+${mine.points}!` : 'No points this time'}</h1>
        </>
      ) : (
        <h1 class="ph-title">You didn’t guess this one</h1>
      )}
      <AssetImg id={me.avatar} alt="" class="ph-result-avatar" />
    </div>
  );
}
