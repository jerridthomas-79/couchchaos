import { useEffect, useState } from 'preact/hooks';

/** Animates a number from `from` to `to`. */
export function CountUp({ from, to, ms = 1400, delay = 0 }: { from: number; to: number; ms?: number; delay?: number }) {
  const [v, setV] = useState(from);
  useEffect(() => {
    let raf = 0;
    const start = performance.now() + delay;
    const tick = (t: number) => {
      const k = Math.min(1, Math.max(0, (t - start) / ms));
      const eased = 1 - Math.pow(1 - k, 3);
      setV(Math.round(from + (to - from) * eased));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [from, to, ms, delay]);
  return <>{v.toLocaleString()}</>;
}
