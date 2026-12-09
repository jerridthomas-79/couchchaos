import { AssetImg } from '../../components/AssetImg';
import { avatarById } from '../../content/avatars';
import type { PlayerPublic } from '../../net/protocol';
import type { HotTakePublic } from '../types';
import { HostTopBar } from '../views/HostTopBar';

const byId = (players: PlayerPublic[], id: string) => players.find((p) => p.id === id);

export function HotTakeHostPlay({ r, players, deadline, totalMs }: { r: HotTakePublic; players: PlayerPublic[]; deadline: number | null; totalMs: number }) {
  const spot = byId(players, r.spotlightId);
  return (
    <div class="ht">
      <HostTopBar title="Hot Take Meter" sub={`Prompt ${r.item + 1} of ${r.total}`} deadline={deadline} totalMs={totalMs} />
      <div class="ht-main">
        <div class="ht-spot">
          <div class="ht-beam" />
          {spot && <AssetImg id={spot.avatar} alt="" class="ht-spot-avatar" />}
          <div class="ht-spot-label">In the spotlight</div>
          <div class="ht-spot-name" style={{ borderColor: spot ? avatarById(spot.avatar)?.color : undefined }}>{spot?.name}</div>
        </div>
        <div class="ht-prompt">
          <h1>{r.text}</h1>
          <div class="ht-scale">
            <span><b>0</b> = {r.low}</span>
            <span><b>10</b> = {r.high}</span>
          </div>
          <p class="ht-howto">{spot?.name} sets the real answer in secret. Everyone else: guess on your phone!</p>
        </div>
      </div>
      <LockedRow players={players} locked={r.locked} spotlightId={r.spotlightId} />
    </div>
  );
}

function LockedRow({ players, locked, spotlightId }: { players: PlayerPublic[]; locked: string[]; spotlightId: string }) {
  return (
    <div class="locked-row">
      {players.map((p) => {
        const done = locked.includes(p.id);
        return (
          <div class={`locked-chip ${done ? 'done' : ''} ${p.connected ? '' : 'away'}`} key={p.id}>
            <AssetImg id={p.avatar} alt="" />
            <span>{p.id === spotlightId ? '★ ' : ''}{p.name}</span>
            {done && <i class="locked-check">✓</i>}
          </div>
        );
      })}
    </div>
  );
}

// Meter track geometry on ui/meter.png: the 0 and 10 ticks sit at these fractions of the width.
const METER_MIN = 0.06;
const METER_MAX = 0.94;
const xFor = (v: number) => `${(METER_MIN + (v / 10) * (METER_MAX - METER_MIN)) * 100}%`;

export function HotTakeHostReveal({ r, players }: { r: HotTakePublic; players: PlayerPublic[] }) {
  const rev = r.reveal;
  const spot = byId(players, r.spotlightId);
  if (!rev) return null;
  // Stack avatars that guessed the same number.
  const stacks = new Map<number, typeof rev.guesses>();
  for (const g of rev.guesses) stacks.set(g.value, [...(stacks.get(g.value) ?? []), g]);
  const exact = rev.guesses.filter((g) => g.value === rev.answer).length;

  return (
    <div class="ht ht-reveal">
      <HostTopBar title="Hot Take Meter" sub={`Prompt ${r.item + 1} of ${r.total}`} deadline={null} totalMs={0} />
      <h1 class="ht-reveal-q">{r.text}</h1>
      <div class="meter">
        <div class="meter-guesses">
          {[...stacks.entries()].map(([value, list]) => (
            <div class="meter-stack" style={{ left: xFor(value) }} key={value}>
              {list.map((g) => {
                const p = byId(players, g.playerId);
                return (
                  <div class="meter-guess" key={g.playerId}>
                    {p && <AssetImg id={p.avatar} alt="" />}
                    <span class="meter-guess-name">{p?.name}</span>
                    {g.points > 0 && <span class="meter-points">+{g.points}</span>}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
        <div class="meter-track">
          <AssetImg id="meter" alt="" class="meter-img" />
          <div class="meter-needle" style={{ ['--to' as string]: xFor(rev.answer) }}>
            <span>{rev.answer}</span>
          </div>
        </div>
        <div class="meter-ticks">
          {Array.from({ length: 11 }, (_, i) => (
            <span style={{ left: xFor(i) }} key={i}>{i}</span>
          ))}
        </div>
        <div class="meter-labels">
          <span>{r.low}</span>
          <span>{r.high}</span>
        </div>
      </div>
      <p class="ht-verdict">
        {rev.auto ? `${spot?.name ?? 'The spotlight'} didn't answer, so the meter picked ${rev.answer}!` : `${spot?.name} said ${rev.answer}!`}
        {rev.spotlightPoints > 0 && (
          <span class="ht-bonus">
            {' '}
            +{rev.spotlightPoints} to {spot?.name} for {exact} perfect guess{exact === 1 ? '' : 'es'}!
          </span>
        )}
      </p>
    </div>
  );
}
