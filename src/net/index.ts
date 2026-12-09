import type { PresenceMeta } from './protocol';
import type { Transport } from './transport';
import { LocalTransport } from './localTransport';
import { SupabaseTransport, supabaseConfigured } from './supabaseTransport';

/** `?net=local` → BroadcastChannel between tabs (offline testing). Otherwise Supabase Realtime. */
export function netMode(): 'local' | 'supabase' {
  return new URLSearchParams(location.search).get('net') === 'local' ? 'local' : 'supabase';
}

export function canConnect(): boolean {
  return netMode() === 'local' || supabaseConfigured;
}

export function openRoom(code: string, meta: Omit<PresenceMeta, 'at'>): Transport {
  const topic = `room:${code}`;
  const m = { ...meta, at: Date.now() };
  return netMode() === 'local' ? new LocalTransport(topic, m) : new SupabaseTransport(topic, m);
}

export type { Transport, ConnStatus } from './transport';
