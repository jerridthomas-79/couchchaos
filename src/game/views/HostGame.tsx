import { AssetImg } from '../../components/AssetImg';
import { CountUp } from '../../components/CountUp';
import { Confetti } from '../../components/Confetti';
import { avatarById } from '../../content/avatars';
import type { PlayerPublic, RoomState } from '../../net/protocol';
import { CATALOG } from '../catalog';
import { standings } from '../standings';
import type { GameState } from '../types';
import { HotTakeHostPlay, HotTakeHostReveal } from '../hottake/HostViews';
import { FakeOutHostPlay, FakeOutHostReveal } from '../fakeout/HostViews';
import { DoodleHostPlay, DoodleHostReveal } from '../doodledash/HostViews';

/** TV view for every in-game step. */
export function HostGame({ room }: { room: RoomState }) {
  const g = room.game;
  if (!g) return null;
  const deadline = g.timer?.endsAt ?? null;
  const info = CATALOG[g.rounds[g.roundIndex]];

  switch (g.step) {
    case 'intro':
      return <Intro g={g} />;
    case 'play':
    case 'reveal': {
      const r = g.round;
      if (r?.game === 'hottake')
        return g.step === 'play' ? (
          <HotTakeHostPlay r={r} players={room.players} deadline={deadline} totalMs={g.timer?.totalMs ?? 0} />
        ) : (
          <HotTakeHostReveal r={r} players={room.players} key={g.stepKey} />
        );
      if (r?.game === 'fakeout')
        return g.step === 'play' ? (
          <FakeOutHostPlay r={r} players={room.players} deadline={deadline} totalMs={g.timer?.totalMs ?? 0} key={g.stepKey} />
        ) : (
          <FakeOutHostReveal r={r} players={room.players} key={g.stepKey} />
        );
      if (r?.game === 'doodledash')
        return g.step === 'play' ? (
          <DoodleHostPlay r={r} players={room.players} deadline={deadline} totalMs={g.timer?.totalMs ?? 0} key={g.stepKey} />
        ) : (
          <DoodleHostReveal r={r} players={room.players} key={g.stepKey} />
        );
      return <div class="host-center"><h1 class="host-big">{info.title}</h1></div>;
    }
    case 'scores':
      return <Scores g={g} players={room.players} />;
    case 'finale':
      return <Finale players={room.players} />;
  }
}

function Intro({ g }: { g: GameState }) {
  const info = CATALOG[g.rounds[g.roundIndex]];
  return (
    <div class="intro" key={g.stepKey}>
      <div class="intro-round">
        Round {g.roundIndex + 1} of {g.rounds.length}
      </div>
      <AssetImg id={info.titleAsset} alt="" class="intro-art" />
      <h1 class="intro-title">{info.title}</h1>
      <p class="intro-tagline">{info.tagline}</p>
      <ul class="intro-rules">
        {info.rules.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </div>
  );
}

function Scores({ g, players }: { g: GameState; players: PlayerPublic[] }) {
  const rows = standings(players);
  const last = g.roundIndex === g.rounds.length - 1;
  return (
    <div class="scores">
      <h1 class="scores-title">{last ? 'Final scores!' : `Scores after round ${g.roundIndex + 1}`}</h1>
      <ol class="scores-list">
        {rows.map(({ player: p, rank }, i) => {
          const gained = g.roundPoints[p.id] ?? 0;
          const before = g.scoresBefore[p.id] ?? 0;
          return (
            <li class="score-row" key={p.id} style={{ animationDelay: `${i * 0.08}s`, borderColor: avatarById(p.avatar)?.color }}>
              <span class="score-rank">{rank}</span>
              <AssetImg id={p.avatar} alt="" class="score-avatar" />
              <span class="score-name">{p.name}</span>
              {gained > 0 && <span class="score-gain">+{gained}</span>}
              <span class="score-total">
                <CountUp from={before} to={p.score} delay={500 + i * 80} />
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

// Where the avatars stand on ui/podium.png, as fractions of the image (left = 2nd, middle = 1st, right = 3rd).
const PODIUM_SPOTS = [
  { x: 0.5, top: 0.206 }, // 1st
  { x: 0.193, top: 0.416 }, // 2nd
  { x: 0.807, top: 0.567 }, // 3rd
];

function Finale({ players }: { players: PlayerPublic[] }) {
  const rows = standings(players);
  const top = rows.slice(0, 3);
  const winners = rows.filter((r) => r.rank === 1).map((r) => r.player.name);
  const vip = players.find((p) => p.vip);
  return (
    <div class="finale">
      <h1 class="finale-title">{winners.length > 1 ? `It's a tie: ${winners.join(' & ')}!` : `${winners[0] ?? 'Nobody'} wins!`}</h1>
      <div class="podium">
        <AssetImg id="podium" alt="" class="podium-img" />
        {top.map(({ player: p }, i) => {
          const spot = PODIUM_SPOTS[i];
          return (
            <div class={`podium-spot place-${i + 1}`} key={p.id} style={{ left: `${spot.x * 100}%`, top: `${spot.top * 100}%`, animationDelay: `${(2 - i) * 0.5}s` }}>
              {i === 0 && <AssetImg id="crown" alt="" class="podium-crown" />}
              <AssetImg id={p.avatar} alt="" class="podium-avatar" />
              <div class="podium-name">
                {p.name} <b>{p.score.toLocaleString()}</b>
              </div>
            </div>
          );
        })}
      </div>
      {rows.length > 3 && (
        <div class="finale-rest">
          {rows.slice(3).map(({ player: p, rank }) => (
            <span key={p.id}>
              {rank}. {p.name} · {p.score.toLocaleString()}
            </span>
          ))}
        </div>
      )}
      <Confetti count={90} size={56} delay={1.2} />
      <p class="finale-hint">{vip ? `${vip.name}, tap Play again on your phone!` : 'Thanks for playing!'}</p>
    </div>
  );
}
