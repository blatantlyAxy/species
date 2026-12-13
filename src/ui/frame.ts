// 1.14.2: inside another page's frame (the itch.io embed) the game scrolls itself.
// itch.io frames games with scrolling turned off, so a screen taller than the frame (the Gene Points screen on a phone)
// could never be scrolled to its Done button. In a frame, <html> gets the class "framed" and #root becomes the
// scrolling box (styles.css). On its own page the game scrolls as before. "?embed" in the address turns it on for testing.

export function isFramed(): boolean {
  try {
    if (new URLSearchParams(location.search).has('embed')) return true;
    return window.self !== window.top;
  } catch {
    // a cross-origin parent can make even reading window.top throw; that is a frame too
    return true;
  }
}

export function markFramed(): void {
  if (isFramed()) document.documentElement.classList.add('framed');
}

/** Back to the top of the page, for a new screen. Covers both the framed box and the page's own scroll. */
export function scrollToTop(): void {
  const root = document.getElementById('root');
  if (root) root.scrollTop = 0;
  const page = document.scrollingElement;
  if (page) page.scrollTop = 0;
}
