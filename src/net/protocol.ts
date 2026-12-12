// Messages between the host (TV, authoritative) and phones.
// One channel per room: topic `room:<CODE>`. Everything is a broadcast event.

export const MAX_PLAYERS = 8;
export const MIN_PLAYERS = 3;
export const SEAT_HOLD_MS = 60_000; // keep a disconnected player's seat this long
export const PROTOCOL_VERSION = 1;

import type { GameState, MiniGameId } from '../game/types';

export type Phase = 'lobby' | 'game';

export interface PlayerPublic {
  id: string;
  name: string;
  avatar: string; // manifest id, e.g. avatar_03
  score: number;
  connected: boolean;
  vip: boolean;
  bot?: boolean;
}

export interface RoomSettings {
  kidMode: boolean;
  timer: 'normal' | 'relaxed';
  sfxVolume: number; // 0..1
  rounds: number; // rounds per game (default 4)
}

/** The snapshot the host broadcasts. Phones render purely from this. */
export interface RoomState {
  v: number; // protocol version
  seq: number; // increases on every change; phones ignore older snapshots
  code: string;
  phase: Phase;
  players: PlayerPublic[];
  settings: RoomSettings;
  game: GameState | null;
}

// ---- phone → host ----
export interface HelloMsg { playerId: string } // "I'm here, send me the state" (also used for reconnect)
export interface JoinMsg { playerId: string; name: string; avatar: string }
export interface StartMsg { playerId: string }
export interface LeaveMsg { playerId: string }
/** A player's answer for the current item. Re-sent until the host shows it as locked. */
export interface InputMsg { playerId: string; game: MiniGameId; item: number; data: unknown; auto?: boolean }
export interface VipMsg { playerId: string; action: 'play_again' | 'lobby' }
/** VIP changes how many rounds the next game plays (lobby only). */
export interface RoundsMsg { playerId: string; rounds: number }

// ---- host → phone(s) ----
export type JoinError = 'name_taken' | 'avatar_taken' | 'room_full' | 'in_progress' | 'bad_name';
export interface JoinResultMsg { playerId: string; ok: boolean; error?: JoinError; message?: string }
export interface RoomClosedMsg { reason: string }

export interface EventMap {
  hello: HelloMsg;
  join: JoinMsg;
  start: StartMsg;
  leave: LeaveMsg;
  input: InputMsg;
  vip: VipMsg;
  rounds: RoundsMsg;
  state: RoomState;
  join_result: JoinResultMsg;
  room_closed: RoomClosedMsg;
}
export type EventName = keyof EventMap;

/** Presence metadata each client tracks on the channel. */
export interface PresenceMeta {
  role: 'host' | 'player';
  id: string;
  at: number;
}
