import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export const STAGE_W = 1920;
export const STAGE_H = 1080;

/** A fixed 1920x1080 design canvas, scaled to fit any screen (letterboxed). */
export function Stage({ children, background }: { children: ComponentChildren; background?: string }) {
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  return (
    <div class="stage-viewport">
      <div
        class="stage"
        style={{
          width: `${STAGE_W}px`,
          height: `${STAGE_H}px`,
          transform: `translate(-50%, -50%) scale(${scale})`,
          backgroundImage: background ? `url("${background}")` : undefined,
        }}
      >
        {children}
      </div>
    </div>
  );
}
