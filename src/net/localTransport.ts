import type { EventMap, EventName, PresenceMeta } from './protocol';
import { Emitter, type ConnStatus, type Transport } from './transport';

// Offline stand-in for Supabase Realtime: tabs of the SAME browser talk over BroadcastChannel.
// Enable with ?net=local on every tab (host + "phones"). Great for testing without Wi-Fi/phones.

const BEAT_MS = 1000;
const EXPIRE_MS = 3500;

type Wire =
  | { t: 'msg'; event: string; payload: unknown; from: string }
  | { t: 'beat'; meta: PresenceMeta }
  | { t: 'bye'; id: string };

export class LocalTransport implements Transport {
  private bc: BroadcastChannel | null = null;
  private bus = new Emitter();
  private peers = new Map<string, { meta: PresenceMeta; seen: number }>();
  private timer: number | undefined;
  private status: ConnStatus = 'closed';

  constructor(public readonly topic: string, private meta: PresenceMeta) {}

  async connect() {
    if (this.bc) return;
    this.setStatus('connecting');
    const bc = new BroadcastChannel('couchchaos:' + this.topic);
    this.bc = bc;
    bc.onmessage = (e: MessageEvent<Wire>) => {
      const w = e.data;
      if (w.t === 'msg') this.bus.emit('msg:' + w.event, w.payload);
      else if (w.t === 'beat') {
        const known = this.peers.has(w.meta.id);
        this.peers.set(w.meta.id, { meta: w.meta, seen: Date.now() });
        if (!known) {
          this.emitPresence();
          this.beat(); // let newcomers see us right away
        }
      } else if (w.t === 'bye') {
        if (this.peers.delete(w.id)) this.emitPresence();
      }
    };
    this.peers.set(this.meta.id, { meta: this.meta, seen: Infinity });
    this.beat();
    this.timer = window.setInterval(() => {
      this.beat();
      const now = Date.now();
      let changed = false;
      for (const [id, p] of this.peers) if (now - p.seen > EXPIRE_MS) (this.peers.delete(id), (changed = true));
      if (changed) this.emitPresence();
    }, BEAT_MS);
    window.addEventListener('pagehide', this.bye);
    // Give peers a moment to announce themselves, like a presence sync.
    await new Promise((r) => setTimeout(r, 300));
    this.setStatus('connected');
    this.emitPresence();
  }

  async reconnect() {
    if (!this.bc) await this.connect();
  }

  send<E extends EventName>(event: E, payload: EventMap[E]) {
    this.bc?.postMessage({ t: 'msg', event, payload, from: this.meta.id } satisfies Wire);
  }
  on<E extends EventName>(event: E, cb: (payload: EventMap[E]) => void) {
    return this.bus.on('msg:' + event, cb);
  }
  onPresence(cb: (list: PresenceMeta[]) => void) {
    return this.bus.on('presence', cb);
  }
  onStatus(cb: (s: ConnStatus) => void) {
    cb(this.status);
    return this.bus.on('status', cb);
  }
  presence() {
    return [...this.peers.values()].map((p) => p.meta);
  }
  close() {
    this.bye();
    window.removeEventListener('pagehide', this.bye);
    clearInterval(this.timer);
    this.bc?.close();
    this.bc = null;
    this.peers.clear();
    this.setStatus('closed');
  }

  private bye = () => this.bc?.postMessage({ t: 'bye', id: this.meta.id } satisfies Wire);
  private beat() {
    this.bc?.postMessage({ t: 'beat', meta: this.meta } satisfies Wire);
  }
  private emitPresence() {
    this.bus.emit('presence', this.presence());
  }
  private setStatus(s: ConnStatus) {
    if (s === this.status) return;
    this.status = s;
    this.bus.emit('status', s);
  }
}
