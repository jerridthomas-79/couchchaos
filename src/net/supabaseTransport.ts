import { createClient, type RealtimeChannel, type SupabaseClient } from '@supabase/supabase-js';
import type { EventMap, EventName, PresenceMeta } from './protocol';
import { Emitter, type ConnStatus, type Transport } from './transport';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const supabaseConfigured = Boolean(URL && KEY);

let client: SupabaseClient | null = null;
function getClient(): SupabaseClient {
  if (!supabaseConfigured) throw new Error('Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env');
  // No auth needed: public Broadcast/Presence channels only.
  return (client ??= createClient(URL!, KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    realtime: { params: { eventsPerSecond: 20 } },
  }));
}

export class SupabaseTransport implements Transport {
  private channel: RealtimeChannel | null = null;
  private bus = new Emitter();
  private meta: PresenceMeta;
  private status: ConnStatus = 'closed';
  private closed = false;
  private connecting: Promise<void> | null = null;

  constructor(public readonly topic: string, meta: PresenceMeta) {
    this.meta = meta;
  }

  connect(): Promise<void> {
    if (this.connecting) return this.connecting;
    this.closed = false;
    this.setStatus(this.status === 'closed' ? 'connecting' : 'reconnecting');
    const sb = getClient();
    const ch = sb.channel(this.topic, {
      config: { broadcast: { self: false, ack: false }, presence: { key: this.meta.id } },
    });
    this.channel = ch;

    // Forward every broadcast event to our emitter.
    ch.on('broadcast', { event: '*' }, (msg: { event: string; payload: unknown }) => {
      this.bus.emit('msg:' + msg.event, msg.payload);
    });
    ch.on('presence', { event: 'sync' }, () => this.bus.emit('presence', this.presence()));

    this.connecting = new Promise<void>((resolve, reject) => {
      let settled = false;
      ch.subscribe(async (status, err) => {
        if (this.channel !== ch) return; // stale channel
        if (status === 'SUBSCRIBED') {
          this.setStatus('connected');
          try {
            await ch.track({ ...this.meta, at: Date.now() });
          } catch (e) {
            console.warn('[net] track failed', e);
          }
          if (!settled) ((settled = true), resolve());
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          // supabase-js retries on its own; surface it so the UI can say "reconnecting".
          this.setStatus(this.closed ? 'closed' : 'reconnecting');
          if (!settled) ((settled = true), reject(err ?? new Error(status)));
        } else if (status === 'CLOSED') {
          this.setStatus('closed');
        }
      });
    }).finally(() => (this.connecting = null));
    return this.connecting;
  }

  async reconnect(): Promise<void> {
    if (this.closed) return;
    const ch = this.channel;
    if (ch && ch.state === 'joined') {
      // Still joined: re-track presence in case it was dropped while asleep.
      ch.track({ ...this.meta, at: Date.now() }).catch(() => {});
      return;
    }
    if (ch) await getClient().removeChannel(ch).catch(() => {});
    this.channel = null;
    await this.connect();
  }

  send<E extends EventName>(event: E, payload: EventMap[E]): void {
    const ch = this.channel;
    if (!ch) return;
    ch.send({ type: 'broadcast', event, payload }).catch((e) => console.warn('[net] send failed', event, e));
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

  presence(): PresenceMeta[] {
    const state = (this.channel?.presenceState() ?? {}) as Record<string, PresenceMeta[]>;
    return Object.values(state).flat();
  }

  close() {
    this.closed = true;
    const ch = this.channel;
    this.channel = null;
    if (ch) {
      ch.untrack().catch(() => {});
      getClient().removeChannel(ch).catch(() => {});
    }
    this.setStatus('closed');
  }

  private setStatus(s: ConnStatus) {
    if (s === this.status) return;
    this.status = s;
    this.bus.emit('status', s);
  }
}
