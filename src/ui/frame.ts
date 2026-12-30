// 1.14.2: inside another page's frame (the itch.io embed) the game scrolls itself.
// itch.io frames games with scrolling turned off, so a screen taller than the frame (the Gene Points screen on a phone)
// could never be scrolled to its Done button. In a frame, <html> gets the class "framed" and #root becomes the
// scrolling box (styles.css). On its own page the game scrolls as before. "?embed" in the address turns it on for testing.
//
// 1.14.3: an app's own browser (Reddit's on iPhone, for one) lays the itch.io page under its floating top bar and
// status bar, and puts its own sheet over the bottom. Inside a frame the game cannot see those bars or scroll the page
// out from under them, so the top of every screen (the Menu button, the event card's title) sat hidden. In a frame
// inside such a browser <html> also gets the class "inapp", and styles.css keeps the game clear of both edges.
// "?inapp" in the address (with "?embed") turns it on for testing.

function params(): URLSearchParams {
  try {
    return new URLSearchParams(location.search);
  } catch {
    return new URLSearchParams();
  }
}

export function isFramed(): boolean {
  try {
    if (params().has('embed')) return true;
    return window.self !== window.top;
  } catch {
    // a cross-origin parent can make even reading window.top throw; that is a frame too
    return true;
  }
}

/** Apps whose own browsers name themselves in the user agent. */
const APP_TOKENS = /\b(Reddit|Instagram|FBAN|FBAV|FB_IAB|FBIOS|Twitter|TwitterAndroid|LinkedInApp|Snapchat|TikTok|musical_ly|BytedanceWebview|Line\/|Discord|Pinterest|GSA\/)/i;

/**
 * Whether this looks like an app's own browser rather than Safari, Chrome or another full browser. On iPhone and iPad
 * every full browser (Safari, Chrome, Firefox, Edge) keeps "Safari/" in its user agent; an app's plain web view does not.
 * Elsewhere only apps that name themselves are caught.
 */
export function isInAppBrowser(ua: string = navigator.userAgent, touchPoints: number = navigator.maxTouchPoints ?? 0): boolean {
  if (APP_TOKENS.test(ua)) return true;
  const ios = /\b(iPhone|iPad|iPod)\b/.test(ua) || (/\bMacintosh\b/.test(ua) && touchPoints > 1);
  return ios && /AppleWebKit/.test(ua) && !/\bSafari\//.test(ua);
}

export function markFramed(): void {
  if (!isFramed()) return;
  const html = document.documentElement;
  html.classList.add('framed');
  if (params().has('inapp') || isInAppBrowser()) html.classList.add('inapp');
  watchScrolling();
}

/** Back to the top of the page, for a new screen. Covers both the framed box and the page's own scroll. */
export function scrollToTop(): void {
  const root = document.getElementById('root');
  if (root) { markOwnScroll(); root.scrollTop = 0; }
  const page = document.scrollingElement;
  if (page) page.scrollTop = 0;
  // 2.10.7: in the iPhone app the page could stay shifted up after the keyboard closed; this sets it back
  try { window.scrollTo(0, 0); } catch { /* ignore */ }
}

// 1.14.4: a Safari player on itch.io still could not scroll after 1.14.3, and the cause could not be seen from here.
// In a frame the game now watches its own scrolling box: whether a swipe, wheel or key has ever moved it, and how many
// swipes and wheel turns moved nothing although there was more to see. ScrollHelper (ScrollHelper.tsx) shows a small
// arrow that pages the screen whenever there is more below and no gesture has moved it yet, and the play log and the
// feedback note carry these counts (frameNote) so a report says what happened.

export interface ScrollWatch {
  /** A swipe, wheel or key moved the scrolling box at least once. */
  gestureWorked: boolean;
  /** Swipes that should have scrolled and did not. */
  deadSwipes: number;
  /** Wheel or trackpad turns that should have scrolled and did not. */
  deadWheels: number;
  /** Times the arrow was used. */
  helperUsed: number;
}

export const scrollWatch: ScrollWatch = { gestureWorked: false, deadSwipes: 0, deadWheels: 0, helperUsed: 0 };
const listeners = new Set<() => void>();
let ownScrollUntil = 0;

/** The next scroll events come from the game itself (a new screen, the arrow), not from the player. */
export function markOwnScroll(ms = 700): void {
  ownScrollUntil = Date.now() + ms;
}

export function onScrollWatch(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

function changed(): void {
  for (const f of Array.from(listeners)) f();
}

/** The framed scrolling box (#root), or null when the game is not in a frame. */
export function scrollBox(): HTMLElement | null {
  if (typeof document === 'undefined' || !document.documentElement.classList.contains('framed')) return null;
  return document.getElementById('root');
}

/** How far the box can still go down and up, in pixels. */
export function scrollRoom(el: HTMLElement): { down: number; up: number } {
  return { down: Math.max(0, el.scrollHeight - el.clientHeight - el.scrollTop), up: Math.max(0, el.scrollTop) };
}

/** Pages the box by most of its height; dir 1 is down, -1 is up. */
export function pageScroll(dir: 1 | -1): void {
  const el = scrollBox();
  if (!el) return;
  scrollWatch.helperUsed += 1;
  markOwnScroll(900);
  const by = Math.max(80, Math.round(el.clientHeight * 0.75)) * dir;
  const before = el.scrollTop;
  try {
    el.scrollBy({ top: by, behavior: 'smooth' });
  } catch {
    el.scrollTop = before + by;
  }
  // an engine that ignores smooth scrolling on an element still gets there
  setTimeout(() => { if (el.scrollTop === before) el.scrollTop = before + by; changed(); }, 450);
  changed();
}

/** Starts watching the framed box. Safe to call more than once; does nothing outside a frame. */
export function watchScrolling(): void {
  const el = scrollBox();
  if (!el || el.dataset.watched) return;
  el.dataset.watched = '1';
  el.addEventListener('scroll', () => {
    if (Date.now() > ownScrollUntil && !scrollWatch.gestureWorked) scrollWatch.gestureWorked = true;
    changed();
  }, { passive: true });
  let startY = 0;
  let startTop = 0;
  let room = { down: 0, up: 0 };
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (!t) return;
    startY = t.clientY;
    startTop = el.scrollTop;
    room = scrollRoom(el);
  }, { passive: true });
  el.addEventListener('touchend', (e) => {
    const t = e.changedTouches[0];
    if (!t) return;
    const dy = startY - t.clientY; // positive: finger moved up, so the page should move down
    const wanted = dy > 40 ? room.down : dy < -40 ? room.up : 0;
    // momentum can still be running at touchend, so judge a moment later
    setTimeout(() => {
      if (wanted > 8 && el.scrollTop === startTop) { scrollWatch.deadSwipes += 1; changed(); }
    }, 250);
  }, { passive: true });
  el.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) < 4) return;
    const r = scrollRoom(el);
    const wanted = e.deltaY > 0 ? r.down : r.up;
    const top = el.scrollTop;
    setTimeout(() => {
      if (wanted > 8 && el.scrollTop === top) { scrollWatch.deadWheels += 1; changed(); }
    }, 250);
  }, { passive: true });
  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => changed());
    ro.observe(el);
    const watchChild = () => { const c = el.firstElementChild; if (c) ro.observe(c); };
    watchChild();
    if (typeof MutationObserver !== 'undefined') new MutationObserver(() => { watchChild(); changed(); }).observe(el, { childList: true });
  }
  window.addEventListener('resize', () => changed());
}

/** One line on how the game is shown and how scrolling went, for the play log and the feedback note. */
export function frameNote(): string {
  if (typeof document === 'undefined') return 'Frame: unknown';
  const html = document.documentElement;
  if (!html.classList.contains('framed')) return 'Frame: own page';
  const el = document.getElementById('root');
  const view = `${window.innerWidth}x${window.innerHeight}`;
  const box = el ? `box ${el.clientHeight} of ${el.scrollHeight} tall at ${Math.round(el.scrollTop)}` : 'no box';
  const w = scrollWatch;
  return `Frame: ${html.classList.contains('inapp') ? 'app browser' : 'yes'}, view ${view}, ${box}, `
    + `gesture scroll ${w.gestureWorked ? 'worked' : 'not seen'}, dead swipes ${w.deadSwipes}, dead wheel ${w.deadWheels}, arrow used ${w.helperUsed}`;
}
