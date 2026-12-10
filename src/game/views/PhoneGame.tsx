import { AssetImg } from '../../components/AssetImg';
import { CountdownBar } from '../../components/Countdown';
import { Confetti } from '../../components/Confetti';
import type { PhoneController, PhoneView } from '../../phone/phoneController';
import { CATALOG } from '../catalog';
import { ordinal, standings } from '../standings';
import { HotTakePhonePlay, HotTakePhoneReveal } from '../hottake/PhoneViews';
import { FakeOutPhonePlay, FakeOutPhoneReveal } from '../fakeout/PhoneViews';
import { DoodlePhonePlay, DoodlePhoneReveal } from '../doodledash/PhoneViews';

/** Phone view for every in-game step. */
export function PhoneGame({ ctl, v }: { ctl: PhoneController; v: PhoneView }) {
  const room = v.room!;
  const g = room.game!;
  const me = v.me!;
  const info = CATALOG[g.rounds[g.roundIndex]];
  const bar = g.timer && g.step === 'play' ? <CountdownBar deadline={v.deadline} totalMs={g.timer.totalMs} /> : null;

  let body;
  switch (g.step) {
    case 'intro':
      body = (
        <div class="ph-stack ph-intro">
          <p class="ph-note">Round {g.roundIndex + 1} of {g.rounds.length}</p>
          <h1 class="ph-title big">{info.title}</h1>
          <p class="ph-note">{info.tagline}</p>
          <AssetImg id={info.titleAsset} alt="" class="ph-intro-art" />
          <p class="ph-hint ph-center">Get ready… look at the TV!</p>
        </div>
      );
      break;
    case 'play':
      if (g.round?.game === 'hottake')
        body = <HotTakePhonePlay key={g.stepKey} ctl={ctl} r={g.round} me={me} players={room.players} stepKey={g.stepKey} deadline={v.deadline} />;
      else if (g.round?.game === 'fakeout')
        body = <FakeOutPhonePlay key={g.stepKey} ctl={ctl} r={g.round} me={me} players={room.players} stepKey={g.stepKey} deadline={v.deadline} />;
      else if (g.round?.game === 'doodledash')
        body = <DoodlePhonePlay key={g.stepKey} ctl={ctl} r={g.round} me={me} players={room.players} stepKey={g.stepKey} deadline={v.deadline} />;
      break;
    case 'reveal':
      if (g.round?.game === 'hottake') body = <HotTakePhoneReveal r={g.round} me={me} />;
      else if (g.round?.game === 'fakeout') body = <FakeOutPhoneReveal r={g.round} me={me} />;
      else if (g.round?.game === 'doodledash') body = <DoodlePhoneReveal r={g.round} me={me} />;
      break;
    case 'scores': {
      const row = standings(room.players).find((r) => r.player.id === me.id);
      const gained = g.roundPoints[me.id] ?? 0;
      body = (
        <div class="ph-stack ph-result">
          <AssetImg id={me.avatar} alt="" class="ph-result-avatar" />
          <h1 class="ph-title big">{row ? `${ordinal(row.rank)} place` : ''}</h1>
          <div class="ph-bignum small">{me.score.toLocaleString()}</div>
          <p class="ph-note">{gained ? `+${gained} this round` : 'No points this round. You’ve got this!'}</p>
        </div>
      );
      break;
    }
    case 'finale': {
      const row = standings(room.players).find((r) => r.player.id === me.id);
      body = (
        <div class="ph-stack ph-result">
          {row?.rank === 1 && <Confetti count={40} size={26} delay={0.5} />}
          {row?.rank === 1 && <AssetImg id="crown" alt="" class="ph-finale-crown" />}
          <AssetImg id={me.avatar} alt="" class="ph-result-avatar" />
          <h1 class="ph-title big">{row?.rank === 1 ? 'You win!' : row ? `${ordinal(row.rank)} place` : 'Game over'}</h1>
          <div class="ph-bignum small">{me.score.toLocaleString()}</div>
          {me.vip ? (
            <>
              <button class="btn btn-big" onClick={() => ctl.vip('play_again')}>Play again</button>
              <button class="btn btn-ghost" onClick={() => ctl.vip('lobby')}>Back to lobby</button>
            </>
          ) : (
            <p class="ph-note">Waiting for {room.players.find((p) => p.vip)?.name ?? 'the VIP'} to play again…</p>
          )}
        </div>
      );
      break;
    }
  }
  return (
    <>
      {bar}
      <div class="ph-step" key={g.stepKey}>
        {body ?? <p class="ph-note">Look at the TV!</p>}
      </div>
    </>
  );
}
