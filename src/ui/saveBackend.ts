import { Preferences } from '@capacitor/preferences';
import { isNativeApp } from './native';

// Where the save slots physically live. storage.ts is the only caller: everything else in the game reads and
// writes saves through storage.ts, so a different backend (for example native-first storage or cloud saves in
// the store apps, see SAVES.md) can be swapped in here without touching the game.
//
// The game reads its saves once, synchronously, as it starts, so read and write are synchronous. Anything slow
// (native storage, a cloud) is done in prepare(), before the first read, or in the background after a write.

export interface SaveBackend {
  /** Short name, for crash reports and tests. */
  readonly name: string;
  /** Runs once before the first read, while the game waits. May bring slots back from somewhere slower. */
  prepare(keys: readonly string[]): Promise<void>;
  /** The slot's text, or null when it is empty. Throws when storage cannot be read at all. */
  read(key: string): string | null;
  /** Store the text, or empty the slot for null. Throws when the write is refused (storage full or blocked). */
  write(key: string, value: string | null): void;
  /** Empty the slot and wait until that is final everywhere, for when the page reloads straight after. */
  removeNow(key: string): Promise<void>;
}

/** The part of the browser's localStorage the backends use. */
export interface WebStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** The part of Capacitor Preferences the app backend uses: the phone's own app storage. */
export interface NativeStore {
  get(o: { key: string }): Promise<{ value: string | null }>;
  set(o: { key: string; value: string }): Promise<void>;
  remove(o: { key: string }): Promise<void>;
}

const browserStore = (): WebStore => localStorage;

/** The website and itch.io: the browser's localStorage, as every build since 1.0. */
export function webBackend(store: () => WebStore = browserStore): SaveBackend {
  return {
    name: 'web',
    prepare: async () => undefined,
    read: (key) => store().getItem(key),
    write: (key, value) => {
      if (value === null) store().removeItem(key);
      else store().setItem(key, value);
    },
    removeNow: async (key) => {
      try { store().removeItem(key); } catch { /* ignore */ }
    },
  };
}

/**
 * The iPhone and Android apps: the web view's localStorage, with every write copied to native storage, because
 * the phone may clear web view storage when space runs low but keeps native storage until the app is deleted.
 * At launch, a slot the web view lost is put back from the native copy; slots the web view still has are kept.
 */
export function appBackend(native: NativeStore = Preferences, store: () => WebStore = browserStore): SaveBackend {
  const web = webBackend(store);
  return {
    name: 'app',
    prepare: async (keys) => {
      for (const key of keys) {
        try {
          if (store().getItem(key) !== null) continue;
          const { value } = await native.get({ key });
          if (value !== null) store().setItem(key, value);
        } catch { /* keep going: a missing slot just starts fresh, as on the website */ }
      }
    },
    read: web.read,
    write: (key, value) => {
      web.write(key, value); // throws first if the web view refuses, so a failed save is never half done
      const done = value === null ? native.remove({ key }) : native.set({ key, value });
      void done.catch(() => undefined);
    },
    removeNow: async (key) => {
      await web.removeNow(key);
      try { await native.remove({ key }); } catch { /* ignore */ }
    },
  };
}

let chosen: SaveBackend | null = null;

/** The backend in use: the app backend inside the store apps, the web backend everywhere else. */
export function saveBackend(): SaveBackend {
  if (!chosen) chosen = isNativeApp() ? appBackend() : webBackend();
  return chosen;
}

/** Use another backend from now on (tests, and later the store apps' cloud saves). null goes back to the default. */
export function setSaveBackend(backend: SaveBackend | null): void {
  chosen = backend;
}
