import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './ui/App';
import { CrashBoundary } from './ui/Support';
import { initSound } from './ui/sound/audio';
import { isNativeApp } from './ui/native';
import { restoreSaves } from './ui/storage';
import { TEST_OPEN_ALL, showStageBadge } from './ui/stage';
import { TEST_CLOUD_ON_KEY, setCloudProvider, syncCloud, testCloudProvider } from './ui/cloudSync';
import { markFramed } from './ui/frame';
import './ui/styles.css';

initSound();
showStageBadge();
markFramed();

// 2.5.0: no real cloud save yet (iCloud and Play Games need the developer accounts, SAVES.md). Dev and test copies
// can switch on a pretend cloud in Settings to try it; it stays on after a reload.
if (TEST_OPEN_ALL) {
  try { if (localStorage.getItem(TEST_CLOUD_ON_KEY)) setCloudProvider(testCloudProvider()); } catch { /* ignore */ }
}

// In the phone apps, saves lost by the web view are restored first; on the website this resolves at once.
// Then the cloud copy, if there is one, is settled against this device (at most 3 seconds, so offline never waits).
void restoreSaves().then(() => syncCloud('launch')).finally(() => {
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
