// Saves: storage.ts is the only way in, the backend underneath can be swapped, and every backend keeps the same
// behaviour players have always had (keys, backup, recovery, the apps' native copy). Run: npm run test:storage
import { createAccount } from '../src/engine';
import type { Account } from '../src/engine';
import { appBackend, saveBackend, setSaveBackend, webBackend } from '../src/ui/saveBackend';
import type { NativeStore, SaveBackend, WebStore } from '../src/ui/saveBackend';
import {
  ACCOUNT_KEY, BACKUP_KEY, RUN_KEY, SYNC_KEY, discardRunNow, localCloudSave, setEpoch, startedOver, syncMeta, eraseAll, loadAccount, loadRun, peekSaves, restoreSaves, saveAccount, saveRun,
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
  const before = syncMeta();
  eraseAll();
  if ([...s.map.keys()].some((k) => k !== SYNC_KEY)) fail('erase should empty every save slot');
  if (syncMeta().epoch !== before.epoch + 1 || syncMeta().device !== before.device) fail('erase should raise the epoch and keep the device id');
  console.log('web backend ok: keys, backup, reset, refused writes, runs, crash discard, erase');
}

// ---- app backend: native storage is the real copy, the web view keeps a copy for older builds ----
{
  const s = memoryStore();
  const n = nativeStore();
  const app = () => appBackend(n, () => s);
  setSaveBackend(app());
  await restoreSaves();
  const acc: Account = { ...createAccount(), lives: 7 };
  saveAccount(acc);
  saveRun(null);
  await settle();
  if (n.map.get(ACCOUNT_KEY) !== s.map.get(ACCOUNT_KEY) || !n.map.has(BACKUP_KEY)) fail('the app should write saves to native storage and the web view');
  // the phone clears the web view: the next launch reads native storage and puts the web view copy back
  const kept = n.map.get(ACCOUNT_KEY)!;
  s.map.clear();
  setSaveBackend(app()); await restoreSaves();
  if (loadAccount().account.lives !== 7 || s.map.get(ACCOUNT_KEY) !== kept) fail('a lost web view copy should come back from native storage');
  // both copies differ (an old web-view-only write): native wins
  s.map.set(ACCOUNT_KEY, JSON.stringify({ ...acc, lives: 3 }));
  setSaveBackend(app()); await restoreSaves();
  if (loadAccount().account.lives !== 7) fail('native storage should win when the copies differ');
  // first launch after the update: native has nothing yet, the web view's save is taken and copied over
  n.map.clear(); s.map.clear();
  s.map.set(ACCOUNT_KEY, JSON.stringify({ ...acc, lives: 5 }));
  setSaveBackend(app()); await restoreSaves(); await settle();
  if (loadAccount().account.lives !== 5 || !n.map.has(ACCOUNT_KEY)) fail('a save only the web view has should move to native storage');
  // the web view refusing writes no longer loses progress: native storage still takes it
  s.refuse(true);
  if (!saveAccount({ ...acc, lives: 9 })) fail('a full web view must not fail the save in the apps');
  await settle();
  if (JSON.parse(n.map.get(ACCOUNT_KEY)!).lives !== 9) fail('native storage should hold the save the web view refused');
  s.refuse(false);
  // many quick writes land in order
  for (let i = 10; i < 20; i++) saveAccount({ ...acc, lives: i });
  await settle(); await settle();
  if (JSON.parse(n.map.get(ACCOUNT_KEY)!).lives !== 19) fail('the last write must land last in native storage');
  // discarding a crashing run removes the native copy too, so it does not come back at the next launch
  saveRun({ species: 'mouse' } as any);
  await discardRunNow();
  if (s.map.has(RUN_KEY) || n.map.has(RUN_KEY)) fail('discard should remove both copies of the run');
  setSaveBackend(app()); await restoreSaves();
  if (loadRun().run !== null) fail('a discarded run must not come back');
  // native storage refusing writes is reported on the next save, so the game can warn the player
  const sticky = nativeStore();
  let refuse = false;
  const picky: NativeStore = { ...sticky, set: async (o) => { if (refuse) throw new Error('full'); return sticky.set(o); } };
  setSaveBackend(appBackend(picky, () => s)); await restoreSaves();
  refuse = true;
  saveAccount({ ...acc, lives: 30 }); await settle();
  if (saveAccount({ ...acc, lives: 31 })) fail('a refused native write should be reported');
  refuse = false;
  saveAccount({ ...acc, lives: 32 }); await settle();
  if (!saveAccount({ ...acc, lives: 33 })) fail('saving should recover once native storage takes writes again');
  // native storage unreadable: the web view copy still starts the game
  const bad: NativeStore = { get: async () => { throw new Error('x'); }, set: async () => { throw new Error('x'); }, remove: async () => { throw new Error('x'); } };
  s.map.set(ACCOUNT_KEY, JSON.stringify({ ...acc, lives: 4 }));
  setSaveBackend(appBackend(bad, () => s)); await restoreSaves();
  if (loadAccount().account.lives !== 4) fail('unreadable native storage should fall back to the web view');
  await discardRunNow(); await settle();
  console.log('app backend ok: native first, web view copy, first launch after update, refused writes, order, crash discard, failures');
}

// ---- cloud save bookkeeping: device id, epoch, the envelope ----
{
  const s = memoryStore();
  setSaveBackend(webBackend(() => s));
  const m = syncMeta();
  if (!m.device || m.epoch !== 0 || syncMeta().device !== m.device) fail('a device gets one lasting id, epoch 0');
  startedOver();
  if (syncMeta().epoch !== 1) fail('starting over raises the epoch');
  setEpoch(4);
  const env = localCloudSave({ ...createAccount(), lives: 2 });
  if (env.epoch !== 4 || env.device !== m.device || env.account.lives !== 2 || env.format !== 1) fail('the cloud copy carries the epoch, device and account');
  console.log('sync bookkeeping ok');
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

// ---- two devices: the merge rules a cloud sync uses (engine/sync.ts) ----
{
  const { wrapCloudSave, readCloudSave, resolveSync, SAVE_VERSION, encodeSave, decodeSave } = await import('../src/engine');
  const base = createAccount();
  const at = (account: Account, epoch: number, savedAt: string, device = 'phone') => wrapCloudSave(account, { epoch, device, savedAt });
  const asCloud = (c: ReturnType<typeof at>) => readCloudSave(JSON.stringify(c));

  // nothing in the cloud yet: keep this device and upload it
  const mine: Account = { ...structuredClone(base), lives: 5, xp: 300 };
  let r = resolveSync(at(mine, 0, '2026-12-15T10:00:00Z'), readCloudSave(null));
  if (r.from !== 'local' || !r.push || r.account.lives !== 5) fail('empty cloud: keep and upload this device');
  r = resolveSync(at(mine, 0, '2026-12-15T10:00:00Z'), readCloudSave('{broken'));
  if (r.from !== 'local' || !r.push) fail('damaged cloud copy: keep and upload this device');

  // the same account on both: nothing to do
  r = resolveSync(at(mine, 0, '2026-12-15T10:00:00Z'), asCloud(at(mine, 0, '2026-12-15T09:00:00Z', 'tablet')));
  if (r.push || r.from !== 'local') fail('identical copies need no upload');

  // the other device played more lives: take it, and keep anything this device opened that it had not
  const phone: Account = structuredClone(base);
  phone.lives = 3; phone.xp = 200; phone.unlocked.hare = true; phone.gp.hare = 6; phone.codex.wolf = 80; phone.tutorial.tipsSeen.travel = true;
  phone.tutorial.eventsSeen = { ...phone.tutorial.eventsSeen };
  const tablet: Account = structuredClone(base);
  tablet.lives = 9; tablet.xp = 900; tablet.unlocked.wolf = true; tablet.gp.mouse = 1; tablet.codex.wolf = 40; tablet.mastery.deer = 50;
  r = resolveSync(at(phone, 0, '2026-12-15T11:00:00Z'), asCloud(at(tablet, 0, '2026-12-15T10:00:00Z', 'tablet')));
  if (r.from !== 'merged' || !r.push) fail('two different histories should merge and upload');
  if (r.account.lives !== 9 || r.account.xp !== 900 || r.account.mastery.deer !== 50) fail('the copy with more lives should go on');
  if (!r.account.unlocked.wolf || !r.account.unlocked.hare || r.account.gp.hare !== 6) fail('species opened on either device stay open, with their points');
  if (r.account.gp.mouse !== 1) fail('spent Gene Points must not come back from the other copy');
  if (r.account.codex.wolf !== 80 || !r.account.tutorial.tipsSeen.travel) fail('codex and tips seen keep the most of both');

  // ties: more XP, then the newer save
  const a: Account = { ...structuredClone(base), lives: 4, xp: 100 };
  const b: Account = { ...structuredClone(base), lives: 4, xp: 150 };
  if (resolveSync(at(a, 0, '2026-12-15T12:00:00Z'), asCloud(at(b, 0, '2026-12-15T08:00:00Z'))).account.xp !== 150) fail('same lives: more XP goes on');
  const c: Account = { ...structuredClone(a), settings: { ...a.settings, sound: false } };
  if (resolveSync(at(a, 0, '2026-12-15T12:00:00Z'), asCloud(at(c, 0, '2026-12-15T13:00:00Z'))).account.settings.sound !== false) fail('a full tie: the newer save goes on');

  // starting over on purpose: the higher epoch wins outright, old progress is not mixed back in
  const fresh: Account = structuredClone(base);
  r = resolveSync(at(fresh, 2, '2026-12-15T12:00:00Z'), asCloud(at(tablet, 1, '2026-12-15T13:00:00Z')));
  if (r.from !== 'local' || !r.push || r.account.lives !== 0 || r.account.unlocked.wolf) fail('a device that started over replaces the older cloud progress');
  r = resolveSync(at(tablet, 1, '2026-12-15T12:00:00Z'), asCloud(at(fresh, 2, '2026-12-15T11:00:00Z')));
  if (r.from !== 'cloud' || r.push || r.epoch !== 2 || r.account.unlocked.wolf) fail('a device behind the epoch takes the started-over copy');

  // a cloud copy from a newer build is left alone
  const newer = JSON.stringify({ ...at(tablet, 0, '2026-12-15T12:00:00Z'), saveVersion: SAVE_VERSION + 1 });
  if (readCloudSave(newer).kind !== 'newer') fail('a newer build\'s save should read as newer');
  r = resolveSync(at(phone, 0, '2026-12-15T12:00:00Z'), readCloudSave(newer));
  if (r.from !== 'newer' || r.push || r.account.lives !== 3) fail('a newer build\'s save must never be merged or overwritten');

  // an older build's cloud copy is brought up to date like any old save
  const old = JSON.stringify({ format: 1, saveVersion: 5, epoch: 0, savedAt: '2026-01-01T00:00:00Z', device: 'old', account: { version: 5, xp: 50, lives: 2, mastery: { deer: 10 } } });
  const oldRead = readCloudSave(old);
  if (oldRead.kind !== 'ok' || oldRead.save.account.version !== SAVE_VERSION || oldRead.save.account.livesAs.deer !== 1) fail('an older cloud copy should migrate');

  // the merged account still makes a save code that loads
  if (decodeSave(encodeSave(r.account)).lives !== 3) fail('a synced account should still make a working save code');
  console.log('two-device merge ok: empty, same, more lives, unlocks kept, spent points kept spent, ties, epochs, newer build, older build');
}

// 2.3.5: the itch.io save code hint
{
  const { isItch, shouldShowItchHint, itchHintSeen, markItchHintSeen, ITCH_HINT_KEY } = await import('../src/ui/saveHint');
  if (!isItch('html-classic.itch.zone', '') || !isItch('html.itch.zone', '') || !isItch('mayflyspecies.itch.io', '')) fail('itch hosts should count as itch');
  if (isItch('species.startswithakshay.workers.dev', '') || isItch('notitch.zone.example', '') || isItch('localhost', '')) fail('other hosts are not itch');
  if (!isItch('localhost', '?itch')) fail('?itch should turn the hint on for testing');
  if (shouldShowItchHint(true, 1, false)) fail('no hint before there is progress to keep');
  if (!shouldShowItchHint(true, 2, false)) fail('hint once there is progress');
  if (shouldShowItchHint(true, 5, true) || shouldShowItchHint(false, 5, false)) fail('hint only once, and only on itch');
  const m = new Map<string, string>();
  const st = () => ({ getItem: (k: string) => (m.has(k) ? m.get(k)! : null), setItem: (k: string, v: string) => { m.set(k, v); } });
  if (itchHintSeen(st)) fail('a fresh browser has not seen the hint');
  markItchHintSeen(st);
  if (!itchHintSeen(st) || !m.has(ITCH_HINT_KEY)) fail('the hint should be remembered');
  const broken = () => { throw new Error('blocked'); };
  if (itchHintSeen(broken as never)) fail('blocked storage reads as not seen');
  markItchHintSeen(broken as never);
  if ([ACCOUNT_KEY, BACKUP_KEY, RUN_KEY, SYNC_KEY].includes(ITCH_HINT_KEY)) fail('the hint slot must not be a save slot');
  console.log('itch save hint ok: hosts, once, after level 1, blocked storage');
}
