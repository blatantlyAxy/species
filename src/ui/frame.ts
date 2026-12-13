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
}

/** Back to the top of the page, for a new screen. Covers both the framed box and the page's own scroll. */
export function scrollToTop(): void {
  const root = document.getElementById('root');
  if (root) root.scrollTop = 0;
  const page = document.scrollingElement;
  if (page) page.scrollTop = 0;
}
