import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Haptics, ImpactStyle } from '@capacitor/haptics';

// The few places where the iPhone and Android apps behave differently from the website.
// On the website every function here falls back to the browser and never throws.
// Saves in the apps are handled by appBackend in saveBackend.ts.

/** True inside the App Store or Google Play app, false on the website. */
export const isNativeApp = (): boolean => {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
};

/** 'ios', 'android' or 'web': sent with play counts and error reports so the store apps can be told apart from the site. */
export const platformName = (): string => {
  try { return Capacitor.getPlatform(); } catch { return 'web'; }
};

/** Where the privacy policy lives. Opened in the phone's browser from the apps. */
export const PRIVACY_URL = 'https://species.startswithakshay.workers.dev/privacy';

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

/**
 * 2.8.1: Android's back button. It acts like the Esc key (closes the open sheet, menu or card). When nothing took the
 * Esc, the app goes to the background instead of closing, so the life in progress is still there when the player
 * comes back. iPhone has no back button. Safe to call on the website: it does nothing there.
 */
export function watchBackButton(): void {
  if (platformName() !== 'android') return;
  void CapApp.addListener('backButton', () => {
    const target: EventTarget = document.activeElement ?? document.body;
    const esc = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    target.dispatchEvent(esc);
    if (!esc.defaultPrevented) void CapApp.minimizeApp().catch(() => undefined);
  }).catch(() => undefined);
}
