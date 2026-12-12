import { openRoom, type ConnStatus, type Transport } from '../net';
import type { JoinResultMsg, PlayerPublic, RoomState, VipMsg } from '../net/protocol';
import type { MiniGameId } from '../game/types';
import { checkName } from '../lib/nameFilter';
import { isValidRoomCode, normalizeRoomCode } from '../lib/roomCode';
import { randomId } from '../lib/ids';
import { Store } from '../lib/store';
import { clearSeat, loadLastName, loadSeat, saveLastName, saveSeat } from '../lib/storage';
import { roomFromUrl } from '../router';

export type PhoneStep = 'form' | 'finding' | 'avatar' | 'seated' | 'closed';

export interface PhoneView {
  step: PhoneStep;
  code: string;
  name: string;
  playerId: string;
  conn: ConnStatus;
  room: RoomState | null;
  me: PlayerPublic | null;
  hostHere: boolean;
  busy: boolean;
  error: string;
  closedReason: string;
  /** The closed screen can offer "Try again" (we lost the TV, but our seat may still be there). */
  canRetry: boolean;
  /** Local-clock deadline for the current step's timer (null = no timer). */
  deadline: number | null;
  /** stepKey of the item we've submitted for (shows "locked in" before the host confirms). */
  submittedFor: string;
}

const FIND_TIMEOUT_MS = 6000;
const JOIN_TIMEOUT_MS = 6000;
const HOST_LOST_GRACE_MS = 6000;
/** No word from the TV for this long (while our own connection is fine) = the TV is gone. */
const HOST_GONE_MS = 30_000;
const SEAT_MAX_AGE_MS = 6 * 60 * 60 * 1000;

export class PhoneController {
  readonly view: Store<PhoneView>;
  private t: Transport | null = null;
  private unsubs: (() => void)[] = [];
  private pendingJoin: ((r: JoinResultMsg) => void) | null = null;
  private hostLostTimer: number | undefined;
  private helloTimer: number | undefined;
  private retryTimer: number | undefined;
  private lastStateAt = 0;

  constructor() {
    const urlRoom = normalizeRoomCode(roomFromUrl());
    const seat = loadSeat();
    const seatValid = seat && Date.now() - seat.savedAt < SEAT_MAX_AGE_MS && (!urlRoom || urlRoom === seat.room);
    this.view = new Store<PhoneView>({
      step: 'form',
      code: urlRoom || (seatValid ? seat!.room : ''),
      name: seatValid ? seat!.name : loadLastName(),
      playerId: seatValid ? seat!.playerId : randomId(12),
      conn: 'closed',
      room: null,
      me: null,
      hostHere: false,
      busy: false,
      error: '',
      closedReason: '',
      canRetry: false,
      deadline: null,
      submittedFor: '',
    });
    if (seatValid) void this.rejoin(seat!.avatar);

    document.addEventListener('visibilitychange', this.onVisible);
    window.addEventListener('online', this.onVisible);
    window.addEventListener('pageshow', this.onVisible);
    window.setInterval(() => this.checkHost(), 5000); // lives as long as the page
  }

  /** The TV broadcasts every few seconds. If it goes quiet while we're online, it probably closed or crashed. */
  private checkHost() {
    const v = this.v;
    if (v.step !== 'seated' || v.conn !== 'connected' || document.visibilityState !== 'visible') return;
    if (Date.now() - this.lastStateAt > HOST_GONE_MS) {
      this.disconnect();
      this.patch({
        step: 'closed',
        canRetry: true,
        room: null,
        me: null,
        closedReason: 'We lost contact with the TV. If it’s still on, tap Try again.',
      });
    }
  }

  /** "Try again" after losing the TV: reconnect with the saved seat. */
  retry() {
    const seat = loadSeat();
    if (!seat) return this.reset();
    this.patch({ code: seat.room, canRetry: false, closedReason: '', error: '' });
    void this.rejoin(seat.avatar);
  }

  get v() {
    return this.view.get();
  }

  setCode(code: string) {
    this.patch({ code: normalizeRoomCode(code), error: '' });
  }
  setName(name: string) {
    this.patch({ name, error: '' });
  }

  /** Step 1: room code + name → find the room. */
  async submitForm() {
    const code = this.v.code;
    if (!isValidRoomCode(code)) return this.patch({ error: 'Room codes are 4 letters. Check the TV!' });
    const check = checkName(this.v.name);
    if (!check.ok) return this.patch({ error: check.reason });
    this.patch({ name: check.name, busy: true, error: '', step: 'finding' });
    saveLastName(check.name);
    const found = await this.connectAndFind(code);
    if (!found) {
      this.disconnect();
      return this.patch({
        step: 'form',
        busy: false,
        error: this.v.error || `Can't find room ${code}. Check the code on the TV.`,
      });
    }
    const me = this.findMe();
    if (me) this.seat(me);
    else if (this.v.room!.phase !== 'lobby') {
      this.disconnect();
      this.patch({ step: 'form', busy: false, error: 'That game already started. Join when it’s back in the lobby!' });
    } else this.patch({ step: 'avatar', busy: false });
  }

  /** Step 2: pick a character → ask the host for a seat. */
  async pickAvatar(avatar: string) {
    if (this.v.busy) return;
    this.patch({ busy: true, error: '' });
    const res = await this.requestJoin(avatar);
    if (res.ok) {
      saveSeat({ room: this.v.code, playerId: this.v.playerId, name: this.v.name, avatar, savedAt: Date.now() });
      const me = this.findMe();
      this.patch({ busy: false, step: 'seated', me: me ?? { id: this.v.playerId, name: this.v.name, avatar, score: 0, connected: true, vip: false } });
    } else {
      const backToForm = res.error === 'name_taken' || res.error === 'bad_name' || res.error === 'room_full' || res.error === 'in_progress';
      if (backToForm) this.disconnect();
      this.patch({ busy: false, step: backToForm ? 'form' : 'avatar', error: res.message || 'Could not join. Try again!' });
    }
  }

  /** Send an answer for the current item. Re-sent until the host lists us as locked in. */
  submit(game: MiniGameId, item: number, data: unknown, auto = false) {
    const key = this.v.room?.game?.stepKey ?? '';
    if (this.v.submittedFor === key) return;
    this.patch({ submittedFor: key });
    const msg = { playerId: this.v.playerId, game, item, data, auto };
    const send = () => this.t?.send('input', msg);
    send();
    clearInterval(this.retryTimer);
    let tries = 0;
    this.retryTimer = window.setInterval(() => {
      const g = this.v.room?.game;
      const done = !g || g.stepKey !== key || g.round?.locked.includes(this.v.playerId);
      if (done || ++tries > 6) return clearInterval(this.retryTimer);
      send();
    }, 1500);
  }

  /** The host bounced our answer (e.g. a Fake Out fake that was too true): allow a new submit. */
  clearSubmitted() {
    clearInterval(this.retryTimer);
    if (this.v.submittedFor) this.patch({ submittedFor: '' });
  }

  vip(action: VipMsg['action']) {
    this.t?.send('vip', { playerId: this.v.playerId, action });
  }

  start() {
    this.t?.send('start', { playerId: this.v.playerId });
  }

  /** VIP only: how many rounds the next game plays. */
  setRounds(rounds: number) {
    this.t?.send('rounds', { playerId: this.v.playerId, rounds });
  }

  leave() {
    this.t?.send('leave', { playerId: this.v.playerId });
    clearSeat();
    setTimeout(() => this.disconnect(), 150);
    this.patch({ step: 'form', room: null, me: null, error: '', playerId: randomId(12) });
  }

  /** After "the game ended": go back to the join form. */
  reset() {
    clearSeat();
    this.disconnect();
    this.patch({ step: 'form', room: null, me: null, error: '', closedReason: '', canRetry: false, code: '', playerId: randomId(12) });
  }

  // ---------------- internals ----------------

  /** Reload / screen lock: reconnect quietly with the saved seat. */
  private async rejoin(avatar?: string) {
    this.patch({ step: 'finding', busy: true });
    const found = await this.connectAndFind(this.v.code);
    if (!found) {
      clearSeat();
      this.disconnect();
      return this.patch({ step: 'form', busy: false, error: 'That game has ended. Join a new room!' });
    }
    const me = this.findMe();
    if (me) return this.seat(me);
    // Seat expired but the room is still in the lobby: try to take the same character again.
    if (avatar && this.v.room!.phase === 'lobby') {
      this.patch({ busy: false });
      return this.pickAvatar(avatar);
    }
    this.patch({ step: this.v.room!.phase === 'lobby' ? 'avatar' : 'form', busy: false });
  }

  private seat(me: PlayerPublic) {
    saveSeat({ room: this.v.code, playerId: me.id, name: me.name, avatar: me.avatar, savedAt: Date.now() });
    this.patch({ step: 'seated', me, name: me.name, busy: false });
  }

  private connectAndFind(code: string): Promise<boolean> {
    this.disconnect();
    this.patch({ room: null, me: null });
    const t = openRoom(code, { role: 'player', id: this.v.playerId });
    this.t = t;
    this.unsubs.push(
      t.onStatus((conn) => this.patch({ conn })),
      t.on('state', (room) => this.onState(room)),
      t.on('join_result', (r) => {
        if (r.playerId === this.v.playerId && this.pendingJoin) this.pendingJoin(r);
      }),
      t.on('room_closed', ({ reason }) => this.onClosed(reason)),
      t.onPresence((list) => this.onHostPresence(list.some((p) => p.role === 'host'))),
    );
    return new Promise<boolean>((resolve) => {
      let done = false;
      const finish = (ok: boolean) => {
        if (done) return;
        done = true;
        clearInterval(this.helloTimer);
        clearTimeout(timeout);
        stop();
        resolve(ok);
      };
      const stop = this.view.subscribe((v) => v.room?.code === code && finish(true));
      const timeout = window.setTimeout(() => finish(false), FIND_TIMEOUT_MS);
      t.connect()
        .then(() => {
          const hello = () => t.send('hello', { playerId: this.v.playerId });
          hello();
          this.helloTimer = window.setInterval(hello, 1500);
        })
        .catch(() => {
          this.patch({ error: 'No connection to the game server. Check your Wi-Fi and try again.' });
          finish(false);
        });
    });
  }

  private requestJoin(avatar: string): Promise<JoinResultMsg> {
    return new Promise((resolve) => {
      const timeout = window.setTimeout(() => {
        this.pendingJoin = null;
        resolve({ playerId: this.v.playerId, ok: false, message: 'The TV didn’t answer. Try again!' });
      }, JOIN_TIMEOUT_MS);
      this.pendingJoin = (r) => {
        clearTimeout(timeout);
        this.pendingJoin = null;
        resolve(r);
      };
      this.t?.send('join', { playerId: this.v.playerId, name: this.v.name, avatar });
    });
  }

  private onState(room: RoomState) {
    const cur = this.v.room;
    if (cur && cur.code === room.code && room.seq < cur.seq) return; // stale snapshot
    this.lastStateAt = Date.now();
    const me = room.players.find((p) => p.id === this.v.playerId) ?? null;
    const patch: Partial<PhoneView> = { room, me, hostHere: true };
    // Timer: convert "ms left" into a local deadline; ignore tiny network jitter.
    const t = room.game?.timer;
    if (!t) patch.deadline = null;
    else {
      const d = Date.now() + t.remainingMs;
      const stepChanged = cur?.game?.stepKey !== room.game?.stepKey;
      if (stepChanged || this.v.deadline === null || Math.abs(d - this.v.deadline) > 600) patch.deadline = d;
    }
    // Removed from the room (seat expired or kicked) while seated → back to the picker.
    if (this.v.step === 'seated' && !me) {
      clearSeat();
      patch.step = room.phase === 'lobby' ? 'avatar' : 'form';
      patch.error = room.phase === 'lobby' ? 'You were away too long. Pick a character to rejoin!' : 'You were away too long and lost your seat.';
    }
    this.patch(patch);
  }

  private onHostPresence(present: boolean) {
    clearTimeout(this.hostLostTimer);
    if (present) return this.patch({ hostHere: true });
    // Presence can blink during reconnects: only complain after a grace period.
    this.hostLostTimer = window.setTimeout(() => this.patch({ hostHere: false }), HOST_LOST_GRACE_MS);
  }

  private onClosed(reason: string) {
    clearSeat();
    this.disconnect();
    this.patch({ step: 'closed', closedReason: reason, canRetry: false, room: null, me: null });
  }

  private onVisible = () => {
    if (document.visibilityState !== 'visible' || !this.t) return;
    this.t
      .reconnect()
      .then(() => this.t?.send('hello', { playerId: this.v.playerId }))
      .catch(() => {});
  };

  private findMe() {
    return this.v.room?.players.find((p) => p.id === this.v.playerId) ?? null;
  }

  private disconnect() {
    clearInterval(this.helloTimer);
    clearTimeout(this.hostLostTimer);
    this.unsubs.forEach((u) => u());
    this.unsubs = [];
    this.t?.close();
    this.t = null;
    this.patch({ conn: 'closed' });
  }

  private patch(p: Partial<PhoneView>) {
    this.view.set({ ...this.view.get(), ...p });
  }
}
