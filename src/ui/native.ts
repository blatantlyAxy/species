import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { Preferences } from '@capacitor/preferences';

// The few places where the iPhone and Android apps behave differently from the website.
// On the website every function here falls back to the browser and never throws.

/** True inside the App Store or Google Play app, false on the website. */
export const isNativeApp = (): boolean => {
  try { return Capacitor.isNativePlatform(); } catch { return false; }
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

/** Copy a save slot to native storage, which the phone does not clear when space runs low. */
export function mirrorToNative(key: string, value: string | null): void {
  if (!isNativeApp()) return;
  const done = value === null ? Preferences.remove({ key }) : Preferences.set({ key, value });
  void done.catch(() => undefined);
}

/** Remove a save slot's native copy and wait for it, for when the page reloads straight after. */
export async function removeNativeCopy(key: string): Promise<void> {
  if (!isNativeApp()) return;
  try { await Preferences.remove({ key }); } catch { /* ignore */ }
}

/**
 * At launch in the apps: if the web view lost a save slot (the OS can reclaim web view storage), put the
 * native copy back before the game reads it. Slots the web view still has are left alone.
 */
export async function restoreFromNative(keys: readonly string[]): Promise<void> {
  if (!isNativeApp()) return;
  for (const key of keys) {
    try {
      if (localStorage.getItem(key) !== null) continue;
      const { value } = await Preferences.get({ key });
      if (value !== null) localStorage.setItem(key, value);
    } catch { /* keep going: a missing slot just starts fresh, as on the website */ }
  }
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
