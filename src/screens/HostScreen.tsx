import { Stage } from '../components/Stage';
import { AssetImg } from '../components/AssetImg';
import { assetUrl } from '../assets';
import { AVATARS } from '../content/avatars';

// Phase 1: a static preview of the lobby layout so the art pipeline can be judged on a TV.
// The real lobby (room code, QR, presence) arrives in Phase 2.
export function HostScreen() {
  return (
    <Stage background={assetUrl('bg_host_lobby')}>
      <div class="host-lobby">
        <AssetImg id="logo" alt="Couch Chaos" class="host-logo" />
        <div class="room-panel">
          <div class="room-label">Room code</div>
          <div class="room-code">····</div>
          <div class="room-hint">Lobby, room codes and QR join arrive in Phase 2</div>
        </div>
        <div class="avatar-row">
          {AVATARS.map((a, i) => (
            <div class="avatar-slot" style={{ animationDelay: `${i * 0.12}s` }} key={a.id}>
              <AssetImg id={a.id} alt={a.name} class="avatar-img" />
              <div class="avatar-name" style={{ borderColor: a.color }}>{a.name}</div>
            </div>
          ))}
        </div>
        <a class="host-corner-link" href="#/assets">Asset preview →</a>
      </div>
    </Stage>
  );
}
