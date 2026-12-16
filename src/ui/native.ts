import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { STAGE } from './stage';

// The few places where the iPhone and Android apps behave differently from the website.
// On the website every function here falls back to the browser and never throws.
// Saves in the apps are handled by appBackend in saveBackend.ts.

/** True inside the App Store or Google Play app, false on the website. */
export const isNativeApp = (): boolean => {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
};

/** The live site. The apps open its pages in the phone's browser. */
const LIVE_SITE = 'https://species.startswithakshay.workers.dev';
/** 2.5.0: dev, test and preview copies link to their own pages, so draft legal pages can be read there first. */
const SITE = STAGE ? '' : LIVE_SITE;

/** Where the privacy policy lives. Opened in the phone's browser from the apps. */
export const PRIVACY_URL = `${SITE}/privacy`;
/** 2.5.0: where the terms of use live. */
export const TERMS_URL = `${SITE}/terms`;

/** A short celebratory buzz. iPhone ignores navigator.vibrate, so the apps use native haptics. */
export function celebrateBuzz(): void {
  if (isNativeApp()) {
    void Haptics.impact({ style: ImpactStyle.Heavy })
      .then(() => new Promise((r) => setTimeout(r, 160)))
      .then(() => Haptics.impact({ style: ImpactStyle.Medium }))
      .catch(() => undefined);
    return;
  }
  try { navigator.vibrate?.([40, 60, 120]); } catch { /* not allowed here */ }
}

let buzzOn = true;
/** 2.4.0: the Vibration switch in Settings. */
export function setVibration(on: boolean): void { buzzOn = on; }

/** 2.4.0: a short hard buzz when a hunter's ambush or dive hits you. Off with the Vibration switch. */
export function hitBuzz(): void {
  if (!buzzOn) return;
  if (isNativeApp()) {
    void Haptics.impact({ style: ImpactStyle.Heavy }).catch(() => undefined);
    return;
  }
  try { navigator.vibrate?.(90); } catch { /* not allowed here */ }
}
