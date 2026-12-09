import { useEffect, useState } from 'preact/hooks';

function useNow(intervalMs = 200) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/** Seconds left until a local-clock deadline. */
export function useSecondsLeft(deadline: number | null) {
  const now = useNow();
  return deadline === null ? null : Math.max(0, Math.ceil((deadline - now) / 1000));
}

/** Round countdown ring with the seconds in the middle. */
export function CountdownRing({ deadline, totalMs, size = 140 }: { deadline: number | null; totalMs: number; size?: number }) {
  const now = useNow(100);
  if (deadline === null) return null;
  const left = Math.max(0, deadline - now);
  const frac = totalMs > 0 ? left / totalMs : 0;
  const r = 44;
  const c = 2 * Math.PI * r;
  const secs = Math.ceil(left / 1000);
  return (
    <div class={`ring ${secs <= 5 ? 'urgent' : ''}`} style={{ width: `${size}px`, height: `${size}px` }}>
      <svg viewBox="0 0 100 100">
        <circle cx="50" cy="50" r={r} class="ring-bg" />
        <circle cx="50" cy="50" r={r} class="ring-fg" style={{ strokeDasharray: `${c}`, strokeDashoffset: `${c * (1 - frac)}` }} />
      </svg>
      <span>{secs}</span>
    </div>
  );
}

/** Thin bar version for phones. */
export function CountdownBar({ deadline, totalMs }: { deadline: number | null; totalMs: number }) {
  const now = useNow(100);
  if (deadline === null) return null;
  const frac = totalMs > 0 ? Math.max(0, deadline - now) / totalMs : 0;
  return (
    <div class={`cbar ${frac * totalMs < 5000 ? 'urgent' : ''}`}>
      <div style={{ width: `${frac * 100}%` }} />
    </div>
  );
}
