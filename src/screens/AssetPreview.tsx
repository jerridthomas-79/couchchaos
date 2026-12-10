import { useEffect, useMemo, useState } from 'preact/hooks';
import { allAssets, assetUrl, loadManifest, type AssetEntry } from '../assets';
import { SOUND_NAMES, sfx } from '../lib/sfx';

type Measured = Record<string, { w: number; h: number } | 'error'>;
const CATEGORIES = ['all', 'brand', 'backgrounds', 'avatars', 'minigames', 'ui', 'fx'];

/** #/assets: every manifest asset on light + dark checkerboards for quick art review. */
export function AssetPreview() {
  const [assets, setAssets] = useState<AssetEntry[]>(allAssets());
  const [cat, setCat] = useState('all');
  const [status, setStatus] = useState<'all' | 'placeholder' | 'final'>('all');
  const [measured, setMeasured] = useState<Measured>({});
  const [bust, setBust] = useState(0);
  const [zoom, setZoom] = useState<AssetEntry | null>(null);

  useEffect(() => {
    document.title = 'Assets · Couch Chaos';
    return () => void (document.title = 'Couch Chaos');
  }, []);

  const reload = async () => {
    setAssets([...(await loadManifest())]);
    setMeasured({});
    setBust(Date.now());
  };

  const shown = useMemo(
    () => assets.filter((a) => (cat === 'all' || a.category === cat) && (status === 'all' || a.status === status)),
    [assets, cat, status],
  );
  const finals = assets.filter((a) => a.status === 'final').length;
  const src = (a: AssetEntry) => assetUrl(a.id) + (bust ? `&r=${bust}` : '');
  const onLoad = (a: AssetEntry) => (e: Event) => {
    const img = e.currentTarget as HTMLImageElement;
    setMeasured((m) => ({ ...m, [a.id]: { w: img.naturalWidth, h: img.naturalHeight } }));
  };

  return (
    <div class="ap">
      <header class="ap-head">
        <div>
          <h1>Asset preview</h1>
          <p>
            {assets.length} assets · <span class="ok">{finals} final</span> · {assets.length - finals} placeholder
          </p>
        </div>
        <div class="ap-controls">
          <div class="seg">
            {CATEGORIES.map((c) => (
              <button class={c === cat ? 'on' : ''} onClick={() => setCat(c)} key={c}>
                {c}
              </button>
            ))}
          </div>
          <div class="seg">
            {(['all', 'placeholder', 'final'] as const).map((s) => (
              <button class={s === status ? 'on' : ''} onClick={() => setStatus(s)} key={s}>
                {s}
              </button>
            ))}
          </div>
          <button class="btn btn-small" onClick={reload}>↻ Reload</button>
          <a class="btn btn-small btn-ghost" href="#/host">Host</a>
        </div>
      </header>

      <section class="ap-sounds">
        <h2>Sound effects</h2>
        <p>Tap to hear each one (see docs/SFX_AND_ANIMATION_HANDOFF.md).</p>
        <div class="ap-sound-row">
          {SOUND_NAMES.map((n) => (
            <button class="btn btn-small" key={n} onClick={() => sfx.unlock().then(() => sfx.play(n))}>
              ▶ {n}
            </button>
          ))}
        </div>
      </section>

      <div class="ap-grid">
        {shown.map((a) => {
          const m = measured[a.id];
          const sizeOk = m && m !== 'error' && m.w === a.width && m.h === a.height;
          return (
            <figure class="ap-card" key={a.id}>
              <div class="ap-panes" onClick={() => setZoom(a)} title="Click to view large">
                {(['light', 'dark'] as const).map((tone) => (
                  <div class={`checker ${tone}`} key={tone}>
                    <img
                      src={src(a)}
                      alt={a.id}
                      loading="lazy"
                      onLoad={tone === 'light' ? onLoad(a) : undefined}
                      onError={tone === 'light' ? () => setMeasured((x) => ({ ...x, [a.id]: 'error' })) : undefined}
                    />
                  </div>
                ))}
              </div>
              <figcaption>
                <div class="ap-row">
                  <code class="ap-id">{a.id}</code>
                  <span class={`badge ${a.status}`}>
                    {a.status} v{a.version}
                  </span>
                </div>
                <div class="ap-meta">
                  {a.file} · {a.width}×{a.height} · {a.transparent ? 'transparent' : 'opaque'}
                </div>
                {m === 'error' && <div class="ap-warn">✗ file failed to load</div>}
                {m && m !== 'error' && !sizeOk && (
                  <div class="ap-warn">
                    ✗ actual {m.w}×{m.h}: run <code>npm run assets:fit {a.id}</code>
                  </div>
                )}
                <div class="ap-desc">{a.description}</div>
                <div class="ap-used">Used in: {a.usedIn}</div>
              </figcaption>
            </figure>
          );
        })}
      </div>

      {zoom && (
        <div class="ap-zoom" onClick={() => setZoom(null)}>
          <div class="checker dark">
            <img src={src(zoom)} alt={zoom.id} />
          </div>
          <p>
            <code>{zoom.id}</code> · {zoom.width}×{zoom.height}: click anywhere to close
          </p>
        </div>
      )}
    </div>
  );
}
