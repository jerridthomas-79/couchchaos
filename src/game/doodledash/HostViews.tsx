import type { ComponentChildren } from 'preact';
import { AssetImg } from '../../components/AssetImg';
import type { PlayerPublic } from '../../net/protocol';
import { BluffCards, BluffRevealGrid, playerNames, truthAt } from '../shared/BluffHostViews';
import type { BluffRevealOption, DoodlePublic } from '../types';
import { HostTopBar } from '../views/HostTopBar';
import { LockedRow } from '../views/LockedRow';
import { DOODLE_POINTS, doodleImages } from './host';

function Art({ artistId, artist, small, children }: { artistId: string; artist?: PlayerPublic; small?: boolean; children?: ComponentChildren }) {
  const src = doodleImages.get(artistId); // still there if the artist has left
  return (
    <div class={`dd-art ${small ? 'small' : ''}`}>
      <div class="dd-art-frame">{src ? <img src={src} alt="A player's drawing" /> : null}</div>
      {artist && (
        <div class="dd-artist">
          <AssetImg id={artist.avatar} alt="" />
          <span>by {artist.name}</span>
        </div>
      )}
      {children}
    </div>
  );
}

export function DoodleHostPlay({ r, players, deadline, totalMs }: { r: DoodlePublic; players: PlayerPublic[]; deadline: number | null; totalMs: number }) {
  if (r.stage === 'draw')
    return (
      <div class="dd">
        <HostTopBar title="Doodle Dash" sub="Everyone’s drawing!" deadline={deadline} totalMs={totalMs} />
        <AssetImg id="title_doodledash" alt="" class="dd-draw-art" />
        <h1 class="dd-draw-title">Draw your secret prompt on your phone!</h1>
        <p class="fo-howto dd-draw-howto">Don’t say it out loud. Everyone else will make up fake titles for your drawing.</p>
        <LockedRow players={players} locked={r.locked} />
      </div>
    );

  const artist = players.find((p) => p.id === r.artistId);
  const others = players.filter((p) => p.id !== r.artistId);
  const sub = `Drawing ${r.item + 1} of ${r.total}`;
  if (r.stage === 'title')
    return (
      <div class="dd">
        <HostTopBar title="Doodle Dash" sub={`${sub} · Write a fake title`} deadline={deadline} totalMs={totalMs} />
        <Art artistId={r.artistId} artist={artist} />
        <div class="dd-side">
          <h1 class="dd-q">What is this masterpiece?</h1>
          <p class="dd-howto">
            Write a <b>fake title</b> on your phone. If people pick yours, you score!
          </p>
        </div>
        <LockedRow players={others} locked={r.locked} />
      </div>
    );
  return (
    <div class="dd">
      <HostTopBar title="Doodle Dash" sub={`${sub} · Find the real title`} deadline={deadline} totalMs={totalMs} />
      <Art artistId={r.artistId} artist={artist} />
      <div class="dd-side">
        <h1 class="dd-q small">Which is the real title?</h1>
        <BluffCards options={r.options} class="dd-cards" />
      </div>
      <LockedRow players={others} locked={r.locked} />
    </div>
  );
}

export function DoodleHostReveal({ r, players }: { r: DoodlePublic; players: PlayerPublic[] }) {
  const rev = r.reveal;
  if (!rev) return null;
  if (rev.empty)
    return (
      <div class="dd">
        <HostTopBar title="Doodle Dash" sub="" deadline={null} totalMs={0} />
        <h1 class="dd-draw-title">Nobody finished a drawing! Pencils ready next time.</h1>
      </div>
    );
  const artist = players.find((p) => p.id === r.artistId);
  const stamp = (o: BluffRevealOption) =>
    o.truth
      ? o.voters.length
        ? `REAL! +${DOODLE_POINTS.truth} each`
        : 'REAL! Nobody got it!'
      : o.house
        ? 'Fake from the game'
        : o.voters.length
          ? `${playerNames(players, o.authors)} +${DOODLE_POINTS.perFooled * o.voters.length}`
          : `${playerNames(players, o.authors)} fooled nobody`;
  return (
    <div class="dd dd-reveal">
      <HostTopBar title="Doodle Dash" sub={`Drawing ${r.item + 1} of ${r.total}`} deadline={null} totalMs={0} />
      <Art artistId={r.artistId} artist={artist} small>
        <div class="fo-stamp dd-artist-points" style={{ ['--t' as string]: `${truthAt(rev) + 1}s` }}>
          {rev.artistPoints ? `${artist?.name ?? 'Artist'} +${rev.artistPoints} for a drawing people got!` : `Nobody guessed ${artist?.name ?? 'the artist'}’s drawing`}
        </div>
      </Art>
      <BluffRevealGrid rev={rev} players={players} stamp={stamp} class="dd-cards dd-rgrid" />
    </div>
  );
}
