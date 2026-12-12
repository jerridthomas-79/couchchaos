// Phones: keep the page at 1:1. iOS Safari ignores `user-scalable=no`, so players were
// pinching or double-tapping into a zoomed page and then couldn't reach the submit buttons.

const DOUBLE_TAP_MS = 350;
const TYPING = 'input, textarea, select, [contenteditable="true"]';

let installed = false;

/** Block pinch and double-tap zoom while `active()` is true (the phone screens). */
export function installZoomLock(active: () => boolean) {
  if (installed || typeof window === 'undefined') return;
  installed = true;
  const block = (e: Event) => {
    if (active() && e.cancelable) e.preventDefault();
  };

  // iOS Safari pinch gestures.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, block, { passive: false });
  // Two-finger pinch anywhere else (Android with "force zoom", older WebKit).
  document.addEventListener('touchmove', (e) => e.touches.length > 1 && block(e), { passive: false });
  document.addEventListener('touchstart', (e) => e.touches.length > 1 && block(e), { passive: false });
  // Ctrl + wheel / trackpad pinch.
  document.addEventListener('wheel', (e) => e.ctrlKey && block(e), { passive: false });

  // Double-tap zoom: swallow the second quick tap, but still deliver it as a click so fast
  // taps on buttons (like the +/- steppers) keep working.
  let lastTap = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      if (!active() || e.touches.length > 0 || e.changedTouches.length !== 1) return;
      const now = Date.now();
      const quick = now - lastTap < DOUBLE_TAP_MS;
      lastTap = now;
      const target = e.target as Element | null;
      if (!quick || !e.cancelable || !target || target.closest(TYPING)) return;
      e.preventDefault();
      const clickable = target.closest('button, a, label, [role="button"]') as HTMLElement | null;
      if (clickable && !(clickable as HTMLButtonElement).disabled) clickable.click();
    },
    { passive: false },
  );

  // If a browser zoomed into a text field anyway, snap back once the keyboard closes.
  document.addEventListener('focusout', (e) => {
    if (!active() || !(e.target as Element | null)?.matches?.(TYPING)) return;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta || (window.visualViewport?.scale ?? 1) <= 1) return;
    const content = meta.content;
    meta.content = content + ', initial-scale=1';
    requestAnimationFrame(() => (meta.content = content));
  });
}
