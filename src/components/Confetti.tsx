import { useMemo } from 'preact/hooks';
import { assetUrl } from '../assets';

/** Falling confetti from the fx/confetti_0N.png art. `size` is the base piece size in CSS px. */
export function Confetti({ count = 70, size = 44, delay = 0, seconds = 4.5 }: { count?: number; size?: number; delay?: number; seconds?: number }) {
  const bits = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        src: assetUrl(`confetti_0${(i % 6) + 1}`),
        left: Math.random() * 100,
        delay: delay + Math.random() * seconds,
        dur: seconds * (0.75 + Math.random() * 0.5),
        size: size * (0.6 + Math.random() * 0.8),
        rot: Math.round(Math.random() * 900 - 450),
        drift: Math.round(Math.random() * 200 - 100),
      })),
    [count, size, delay, seconds],
  );
  return (
    <div class="confetti" aria-hidden="true">
      {bits.map((b, i) => (
        <img
          key={i}
          src={b.src}
          alt=""
          class="confetti-bit"
          style={{
            left: `${b.left}%`,
            width: `${b.size}px`,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
            ['--rot' as string]: `${b.rot}deg`,
            ['--drift' as string]: `${b.drift}px`,
          }}
        />
      ))}
    </div>
  );
}
