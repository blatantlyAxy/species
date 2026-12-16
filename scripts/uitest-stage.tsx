import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
const g = globalThis as any;
g.window = dom.window; g.document = dom.window.document; g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement; g.KeyboardEvent = dom.window.KeyboardEvent;
g.IS_REACT_ACT_ENVIRONMENT = true;
// Reduced motion is on for most of the run so cards dismiss instantly; one block below turns it off.
g.__reduceMotion = true;
dom.window.matchMedia = ((q: string) => ({
  matches: g.__reduceMotion === true && q.includes('reduced-motion'), media: q,
  addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {},
})) as any;
// jsdom has no canvas. Most of the run uses the Classic scene; one block below installs a fake 2d context.
dom.window.HTMLCanvasElement.prototype.getContext = (() => null) as any;
g.confirm = () => true; g.alert = (m: string) => { throw new Error('alert: ' + m); };
// No network in the test: the play log's sealing key comes from a stand-in for the game's server (1.11.0).
const { newLogKeyPair } = await import('../worker/seal');
const sealPair = await newLogKeyPair();
const keyAnswer = () => new Response(JSON.stringify({ kid: sealPair.kid, pub: sealPair.pub }), { status: 200 });
const isKeyUrl = (url: unknown) => String(url).endsWith('/api/log-key');
g.fetch = async (url: unknown) => { if (isKeyUrl(url)) return keyAnswer(); throw new TypeError('no network in tests: ' + String(url)); };

// a test copy: the build-time stage the vite config sets (src/ui/stage.ts)
g.__STAGE__ = 'test';

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act } = await import('react');
const { App } = await import('../src/ui/App');


const root = createRoot(document.getElementById('root')!);
await act(async () => { root.render(React.createElement(App)); });
const buttons = () => Array.from(document.querySelectorAll('button, .card.pick')) as HTMLElement[];
const click = async (el: HTMLElement) => { await act(async () => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); };
const find = (t: string) => buttons().find((b) => (b.textContent ?? '').includes(t));
const fail = (m: string): never => { throw new Error(m + '\n' + document.body.textContent!.slice(0, 400)); };

// a brand-new player on the test copy sees the switch on the main menu, before any life
const sw = find('open all species') ?? fail('test copy: no "open all species" on the main menu of a fresh save');
await click(sw);
if (!document.body.textContent!.includes('Choose a species')) fail('test copy: the switch should go to the species screen');
const picks = Array.from(document.querySelectorAll('.card.pick'));
if (picks.length !== 9) fail(`test copy: ${picks.length} species open after the switch, want 9`);
if (find('open all species')) fail('test copy: the switch should go away once everything is open');

// back on the menu, Begin now goes to the species screen even though no life has been lived
await click(find('Back') ?? fail('no Back'));
await click(find('Begin') ?? fail('no Begin'));
if (!document.body.textContent!.includes('Choose a species')) fail('test copy: Begin should open the species screen once all are open');
await click(find('Tiger') ?? fail('no Tiger card'));
if (document.body.textContent!.includes('Choose a species')) fail('test copy: picking the tiger should move on to prep');

// 2.2.0: opening every species leaves the signatures locked, so the locked card still shows on test
if (!document.querySelector('.card.sigcard.locked')) fail('test copy: opening all species should not open the tiger signature');
await click(find('Back') ?? fail('no Back on prep'));
await click(find('Back') ?? fail('no Back on species'));
const openSigs = find('open all signatures') ?? fail('test copy: no "open all signatures" on the main menu');
await click(openSigs);
const lockSigs = find('lock all signatures again') ?? fail('test copy: no "lock all signatures again" once they are open');
await click(lockSigs);
if (!find('open all signatures')) fail('test copy: locking the signatures should bring back the open switch');

// the switch keeps the account's real progress
const saved = JSON.parse(Object.entries(localStorage).find(([k]) => k.includes('account'))?.[1] ?? 'null');
if (saved && saved.lives !== 0) fail('test copy: the switch changed lives lived');

console.log('test copy switch ok');
await act(async () => { root.unmount(); });

// 2.4.2: the Test sheet's Place sound and Season sound rows pick a background to hear, and the first button goes back
{
  const { TestPanel } = await import('../src/ui/TestPanel');
  const { getTestTools } = await import('../src/ui/testTools');
  const box = document.createElement('div'); document.body.appendChild(box);
  const r2 = createRoot(box);
  await act(async () => { r2.render(React.createElement(TestPanel, { turn: 1, onPlayed: () => {} })); });
  const inBox = (t: string) => (Array.from(box.querySelectorAll('button')) as HTMLElement[]).find((b) => b.textContent === t) ?? fail(`Test sheet: no ${t} button`);
  for (const name of ['Open Meadow', 'Clover Field', 'Birch Edge', 'Deep Pines', 'Shallow Ford', 'Reed Bank', 'Windy Ridge', 'Sheltered Glen']) inBox(name);
  await click(inBox('Deep Pines'));
  if (getTestTools().place !== 'deep_pines') fail('Test sheet: Deep Pines should set the place sound');
  if (inBox('Deep Pines').getAttribute('aria-checked') !== 'true') fail('Test sheet: the picked place should show as on');
  await click(inBox('Autumn'));
  if (getTestTools().season !== 'autumn') fail('Test sheet: Autumn should set the season sound');
  await click(inBox('Where you are')); await click(inBox('Real season'));
  if (getTestTools().place !== null || getTestTools().season !== null) fail('Test sheet: Where you are and Real season should go back');
  await act(async () => { r2.unmount(); });
  console.log('test sheet place and season sounds ok');
}

// 2.5.0: the pretend cloud save in Settings, end to end on the real App: switch it on, another device saves and its
// progress arrives with a notice, the cloud goes unreachable and Settings says so, and Erase warns about the cloud
{
  const { setCloudProvider, seatCloud } = await import('../src/ui/cloudSync');
  localStorage.clear();
  const box = document.createElement('div'); document.body.appendChild(box);
  const r3 = createRoot(box);
  await act(async () => { r3.render(React.createElement(App)); });
  const wait = async () => { for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
  const text = () => box.textContent ?? '';
  const inBox = (t: string) => (Array.from(box.querySelectorAll('button')) as HTMLElement[]).find((b) => (b.textContent ?? '').includes(t));
  // a fresh save may open on the intro
  for (let i = 0; i < 6 && !inBox('Settings'); i++) await click(inBox('Skip') ?? fail('settings: no way past the intro'));
  await click(inBox('Settings') ?? fail('settings: no Settings button'));
  if (!text().includes('Progress is kept on this device only')) fail('settings: with no cloud, progress is on this device only');
  await click(inBox('pretend cloud save') ?? fail('settings: no pretend cloud switch on the test copy'));
  await wait();
  const line = () => box.querySelector('[data-cloud]')?.textContent ?? '';
  if (!line().includes('Cloud save: Test cloud, saved just now')) fail(`settings: the cloud line should say saved just now, not "${line()}"`);
  if (!localStorage.getItem('species_testcloud_v1') || !localStorage.getItem('species_testcloud_on')) fail('settings: the pretend cloud should keep the save and stay on');
  await click(inBox('another device saves') ?? fail('settings: no pretend device button'));
  await wait();
  if (!text().includes('Progress from your other device was added here.') && !text().includes('is loaded here')) fail('settings: arriving progress should show a notice');
  const acc = JSON.parse(localStorage.getItem('species_account_v1') ?? '{}');
  if (acc.lives !== 2 || !acc.unlocked?.hare) fail(`settings: the other device's 2 lives and the hare should be saved here (lives ${acc.lives})`);
  // the result shows next to the button too: on a phone the notice at the top is out of view this far down Settings
  const said = box.querySelector('[data-pretend]')?.textContent ?? '';
  if (!said.includes('Loaded here') || !said.includes('2 lives lived')) fail(`settings: the pretend button should say what arrived, not "${said}"`);
  // pressing again still brings more in
  await click(inBox('another device saves') ?? fail('settings: no pretend device button'));
  await wait();
  const acc2 = JSON.parse(localStorage.getItem('species_account_v1') ?? '{}');
  if (acc2.lives !== 4) fail(`settings: a second pretend save should bring 2 more lives (lives ${acc2.lives})`);
  await click(inBox('cloud unreachable') ?? fail('settings: no unreachable switch'));
  await wait();
  if (!line().includes("Can't reach Test cloud right now")) fail(`settings: an unreachable cloud should say so, not "${line()}"`);
  await click(inBox('cloud unreachable') ?? fail('settings: no unreachable switch'));
  await wait();
  // the player's own switch (Akshay's call: cloud save can be turned off, on by default)
  const keep = () => (Array.from(box.querySelectorAll('[role="switch"]')) as HTMLElement[]).find((b) => (b.textContent ?? '').includes('Keep progress in Test cloud'));
  if (!keep()?.getAttribute('aria-checked')?.includes('true')) fail('settings: "Keep progress in Test cloud" should show, on by default');
  await click(keep() ?? fail('settings: no cloud save switch'));
  await wait();
  if (!text().includes('Cloud save is off on this device')) fail('settings: turning cloud save off should say so');
  if (box.querySelector('[data-cloud]')) fail('settings: with cloud save off there is no cloud line');
  if (inBox('another device saves')) fail('settings: with cloud save off the pretend device button goes away');
  await click(inBox('Erase save') ?? fail('settings: no Erase save'));
  if (!text().includes('This erases all progress on this device. It cannot be undone.')) fail('settings: with cloud save off, Erase speaks of this device only');
  await click(keep() ?? fail('settings: no cloud save switch'));
  await wait();
  if (!line().includes('Cloud save: Test cloud, saved just now')) fail(`settings: back on, the cloud line should return, not "${line()}"`);
  // the erase warning is still open from above: with cloud save back on it speaks of the cloud too
  if (!text().includes('and in your Test cloud')) fail('settings: the erase warning should mention the cloud save');
  await act(async () => { r3.unmount(); });
  setCloudProvider(null); seatCloud(null);
  console.log('2.5.0 pretend cloud save in Settings ok');
}

// 2.5.0 preview fix: a bare "Script error." (another site's script failing, details hidden by the browser) used to
// throw the whole game onto the crash screen. It no longer does; a real error from the game still does.
{
  const { CrashBoundary, isForeignScriptError } = await import('../src/ui/Support');
  if (!isForeignScriptError('Script error.') || isForeignScriptError('TypeError: x is undefined')) fail('crash: foreign script errors are told apart');
  const box = document.createElement('div'); document.body.appendChild(box);
  const r4 = createRoot(box);
  await act(async () => { r4.render(React.createElement(CrashBoundary, null, React.createElement('p', null, 'game here'))); });
  await act(async () => { window.dispatchEvent(new window.ErrorEvent('error', { message: 'Script error.' })); });
  if (!(box.textContent ?? '').includes('game here') || (box.textContent ?? '').includes('Something broke')) fail('crash: a foreign "Script error." should not open the crash screen');
  await act(async () => { window.dispatchEvent(new window.ErrorEvent('error', { message: 'boom', error: new Error('boom') })); });
  if (!(box.textContent ?? '').includes('Something broke')) fail('crash: a real error should still open the crash screen');
  await act(async () => { r4.unmount(); });
  console.log('foreign script error leaves the game running ok');
}
