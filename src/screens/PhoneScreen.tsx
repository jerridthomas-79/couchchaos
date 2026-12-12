import { useEffect, useMemo, useRef } from 'preact/hooks';
import { AssetImg } from '../components/AssetImg';
import { assetUrl } from '../assets';
import { AVATARS, avatarById } from '../content/avatars';
import { PhoneController } from '../phone/phoneController';
import { useStore } from '../lib/store';
import { NAME_MAX, cleanName } from '../lib/nameFilter';
import { canConnect, netMode } from '../net';
import { MIN_PLAYERS } from '../net/protocol';
import { DEFAULT_ROUNDS, MAX_ROUNDS, MIN_ROUNDS } from '../game/engine';
import { PhoneGame } from '../game/views/PhoneGame';
import { devToolsEnabled } from '../lib/dev';

export function PhoneScreen() {
  const ctl = useMemo(() => new PhoneController(), []);
  if (devToolsEnabled()) (window as unknown as { __phone: PhoneController }).__phone = ctl;
  const v = useStore(ctl.view);

  let body;
  if (!canConnect()) body = <Card title="Not set up yet" text="This copy of Couch Chaos has no game server configured." />;
  else if (v.step === 'form' || v.step === 'finding') body = <JoinForm ctl={ctl} />;
  else if (v.step === 'avatar') body = <AvatarPicker ctl={ctl} />;
  else if (v.step === 'seated' && v.room?.phase === 'game' && v.room.game) body = <PhoneGame ctl={ctl} v={v} />;
  else if (v.step === 'seated') body = <Seated ctl={ctl} />;
  else
    body = (
      <div class="ph-stack">
        <Card title={v.canRetry ? 'Where did the TV go?' : 'Game over!'} text={v.closedReason || 'The game has ended.'} />
        {v.canRetry && <button class="btn btn-big" onClick={() => ctl.retry()}>Try again</button>}
        <button class={`btn ${v.canRetry ? 'btn-ghost' : 'btn-big'}`} onClick={() => ctl.reset()}>Join another game</button>
      </div>
    );

  const showConn = v.step === 'seated' && (v.conn !== 'connected' || !v.hostHere);
  return (
    <div class="phone" style={{ backgroundImage: `url("${assetUrl('bg_phone')}")` }}>
      <div class="phone-inner">
        {body}
        {showConn && (
          <div class="ph-conn">{v.conn !== 'connected' ? 'Reconnecting…' : 'Can’t see the TV… is it still on?'}</div>
        )}
        {netMode() === 'local' && <div class="ph-netbadge">LOCAL TEST</div>}
      </div>
    </div>
  );
}

function Card({ title, text }: { title: string; text: string }) {
  return (
    <div class="phone-card">
      <h1>{title}</h1>
      <p>{text}</p>
    </div>
  );
}

function JoinForm({ ctl }: { ctl: PhoneController }) {
  const v = useStore(ctl.view);
  const nameRef = useRef<HTMLInputElement>(null);
  const finding = v.step === 'finding';
  const submit = (e: Event) => {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur(); // drop the iOS keyboard
    void ctl.submitForm();
  };
  return (
    <form class="ph-form" onSubmit={submit} autocomplete="off">
      <AssetImg id="logo" alt="Couch Chaos" class="ph-logo-small" />
      <label class="ph-label" for="code">Room code</label>
      <input
        id="code"
        class="ph-input ph-code"
        value={v.code}
        onInput={(e) => ctl.setCode(e.currentTarget.value)}
        placeholder="ABCD"
        maxLength={4}
        autocapitalize="characters"
        autocorrect="off"
        spellcheck={false}
        enterKeyHint="next"
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), nameRef.current?.focus())}
        disabled={finding}
      />
      <label class="ph-label" for="name">Your name</label>
      <input
        id="name"
        ref={nameRef}
        class="ph-input"
        value={v.name}
        onInput={(e) => ctl.setName(cleanName(e.currentTarget.value))}
        placeholder="Name"
        maxLength={NAME_MAX}
        autocapitalize="words"
        autocorrect="off"
        spellcheck={false}
        enterKeyHint="go"
        disabled={finding}
      />
      <div class="ph-hint">{v.name.length}/{NAME_MAX}</div>
      {v.error && <div class="ph-error" role="alert">{v.error}</div>}
      <button class="btn btn-big ph-go" type="submit" disabled={finding}>
        {finding ? 'Finding room…' : 'Join'}
      </button>
    </form>
  );
}

function AvatarPicker({ ctl }: { ctl: PhoneController }) {
  const v = useStore(ctl.view);
  const takenBy = new Map((v.room?.players ?? []).map((p) => [p.avatar, p.name]));
  return (
    <div class="ph-stack">
      <h1 class="ph-title">Hi {v.name}! Pick your character</h1>
      {v.error && <div class="ph-error" role="alert">{v.error}</div>}
      <div class="ph-avatars">
        {AVATARS.map((a) => {
          const owner = takenBy.get(a.id);
          return (
            <button
              key={a.id}
              class={`ph-avatar ${owner ? 'taken' : ''}`}
              style={{ borderColor: a.color }}
              disabled={!!owner || v.busy}
              onClick={() => ctl.pickAvatar(a.id)}
            >
              <AssetImg id={a.id} alt="" />
              <span>{owner ?? a.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Seated({ ctl }: { ctl: PhoneController }) {
  const v = useStore(ctl.view);
  const me = v.me!;
  const room = v.room;
  const count = room?.players.length ?? 0;
  const vip = room?.players.find((p) => p.vip);
  const color = avatarById(me.avatar)?.color;

  // Keep the screen awake while waiting, where supported.
  useEffect(() => {
    let lock: { release(): Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request(t: 'screen'): Promise<{ release(): Promise<void> }> } };
    nav.wakeLock?.request('screen').then((l) => (lock = l)).catch(() => {});
    return () => void lock?.release().catch(() => {});
  }, []);

  return (
    <div class="ph-stack ph-seated">
      <div class="ph-me">
        {me.vip && <AssetImg id="crown" alt="VIP" class="ph-crown" />}
        <AssetImg id={me.avatar} alt="" class="ph-me-avatar" />
        <div class="ph-me-name" style={{ borderColor: color }}>{me.name}</div>
      </div>

      {me.vip ? (
        <>
          <p class="ph-note">You’re the VIP! Start when everyone’s in.</p>
          <RoundsPicker ctl={ctl} />
          <button class="btn btn-big" disabled={count < MIN_PLAYERS} onClick={() => ctl.start()}>
            {count < MIN_PLAYERS ? `Need ${MIN_PLAYERS - count} more player${MIN_PLAYERS - count === 1 ? '' : 's'}` : `Everybody’s in → Start`}
          </button>
          <p class="ph-hint ph-center">{count} player{count === 1 ? '' : 's'} in the room</p>
        </>
      ) : (
        <Card title="You’re in!" text={`Waiting for ${vip?.name ?? 'the VIP'} to start the game… (${count} in the room)`} />
      )}

      <button class="ph-leave" onClick={() => confirm('Leave this game?') && ctl.leave()}>Leave game</button>
    </div>
  );
}

/** VIP: how many rounds to play (default 4). The TV owns the number; we just ask it to change. */
function RoundsPicker({ ctl }: { ctl: PhoneController }) {
  const v = useStore(ctl.view);
  const rounds = v.room?.settings.rounds ?? DEFAULT_ROUNDS;
  return (
    <div class="ph-rounds">
      <span class="ph-label">Rounds</span>
      <div class="ht-slider-row">
        <button class="ht-step" onClick={() => ctl.setRounds(rounds - 1)} disabled={rounds <= MIN_ROUNDS} aria-label="Fewer rounds">−</button>
        <div class="ph-rounds-num" aria-live="polite">{rounds}</div>
        <button class="ht-step" onClick={() => ctl.setRounds(rounds + 1)} disabled={rounds >= MAX_ROUNDS} aria-label="More rounds">+</button>
      </div>
    </div>
  );
}
