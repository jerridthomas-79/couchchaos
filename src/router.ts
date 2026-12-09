import { useEffect, useState } from 'preact/hooks';

// Hash routes so GitHub Pages never needs server-side rewrites.
export type Route = 'host' | 'assets' | 'phone';

export function parseRoute(hash = location.hash): Route {
  const path = hash.replace(/^#/, '').replace(/\/+$/, '') || '/';
  if (path === '/host') return 'host';
  if (path === '/assets') return 'assets';
  return 'phone';
}

export function useRoute(): Route {
  const [route, setRoute] = useState(parseRoute());
  useEffect(() => {
    const on = () => setRoute(parseRoute());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}

/** Room code from the join URL (?room=ABCD), used by the QR code. */
export function roomFromUrl(): string {
  return (new URLSearchParams(location.search).get('room') || '').toUpperCase().slice(0, 4);
}
