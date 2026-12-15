// Saves: storage.ts is the only way in, the backend underneath can be swapped, and every backend keeps the same
// behaviour players have always had (keys, backup, recovery, the apps' native copy). Run: npm run test:storage
import { createAccount } from '../src/engine';
import type { Account } from '../src/engine';
import { appBackend, saveBackend, setSaveBackend, webBackend } from '../src/ui/saveBackend';
import type { NativeStore, SaveBackend, WebStore } from '../src/ui/saveBackend';
import {
  ACCOUNT_KEY, BACKUP_KEY, RUN_KEY, discardRunNow, eraseAll, loadAccount, loadRun, peekSaves, restoreSaves, saveAccount, saveRun,
} from '../src/ui/storage';

const fail = (m: string): never => { throw new Error(m); };

/** A localStorage stand-in that can be made to refuse writes or reads. */
function memoryStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  let refuse = false; let broken = false;
  const store: WebStore & { map: Map<string, string>; refuse(on: boolean): void; break(on: boolean): void } = {
    map: m,
    getItem: (k) => { if (broken) throw new Error('blocked'); return m.has(k) ? m.get(k)! : null; },
    setItem: (k, v) => { if (refuse) throw new Error('full'); m.set(k, v); },
    removeItem: (k) => { m.delete(k); },
    refuse: (on) => { refuse = on; },
    break: (on) => { broken = on; },
  };
  return store;
}

function nativeStore(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  const n: NativeStore & { map: Map<string, string> } = {
    map: m,
    get: async ({ key }) => ({ value: m.has(key) ? m.get(key)! : null }),
    set: async ({ key, value }) => { m.set(key, value); },
    remove: async ({ key }) => { m.delete(key); },
  };
  return n;
}
const settle = () => new Promise((r) => setTimeout(r, 0));

// the key names are part of every save ever made and must never change
if (ACCOUNT_KEY !== 'species_account_v1' || BACKUP_KEY !== 'species_account_backup_v1' || RUN_KEY !== 'species_run_v1') fail('save key names changed');

// outside the apps the default is the web backend
if (saveBackend().name !== 'web') fail('the website should use the web backend');

// ---- web backend: the same behaviour as before the storage layer ----
{
  const s = memoryStore();
  setSaveBackend(webBackend(() => s));
  await restoreSaves();
  if (loadAccount().state !== 'new') fail('an empty device starts a new account');
  const acc: Account = { ...createAccount(), lives: 3, xp: 40 };
  if (!saveAccount(acc)) fail('saving should work');
  if (!s.map.has(ACCOUNT_KEY) || !s.map.has(BACKUP_KEY)) fail('the account and its backup should be written');
  const back = loadAccount();
  if (back.state !== 'ok' || back.account.lives !== 3) fail('the saved account should load as saved');
  // a broken main slot falls back to the backup
  s.map.set(ACCOUNT_KEY, '{not json');
  if (loadAccount().state !== 'backup' || loadAccount().account.lives !== 3) fail('a broken account should load from the backup');
  s.map.set(BACKUP_KEY, '{also broken');
  if (loadAccount().state !== 'reset') fail('both broken should start over and say so');
  // storage that cannot be read at all reads as reset, never a crash
  s.break(true);
  if (loadAccount().state !== 'reset') fail('unreadable storage should read as reset');
  if (peekSaves().account !== null) fail('peekSaves must not throw on unreadable storage');
  s.break(false);
  // a refused write reports false, as the "not being saved" banner expects
  s.refuse(true);
  if (saveAccount({ ...acc, lives: 4 })) fail('a refused write must report false');
  s.refuse(false);
  // runs: save, load, a broken run is dropped, the crash screen's discard removes it
  if (!saveRun(null) || loadRun().run !== null) fail('no run saved means none loaded');
  s.map.set(RUN_KEY, JSON.stringify({ nonsense: true }));
  const dropped = loadRun();
  if (dropped.run !== null || !dropped.dropped || s.map.has(RUN_KEY)) fail('an unplayable run should be dropped from storage');
  s.map.set(RUN_KEY, '{"species":"mouse"}');
  if (peekSaves().run?.species !== 'mouse') fail('the crash report should see the stored run as is');
  await discardRunNow();
  if (s.map.has(RUN_KEY)) fail('discarding should remove the run');
  eraseAll();
  if (s.map.size) fail('erase should empty every slot');
  console.log('web backend ok: keys, backup, reset, refused writes, runs, crash discard, erase');
}

// ---- app backend: every write also goes to native storage, lost slots come back at launch ----
{
  const s = memoryStore();
  const n = nativeStore();
  setSaveBackend(appBackend(n, () => s));
  const acc: Account = { ...createAccount(), lives: 7 };
  saveAccount(acc);
  saveRun(null);
  await settle();
  if (n.map.get(ACCOUNT_KEY) !== s.map.get(ACCOUNT_KEY) || !n.map.has(BACKUP_KEY)) fail('the app should mirror saves to native storage');
  // the phone clears the web view: launch brings the slots back
  const kept = s.map.get(ACCOUNT_KEY)!;
  s.map.clear();
  await restoreSaves();
  if (s.map.get(ACCOUNT_KEY) !== kept || loadAccount().account.lives !== 7) fail('a lost account should come back from native storage');
  // a slot the web view still has is kept as it is
  s.map.set(ACCOUNT_KEY, JSON.stringify({ ...acc, lives: 8 }));
  await restoreSaves();
  if (loadAccount().account.lives !== 8) fail('restore must not overwrite a slot the web view still has');
  // a refused web write is not mirrored, so the two never disagree
  s.refuse(true);
  if (saveAccount({ ...acc, lives: 9 })) fail('a refused write must report false');
  await settle();
  if (JSON.parse(n.map.get(ACCOUNT_KEY)!).lives === 9) fail('a refused write must not reach native storage');
  s.refuse(false);
  // discarding a crashing run removes the native copy too, so it does not come back at the next launch
  s.map.set(RUN_KEY, '{"species":"mouse"}'); n.map.set(RUN_KEY, '{"species":"mouse"}');
  await discardRunNow();
  if (s.map.has(RUN_KEY) || n.map.has(RUN_KEY)) fail('discard should remove both copies of the run');
  // native storage failing never breaks the game
  const bad: NativeStore = { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('x'); }, remove: async () => { throw new Error('x'); } };
  setSaveBackend(appBackend(bad, () => s));
  if (!saveAccount(acc)) fail('a native failure must not fail the save');
  await restoreSaves(); await discardRunNow(); await settle();
  console.log('app backend ok: mirror, restore lost slots only, refused writes, crash discard, native failures');
}

// ---- any backend can be swapped in: the game only talks to storage.ts ----
{
  const slots = new Map<string, string>();
  let prepared = 0;
  const custom: SaveBackend = {
    name: 'custom',
    prepare: async () => { prepared++; },
    read: (k) => slots.get(k) ?? null,
    write: (k, v) => { if (v === null) slots.delete(k); else slots.set(k, v); },
    removeNow: async (k) => { slots.delete(k); },
  };
  setSaveBackend(custom);
  await restoreSaves();
  saveAccount({ ...createAccount(), lives: 2 });
  if (prepared !== 1 || loadAccount().account.lives !== 2 || !slots.has(ACCOUNT_KEY)) fail('a swapped-in backend should carry the saves');
  // a backend whose prepare fails still lets the game start
  setSaveBackend({ ...custom, prepare: async () => { throw new Error('offline'); } });
  await restoreSaves();
  setSaveBackend(null);
  if (saveBackend().name !== 'web') fail('setSaveBackend(null) should go back to the default');
  console.log('backend swap ok');
}
