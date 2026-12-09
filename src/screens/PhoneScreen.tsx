import { AssetImg } from '../components/AssetImg';
import { assetUrl } from '../assets';
import { roomFromUrl } from '../router';

// Phase 1 placeholder for the phone join flow (built in Phase 2).
export function PhoneScreen() {
  const room = roomFromUrl();
  return (
    <div class="phone" style={{ backgroundImage: `url("${assetUrl('bg_phone')}")` }}>
      <div class="phone-inner">
        <AssetImg id="logo" alt="Couch Chaos" class="phone-logo" />
        <div class="phone-card">
          <h1>Join a game</h1>
          <p>The join screen (room code, name and character pick) arrives in Phase 2.</p>
          {room && (
            <p>
              Room from link: <strong class="mono">{room}</strong>
            </p>
          )}
        </div>
        <div class="phone-links">
          <a class="btn btn-big" href="#/host">Open host screen</a>
          <a class="btn btn-ghost" href="#/assets">Asset preview</a>
        </div>
      </div>
    </div>
  );
}
