// 2.5.0 cloud saves: the sync loop in src/ui/cloudSync.ts, run against a pretend cloud. The merge rules themselves
// are tested in scripts/storage.ts. Run: npm run test:cloud
import { createAccount, readCloudSave, SAVE_VERSION, wrapCloudSave } from '../src/engine';
import type { Account } from '../src/engine';
import { setSaveBackend, webBackend } from '../src/ui/saveBackend';
import type { WebStore } from '../src/ui/saveBackend';
import { eraseAll, loadAccount, saveAccount, syncMeta } from '../src/ui/storage';
import {
  TEST_CLOUD_KEY, agoText, cloudStatus, cloudTurnedOff, pretendOtherDevice, seatCloud, setCloudOn, setCloudProvider, syncCloud, syncCloudFresh, takeLaunchNews, testCloudProvider, watchCloudStatus,
} from '../src/ui/cloudSync';
import type { CloudProvider, CloudStatus } from '../src/ui/cloudSync';

const fail = (m: string): never => { throw new Error(m); };

function memoryStore(): WebStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => { map.set(k, v); }, removeItem: (k) => { map.delete(k); } };
}

/** A cloud that counts its calls and can be slowed, broken or made to report a change. */
function fakeCloud(init: string | null = null) {
  let value = init;
  let changed: (() => void) | null = null;
  const c = {
    gets: 0, puts: 0, broken: false, delayMs: 0,
    get value() { return value; },
    set value(v: string | null) { value = v; },
    fireChange: () => changed?.(),
    provider: {
      id: 'fake',
      label: 'Fake Cloud',
      get: async () => {
        c.gets++;
        if (c.delayMs) await new Promise((r) => setTimeout(r, c.delayMs));
        if (c.broken) throw new Error('offline');
        return value;
      },
      put: async (text: string) => { c.puts++; if (c.broken) throw new Error('offline'); value = text; },
      onChange: (cb: () => void) => { changed = cb; return () => { changed = null; }; },
    } as CloudProvider,
  };
  return c;
}

const cloudAccount = (text: string | null): Account => {
  const r = readCloudSave(text);
  return r.kind === 'ok' ? r.save.account : fail(`the cloud should hold a readable save, not ${r.kind}`);
};
const settle = () => new Promise((r) => setTimeout(r, 0));

const s = memoryStore();
setSaveBackend(webBackend(() => s));

// ---- off: no provider, nothing happens and nothing is written ----
{
  setCloudProvider(null);
  if (cloudStatus().state !== 'off') fail('cloud saves start off');
  saveAccount({ ...createAccount(), lives: 2 });
  const before = [...s.map.entries()].join();
  if ((await syncCloud('launch')) !== null) fail('with no cloud, a sync does nothing');
  if ([...s.map.entries()].join() !== before) fail('with no cloud, a sync must not touch the saves');
  console.log('off ok');
}

// ---- first time on: an empty cloud gets this device's progress ----
{
  const c = fakeCloud();
  setCloudProvider(c.provider);
  const r = await syncCloud('launch');
  if (!r || r.from !== 'local' || !r.push || c.puts !== 1) fail('an empty cloud should be given this device\'s progress');
  if (cloudAccount(c.value).lives !== 2) fail('the cloud copy should be this device\'s account');
  const st = cloudStatus();
  if (st.state !== 'ok' || st.label !== 'Fake Cloud') fail('a good sync shows as saved');
  // nothing new: no upload
  await syncCloud('foreground');
  if (c.puts !== 1) fail('an unchanged account should not be uploaded again');
  console.log('first sync ok');
}

// ---- launch: another device is further along; the launch sync settles the save before the game reads it ----
{
  const other: Account = { ...createAccount(), lives: 9, xp: 700 };
  other.unlocked.hare = true;
  const c = fakeCloud(JSON.stringify(wrapCloudSave(other, { epoch: syncMeta().epoch, device: 'tablet' })));
  setCloudProvider(c.provider);
  seatCloud(null);
  const r = await syncCloud('launch');
  if (r?.from !== 'cloud') fail('a further-along cloud copy should be taken at launch');
  const acc = loadAccount().account;
  if (acc.lives !== 9 || !acc.unlocked.hare) fail('the launch sync should write the settled account before the game starts');
  if (takeLaunchNews() !== 'cloud' || takeLaunchNews() !== null) fail('the game should hear once that progress came from the cloud');
  console.log('launch ok');
}

// ---- in play: syncs read and replace the account on screen, and merges keep both devices' unlocks ----
{
  let onScreen: Account = { ...loadAccount().account, lives: 12, xp: 900 };
  onScreen.unlocked.moose = true;
  const applied: string[] = [];
  seatCloud({ current: () => onScreen, apply: (a, from) => { onScreen = a; applied.push(from); } });
  const phone: Account = { ...structuredClone(onScreen), lives: 10 };
  phone.unlocked.moose = false;
  phone.unlocked.wolf = true;
  const c = fakeCloud(JSON.stringify(wrapCloudSave(phone, { epoch: syncMeta().epoch, device: 'phone' })));
  setCloudProvider(c.provider);
  const r = await syncCloud('life_end');
  if (r?.from !== 'merged' || applied.join() !== 'merged') fail('two different histories merge and the screen is told');
  if (!onScreen.unlocked.wolf || !onScreen.unlocked.moose || onScreen.lives !== 12) fail('the merge keeps the further copy and both devices\' unlocks');
  if (!cloudAccount(c.value).unlocked.moose || c.puts !== 1) fail('the merged account goes up to the cloud');
  // another device changes the cloud: the provider's change call starts a sync
  const later = { ...structuredClone(onScreen), lives: 15 };
  c.value = JSON.stringify(wrapCloudSave(later, { epoch: syncMeta().epoch, device: 'phone' }));
  c.fireChange();
  await settle(); await settle(); await settle();
  if (onScreen.lives !== 15) fail('a change on another device should reach this one');
  console.log('in play ok');
}

// ---- unreachable: progress stays, the status says so, and the next sync catches up ----
{
  let onScreen: Account = { ...loadAccount().account, lives: 20 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  const c = fakeCloud();
  setCloudProvider(c.provider);
  c.broken = true;
  const seen: CloudStatus['state'][] = [];
  const stop = watchCloudStatus((st) => seen.push(st.state));
  if ((await syncCloud('life_end')) !== null) fail('an unreachable cloud resolves to null, never throws');
  if (cloudStatus().state !== 'unreachable' || onScreen.lives !== 20) fail('an unreachable cloud leaves progress alone and says so');
  if (seen.join() !== 'syncing,unreachable') fail(`the status should go syncing then unreachable, not ${seen.join()}`);
  stop();
  c.broken = false;
  await syncCloud('foreground');
  if (cloudStatus().state !== 'ok' || cloudAccount(c.value).lives !== 20) fail('once reachable, the progress goes up');
  // a cloud that never answers: the launch gives up after its time limit
  c.delayMs = 200;
  const t0 = Date.now();
  if ((await syncCloud('launch', 50)) !== null || Date.now() - t0 > 180) fail('a slow cloud must not hold up the launch');
  c.delayMs = 0;
  await new Promise((r) => setTimeout(r, 200));
  console.log('unreachable ok');
}

// ---- a newer build's save in the cloud: left alone, the player is told ----
{
  let onScreen: Account = { ...loadAccount().account, lives: 21 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  const newer = JSON.stringify({ ...wrapCloudSave({ ...createAccount(), lives: 99 }, { epoch: 0, device: 'x' }), saveVersion: SAVE_VERSION + 1 });
  const c = fakeCloud(newer);
  setCloudProvider(c.provider);
  const r = await syncCloud('foreground');
  if (r?.from !== 'newer' || cloudStatus().state !== 'newer') fail('a newer build\'s save should be reported as newer');
  if (c.value !== newer || c.puts !== 0 || onScreen.lives !== 21) fail('a newer build\'s save must never be overwritten or merged');
  console.log('newer ok');
}

// ---- starting over on purpose replaces the cloud copy on every device ----
{
  let onScreen: Account = { ...loadAccount().account, lives: 30 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  const c = fakeCloud();
  setCloudProvider(c.provider);
  await syncCloud('life_end');
  eraseAll();
  onScreen = createAccount();
  await syncCloud('started_over');
  if (cloudAccount(c.value).lives !== 0) fail('erasing should replace the cloud copy');
  // a second device still on the old progress takes the fresh start, not the other way round
  const freshRead = readCloudSave(c.value);
  const fresh = freshRead.kind === 'ok' ? freshRead : fail('the fresh start should be readable');
  if (fresh.save.epoch <= 0) fail('the fresh start carries a higher epoch');
  const c2 = fakeCloud(c.value);
  const store2 = memoryStore();
  setSaveBackend(webBackend(() => store2));
  store2.setItem('species_account_v1', JSON.stringify({ ...createAccount(), lives: 30 }));
  let second = loadAccount().account;
  seatCloud({ current: () => second, apply: (a) => { second = a; } });
  setCloudProvider(c2.provider);
  const r = await syncCloud('launch');
  if (r?.from !== 'cloud' || second.lives !== 0 || syncMeta().epoch !== fresh.save.epoch) fail('another device should take the fresh start and its epoch');
  setSaveBackend(webBackend(() => s));
  console.log('start over ok');
}

// ---- calls made during a sync are folded into one more, not run side by side ----
{
  let onScreen: Account = { ...loadAccount().account, lives: 40 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  const c = fakeCloud();
  c.delayMs = 20;
  setCloudProvider(c.provider);
  const runs = [syncCloud('life_end'), syncCloud('foreground'), syncCloud('change')];
  await Promise.all(runs);
  await new Promise((r) => setTimeout(r, 80));
  if (c.gets !== 2) fail(`three quick calls should make two syncs, not ${c.gets}`);
  c.delayMs = 0;
  console.log('folding ok');
}

// ---- the pretend cloud the dev and test copies use ----
{
  const browser = memoryStore();
  const test = testCloudProvider(browser);
  if (await test.get() !== null) fail('the pretend cloud starts empty');
  let onScreen: Account = { ...createAccount(), lives: 1 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  setCloudProvider(test);
  await syncCloud('launch');
  if (!browser.map.has(TEST_CLOUD_KEY)) fail('the pretend cloud should keep the save in this browser');
  const opened = pretendOtherDevice(browser);
  await syncCloud('change');
  if (onScreen.lives !== 3 || !opened || !onScreen.unlocked[opened as keyof Account['unlocked']]) fail('another pretend device\'s lives and unlock should arrive');
  test.offline = true;
  await syncCloud('foreground');
  if (cloudStatus().state !== 'unreachable') fail('the pretend cloud can be made unreachable');
  test.offline = false;
  setCloudProvider(null);
  seatCloud(null);
  console.log('pretend cloud ok');
}

// ---- the pretend device when this device is ahead of the cloud copy (Akshay, Dec 16: "the pretend save does
// nothing"). It used to build on the cloud copy alone, so a device further along kept its own progress and nothing
// arrived. Now it starts from whichever copy is ahead, and its lives always come in. ----
{
  const browser = memoryStore();
  const test = testCloudProvider(browser);
  let onScreen: Account = { ...createAccount(), lives: 1 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  setCloudProvider(test);
  await syncCloud('launch');
  // this device plays on while the cloud copy stays behind (here: five lives the cloud never heard about)
  onScreen = { ...onScreen, lives: 6, xp: onScreen.xp + 400 };
  const xpBefore = onScreen.xp;
  pretendOtherDevice(browser);
  const r = await syncCloudFresh('change');
  if (!r || r.from === 'local') fail(`a pretend device should always bring something in, not "${r?.from}"`);
  if (onScreen.lives !== 8 || onScreen.xp !== xpBefore + 150) fail(`the pretend device should add 2 lives and 150 XP to the copy that was ahead (lives ${onScreen.lives}, xp ${onScreen.xp})`);
  // while the cloud is unreachable the pretend save waits there, and arrives once the cloud is back
  test.offline = true;
  pretendOtherDevice(browser);
  if ((await syncCloudFresh('change')) !== null) fail('an unreachable cloud brings nothing in');
  if (onScreen.lives !== 8) fail('nothing should arrive while the cloud is unreachable');
  test.offline = false;
  await syncCloudFresh('foreground');
  if (onScreen.lives !== 10) fail(`the waiting pretend save should arrive once the cloud is back (lives ${onScreen.lives})`);
  // a fresh sync waits for the one already running, so its answer is about the cloud as it is now
  const first = syncCloud('foreground');
  pretendOtherDevice(browser);
  const fresh = await syncCloudFresh('change');
  await first;
  if (!fresh || fresh.from === 'local' || onScreen.lives !== 12) fail(`syncCloudFresh should run after the running sync (lives ${onScreen.lives}, ${fresh?.from})`);
  setCloudProvider(null);
  seatCloud(null);
  console.log('pretend device ahead of the cloud ok');
}

// ---- the player turns cloud save off on this device (Akshay, Dec 16: "Yes", on by default) ----
{
  const c = fakeCloud();
  let onScreen: Account = { ...createAccount(), lives: 3 };
  seatCloud({ current: () => onScreen, apply: (a) => { onScreen = a; } });
  setCloudProvider(c.provider);
  if (cloudTurnedOff()) fail('cloud save starts on');
  await syncCloud('launch');
  const putsOn = c.puts;
  if (putsOn !== 1) fail('with cloud save on, the first sync uploads');
  await setCloudOn(false);
  if (!cloudTurnedOff() || cloudStatus().state !== 'turned_off') fail('turning cloud save off should show as turned off');
  const gets = c.gets;
  onScreen = { ...onScreen, lives: 5 };
  if ((await syncCloud('life_end')) !== null || c.gets !== gets || c.puts !== putsOn) fail('with cloud save off, nothing is read or sent');
  // another device saves while this one is off: nothing arrives
  c.value = JSON.stringify(wrapCloudSave({ ...onScreen, lives: 9, unlocked: { ...onScreen.unlocked, hare: true } }, { epoch: syncMeta().epoch, device: 'phone' }));
  c.fireChange();
  await settle();
  if (onScreen.lives !== 5) fail('with cloud save off, another device\'s progress must not arrive');
  // it stays off after a restart (the setting is kept on this device, in the sync slot)
  setCloudProvider(null);
  setCloudProvider(c.provider);
  if (cloudStatus().state !== 'turned_off') fail('cloud save should stay off after a restart');
  if (s.map.get('species_sync_v1')?.includes('cloudOff') !== true) fail('the off setting lives in this device\'s sync slot');
  // back on: the copies are settled by the usual rules, and the unlock made elsewhere arrives
  const r = await setCloudOn(true);
  if (!r || onScreen.lives !== 9 || !onScreen.unlocked.hare) fail(`turning cloud save back on should bring the other device's progress in (lives ${onScreen.lives})`);
  if (cloudTurnedOff() || cloudStatus().state !== 'ok') fail('back on should show as saved');
  // the off setting is never part of what goes to the cloud
  if ((c.value ?? '').includes('cloudOff')) fail('the off setting must not travel to the cloud');
  setCloudProvider(null);
  seatCloud(null);
  console.log('cloud save turned off and on ok');
}

// ---- the Settings line's times ----
{
  const now = 1_000_000_000;
  const cases: [number, string][] = [[now - 5_000, 'just now'], [now - 4 * 60_000, '4 min ago'], [now - 3 * 3_600_000, '3 h ago'], [now - 5 * 86_400_000, '5 days ago']];
  for (const [at, want] of cases) if (agoText(at, now) !== want) fail(`agoText should say "${want}", not "${agoText(at, now)}"`);
  console.log('times ok');
}
