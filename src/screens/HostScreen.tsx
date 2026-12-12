import { useEffect, useMemo } from 'preact/hooks';
import { Stage } from '../components/Stage';
import { AssetImg } from '../components/AssetImg';
import { QrCode } from '../components/QrCode';
import { assetUrl } from '../assets';
import { avatarById } from '../content/avatars';
import { HostController } from '../host/hostController';
import { useStore } from '../lib/store';
import { canConnect, netMode } from '../net';
import { MAX_PLAYERS, MIN_PLAYERS, type PlayerPublic } from '../net/protocol';
import { displayJoinUrl, joinUrl, onLocalhost } from '../lib/joinUrl';
import { devToolsEnabled } from '../lib/dev';
import { HostGame } from '../game/views/HostGame';
import { MAX_ROUNDS, MIN_ROUNDS } from '../game/engine';
import { useHostSfx } from '../host/useHostSfx';
import { sfx } from '../lib/sfx';

export function HostScreen() {
  const ctl = useMemo(() => new HostController(), []);
  if (devToolsEnabled()) Object.assign(window, { __host: ctl, __sfx: sfx });
  const v = useStore(ctl.view);
  const { room } = v;
  useHostSfx(room);
  const soundReady = useStore(sfx.ready);

  useEffect(() => {
    if (!canConnect()) return;
    void ctl.open();
    const end = () => ctl.close('The TV screen was closed or refreshed, so this game ended.');
    window.addEventListener('pagehide', end);
    return () => {
      window.removeEventListener('pagehide', end);
      end();
    };
  }, [ctl]);

  // Accidental refresh on the TV ends the game for everyone: ask first.
  useEffect(() => {
    if (!room.players.some((p) => !p.bot)) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [room.players.length]);

  let body;
  if (!canConnect()) body = <Message title="Almost ready!" text="Supabase isn’t configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to .env and restart." />;
  else if (v.status === 'error') body = <Message title="Uh oh" text={v.error ?? 'Something went wrong.'} retry />;
  else if (v.status === 'opening') body = <Message title="Opening a room…" text="" />;
  else if (room.phase === 'game')
    body = (
      <>
        <div class="step-in" key={room.game?.stepKey}>
          <HostGame room={room} />
        </div>
        <button class="host-end" onClick={() => confirm('End this game and go back to the lobby?') && ctl.backToLobby()}>End game</button>
      </>
    );
  else body = <Lobby ctl={ctl} justJoined={v.justJoined} />;

  return (
    <Stage background={assetUrl(room.phase === 'lobby' ? 'bg_host_lobby' : 'bg_host_game')}>
      {body}
      {v.status === 'open' && v.conn !== 'connected' && <div class="host-conn">Reconnecting to the game server…</div>}
      {netMode() === 'local' && <div class="host-netbadge">LOCAL TEST MODE</div>}
      {!soundReady && room.settings.sfxVolume > 0 && <div class="host-sound">🔇 Click anywhere on this screen to turn on sound</div>}
    </Stage>
  );
}

function Message({ title, text, retry }: { title: string; text: string; retry?: boolean }) {
  return (
    <div class="host-center">
      <AssetImg id="logo" alt="Couch Chaos" class="host-logo" />
      <h1 class="host-big">{title}</h1>
      {text && <p class="host-sub">{text}</p>}
      {retry && <button class="btn" onClick={() => location.reload()}>Try again</button>}
    </div>
  );
}

function Lobby({ ctl, justJoined }: { ctl: HostController; justJoined: string[] }) {
  const { room } = useStore(ctl.view);
  const { players, code } = room;
  const url = joinUrl(code);
  const vip = players.find((p) => p.vip);
  const enough = players.length >= MIN_PLAYERS;
  const slots: (PlayerPublic | null)[] = [...players, ...Array(MAX_PLAYERS - players.length).fill(null)];

  return (
    <div class="lobby">
      <section class="lobby-left">
        <AssetImg id="logo" alt="Couch Chaos" class="lobby-logo" />
        <div class="join-card">
          <QrCode text={url} class="qr" />
          <div class="join-info">
            <div class="join-step">Scan to join, or go to</div>
            <div class="join-url">{displayJoinUrl()}</div>
            <div class="join-step">and enter</div>
            <div class="room-code" aria-label={`Room code ${code.split('').join(' ')}`}>{code}</div>
          </div>
        </div>
        {onLocalhost() && !__LAN_HOST__ && (
          <p class="lobby-warn">Phones can’t open “localhost”. Open this page using your computer’s network address instead.</p>
        )}
      </section>

      <section class="lobby-right">
        <h2 class="lobby-title">
          Players <span class="lobby-count">{players.length}/{MAX_PLAYERS}</span>
        </h2>
        <div class="slots">
          {slots.map((p, i) =>
            p ? (
              <div class={`slot filled ${p.connected ? '' : 'away'} ${justJoined.includes(p.id) ? 'pop' : ''}`} key={p.id}>
                {p.vip && <AssetImg id="crown" alt="VIP" class="slot-crown" />}
                <AssetImg id={p.avatar} alt="" class="slot-avatar" />
                <div class="slot-name" style={{ borderColor: avatarById(p.avatar)?.color }}>{p.name}</div>
                {!p.connected && <div class="slot-away">reconnecting…</div>}
                {p.bot && <div class="slot-bot">bot</div>}
              </div>
            ) : (
              <div class="slot empty" key={'empty' + i}>
                <span>?</span>
              </div>
            ),
          )}
        </div>
        <p class="lobby-status">
          {players.length === 0
            ? 'Waiting for players…'
            : !enough
              ? `Waiting for players… (need at least ${MIN_PLAYERS})`
              : `Everybody in? ${vip?.name ?? 'The VIP'} can press Start on their phone!`}
        </p>
      </section>

      <Settings ctl={ctl} />
      {devToolsEnabled() && (
        <div class="dev-tools">
          <button class="btn btn-small" onClick={() => ctl.addBots(1)} disabled={players.length >= MAX_PLAYERS}>+ Bot</button>
          <button class="btn btn-small" onClick={() => ctl.addBots(3)} disabled={players.length >= MAX_PLAYERS}>+ 3 Bots</button>
          {players.some((p) => p.bot) && (
            <button class="btn btn-small btn-ghost" onClick={() => players.filter((p) => p.bot).forEach((p) => ctl.removePlayer(p.id))}>Remove bots</button>
          )}
        </div>
      )}
    </div>
  );
}

function Settings({ ctl }: { ctl: HostController }) {
  const { settings } = useStore(ctl.view).room;
  return (
    <div class="settings">
      <label class="set-row">
        <input type="checkbox" checked={settings.kidMode} onChange={(e) => ctl.updateSettings({ kidMode: e.currentTarget.checked })} />
        <span>Kid Mode</span>
      </label>
      <div class="set-row">
        <span>Timer</span>
        <div class="seg">
          {(['normal', 'relaxed'] as const).map((t) => (
            <button class={settings.timer === t ? 'on' : ''} onClick={() => ctl.updateSettings({ timer: t })} key={t}>{t}</button>
          ))}
        </div>
      </div>
      <div class="set-row">
        <span>Rounds</span>
        <div class="seg">
          <button onClick={() => ctl.updateSettings({ rounds: settings.rounds - 1 })} disabled={settings.rounds <= MIN_ROUNDS} aria-label="Fewer rounds">−</button>
          <span class="set-num">{settings.rounds}</span>
          <button onClick={() => ctl.updateSettings({ rounds: settings.rounds + 1 })} disabled={settings.rounds >= MAX_ROUNDS} aria-label="More rounds">+</button>
        </div>
      </div>
      <label class="set-row">
        <span>Sound</span>
        <input type="range" min={0} max={1} step={0.1} value={settings.sfxVolume} onInput={(e) => ctl.updateSettings({ sfxVolume: Number(e.currentTarget.value) })} />
      </label>
    </div>
  );
}
