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
await click((buttons().find((b) => (b.textContent ?? '').trim() === 'Play') ?? fail('no Play')));
if (!document.body.textContent!.includes('Choose a species')) fail('test copy: Begin should open the species screen once all are open');
// 2.6.1: tapping a species whose lives differ by sex turns its card into the female/male pick
await click(find('Wolf') ?? fail('no Wolf card'));
if (!document.body.textContent!.includes('Choose a species')) fail('tapping the wolf should stay on the species screen for the sex pick');
const wolfPicks = Array.from(document.querySelectorAll('.card.choosing [data-sex]')).map((b) => b.textContent);
if (wolfPicks.join('|') !== '\u2640 Female|\u2642 Male') fail('wolf sex pick should read \u2640 Female and \u2642 Male: ' + wolfPicks.join('|'));
if (document.body.textContent!.toLowerCase().includes('she-wolf')) fail('no "she-wolf" anywhere');
// 2.6.9: like Live again, the card's text gives way to the two buttons
{
  const card = document.querySelector('.card.choosing') as HTMLElement;
  if (card.textContent!.includes('Goal:')) fail('the chosen card should swap its text for the pick');
  if (card.querySelectorAll('[data-sex].btn.primary').length !== 2) fail('the pick buttons should match Live again (two main buttons)');
}
// 2.6.7: the hare's real names, with the symbols
await click(find('Hare') ?? fail('no Hare card'));
const harePicks = Array.from(document.querySelectorAll('.card.choosing [data-sex]')).map((b) => b.textContent);
if (harePicks.join('|') !== '\u2640 Jill|\u2642 Jack') fail('hare sex pick should read \u2640 Jill and \u2642 Jack: ' + harePicks.join('|'));
// 2.6.10: the deer's and the moose's real names; 2.6.11: the hawk, plain Female and Male
for (const [name, want] of [['Deer', '\u2640 Doe|\u2642 Stag'], ['Moose', '\u2640 Cow|\u2642 Bull'], ['Hawk', '\u2640 Female|\u2642 Male']] as const) {
  const c = find(name);
  if (!c) { if (name === 'Deer') fail('no Deer card'); continue; } // the moose or the hawk may still be locked on this account
  await click(c);
  const picks = Array.from(document.querySelectorAll('.card.choosing [data-sex]')).map((b) => b.textContent);
  if (picks.join('|') !== want) fail(`${name} sex pick should read ${want}: ` + picks.join('|'));
}
await click(find('Tiger') ?? fail('no Tiger card'));
if (document.querySelectorAll('.card.choosing').length !== 1) fail('only the tapped card should show the sex pick');
const tigerPicks = Array.from(document.querySelectorAll('.card.choosing [data-sex]')).map((b) => b.textContent);
if (tigerPicks.join('|') !== '\u2640 Tigress|\u2642 Male') fail('tiger sex pick should read \u2640 Tigress and \u2642 Male: ' + tigerPicks.join('|'));
await click(document.querySelector('.card.choosing [data-sex="female"]') as HTMLElement ?? fail('no Tigress pick'));
if (document.body.textContent!.includes('Choose a species')) fail('test copy: picking the tigress should move on to prep');
if (document.querySelector('.sexnow')?.textContent?.trim().replace(/\s*·\s*$/, '') !== '\u2640 Tigress') fail('prep should show the pick: ' + document.querySelector('.sexnow')?.textContent);
if (document.querySelector('.tabs.sexpick')) fail('the old sex switch on the build screen should be gone');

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
