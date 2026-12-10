import { useEffect, useRef } from 'preact/hooks';
import type { RoomState } from '../net/protocol';
import { sfx } from '../lib/sfx';
import { BLUFF_REVEAL } from '../game/shared/bluff';
import type { GameState } from '../game/types';

/** Turns room changes into sound effects on the TV. */
export function useHostSfx(room: RoomState) {
  const prev = useRef<RoomState | null>(null);

  useEffect(() => sfx.installUnlock(), []);

  // Volume slider: apply, with a little preview pop.
  const vol = room.settings.sfxVolume;
  const firstVol = useRef(true);
  useEffect(() => {
    sfx.setVolume(vol);
    if (!firstVol.current) sfx.play('pop');
    firstVol.current = false;
  }, [vol]);

  useEffect(() => {
    const before = prev.current;
    prev.current = room;
    if (!before) return;
    const g = room.game;
    const pg = before.game;

    if (room.phase === 'lobby') {
      if (room.players.length > before.players.length) sfx.play('pop');
      return;
    }
    if (!g) return;

    if (g.stepKey !== pg?.stepKey) {
      sfx.cancel();
      stepSounds(g);
      return;
    }
    // Same step: someone locked in.
    if (g.step === 'play' && (g.round?.locked.length ?? 0) > (pg?.round?.locked.length ?? 0)) sfx.play('blip');
  }, [room]);

  // Countdown ticks for the last 5 seconds of answering.
  const endsAt = room.game?.step === 'play' ? room.game.timer?.endsAt : undefined;
  useEffect(() => {
    if (!endsAt) return;
    let last = Infinity;
    const iv = window.setInterval(() => {
      const left = Math.ceil((endsAt - Date.now()) / 1000);
      if (left !== last && left <= 5 && left > 0) sfx.play(left <= 3 ? 'tickUrgent' : 'tick');
      last = left;
    }, 100);
    return () => clearInterval(iv);
  }, [endsAt]);

  useEffect(() => () => sfx.cancel(), []);
}

function stepSounds(g: GameState) {
  switch (g.step) {
    case 'intro':
      sfx.play('whoosh');
      sfx.play('jingle', 350);
      return;
    case 'play':
      sfx.play('go');
      return;
    case 'scores':
      sfx.play('chaching', 400);
      return;
    case 'finale':
      sfx.play('drumroll');
      sfx.play('fanfare', 1100);
      return;
    case 'reveal': {
      const r = g.round;
      if (r?.game === 'hottake') {
        // Needle sweeps from 1.2s to 3.4s (see .meter-needle in the CSS).
        sfx.play('drumroll', 1200);
        sfx.play('ding', 3400);
        return;
      }
      const rev = r?.reveal;
      if (!rev || ('empty' in rev && rev.empty)) return;
      const fooled = rev.options.filter((o) => !o.truth && o.voters.length);
      fooled.forEach((_, i) => sfx.play('boing', BLUFF_REVEAL.leadMs + i * BLUFF_REVEAL.perFakeMs + 400));
      sfx.play('ding', BLUFF_REVEAL.leadMs + fooled.length * BLUFF_REVEAL.perFakeMs + 300);
      return;
    }
  }
}
