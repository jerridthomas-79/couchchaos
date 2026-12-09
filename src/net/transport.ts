import type { EventMap, EventName, PresenceMeta } from './protocol';

export type ConnStatus = 'connecting' | 'connected' | 'reconnecting' | 'closed' | 'error';

/**
 * A room channel. Two implementations:
 *  - SupabaseTransport: Supabase Realtime Broadcast + Presence (the real thing)
 *  - LocalTransport: BroadcastChannel between tabs of one browser (offline testing, `?net=local`)
 */
export interface Transport {
  readonly topic: string;
  connect(): Promise<void>;
  send<E extends EventName>(event: E, payload: EventMap[E]): void;
  on<E extends EventName>(event: E, cb: (payload: EventMap[E]) => void): () => void;
  /** Called with the full presence list whenever it changes. */
  onPresence(cb: (list: PresenceMeta[]) => void): () => void;
  onStatus(cb: (s: ConnStatus) => void): () => void;
  presence(): PresenceMeta[];
  /** Re-establish after the phone wakes up / network blips. Safe to call any time. */
  reconnect(): Promise<void>;
  close(): void;
}

export type Listener<T> = (v: T) => void;

/** Tiny typed event emitter shared by both transports. */
export class Emitter {
  private map = new Map<string, Set<Listener<any>>>();
  on(event: string, cb: Listener<any>): () => void {
    let set = this.map.get(event);
    if (!set) this.map.set(event, (set = new Set()));
    set.add(cb);
    return () => set!.delete(cb);
  }
  emit(event: string, v: unknown) {
    this.map.get(event)?.forEach((cb) => {
      try {
        cb(v);
      } catch (e) {
        console.error(`[net] handler for "${event}" threw`, e);
      }
    });
  }
}
