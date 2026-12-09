import { AssetImg } from '../../components/AssetImg';
import type { PlayerPublic } from '../../net/protocol';

/** Row of avatars along the bottom of the TV; a ✓ pops on when each player locks in. */
export function LockedRow({ players, locked, starId }: { players: PlayerPublic[]; locked: string[]; starId?: string }) {
  return (
    <div class="locked-row">
      {players.map((p) => {
        const done = locked.includes(p.id);
        return (
          <div class={`locked-chip ${done ? 'done' : ''} ${p.connected ? '' : 'away'}`} key={p.id}>
            <AssetImg id={p.avatar} alt="" />
            <span>{p.id === starId ? '★ ' : ''}{p.name}</span>
            {done && <i class="locked-check">✓</i>}
          </div>
        );
      })}
    </div>
  );
}
