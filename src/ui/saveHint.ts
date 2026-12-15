// 2.3.5: a save code hint for players on itch.io.
// On itch.io the game runs inside a frame of the itch page. Browsers keep a frame's storage apart from the site's own
// and may clear it by themselves (iPhone browsers do), so an itch player's progress can vanish with no fault in the
// game. The game already asks the browser to keep its storage (requestPersistence, since 1.0), but browsers can
// ignore that inside a frame. So on itch the game says, once, that a save code keeps a backup, and Settings says it
// next to the save code. Off itch nothing changes. "?itch" in the address turns it on for testing.

/** The slot that remembers the one-time hint was shown. Not a save slot: losing it only shows the hint again. */
export const ITCH_HINT_KEY = 'species_itch_hint_v1';

/** The one-time note on the menu. */
export const ITCH_HINT = 'On itch.io your browser can clear your save without warning. Copy a save code from Settings now and then to keep a backup.';

/** The line next to the save code in Settings, on itch. */
export const ITCH_SAVE_LINE = 'On itch.io your browser can clear this progress without warning, so copy a save code now and then as a backup.';

/** Whether the game is running on itch.io (its game frames are served from itch.zone). */
export function isItch(host: string = safeHost(), search: string = safeSearch()): boolean {
  if (/(^|\.)itch\.(zone|io)$/i.test(host)) return true;
  try { return new URLSearchParams(search).has('itch'); } catch { return false; }
}

function safeHost(): string {
  try { return location.hostname; } catch { return ''; }
}

function safeSearch(): string {
  try { return location.search; } catch { return ''; }
}

/** Shown once per browser, on itch, after the player has some progress worth keeping (past level 1). */
export function shouldShowItchHint(itch: boolean, level: number, seen: boolean): boolean {
  return itch && level >= 2 && !seen;
}

export interface HintStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const browserStore = (): HintStore => localStorage;

export function itchHintSeen(store: () => HintStore = browserStore): boolean {
  try { return store().getItem(ITCH_HINT_KEY) !== null; } catch { return false; }
}

export function markItchHintSeen(store: () => HintStore = browserStore): void {
  try { store().setItem(ITCH_HINT_KEY, '1'); } catch { /* the hint shows again next time; harmless */ }
}
