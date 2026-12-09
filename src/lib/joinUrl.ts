import { netMode } from '../net';

const LOCAL_NAMES = ['localhost', '127.0.0.1', '[::1]'];

/** True when the TV page was opened as localhost, which phones can't reach. */
export const onLocalhost = () => LOCAL_NAMES.includes(location.hostname);

/** The URL phones open (QR code). Prefills the room code via ?room=. */
export function joinUrl(code: string): string {
  const u = new URL(location.href);
  if (onLocalhost() && __LAN_HOST__) u.hostname = __LAN_HOST__;
  const params = new URLSearchParams();
  params.set('room', code);
  if (netMode() === 'local') params.set('net', 'local');
  u.search = params.toString();
  u.hash = '#/';
  return u.toString();
}

/** Short, readable version for the TV ("192.168.1.20:5173/?room=ABCD" or "you.github.io/couchchaos"). */
export function displayJoinUrl(): string {
  const u = new URL(location.href);
  if (onLocalhost() && __LAN_HOST__) u.hostname = __LAN_HOST__;
  return (u.host + u.pathname).replace(/\/$/, '');
}
