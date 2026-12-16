import { SPECIES, SPECIES_ORDER, aheadOf, readCloudSave, resolveSync, wrapCloudSave } from '../engine';
import type { Account, SyncResult } from '../engine';
import { loadAccount, saveAccount, setCloudOff, setEpoch, syncMeta } from './storage';

// 2.5.0: cloud saves, the part that does not depend on Apple or Google. SAVES.md has the plan.
//
// A cloud provider is one value in the player's own cloud (iCloud key-value store on iPhone, Play Games Saved
// Games on Android). This file pulls it, settles it against this device with resolveSync (engine/sync.ts), keeps
// the result and pushes it back when the cloud needs it. Only the account travels; the life in progress stays on
// the device it is played on.
//
// No real provider exists yet: they need Akshay's Apple and Google developer accounts. Until one is set with
// setCloudProvider, every call here does nothing and the game behaves exactly as before. The dev and test copies
// can switch on a pretend cloud held in this browser (testCloudProvider) to try the merges.

export interface CloudProvider {
  /** Short id, for tests and crash reports: 'icloud', 'playgames', 'test'. */
  readonly id: string;
  /** What the player reads in Settings: "iCloud", "Google Play Games". */
  readonly label: string;
  /** The stored text, or null when this account has no cloud save yet. Rejects when the cloud cannot be reached. */
  get(): Promise<string | null>;
  /** Replace the stored text. Rejects when the cloud cannot be reached or refuses it. */
  put(text: string): Promise<void>;
  /** Call back when another device changed the value. Returns a function that stops listening. */
  onChange?(cb: () => void): () => void;
}

export type CloudStatus =
  | { state: 'off' }
  | { state: 'syncing'; label: string }
  | { state: 'ok'; label: string; at: number }
  /** the cloud holds a save from a newer build: it is left alone and the player is asked to update */
  | { state: 'newer'; label: string }
  /** the cloud could not be reached; progress stays on this device and goes up at the next sync */
  | { state: 'unreachable'; label: string; lastOk: number | null }
  /** the player turned cloud save off on this device (Akshay's call, Dec 16: on by default, one Settings row) */
  | { state: 'turned_off'; label: string };

/** How the account on screen is read and replaced. At launch this is the save itself; the game swaps in its own. */
interface Seat { current(): Account; apply(account: Account, from: SyncResult['from']): void }

const bootSeat: Seat = {
  current: () => loadAccount().account,
  apply: (account) => { saveAccount(account); },
};

let provider: CloudProvider | null = null;
let seat: Seat = bootSeat;
let status: CloudStatus = { state: 'off' };
let lastOk: number | null = null;
let running: Promise<SyncResult | null> | null = null;
let again = false;
let stopWatching: (() => void) | null = null;
let launchNews: SyncResult['from'] | null = null;
const listeners = new Set<(s: CloudStatus) => void>();

function setStatus(s: CloudStatus): void {
  status = s;
  for (const l of listeners) l(s);
}

/** The cloud save in use, or null to turn cloud saves off. */
export function setCloudProvider(p: CloudProvider | null): void {
  stopWatching?.();
  stopWatching = null;
  provider = p;
  lastOk = null;
  setStatus(!p ? { state: 'off' } : cloudTurnedOff() ? { state: 'turned_off', label: p.label } : { state: 'syncing', label: p.label });
  if (p?.onChange) stopWatching = p.onChange(() => { void syncCloud('change'); });
}

/** True when the player turned cloud save off on this device. */
export function cloudTurnedOff(): boolean {
  return syncMeta().cloudOff === true;
}

/**
 * Settings > Your save: turn cloud save on or off on this device. Off stops this device sending or getting progress;
 * the cloud copy stays as it is. Back on, the next sync settles the two copies by the usual rules, so no unlock is
 * lost either way. Resolves when that sync is done (null when off).
 */
export async function setCloudOn(on: boolean): Promise<SyncResult | null> {
  setCloudOff(!on);
  if (!provider) return null;
  if (!on) {
    while (running) await running;
    setStatus({ state: 'turned_off', label: provider.label });
    return null;
  }
  return syncCloudFresh('foreground');
}

export function cloudProvider(): CloudProvider | null {
  return provider;
}

export function cloudStatus(): CloudStatus {
  return status;
}

/** Follow the status, for Settings. Returns a function that stops following. */
export function watchCloudStatus(cb: (s: CloudStatus) => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** What the launch sync brought in before the game was on screen ('cloud' or 'merged'), once; then null. */
export function takeLaunchNews(): SyncResult['from'] | null {
  const n = launchNews;
  launchNews = null;
  return n;
}

/** From now on syncs read and replace the account the game is showing, not the save underneath it. */
export function seatCloud(next: Seat | null): void {
  seat = next ?? bootSeat;
}

const timeLimit = <T,>(p: Promise<T>, ms: number): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('cloud timed out')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });

/** Why a sync ran: at launch (with a short time limit, so offline never holds up the game), at the end of a life,
 *  when the app comes back to the front, when another device changed the cloud copy, or after starting over. */
export type SyncReason = 'launch' | 'life_end' | 'foreground' | 'change' | 'started_over';

/**
 * Pull the cloud copy, settle it against this device, keep the result here and push it when the cloud needs it.
 * Never throws and never loses an unlock (resolveSync's rules). Calls made while one is running are folded into
 * one more run after it. Resolves to what happened, or null when cloud saves are off or the cloud was unreachable.
 */
export function syncCloud(reason: SyncReason, limitMs = reason === 'launch' ? 3000 : 15000): Promise<SyncResult | null> {
  if (!provider || cloudTurnedOff()) return Promise.resolve(null);
  if (running) { again = true; return running; }
  const p = provider;
  running = (async () => {
    setStatus({ state: 'syncing', label: p.label });
    try {
      const text = await timeLimit(p.get(), limitMs);
      if (provider !== p || cloudTurnedOff()) return null;
      // read the account only now, so changes made while the cloud answered are part of the settling
      const { device, epoch } = syncMeta();
      const meta = { device, epoch };
      const result = resolveSync(wrapCloudSave(seat.current(), meta), readCloudSave(text));
      if (result.from === 'newer') {
        setStatus({ state: 'newer', label: p.label });
        return result;
      }
      if (result.epoch !== meta.epoch) setEpoch(result.epoch);
      if (result.from !== 'local') {
        seat.apply(result.account, result.from);
        if (seat === bootSeat) launchNews = result.from;
      }
      if (result.push) await timeLimit(p.put(JSON.stringify(wrapCloudSave(result.account, { epoch: result.epoch, device: meta.device }))), limitMs);
      lastOk = Date.now();
      setStatus({ state: 'ok', label: p.label, at: lastOk });
      return result;
    } catch {
      if (provider === p && !cloudTurnedOff()) setStatus({ state: 'unreachable', label: p.label, lastOk });
      return null;
    }
  })().finally(() => {
    running = null;
    if (again) { again = false; void syncCloud(reason === 'launch' ? 'foreground' : reason); }
  });
  return running;
}

/**
 * Like syncCloud, but when a sync is already running it waits for that one and then runs its own, so the result
 * it resolves to is about the cloud as it is now. For a button that wants to say what its own sync brought in.
 */
export async function syncCloudFresh(reason: SyncReason): Promise<SyncResult | null> {
  while (running) await running;
  return syncCloud(reason);
}

/** In the apps, sync again whenever the game comes back to the front. Returns a function that stops it. */
export function syncOnForeground(doc: Document = document): () => void {
  const on = () => { if (doc.visibilityState === 'visible') void syncCloud('foreground'); };
  doc.addEventListener('visibilitychange', on);
  return () => doc.removeEventListener('visibilitychange', on);
}

/** "just now", "4 min ago", "2 h ago", "3 days ago", for the Settings line. */
export function agoText(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return 'just now';
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 48) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}

// ---- dev and test copies only: a pretend cloud in this browser ----

/** Set when the pretend cloud is switched on in Settings, so it stays on after a reload. */
export const TEST_CLOUD_ON_KEY = 'species_testcloud_on';

/** Where the pretend cloud keeps its one value. Not a save slot: erasing the save leaves it, as a real cloud would. */
export const TEST_CLOUD_KEY = 'species_testcloud_v1';

/** A cloud held in this browser's storage, for trying cloud saves on the dev and test copies. Can be made to fail. */
export function testCloudProvider(store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): CloudProvider & { offline: boolean } {
  return {
    id: 'test',
    label: 'Test cloud',
    offline: false,
    async get() {
      if (this.offline) throw new Error('offline');
      return store.getItem(TEST_CLOUD_KEY);
    },
    async put(text: string) {
      if (this.offline) throw new Error('offline');
      store.setItem(TEST_CLOUD_KEY, text);
    },
  };
}

/**
 * Pretend another device played on: it starts from whichever copy is further along, this device's or the cloud's,
 * and saves two more lives, more XP and one more species opened, so the next sync always has something to bring in.
 * (The first 2.5.0 preview built it on the cloud copy alone: when this device was ahead of that, nothing arrived.) Returns the
 * species it opened, or null if all are open. Hidden species are left to be found.
 */
export function pretendOtherDevice(store: Pick<Storage, 'getItem' | 'setItem'> = localStorage): string | null {
  const read = readCloudSave(store.getItem(TEST_CLOUD_KEY));
  const { device, epoch } = syncMeta();
  const here = wrapCloudSave(seat.current(), { device, epoch });
  const cloud = read.kind === 'ok' ? read.save : null;
  const base = !cloud || cloud.epoch < here.epoch ? here : cloud.epoch > here.epoch ? cloud : aheadOf(here, cloud);
  const account: Account = structuredClone(base.account);
  account.lives += 2;
  account.xp += 150;
  const closed = SPECIES_ORDER.find((id) => SPECIES[id].group !== 'hidden' && !account.unlocked[id]) ?? null;
  if (closed) {
    account.unlocked[closed] = true;
    account.gp[closed] = Math.max(account.gp[closed], SPECIES[closed].startGp);
  }
  store.setItem(TEST_CLOUD_KEY, JSON.stringify(wrapCloudSave(account, { epoch: base.epoch, device: 'pretend-phone' })));
  return closed;
}
