// Runtime access to public/assets/manifest.json.
// The manifest is fetched at startup (not bundled), so swapping art + bumping a version
// needs no code change, and the ?v=<version> query string busts phone caches.

export type AssetStatus = 'placeholder' | 'final';
export interface AssetEntry {
  id: string;
  file: string;
  width: number;
  height: number;
  transparent: boolean;
  category: string;
  usedIn: string;
  status: AssetStatus;
  version: number;
  description: string;
  prompt: string;
}

const BASE = import.meta.env.BASE_URL; // './' in builds
let entries: AssetEntry[] = [];
let byId = new Map<string, AssetEntry>();

export async function loadManifest(): Promise<AssetEntry[]> {
  const res = await fetch(`${BASE}assets/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Could not load asset manifest (${res.status})`);
  const json = (await res.json()) as { assets: AssetEntry[] };
  entries = json.assets;
  byId = new Map(entries.map((a) => [a.id, a]));
  return entries;
}

export const allAssets = () => entries;
export const getAsset = (id: string) => byId.get(id);

/** URL for an asset id, cache-busted by its manifest version. */
export function assetUrl(id: string): string {
  const a = byId.get(id);
  if (!a) {
    if (import.meta.env.DEV) console.warn(`[assets] unknown asset id "${id}"`);
    return '';
  }
  return `${BASE}assets/${a.file}?v=${a.version}`;
}

/** Warm the browser cache so screens don't pop in. */
export function preloadAssets(ids: string[] = entries.map((a) => a.id)): Promise<void> {
  return Promise.all(
    ids.map(
      (id) =>
        new Promise<void>((resolve) => {
          const img = new Image();
          img.onload = img.onerror = () => resolve();
          img.src = assetUrl(id);
        }),
    ),
  ).then(() => undefined);
}
