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
 * The iPhone and Android apps: native storage first. The phone may clear web view storage when space runs low but
 * keeps native storage (Capacitor Preferences) until the app is deleted, so native storage holds the real copy.
 * At launch prepare() reads every slot from native storage into memory, and the game reads from that memory.
 * A slot native storage does not have yet (the first launch after an update from a build before 2.3) is taken
 * from the web view and copied over. Every write goes to memory, to native storage in order, and to the web view
 * too, so going back to an older build still finds the saves.
 */
export function appBackend(native: NativeStore = Preferences, store: () => WebStore = browserStore): SaveBackend {
  const web = webBackend(store);
  const slots = new Map<string, string | null>();
  const queue = new Map<string, Promise<void>>();
  let nativeFailed = false;
  // native writes for one slot run one after another, so the last write always lands last
  const toNative = (key: string, value: string | null): Promise<void> => {
    const prev = queue.get(key) ?? Promise.resolve();
    const next = prev.then(() => (value === null ? native.remove({ key }) : native.set({ key, value })))
      .then(() => { nativeFailed = false; }, () => { nativeFailed = true; });
    queue.set(key, next);
    return next;
  };
  const webCopy = (key: string, value: string | null) => { try { web.write(key, value); } catch { /* the native copy is the one that counts */ } };
  return {
    name: 'app',
    prepare: async (keys) => {
      for (const key of keys) {
        let value: string | null = null;
        let fromNative = false;
        try {
          value = (await native.get({ key })).value;
          fromNative = value !== null;
        } catch { /* native storage unreadable: fall back to the web view below */ }
        if (!fromNative) {
          try { value = web.read(key); } catch { value = null; }
          if (value !== null) void toNative(key, value);
        } else {
          try { if (web.read(key) !== value) webCopy(key, value); } catch { /* ignore */ }
        }
        slots.set(key, value);
      }
    },
    read: (key) => (slots.has(key) ? slots.get(key)! : web.read(key)),
    write: (key, value) => {
      slots.set(key, value);
      void toNative(key, value);
      webCopy(key, value);
      // the last native write failed: say so, so the game can warn the player that progress may not be kept
      if (nativeFailed) throw new Error('native storage refused the last save');
    },
    removeNow: async (key) => {
      slots.set(key, null);
      webCopy(key, null);
      await toNative(key, null);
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
