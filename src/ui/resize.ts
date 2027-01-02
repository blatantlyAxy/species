// 2.11.4 (his crash report, Jan 2: "ResizeObserver loop completed with undelivered notifications" on iPhone, live):
// a ResizeObserver whose callback changes the size of what it watches (a canvas fitted to its box, a scroll view that
// re-measures) makes the browser drop the rest of that frame's notices and report it as an error. The work now runs in
// the next animation frame, once per frame, so the callback never resizes anything inside the observer's own turn.
export function watchSize(fn: () => void): ResizeObserver | null {
  if (typeof ResizeObserver !== 'function') return null;
  let raf = 0;
  const later = typeof requestAnimationFrame === 'function'
    ? () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fn(); }); }
    : fn;
  return new ResizeObserver(later);
}
/** The browser's own notice about such a loop. It is a warning, not a fault: the page carries on. */
export const isResizeLoopNotice = (msg: unknown): boolean => typeof msg === 'string' && /^ResizeObserver loop (completed with undelivered notifications|limit exceeded)/.test(msg);
