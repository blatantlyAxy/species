import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { CrashBoundary } from './ui/Support';
import { initSound } from './ui/sound/audio';
import { isNativeApp, watchBackButton } from './ui/native';
import { restoreSaves } from './ui/storage';
import { showStageBadge } from './ui/stage';
import { markFramed } from './ui/frame';
import { playSplash } from './ui/pixel/splash';
import { reducedMotion } from './ui/motion';
import './ui/styles.css';
import './ui/theme.css';
import { installUiKit } from './ui/uikit';
import { VALLEY as valleyUrl } from './ui/art/assets';
import { LOGO_CLEAR as logoUrl } from './ui/art/titleArt';

installUiKit();
// 2.10.7: the store apps draw under the phone's status bar, so styles.css keeps a band there (his note, Dec 30)
if (isNativeApp()) {
  document.documentElement.classList.add('native');
  // after the keyboard closes, the iPhone app can leave the page shifted up past its end: put it back in range
  document.addEventListener('focusout', () => setTimeout(() => {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo(0, Math.min(window.scrollY, max));
  }, 150));
}
initSound();
showStageBadge();
markFramed();

// the opening splash (2.10.16: the stag that trots up and bows) plays over the title while the game starts under it. Not for
// automated browsers (the test players), and not with ?nosplash; ?splash forces it.
{
  const host = document.getElementById('splash');
  if (host) {
    const q = new URLSearchParams(location.search);
    const skip = q.has('nosplash') || (navigator.webdriver && !q.has('splash'));
    let still = reducedMotion();
    try { still = still || !!JSON.parse(localStorage.getItem('species_account_v1') || '{}')?.settings?.reduceMotion; } catch { /* ignore */ }
    if (skip) host.remove(); else void playSplash(host, still, valleyUrl, logoUrl);
  }
}

// Android's back button closes menus first (does nothing on the website or iPhone).
watchBackButton();

// In the phone apps, saves lost by the web view are restored first; on the website this resolves at once.
void restoreSaves().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <CrashBoundary>
        <App />
      </CrashBoundary>
    </StrictMode>,
  );
});

// Offline support and install. Only in the built site; the dev server stays uncached, and the phone apps
// already carry the whole game, so they skip it.
if (import.meta.env.PROD && !isNativeApp() && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { navigator.serviceWorker.register('./sw.js').catch(() => undefined); });
}
