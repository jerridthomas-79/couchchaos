import { openRoom, type ConnStatus, type Transport } from '../net';
import {
  MAX_PLAYERS, MIN_PLAYERS, PROTOCOL_VERSION, SEAT_HOLD_MS,
  type HelloMsg, type JoinError, type JoinMsg, type LeaveMsg, type PlayerPublic, type PresenceMeta,
  type InputMsg, type RoomSettings, type RoomState, type RoundsMsg, type StartMsg, type VipMsg,
} from '../net/protocol';
import { DEFAULT_ROUNDS, GameEngine, clampRounds } from '../game/engine';
import type { GameState } from '../game/types';
import { AVATARS } from '../content/avatars';
import { checkName } from '../lib/nameFilter';
import { generateRoomCode } from '../lib/roomCode';
import { randomId } from '../lib/ids';
import { Store } from '../lib/store';
import { loadHostSettings, saveHostSettings } from '../lib/storage';

export const DEFAULT_SETTINGS: RoomSettings = { kidMode: true, timer: 'normal', sfxVolume: 0.7, rounds: DEFAULT_ROUNDS };

export interface HostView {
  status: 'opening' | 'open' | 'error';
  conn: ConnStatus;
  error?: string;
  room: RoomState;
  /** Player ids that joined in the last moment (for the bounce-in animation). */
  justJoined: string[];
}

const KEEPALIVE_MS = 4000;
const BOT_NAMES = ['Beep Bop', 'Robo Rita', 'Sir Bolts', 'Gizmo', 'Pixel Pat', 'Clanky', 'Zap Zoe'];

/**
 * The authoritative room. Lives only in the host tab: if the TV refreshes, the room ends.
 */
export class HostController {
  readonly view: Store<HostView>;
  private t: Transport | null = null;
  private hostId = 'host-' + randomId(6);
  private holdTimers = new Map<string, number>();
  private keepalive: number | undefined;
  private unsubs: (() => void)[] = [];
  private closed = false;
  readonly engine: GameEngine;

  constructor() {
    // Rounds always start at the default for a new room; the other settings stick between visits.
    const settings = { ...DEFAULT_SETTINGS, ...(loadHostSettings<Partial<RoomSettings>>() ?? {}), rounds: DEFAULT_ROUNDS };
    this.view = new Store<HostView>({
      status: 'opening',
      conn: 'connecting',
      justJoined: [],
      room: { v: PROTOCOL_VERSION, seq: 0, code: '', phase: 'lobby', players: [], settings, game: null },
    });
    this.engine = new GameEngine({
      players: () => this.room.players,
      settings: () => this.room.settings,
      commit: (game, players) => this.commitGame(game, players),
    });
  }

  get room() {
    return this.view.get().room;
  }

  /** Pick a free code, open the channel, and start listening. */
  async open() {
    for (let attempt = 0; attempt < 6 && !this.closed; attempt++) {
      const code = generateRoomCode();
      const t = openRoom(code, { role: 'host', id: this.hostId });
      try {
        await t.connect();
      } catch (e) {
        t.close();
        this.patch({ status: 'error', error: friendlyNetError(e) });
        return;
      }
      // Wait briefly for presence to sync, then make sure no other TV owns this code.
      await new Promise((r) => setTimeout(r, 900));
      const otherHost = t.presence().some((p) => p.role === 'host' && p.id !== this.hostId);
      if (otherHost) {
        t.close();
        continue;
      }
      this.t = t;
      this.setRoom({ ...this.room, code });
      this.wire(t);
      this.patch({ status: 'open' });
      this.keepalive = window.setInterval(() => this.broadcast(), KEEPALIVE_MS);
      return;
    }
    if (!this.closed) this.patch({ status: 'error', error: 'Could not find a free room code. Refresh to try again.' });
  }

  private wire(t: Transport) {
    this.unsubs.push(
      t.onStatus((conn) => {
        this.patch({ conn });
        if (conn === 'connected') this.broadcast();
      }),
      t.on('hello', (m) => this.onHello(m)),
      t.on('join', (m) => this.onJoin(m)),
      t.on('start', (m) => this.onStart(m)),
      t.on('leave', (m) => this.onLeave(m)),
      t.on('input', (m) => this.onInput(m)),
      t.on('vip', (m) => this.onVip(m)),
      t.on('rounds', (m) => this.onRounds(m)),
      t.onPresence((list) => this.onPresence(list)),
    );
  }

  // ---------------- message handlers ----------------

  private onHello({ playerId }: HelloMsg) {
    const p = this.player(playerId);
    if (p && !p.connected) this.markConnected(playerId, true);
    else this.broadcast();
  }

  private onJoin({ playerId, name, avatar }: JoinMsg) {
    const reply = (ok: boolean, error?: JoinError, message?: string) =>
      this.t?.send('join_result', { playerId, ok, error, message });

    const existing = this.player(playerId);
    if (existing) {
      // Same phone rejoining (refresh / lock screen): keep seat and score.
      this.markConnected(playerId, true);
      return reply(true);
    }
    const { players, phase } = this.room;
    if (phase !== 'lobby') return reply(false, 'in_progress', 'A game is already running. Join after this one!');
    if (players.length >= MAX_PLAYERS) return reply(false, 'room_full', `This room is full (${MAX_PLAYERS} players).`);
    const check = checkName(name);
    if (!check.ok) return reply(false, 'bad_name', check.reason);
    if (players.some((p) => p.name.toLowerCase() === check.name.toLowerCase()))
      return reply(false, 'name_taken', `Someone is already called ${check.name}. Try another name!`);
    if (!AVATARS.some((a) => a.id === avatar) || players.some((p) => p.avatar === avatar))
      return reply(false, 'avatar_taken', 'That character was just taken. Pick another one!');

    const player: PlayerPublic = {
      id: playerId,
      name: check.name,
      avatar,
      score: 0,
      connected: true,
      vip: !players.some((p) => p.vip),
    };
    this.setRoom({ ...this.room, players: [...players, player] });
    this.flashJoined(playerId);
    reply(true);
    this.broadcast();
  }

  private onStart({ playerId }: StartMsg) {
    const p = this.player(playerId);
    if (!p?.vip || this.room.phase !== 'lobby') return;
    if (this.room.players.length < MIN_PLAYERS) return;
    this.setRoom({ ...this.room, phase: 'game' });
    this.engine.start();
  }

  private onInput(m: InputMsg) {
    if (this.room.phase === 'game' && this.player(m.playerId)) this.engine.input(m);
  }

  private onVip({ playerId, action }: VipMsg) {
    if (!this.player(playerId)?.vip || this.room.phase !== 'game') return;
    if (this.room.game?.step !== 'finale') return;
    if (action === 'play_again') this.engine.playAgain();
    else this.backToLobby();
  }

  private onRounds({ playerId, rounds }: RoundsMsg) {
    if (!this.player(playerId)?.vip || this.room.phase !== 'lobby') return;
    this.updateSettings({ rounds });
  }

  /** Called by the engine with each new game snapshot. */
  private commitGame(game: GameState | null, players?: PlayerPublic[]) {
    this.setRoom({ ...this.room, game, players: players ?? this.room.players });
    this.broadcast();
  }

  private onLeave({ playerId }: LeaveMsg) {
    if (this.player(playerId)) this.removePlayer(playerId);
  }

  private onPresence(list: PresenceMeta[]) {
    const here = new Set(list.filter((p) => p.role === 'player').map((p) => p.id));
    for (const p of this.room.players) {
      if (p.bot) continue;
      if (here.has(p.id) && !p.connected) this.markConnected(p.id, true);
      else if (!here.has(p.id) && p.connected) this.markConnected(p.id, false);
    }
  }

  // ---------------- seat management ----------------

  private markConnected(id: string, connected: boolean) {
    clearTimeout(this.holdTimers.get(id));
    this.holdTimers.delete(id);
    if (!connected) {
      // Hold the seat for 60s, then free it.
      this.holdTimers.set(id, window.setTimeout(() => this.removePlayer(id), SEAT_HOLD_MS));
    }
    this.setRoom({
      ...this.room,
      players: this.room.players.map((p) => (p.id === id ? { ...p, connected } : p)),
    });
    this.broadcast();
    this.engine.playersChanged();
  }

  removePlayer(id: string) {
    clearTimeout(this.holdTimers.get(id));
    this.holdTimers.delete(id);
    let players = this.room.players.filter((p) => p.id !== id);
    if (!players.some((p) => p.vip)) {
      // Hand VIP to the longest-seated connected human (bots can't press buttons).
      const next = players.find((p) => !p.bot && p.connected) ?? players.find((p) => !p.bot);
      if (next) players = players.map((p) => (p.id === next.id ? { ...p, vip: true } : p));
    }
    this.setRoom({ ...this.room, players });
    // Nobody real left to play with: back to the lobby.
    if (this.room.phase === 'game' && !players.some((p) => !p.bot)) return this.backToLobby();
    this.broadcast();
    this.engine.playersChanged();
  }

  // ---------------- host-side actions ----------------

  updateSettings(patch: Partial<RoomSettings>) {
    const settings = { ...this.room.settings, ...patch };
    settings.rounds = clampRounds(settings.rounds);
    const { rounds: _rounds, ...keep } = settings;
    saveHostSettings(keep);
    this.setRoom({ ...this.room, settings });
    this.broadcast();
  }

  backToLobby() {
    this.engine.stop();
    const players = this.room.players.map((p) => ({ ...p, score: 0 }));
    this.setRoom({ ...this.room, phase: 'lobby', game: null, players });
    this.broadcast();
  }

  /** Dev helper: fake players so a full game can be tested alone. */
  addBots(n: number) {
    let players = [...this.room.players];
    for (let i = 0; i < n && players.length < MAX_PLAYERS; i++) {
      const avatar = AVATARS.find((a) => !players.some((p) => p.avatar === a.id));
      const name = BOT_NAMES.find((b) => !players.some((p) => p.name === b)) ?? `Bot ${players.length + 1}`;
      if (!avatar) break;
      const id = 'bot-' + randomId(6);
      players.push({ id, name, avatar: avatar.id, score: 0, connected: true, vip: false, bot: true });
      this.flashJoined(id);
    }
    this.setRoom({ ...this.room, players });
    this.broadcast();
  }

  /** End the room for everyone (TV closing / refreshing). */
  close(reason = 'The TV screen closed the game.') {
    if (this.closed) return;
    this.closed = true;
    this.t?.send('room_closed', { reason });
    clearInterval(this.keepalive);
    this.engine.stop();
    this.holdTimers.forEach((t) => clearTimeout(t));
    this.unsubs.forEach((u) => u());
    const t = this.t;
    this.t = null;
    // Let the close message go out before tearing down the socket.
    setTimeout(() => t?.close(), 150);
  }

  // ---------------- internals ----------------

  private player(id: string) {
    return this.room.players.find((p) => p.id === id);
  }

  private setRoom(room: RoomState) {
    this.patch({ room: { ...room, seq: room.seq + 1 } });
  }

  private patch(p: Partial<HostView>) {
    this.view.set({ ...this.view.get(), ...p });
  }

  private flashJoined(id: string) {
    this.patch({ justJoined: [...this.view.get().justJoined, id] });
    setTimeout(() => this.patch({ justJoined: this.view.get().justJoined.filter((j) => j !== id) }), 1500);
  }

  /** Send the full snapshot to every phone. Cheap: a few hundred bytes. */
  private broadcast() {
    if (!this.t || this.closed) return;
    const room = this.room;
    const timer = room.game?.timer;
    // Phones can't trust our clock, so tell them how much time is left right now.
    const out = timer ? { ...room, game: { ...room.game!, timer: { ...timer, remainingMs: Math.max(0, timer.endsAt - Date.now()) } } } : room;
    this.t.send('state', out);
  }
}

export function friendlyNetError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/not configured/i.test(msg)) return msg;
  return 'Could not reach the game server. Check the internet connection and refresh.';
}
