import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
const g = globalThis as any;
g.window = dom.window; g.document = dom.window.document; g.localStorage = dom.window.localStorage;
g.HTMLElement = dom.window.HTMLElement; g.KeyboardEvent = dom.window.KeyboardEvent;
g.IS_REACT_ACT_ENVIRONMENT = true;
// Reduced motion is on for most of the run so cards dismiss instantly; one block below turns it off.
g.__reduceMotion = true;
// The first-play tour (1.16) would cover the Play screen of every fresh account, so it is off except in its own block.
g.__MAYFLY_TOUR_OFF__ = true;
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

// The test plays real lives, and the game's dice and the test's own random taps both come from Math.random. Left
// unseeded, about one run in fifteen drew a life that never had a calm turn, or won as a mouse early and changed the
// species screen, and failed at random. A fixed seed makes every run play the same lives. To try other lives, run
// with UITEST_SEED=<number>.
{
  const seed = Number(process.env.UITEST_SEED ?? 1) >>> 0;
  const { seededRand } = await import('../src/engine/rng');
  Math.random = seededRand(seed);
  console.log(`dice seed ${seed}`);
}

const React = await import('react');
const { createRoot } = await import('react-dom/client');
const { act } = await import('react');
const { App } = await import('../src/ui/App');

localStorage.setItem('mayfly_first_arm', 'mouse');
const root = createRoot(document.getElementById('root')!);
await act(async () => { root.render(React.createElement(App)); });
// the live game (no stage) never shows the test copy's "open all species" switch (1.12.2)
if (document.body.textContent!.toLowerCase().includes('open all species')) throw new Error('live build shows the test-only switch');
if (document.body.textContent!.toLowerCase().includes('all signatures')) throw new Error('live build shows the test-only signature switch');

const buttons = () => Array.from(document.querySelectorAll('button, .card.pick')) as HTMLElement[];
const click = async (el: HTMLElement) => { await act(async () => { el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })); }); };
const clickText = async (t: string) => {
  const el = buttons().find((b) => (b.textContent ?? '').includes(t) && !(b as HTMLButtonElement).disabled);
  if (!el) throw new Error('no button: ' + t + '\n' + document.body.textContent!.slice(0, 300));
  await click(el);
};

let cur = root;
const remount = async (storage: Record<string, string>) => {
  await act(async () => { cur.unmount(); });
  localStorage.clear();
  // 2.6.17: the first-life split is drawn at random; the tests play the mouse arm unless a test sets another
  localStorage.setItem('mayfly_first_arm', 'mouse');
  for (const [k, v] of Object.entries(storage)) localStorage.setItem(k, v);
  const d = document.createElement('div'); document.body.appendChild(d);
  cur = createRoot(d);
  await act(async () => { cur.render(React.createElement(App)); });
};
const clickLabel = async (l: string) => {
  const el = document.querySelector(`button[aria-label="${l}"]`) as HTMLElement | null;
  if (!el) throw new Error('no button labelled: ' + l);
  await click(el);
};
const has = (t: string) => document.body.textContent!.includes(t);
// type into a React text field the way a browser does: set the value natively, then fire input
const typeInto = async (el: HTMLInputElement, text: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(el, text);
    el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
};
const typeIntoArea = async (el: HTMLTextAreaElement, text: string) => {
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(el, text);
    el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
};
// every life is named on the birth screen before Into the wild opens
const intoTheWild = async (name = 'Pip') => {
  await typeInto(document.querySelector('#animal-name') as HTMLInputElement, name);
  await clickText('Into the wild');
};
const q1 = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const savedAccount = () => JSON.parse(localStorage.getItem('species_account_v1') ?? '{}');
/** From a finished life to its results. A life with no Rest turn may first show the hidden species moment, which is passed. */
async function toResults() {
  await clickText('Your legacy');
  if (document.querySelector('[data-panel="hidden-find"]')) await clickText('See how the life went');
}
// The action buttons (or the places to travel to). The ⓘ buttons beside them are not actions, so only .btn counts.
const liveActions = () => (Array.from(document.querySelectorAll('[data-panel="actions"] button.btn')) as HTMLButtonElement[])
  .filter((b) => !b.disabled && !b.textContent!.startsWith('Cancel') && b.textContent !== 'Back');
/** 2.1.0: eat and Rest flip the buttons over to a menu; this picks its first open choice (for Rest, the one-turn nap). */
const throughMenu = async () => {
  const dock = document.querySelector('[data-panel="actions"].flipmenu');
  if (!dock) return;
  const nap = dock.querySelector('[data-rest="nap"]') as HTMLButtonElement | null;
  const first = nap && !nap.disabled ? nap : (Array.from(dock.querySelectorAll('button.foodopt, button.restopt')) as HTMLButtonElement[]).find((b) => !b.disabled);
  if (first) await click(first);
};
const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const key = (k: string) => act(async () => { window.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, cancelable: true })); });
// A real tap focuses the button before the click, and the sheets hand focus back to whatever had it.
const press = async (el: HTMLElement) => { el.focus(); await click(el); };
const turnNo = () => Number(/Turn (\d+)\//.exec(q1('[data-panel="topbar"] .when')!.textContent!)![1]);
const placeName = () => q1('[data-panel="topbar"] .place')!.textContent;
const SHEET_TITLE = { status: 'Status', log: 'Turn log', map: 'Map' } as const;
type SheetId = keyof typeof SHEET_TITLE;
const sheetOpen = (id?: SheetId) => q1(id ? `[role="dialog"][data-sheet="${id}"]` : '[role="dialog"][data-sheet]');
const sheetOpener = (id: SheetId) => q1(id === 'status' ? '[data-panel="status"]' : id === 'map' ? '.cornermap' : '.logbtn')!;
const openSheet = async (id: SheetId) => {
  await press(sheetOpener(id));
  if (!sheetOpen(id)) throw new Error(`the ${id} sheet did not open`);
};
const closeSheet = async (id: SheetId) => {
  await clickLabel(`Close ${SHEET_TITLE[id]}`);
  if (sheetOpen()) throw new Error(`the ${id} sheet did not close`);
};
/** True while the result card shows how the life ended: the dock then says Continue, with no turn to go to. */
const lifeOverCard = () => !!q1('.flashcard') && q1('[data-panel="actions"] button')?.textContent === 'Continue';
/** Tap cards away and take random actions until the life is over. */
const playToEnd = async (max = 300) => {
  let n = 0;
  while (!has('Your legacy') && n++ < max) {
    const card = q1('.flashcard');
    if (card) { await click(card); continue; }
    const live = liveActions();
    if (!live.length) throw new Error('no live actions');
    await click(live[Math.floor(Math.random() * live.length)]);
  }
};

// prep stat bars: segments, notch, tap to set, refund and spend colours, locked segments, keys, minus and plus
const exerciseStatBars = async () => {
  const sliders = () => Array.from(document.querySelectorAll('[role="slider"]')) as HTMLElement[];
  const segs = (sl: HTMLElement) => Array.from(sl.querySelectorAll('.seg')) as HTMLElement[];
  const val = (sl: HTMLElement) => Number(sl.getAttribute('aria-valuenow'));
  const left = () => Number(/(-?\d+) Gene Points left/.exec(document.body.textContent!)![1]);
  const tap = (sl: HTMLElement, i: number) => click(segs(sl)[i - 1]);
  const key = (sl: HTMLElement, k: string) => act(async () => { sl.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: k, bubbles: true })); });
  const stateOf = (sl: HTMLElement, i: number) => segs(sl)[i - 1].getAttribute('data-state');
  const pm = (sl: HTMLElement, label: string) => (document.querySelector(`button[aria-label="${label} ${sl.getAttribute('aria-label')}"]`)) as HTMLButtonElement;

  if (sliders().length !== 6) throw new Error('expected six stat bars, got ' + sliders().length);
  await clickText('Balanced');
  const start = left();
  for (const sl of sliders()) {
    const cap = Number(sl.getAttribute('aria-valuemax'));
    if (segs(sl).length !== cap) throw new Error('bar should have one segment per value up to the cap');
    if (sl.querySelectorAll('.seg.base').length !== 1) throw new Error('bar needs exactly one notch');
    if (sl.getAttribute('aria-valuemin') !== '1') throw new Error('slider min should be the stat floor');
  }
  // tap a segment above the notch: spends Gene Points, segments go green
  const a = sliders()[0];
  const v0 = val(a);
  const capA = Number(a.getAttribute('aria-valuemax'));
  const up = Math.min(2, capA - v0, start);
  if (up < 1) throw new Error('test needs room above the start');
  await tap(a, v0 + up);
  if (val(a) !== v0 + up || left() !== start - up) throw new Error('tap above the notch should spend ' + up);
  for (let i = v0 + 1; i <= v0 + up; i++) if (stateOf(a, i) !== 'spent') throw new Error('spent segment should be green');
  // tap back down to the start: refunded in full, nothing amber
  await tap(a, v0);
  if (val(a) !== v0 || left() !== start) throw new Error('tapping the start value should undo the spend');
  // tap segment 1: everything below the notch is refunded (amber) and the points come back
  await tap(a, 1);
  if (val(a) !== 1 || left() !== start + (v0 - 1)) throw new Error('tap on segment 1 should refund down to the floor');
  for (let i = 2; i <= v0; i++) if (stateOf(a, i) !== 'refund') throw new Error('refunded segment should be amber');
  // minus and plus still work
  if (!pm(a, 'Lower').disabled) throw new Error('minus must be disabled at the floor');
  await click(pm(a, 'Raise'));
  if (val(a) !== 2) throw new Error('plus should raise by one');
  await click(pm(a, 'Lower'));
  if (val(a) !== 1) throw new Error('minus should lower by one');
  // arrow keys, Home, End on the slider
  await key(a, 'ArrowRight');
  if (val(a) !== 2) throw new Error('ArrowRight should raise');
  await key(a, 'ArrowLeft');
  if (val(a) !== 1) throw new Error('ArrowLeft should lower');
  const leftBeforeEnd = left();
  await key(a, 'End');
  if (val(a) !== Math.min(capA, 1 + leftBeforeEnd)) throw new Error('End should jump to the highest reachable value');
  await key(a, 'Home');
  if (val(a) !== 1) throw new Error('Home should go to the floor');
  // spend everything, then a segment out of reach is locked and tapping it does nothing
  await clickText('Balanced');
  for (const sl of sliders()) { while (left() > 0 && val(sl) < Number(sl.getAttribute('aria-valuemax'))) await key(sl, 'ArrowRight'); }
  if (left() !== 0) throw new Error('could not spend all the Gene Points');
  const lockedBar = sliders().find((sl) => segs(sl).some((sg) => sg.getAttribute('data-state') === 'locked'));
  if (!lockedBar) throw new Error('with no Gene Points left some segment should be locked');
  const idx = segs(lockedBar).findIndex((sg) => sg.getAttribute('data-state') === 'locked') + 1;
  const before = val(lockedBar);
  await tap(lockedBar, idx);
  if (val(lockedBar) !== before || left() !== 0) throw new Error('tapping a locked segment must do nothing');
  await clickText('Balanced');
  if (left() !== start) throw new Error('Balanced preset should restore the Gene Points');
  console.log('stat bars ok');
};

// mutation slots: with one slot, picking one greys out the rest until it is unpicked
const exerciseMutations = async () => {
  await exerciseStatBars();
  const traitBtns = () => buttons().filter((b) => b.classList.contains('mutbtn')) as HTMLButtonElement[];
  if (traitBtns().length < 2) throw new Error('no mutation buttons');
  if (traitBtns().some((b) => b.disabled)) throw new Error('mutation buttons disabled before any pick');
  if (has('Slots full')) throw new Error('slots-full hint shown too early');
  await click(traitBtns()[0]);
  const others = traitBtns().slice(1);
  if (!others.every((b) => b.disabled)) throw new Error('unpicked mutations should be disabled when slots are full');
  if (traitBtns()[0].disabled) throw new Error('picked mutation must stay clickable so it can be unpicked');
  if (!has('Slots full (1/1). Unpick one to swap.')) throw new Error('slots-full hint missing');
  await click(traitBtns()[0]);
  if (traitBtns().some((b) => b.disabled) || has('Slots full')) throw new Error('slots did not free up after unpicking');
  for (const w of ['Mutations (pick up to', 'Tier II after 10', 'Raising a stat costs a Gene Point', 'Upkeep']) {
    if (!has(w)) throw new Error('prep screen missing: ' + w);
  }
  // 2.2.0: the species' signature is listed first, locked before the second life or pickable after it
  const sigCard = document.querySelector('.preppane .sigcard');
  if (!sigCard) throw new Error('signature card missing from the Mutations tab');
  const firstMut = document.querySelector('.preppane .mutbtn');
  if (firstMut !== sigCard) throw new Error('signature card should be listed first');
  if (sigCard.tagName === 'BUTTON' ? !/ only /.test(sigCard.textContent ?? '') : !(sigCard.textContent ?? '').includes('Opens on your second life as')) {
    throw new Error('signature card text wrong: ' + sigCard.textContent);
  }
  console.log('signature card ok (' + (sigCard.tagName === 'BUTTON' ? 'open' : 'locked') + ')');
  await clickText('Sprinter');
};

await clickText('Send feedback');
if (!document.body.textContent!.includes('Send feedback') || !document.querySelector('textarea')) throw new Error('feedback screen missing');
// 1.14.4: Back and Send log sit in a bar at the top of the Feedback screen, and the main menu has Feedback at its top
{
  const bar = document.querySelector('[data-part="fbbar"]');
  if (!bar || !bar.textContent!.includes('Back to the game') || !/Send log|No log yet/.test(bar.textContent!)) throw new Error('feedback top bar missing: ' + bar?.textContent);
}
await clickText('Bug');
await clickText('Back to the game');
if (!document.body.textContent!.includes('Live one life')) throw new Error('did not return to menu');
if (![...document.querySelectorAll('.titlecard .titletop .topchip')].some((b) => b.textContent === 'Feedback')) throw new Error('the main menu should offer Feedback at its top');
console.log('feedback ok');
{
  const { CrashScreen, buildCrashReport } = await import('../src/ui/Support');
  const { VERSION } = await import('../src/ui/version');
  const r = buildCrashReport(new Error('boom'));
  if (!r.includes('boom') || !r.includes(`Version ${VERSION}`)) throw new Error('bad crash report');
  const d2 = document.createElement('div'); document.body.appendChild(d2);
  const r2 = createRoot(d2);
  await act(async () => { r2.render(React.createElement(CrashScreen, { error: new Error('boom'), onDiscardRun: () => {} })); });
  if (!d2.textContent!.includes('Copy crash report')) throw new Error('crash screen missing');
  await act(async () => { r2.unmount(); }); d2.remove();
  console.log('crash screen ok');
}
let flashes = 0;
let levelUpBars = 0;
for (const species of ['Field Mouse', 'Deer']) {
  await clickText('Begin');
  if (species === 'Field Mouse') {
    // the first life: intro cards, then straight to the mouse's birth. No species or prep screen.
    if (!has('One life')) throw new Error('the first Begin should show the intro');
    await clickText('Skip');
    if (has('Choose a species')) throw new Error('first life must skip the species screen');
    if (!has('Birth luck')) throw new Error('first life should land on the birth screen');
    await clickText('Customise your field mouse');
    await exerciseMutations();
    await clickText('Done');
  } else {
    // 1.12: the species screen is grouped, and every locked species says what opens it
    // A hint goes once its species is open, and the first life may have opened one (a won mouse life opens the hare,
    // an unusual one finds a hidden species), so each hint is checked only while its species is still locked.
    const open = (savedAccount().unlocked ?? {}) as Record<string, boolean>;
    const hints: [string, boolean][] = [['Wild animals', true], ['Predators', true], ['Hidden species', true],
      ['Win as a mouse.', !open.hare], ['Needs deer mastery level 2.', !open.moose], ['Win as a wolf.', !open.tiger],
      ['Live an unusual life', !(open.mayfly && open.dormouse)]];
    for (const [w, shown] of hints) if (shown && !has(w)) throw new Error('species screen missing: ' + w);
    await clickText(species);
    // 2.6.10: the deer and the moose ask female or male too
    { const pick = q1('.card.choosing [data-sex="female"]'); if (pick) await click(pick); }
    await exerciseMutations();
    await clickText('Be born');
    if (has('Customise your')) throw new Error('only the first life offers Customise');
  }
  {
    const t = document.body.textContent!;
    for (const w of ['Birth luck', 'Season', 'Start', 'Place', 'Into the wild']) if (!t.includes(w)) throw new Error('birth screen missing: ' + w);
  }
  // 1.4: the player names every animal. Into the wild waits for a usable name; Suggest offers one.
  {
    const field = q1('#animal-name') as HTMLInputElement;
    const go = () => buttons().find((b) => b.textContent!.includes('Into the wild')) as HTMLButtonElement;
    if (!field || field.value !== '' || !go().disabled) throw new Error('the name starts empty and Into the wild waits for it');
    if (!q1('label[for="animal-name"]')!.textContent!.startsWith('Name your')) throw new Error('the field needs a label');
    await typeInto(field, '   ');
    if (!go().disabled) throw new Error('spaces alone are not a name');
    await click(buttons().find((b) => b.textContent === 'Suggest')!);
    const offered = field.value;
    if (!offered || go().disabled || !has(`${offered} it is.`)) throw new Error('Suggest should fill in a name and open the way: ' + offered);
    await click(buttons().find((b) => b.textContent === 'Suggest')!);
    if (field.value === offered) throw new Error('a second Suggest should offer a different name');
    await typeInto(field, '  Sir  Squeak ');
    if (!has('Sir Squeak it is.')) throw new Error('the hint should show the name as it will be kept');
    // Enter in the field starts the life, like the button
    await act(async () => { field.form!.dispatchEvent(new dom.window.Event('submit', { bubbles: true, cancelable: true })); });
    if (q1('#animal-name') || !q1('[data-panel="environment"]')) throw new Error('submitting the name should start the life');
    if (JSON.parse(localStorage.getItem('species_run_v1') ?? 'null')?.name !== 'Sir Squeak') throw new Error('the saved life should carry its name');
  }
  {
    const t = document.body.textContent!;
    if (!t.includes('Food')) throw new Error('Food bar missing');
    if (/Hunger/.test(t)) throw new Error('the play screen should say Food, not Hunger');
    if (/Satiety|Heirloom|standing/i.test(t)) throw new Error('old wording on the play screen');
    // Food on the scene's ground, and as a full meter in the Status sheet; a new life starts fed, so it is green
    const sceneHun = q1('[data-panel="scene-bars"] .scenebar.food[role="meter"]');
    if (!sceneHun || !/^\d+$/.test(sceneHun.getAttribute('aria-valuenow') ?? '')) throw new Error('bad Food bar on the scene');
    if (!sceneHun.classList.contains('fed') || !q1('[data-panel="scene-bars"] [data-icon="food"]')) throw new Error('a fed animal should have a green Food bar and a full acorn');
    // 2.1.0: Energy and Safety are always on the scene too (Adam's note)
    const labels = Array.from(document.querySelectorAll('[data-panel="scene-bars"] .scenebar[role="meter"]')).map((b) => b.getAttribute('aria-label'));
    if (labels.join(',') !== 'Health,Food,Energy,Safety') throw new Error('the scene shows Health, Food, Energy and Safety: ' + labels.join(','));
    await openSheet('status');
    const hun = document.querySelector('[data-sheet="status"] .bar.food .num')?.textContent ?? '';
    if (hun !== `${sceneHun.getAttribute('aria-valuenow')}/100`) throw new Error('bad Food bar in the Status sheet: ' + hun);
    if (!q1('[data-sheet="status"] .stage')!.textContent!.startsWith('Sir Squeak, ')) throw new Error('the Status sheet should name the animal');
    await closeSheet('status');
  }
  let steps = 0;
  while (steps++ < 200) {
    const fl = document.querySelector('.flashcard') as HTMLElement | null;
    if (fl) { flashes++; await click(fl); continue; }
    if (document.body.textContent!.includes('Your legacy')) break;
    const live = liveActions();
    if (!live.length) throw new Error('no live actions');
    await click(live[Math.floor(Math.random() * live.length)]);
  }
  await toResults();
  if (document.querySelector('.flash') && document.body.textContent!.includes('New species')) await clickText('Continue');
  for (const w of ['Time survived', 'Goal bonus', 'New discoveries', 'Ending bonus', 'Difficulty bonus']) {
    if (!document.body.textContent!.includes(w)) throw new Error('debrief missing: ' + w);
  }
  if (!/Sir Squeak lived \d+ turn/.test(document.body.textContent!)) throw new Error('the debrief should say how long the named animal lived');
  {
    // 2.2.0: the first life as a species ends with its signature card
    const sigPanel = q1('[data-panel="signature"]');
    if (!sigPanel || !/^New: .+Ready from your next life as a /.test((sigPanel.textContent ?? '').trim())) throw new Error('first life should end with the signature card: ' + sigPanel?.textContent);
  }
  {
    // 1.14.1: Time survived names the same turns as the lived line, and a level-up bar is drawn full with a note
    const lived = /Sir Squeak lived (\d+) turn/.exec(document.body.textContent!)![1];
    if (!new RegExp(`Time survived \\(${lived} turns?\\)`).test(document.body.textContent!)) throw new Error('Time survived should name the turns lived');
    for (const row of Array.from(document.querySelectorAll('.gainrow'))) {
      const note = row.querySelector('.gainnote');
      const up = /▲ \d/.test(row.querySelector('.row')!.textContent!.replace(/\(\+.*$/, ''));
      if (up !== !!note) throw new Error('a level-up bar needs its note, and only a level-up: ' + row.textContent);
      if (!note) continue;
      levelUpBars++;
      const w = (sel: string) => parseFloat((row.querySelector(sel) as HTMLElement).style.width);
      if (Math.abs(w('.gainbase') + w('.gainadd') - 100) > 0.5) throw new Error('a level-up bar should be full: ' + row.textContent);
      if (!/Level \d+ reached\./.test(note.textContent!)) throw new Error('the level-up note should say the level reached');
    }
  }
  {
    // 2.6.13 (first-life drop-off): the new mutation and Live again come before the folded Experience sums
    const order = (a: Element | null, b: Element | null) => !!a && !!b && !!(a.compareDocumentPosition(b) & 4 /* DOCUMENT_POSITION_FOLLOWING */);
    const again = q1('[data-action="again"]');
    const exp = q1('details[data-panel="experience"]') as HTMLDetailsElement | null;
    if (!exp || exp.open) throw new Error('the Experience sums should start folded');
    if (!order(q1('[data-panel="signature"]'), again)) throw new Error('the new mutation should show before Live again');
    if (!order(again, exp)) throw new Error('Live again should come before the Experience sums');
    if (!/^Experience \+\d+ XP(Level \d+ reached)?$/.test(exp.querySelector('summary')!.textContent!.trim())) throw new Error('the folded line should show the XP gained: ' + exp.querySelector('summary')!.textContent);
  }
  console.log(species, 'finished after', steps, 'clicks;', document.querySelector('h2')?.textContent);
  if (species === 'Field Mouse') {
    // 2.6.8 (his ask): Live again turns into the female/male pick for a species whose lives differ by sex
    await clickText('Live again as');
    const picks = Array.from(document.querySelectorAll('[data-panel="again-sex"] [data-sex]')).map((b) => b.textContent);
    if (picks.join('|') !== '\u2640 Female|\u2642 Male') throw new Error('Live again should offer the sex pick: ' + picks.join('|'));
    await click(q1('[data-panel="again-sex"] [data-sex="male"]') as HTMLElement);
    if ((q1('.sexnow')?.textContent ?? '').replace(/\s*·\s*$/, '').trim() !== '\u2642 Male') throw new Error('Live again as a male should carry the pick: ' + q1('.sexnow')?.textContent);
    await clickText('Back');
    await clickText('Back');
  } else {
    // a species with one life goes straight on
    if (q1('[data-panel="again-sex"]')) throw new Error('no sex pick for a one-life species');
    await clickText('Main menu');
  }
}
console.log('level-up bars checked:', levelUpBars);
await clickText('Codex'); console.log('codex ok'); await clickText('Back');
await clickText('Account');
{
  // 1.12.5: a hidden species is only named on the Account screen once it has been found
  const unlocked = savedAccount().unlocked ?? {};
  for (const [id, name] of [['mayfly', 'Mayfly'], ['dormouse', 'Dormouse']] as const) {
    const named = has(`${name}: mastery`);
    if (named !== !!unlocked[id]) throw new Error(`the Account screen should name the ${id} only once it is found (found: ${!!unlocked[id]}, named: ${named})`);
  }
  if (document.querySelectorAll('[data-secret="true"]').length !== (['mayfly', 'dormouse'] as const).filter((id) => !unlocked[id]).length) throw new Error('each unfound hidden species should show as a secret row');
}
console.log('account ok'); await clickText('Back');
console.log('flash screens seen:', flashes);

// flashcard: the result of each action is laid over the scene, the dock offers Continue, then it fades up into the Turn log
{
  const live = liveActions;
  // 2.0: Rest and Forage keep going from one tap, so a click can start a fast-forward instead of one turn. These
  // checks are about single turns, so a fast-forward is played out (Enter skips, Enter again closes) and tried again.
  const inFf = () => !!q1('.ffpause') || !!q1('.ffcard');
  const endFf = async () => { for (let k = 0; k < 6 && inFf(); k++) { await key('Enter'); await wait(30); } };

  await clickText('Begin');
  await clickText('Field Mouse'); await click(q1('.card.choosing [data-sex="female"]') as HTMLElement);
  await clickText('Be born');
  await intoTheWild();
  for (const panel of ['topbar', 'status', 'environment', 'scene-bars', 'cornermap', 'actions']) {
    if (!q1(`[data-panel="${panel}"]`)) throw new Error('missing panel: ' + panel);
  }
  // the details wait in sheets, so none of them is on the screen until it is opened
  for (const panel of ['turn-log', 'meters', 'surroundings', 'minimap']) {
    if (q1(`[data-panel="${panel}"]`)) throw new Error(`${panel} should live in a sheet, not on the Play screen`);
  }
  if (turnNo() !== 1) throw new Error('should start on turn 1');
  // 1.15: a calm turn has no card. Its result is a line in the feed under the scene, and the next turn is ready at once
  let calm = false;
  let card: HTMLElement | null = null;
  let pick = 0; // after a tap that kept going, try the next action, so a one-turn action gets its turn
  for (let i = 0; i < 40 && !(calm && card); i++) {
    if (has('Your legacy')) break;
    if (q1('.flashcard')) { await click(q1('.flashcard')!); continue; }
    const before = turnNo();
    const lines = document.querySelectorAll('[data-panel="feed"] .feedline').length;
    const opts = live();
    await click(opts[pick % opts.length]);
    await throughMenu();
    if (inFf()) { pick++; await endFf(); continue; }
    const c = q1('.flashcard');
    if (!c) {
      if (turnNo() !== before + 1 && !has('Your legacy')) throw new Error(`a calm turn should move on at once (${opts[pick % opts.length]?.textContent} went from turn ${before} to ${turnNo()})`);
      if (!q1('[data-panel="actions"] .dockcell')) throw new Error('after a calm turn the actions stay');
      const feed = q1('[data-panel="feed"]');
      if (!feed || !feed.closest('.playmain') || feed.closest('[data-panel="actions"]')) throw new Error('the feed sits under the scene');
      const newest = Array.from(feed.querySelectorAll('.feedline')).pop()!;
      if (!newest || (document.querySelectorAll('[data-panel="feed"] .feedline').length === lines && lines >= 3 && !newest.className.includes('age0')))
        throw new Error('a calm turn should add a line to the feed');
      if (!/T\d+/.test(feed.textContent!)) throw new Error('feed lines carry their turn');
      if (feed.querySelectorAll('.feedline').length > 3) throw new Error('the feed shows three lines at most');
      calm = true;
    } else if (!card) card = c;
  }
  if (!calm) throw new Error('never saw a calm turn (test is random; re-run)');
  console.log('feed ok');
  if (card && q1('.flashcard') === card && !has('Your legacy')) {
    if (card.getAttribute('data-panel') !== 'result') throw new Error('flashcard missing its panel');
    if (!card.closest('[data-panel="environment"]') || card.closest('[data-panel="actions"]')) throw new Error('the card belongs over the scene, not in the actions');
    if (!card.querySelector('.resultline')?.textContent) throw new Error('the card needs a result line');
    // 2.4.3: a hurt or a close call is one line with no heading; every other card keeps its heading
    if (!card.querySelector('.flashtitle')?.textContent && !(card.classList.contains('bad') || card.classList.contains('good')))
      throw new Error('only a hurt or a close call goes without a heading');
    if (!card.querySelector('.flashtitle') && !card.querySelector('.resultline.lead')) throw new Error('a card with no heading leads with its line');
    // the meters on the scene show what changed, and the dock's Continue is the way on
    if (card.querySelector('.chips')) throw new Error('the card should not repeat the meters as chips');
    if (/Tap or press Enter/.test(card.textContent!)) throw new Error('the card should not carry a tap-or-Enter hint');
    if (!Array.from(card.querySelectorAll('button')).some((b) => b.textContent === 'Details')) throw new Error('the card needs a Details link');
    if (card.classList.contains('plain') && !card.querySelector('.goalmoment, .youngcard, .youngmoment')) throw new Error('only a moment that needs you gets a card');
    // 2.1.0: a goal moment shows the whole goal as a checklist, the stage just done marked
    if (card.querySelector('.goalmoment .gm.up') && card.querySelector('.goalcheck') && !card.querySelector('.goalcheck li')) throw new Error('the goal checklist lists the stages');
    const dock = q1('[data-panel="actions"]')!;
    const btns = Array.from(dock.querySelectorAll('button'));
    if (dock.querySelector('.dockcell') || btns.length !== 1 || !/^Continue/.test(btns[0].textContent!))
      throw new Error('under the card the dock should offer only Continue: ' + dock.textContent);
    if (dock.style.minHeight || dock.style.height) throw new Error('under the card the dock should shrink to its Continue button');
    await wait(1400);
    if (!q1('.flashcard')) throw new Error('a hurt, threat or ending card must wait for you');
    const held = turnNo();
    await key('Enter');
    if (q1('.flashcard')) throw new Error('Enter should dismiss the card');
    if (!has('Your legacy') && turnNo() !== held + 1) throw new Error('new turn should show once the card is gone');
  }
  {
    await openSheet('log');
    const log = q1('[data-sheet="log"] [data-panel="turn-log"]')!.textContent!;
    if (!/Turn \d+ begins/.test(log) && !has('Your legacy')) throw new Error('Turn log should show the turn that began: ' + log.slice(0, 200));
    if (!q1('[data-sheet="log"] [data-panel="field-guide"]')) throw new Error('the Turn log sheet holds the field guide');
    if (!/Field guide: [1-9]\d* of \d+ events met/.test(q1('[data-panel="field-guide"]')!.textContent!)) throw new Error('the field guide counts the events met');
    await closeSheet('log');
  }
  // the events met are kept on the account, with their text
  {
    const seen = savedAccount().tutorial?.eventsSeen ?? {};
    if (!Object.keys(seen).length || Object.values(seen).some((t) => typeof t !== 'string' || !t)) throw new Error('events met should be saved with their text');
  }
  // Space, Esc and the dock's Continue button dismiss a card as well
  for (const how of [' ', 'Escape', 'button']) {
    let c: HTMLElement | null = null;
    let before = 0;
    for (let i = 0; i < 60 && !c; i++) {
      if (has('Your legacy')) break;
      before = turnNo();
      await click(live()[0]);
      if (inFf()) { await endFf(); continue; }
      c = q1('.flashcard');
    }
    if (!c || has('Your legacy')) break;
    if (lifeOverCard()) { await click(c); break; }
    if (how === 'button') await clickText(`Continue to turn ${before + 1}`);
    else await key(how);
    if (q1('.flashcard') || turnNo() !== before + 1) throw new Error(`"${how === ' ' ? 'Space' : how}" should dismiss the card`);
  }
  console.log('held cards ok');

  // a number key skips a card (and, after a calm turn, also picks that action), never more than one extra turn
  if (!has('Your legacy')) {
    let before = -1;
    for (let i = 0; i < 40; i++) {
      if (has('Your legacy')) break;
      if (q1('.flashcard')) { await click(q1('.flashcard')!); continue; }
      before = turnNo();
      await click(live()[0]);
      if (inFf()) { await endFf(); continue; }
      if (q1('.flashcard')) break;
    }
    if (q1('.flashcard') && !inFf()) {
      await key('1');
      await wait(30);
      // the picked action may keep going from one tap: that is a fast-forward, not a second turn behind the card
      if (inFf()) { if (q1('.flashcard:not(.ffcard)')) throw new Error('the card should be gone'); await endFf(); before = turnNo() - 1; }
      // the card is gone and at most one more action was taken, whose own card (if any) still shows that turn
      if (!has('Your legacy') && turnNo() !== before + 1) throw new Error(`number key should skip the card and take at most one more turn: ${before} -> ${turnNo()}`);
      console.log('number key ok');
    }
    while (q1('.flashcard')) await click(q1('.flashcard')!);
  }

  // with motion allowed the card fades up into the log before the buttons come back
  g.__reduceMotion = false;
  for (let i = 0; i < 60 && !q1('.flashcard') && !has('Your legacy'); i++) await click(live()[0]);
  if (!has('Your legacy') && q1('.flashcard') && !lifeOverCard()) {
    const card = q1('.flashcard')!;
    await click(card);
    if (!q1('.flashcard.leaving')) throw new Error('card should fade up when motion is allowed');
    await wait(500);
    if (q1('.flashcard')) throw new Error('card should be gone after fading up');
    console.log('fade-up ok');
  }
  g.__reduceMotion = true;
  console.log('flashcard ok');
  await playToEnd();
  await toResults();
  if (q1('.flash') && has('New species')) await clickText('Continue');
  await clickText('Main menu');
}

// tutorial: intro cards, first-life setup, tips and the Settings switch
{
  const SEED = (o: object) => ({ species_account_v1: JSON.stringify(o) });
  await remount({});
  await clickText('Begin');
  if (!has('One life') || !q1('[data-intro="0"]')) throw new Error('intro card 1 missing');
  if (!buttons().some((b) => b.textContent === 'Skip')) throw new Error('every card needs Skip');
  await clickText('Next');
  if (!has('Dying makes me stronger')) throw new Error('intro card 2 missing');
  if (!buttons().some((b) => b.textContent === 'Skip')) throw new Error('every card needs Skip');
  await clickText('Next');
  if (!has('Read the world') || !buttons().some((b) => b.textContent === 'Skip')) throw new Error('intro card 3 missing');
  await clickText('Begin my first life');
  if (has('Choose a species') || !has('Birth luck')) throw new Error('first life should go straight to the birth');
  if (savedAccount().tutorial?.introSeen !== true) throw new Error('intro seen flag not saved');
  // Customise must not give a free reroll of the birth
  const birthText = () => Array.from(document.querySelectorAll('.birthrow')).map((e) => e.textContent).join('|');
  const before = birthText();
  await clickText('Customise your field mouse');
  if (!has('Gene Points left')) throw new Error('Customise should open the prep screen');
  await clickText('Done');
  if (birthText() !== before) throw new Error('Customise must not reroll the birth');
  await clickText('Back');
  if (!has('Begin') || has('Birth luck')) throw new Error('Back from a first birth returns to the menu');

  // 2.6.17: the random arm of the first-life split: a wolf first life opens the wolf, keeps it through Back, and plays female
  await remount({ mayfly_first_arm: 'random', mayfly_first_species: 'wolf' });
  await clickText('Begin');
  if (q1('[data-intro="0"] .title-art')?.textContent !== '🐺') throw new Error('the first intro card should show the first life\'s animal');
  await clickText('Skip');
  if (has('Choose a species') || !has('Birth luck')) throw new Error('a random first life goes straight to the birth');
  if (!has('Name your female wolf') && !has('Name your wolf')) throw new Error('a random first life should be the wolf: ' + document.body.textContent!.slice(0, 200));
  if (savedAccount().unlocked?.wolf !== true) throw new Error('a wolf first life should open the wolf');
  await clickText('Back');
  await clickText('Begin');
  if (!has('wolf')) throw new Error('going back must not reroll the first life');
  await intoTheWild();
  if (!q1('[data-panel="environment"]') || !has('Turn 1')) throw new Error('a random wolf first life should start play');
  console.log('2.6.17 random first life (wolf) ok');

  // a player who skips the intro still gets the Balanced mouse
  await remount({});
  await clickText('Begin');
  await clickText('Skip');
  if (!has('Birth luck') || has('Choose a species')) throw new Error('skipping the intro still starts the first life');
  await intoTheWild();

  // first turn tip, then Got it
  if (!q1('[data-panel="tip"]') || !has('Food, Energy and Safety drop over time')) throw new Error('first-turn tip missing');
  if (q1('[data-panel="actions"] [data-panel="tip"]') || !q1('[data-panel="actions"] .dockcell button.btn')) throw new Error('a tip must never cover the buttons');
  if (!q1('[data-panel="tip"] button[aria-label="How to play"]')) throw new Error('tip needs a ? button that opens How to play');
  await clickText('Got it');
  // another tip may follow at once (a predator or a low meter on the very first turn), so check this one is gone
  if (has('Food, Energy and Safety drop over time')) throw new Error('Got it should clear the tip');
  if (savedAccount().tutorial?.tipsSeen?.first_turn !== true) throw new Error('seen flag not saved');

  // calm turns go in the feed with no card (1.15); the first card that does come is held until you tap it, and explains itself
  // (2.0: a tap that keeps going ends on its own summary card, which is not that card; Enter goes on from it)
  for (let i = 0; i < 60 && !q1('.flashcard:not(.ffcard)') && !has('Your legacy'); i++) {
    if (q1('.ffcard')) await key('Enter'); else await click(liveActions()[0]);
  }
  if (!q1('.flashcard') || !has('This is what just happened. Tap to go on.')) throw new Error('flashcard tip missing');
  await wait(1400);
  if (!q1('.flashcard')) throw new Error('the first card must wait for a tap');
  await click(q1('.flashcard')!);
  if (q1('[data-panel="tip"]') && has('This is what just happened')) throw new Error('flashcard tip should be seen after the tap');
  if (savedAccount().tutorial?.tipsSeen?.flashcard !== true) throw new Error('flashcard seen flag not saved');

  // play on: each tip shows at most once per account, and nothing blocks the buttons
  const shownTips = new Map<string, number>();
  let steps = 0;
  while (!has('Your legacy') && steps++ < 120) {
    const tip = q1('[data-panel="tip"] .tiptext');
    if (tip) shownTips.set(tip.textContent!, (shownTips.get(tip.textContent!) ?? 0) + 1);
    if (q1('.flashcard')) { await click(q1('.flashcard')!); continue; }
    await click(liveActions()[Math.floor(Math.random() * liveActions().length)]);
  }
  // Hide tips turns them all off
  await remount({});
  await clickText('Begin'); await clickText('Skip'); await intoTheWild();
  await clickText('Hide tips');
  if (q1('[data-panel="tip"]') || savedAccount().tutorial?.tipsOff !== true) throw new Error('Hide tips should turn tips off');
  steps = 0;
  while (!has('Your legacy') && steps++ < 120) {
    if (q1('[data-panel="tip"]')) throw new Error('no tips once they are hidden');
    if (q1('.flashcard')) { await click(q1('.flashcard')!); continue; }
    await click(liveActions()[Math.floor(Math.random() * liveActions().length)]);
  }
  await toResults();
  if (has('New species')) await clickText('Continue');
  await clickText('Main menu');
  // Settings shows the switch, and switching it off brings tips back
  await clickText('Settings');
  const tipsSwitch = () => Array.from(document.querySelectorAll('[role="switch"]')).find((e) => e.textContent!.includes("Don't show tips")) as HTMLElement;
  if (tipsSwitch()?.getAttribute('aria-checked') !== 'true') throw new Error('Settings should show the tips switch on');
  await click(tipsSwitch());
  if (savedAccount().tutorial?.tipsOff !== false || tipsSwitch().getAttribute('aria-checked') !== 'false') throw new Error('the switch should turn tips back on');
  await clickText('Back');

  // a save from before the tutorial that has played already skips the intro
  await remount(SEED({ lives: 3, xp: 120, level: 2 }));
  await clickText('Begin');
  if (has('One life')) throw new Error('an experienced save must not see the intro');
  if (!has('Choose a species')) throw new Error('an experienced save keeps the species screen');
  // 1.15: locked species keep their hints behind one reveal step (later a rewarded unlock); once shown they stay shown
  if (q1('.hinttext')) throw new Error('unlock hints start hidden');
  const reveal = q1('[data-action="unlock-hints"]');
  if (!reveal) throw new Error('the species screen needs a Show unlock hints button while species are locked');
  await click(reveal);
  if (!document.querySelectorAll('.hinttext').length || !has('Win as a mouse') || q1('[data-action="unlock-hints"]')) throw new Error('Show unlock hints should show a hint on each locked species');
  if (savedAccount().tutorial?.unlockHints !== true) throw new Error('revealed hints should be saved');
  // 2.0.1: a hidden species is never named before it is found, hints included; its hint is a riddle
  const hintTexts = Array.from(document.querySelectorAll('.hinttext')).map((h) => h.textContent!);
  if (hintTexts.some((h) => /mayfly|dormouse/i.test(h))) throw new Error('a hint names a hidden species: ' + hintTexts.join(' | '));
  if (!hintTexts.includes('Hint: No rest for the wicked.') || !hintTexts.includes("Hint: Gluttony is a sin, but it's a satisfying one.")) throw new Error('hidden species hints should be the two riddles: ' + hintTexts.join(' | '));

  // 2.1.0: Begin with a life still going asks first, and Keep it leaves the life alone (Adam's note)
  await remount({});
  await clickText('Begin'); await clickText('Skip'); await intoTheWild();
  await click(q1('button[aria-label="Menu"]')!);
  if (!has('Continue your life')) throw new Error('the menu offers to continue a live life');
  await clickText('Begin');
  if (!q1('.abandonask') || !/is still alive\. Abandon it\?/.test(q1('.abandonask')!.textContent!)) throw new Error('Begin with a live life asks before abandoning it');
  await clickText('Keep it');
  if (q1('.abandonask') || !has('Continue your life')) throw new Error('Keep it closes the question and keeps the life');
  await clickText('Begin'); await clickText('Abandon it');
  if (has('Continue your life') && !q1('[data-panel="select"], .select')) throw new Error('Abandon it goes on to a new life');
  console.log('abandon question ok');
  // 1.16: the first-play tour points at each area once, and Skip or Esc ends it for good
  g.__MAYFLY_TOUR_OFF__ = false;
  await remount({});
  await clickText('Begin'); await clickText('Skip'); await intoTheWild();
  await wait(50);
  if (!q1('[data-panel="tour"]')) throw new Error('a first life should open the tour');
  if (q1('[data-panel="tip"]')) throw new Error('no tip while the tour is open');
  const tourCount = () => q1('[data-panel="tour"] .tourcount')!.textContent!;
  if (!/^1 \/ \d+$/.test(tourCount()) || !has('This is Pip')) throw new Error('the tour should start on the scene and name the animal: ' + tourCount());
  const total = Number(/\/ (\d+)/.exec(tourCount())![1]);
  if (total < 8) throw new Error('the tour should cover the main areas, got ' + total);
  await clickText('Next');
  if (!tourCount().startsWith("2 /")) throw new Error('Next should move on');
  await key('ArrowLeft');
  if (!tourCount().startsWith("1 /")) throw new Error('the left arrow should go back');
  await key('Enter');
  if (!tourCount().startsWith("2 /")) throw new Error('Enter should go on, not act behind the tour');
  if (savedAccount().tutorial?.tourSeen !== false) throw new Error('the tour is not seen until it ends');
  await key('Escape');
  if (q1('[data-panel="tour"]')) throw new Error('Esc should end the tour');
  if (savedAccount().tutorial?.tourSeen !== true) throw new Error('ending the tour should save it as seen');
  if (!q1('[data-panel="tip"]')) throw new Error('the first tip shows once the tour is over');
  // all the way through with Next ends on Start playing
  await remount({});
  await clickText('Begin'); await clickText('Skip'); await intoTheWild();
  await wait(50);
  // the step count depends on what this turn shows (an event box, the log feed), so step until the last one
  for (let i = 0; i < 15 && !has('Start playing'); i++) await clickText('Next');
  if (!has('Start playing')) throw new Error('the last step should say Start playing');
  await clickText('Start playing');
  if (q1('[data-panel="tour"]') || savedAccount().tutorial?.tourSeen !== true) throw new Error('Start playing should end the tour');
  // Settings can bring it back for the next visit to the Play screen
  await clickLabel('Menu');
  await clickText('Settings');
  await clickText('Show the Play screen tour again');
  if (savedAccount().tutorial?.tourSeen !== false || !has('The tour shows when you next play')) throw new Error('Settings should bring the tour back');
  g.__MAYFLY_TOUR_OFF__ = true;
  console.log('tour ok');
  console.log('tutorial flow ok');
}

// first-death coaching: once, with three parts
{
  const { createAccount, rollBirth, startRun } = await import('../src/engine');
  const mkDeadRun = (cause: string, killedBy?: string) => {
    const acc = createAccount();
    const r = startRun(acc, 'mouse', {}, [], rollBirth('mouse', 5), 11).run;
    r.ended = { type: 'death', cause, killedBy: killedBy as any };
    r.report = { ...r.report!, turn: 3, action: 'Bolt for cover' };
    r.age = 3; r.turnsTaken = 3;
    r.rests = 1; // a life with a rest, so the mayfly celebration doesn't come first
    return JSON.stringify(r);
  };
  await remount({ species_account_v1: JSON.stringify(createAccount()), species_run_v1: mkDeadRun('A hawk killed you.', 'hawk') });
  await clickText('See how your last life ended');
  await clickText('Your legacy');
  const card = q1('[data-panel="coaching"]');
  if (!card) throw new Error('the first death should add a coaching card');
  for (const w of ['What I take with me', 'A hawk caught me.', 'cover', 'Gene Points to spend']) {
    if (!card.textContent!.includes(w)) throw new Error('coaching card missing: ' + w);
  }
  if (savedAccount().tutorial?.coached !== true) throw new Error('coached flag not saved');
  const saved = localStorage.getItem('species_account_v1')!;
  await remount({ species_account_v1: saved, species_run_v1: mkDeadRun('You starved.') });
  await clickText('See how your last life ended');
  await clickText('Your legacy');
  if (q1('[data-panel="coaching"]')) throw new Error('coaching appears only once');
  console.log('coaching ok');
}

// hidden species: a life with no Rest turn opens the full-screen Mayfly moment, once, before the results
{
  const { createAccount, rollBirth, startRun } = await import('../src/engine');
  const noRestDeath = (acc: object) => {
    const r = startRun(createAccount(), 'deer', {}, [], rollBirth('deer', 5), 11, 'Fern').run;
    r.ended = { type: 'death', cause: 'You starved.' };
    r.age = 38; r.turnsTaken = 38; r.rests = 0;
    return { species_account_v1: JSON.stringify(acc), species_run_v1: JSON.stringify(r) };
  };
  // this account has also won as a deer, so the same life unlocks the wolf: the celebration comes first, then the unlock
  await remount(noRestDeath({ ...createAccount(), wins: { deer: 1 }, tutorial: { ...createAccount().tutorial, coached: true } }));
  await clickText('See how your last life ended');
  await clickText('Your legacy');
  const reveal = q1('[data-panel="hidden-find"]');
  if (!reveal) throw new Error('a life with no rest should open the hidden species screen');
  if (reveal.getAttribute('role') !== 'dialog' || !reveal.getAttribute('aria-labelledby')) throw new Error('the celebration is a labelled dialog');
  for (const w of ['Hidden species found', 'The Mayfly', 'Fern never rested once', 'codex']) {
    if (!reveal.textContent!.includes(w)) throw new Error('celebration missing: ' + w);
  }
  if (!reveal.querySelector('svg[role="img"][aria-label="The Mayfly"] rect')) throw new Error('the celebration draws the mayfly');
  if ((reveal.querySelectorAll('.swarm span').length) < 10) throw new Error('the celebration has its swarm');
  if (!savedAccount().hiddenFound?.mayfly) throw new Error('the find is saved before the celebration');
  await clickText('See how the life went');
  if (q1('[data-panel="hidden-find"]') || !has('New species: Wolf')) throw new Error('the wolf unlock follows the celebration');
  await clickText('Continue');
  if (!has('Time survived') || !has('A mayfly lives a single day')) throw new Error('the results follow, and still note the find');
  // a second life with no rest: already found, so no celebration
  await remount(noRestDeath(savedAccount()));
  await clickText('See how your last life ended');
  await clickText('Your legacy');
  if (q1('[data-panel="hidden-find"]') || !has('Time survived')) throw new Error('the celebration plays only the first time');
  console.log('hidden species celebration ok');
}

// 1.14.1: a Wolf life of exactly 30 turns lands on mastery level 1 (30); the bar is full and says so
{
  const { createAccount, openAllSpecies, openAllSignatures, rollBirth, startRun } = await import('../src/engine');
  const base = openAllSignatures(openAllSpecies(createAccount()));
  const acc = { ...base, mastery: { ...base.mastery, wolf: 0 }, tutorial: { ...base.tutorial, coached: true }, hiddenFound: { ...(base.hiddenFound ?? {}), mayfly: true, dormouse: true } };
  const r = startRun(acc, 'wolf', {}, [], rollBirth('wolf', 7), 12, 'Kestrel').run;
  r.ended = { type: 'old_age', cause: 'You lived a full life.' };
  r.age = 30; r.turnsTaken = 30; r.rests = 5;
  await remount({ species_account_v1: JSON.stringify(acc), species_run_v1: JSON.stringify(r) });
  await clickText('See how your last life ended');
  await clickText('Your legacy');
  if (document.querySelector('.flash')) await clickText('Continue');
  const row = Array.from(document.querySelectorAll('.gainrow')).find((g) => g.textContent!.includes('Wolf mastery'));
  if (!row) throw new Error('the wolf mastery bar should show');
  const w = (sel: string) => parseFloat((row.querySelector(sel) as HTMLElement).style.width);
  if (Math.abs(w('.gainbase') + w('.gainadd') - 100) > 0.5 || w('.gainadd') < 99) throw new Error('30 mastery from 0 should fill the level 1 bar: ' + w('.gainbase') + '+' + w('.gainadd'));
  if (!row.querySelector('.gainnote')?.textContent!.includes('Level 1 reached. 0 of 50 toward level 2.')) throw new Error('the note should say level 1 reached: ' + row.textContent);
  if (!has('Time survived (30 turns)') || !has('Kestrel lived 30 turns')) throw new Error('Time survived should name the 30 turns');
  console.log('mastery level-up bar ok');
}

// unlock flash: seed an account that has already won as a deer, so the next finished life unlocks the wolf
{
  await remount({ species_account_v1: JSON.stringify({ wins: { deer: 1 } }) });
  await clickText('Begin');
  await clickText('Skip');
  await intoTheWild();
  await playToEnd();
  await toResults();
  const t = document.body.textContent!;
  if (!document.querySelector('.flash') || !t.includes('New species: Wolf') || !t.includes('You won a run as a deer')) throw new Error('unlock flash missing: ' + t.slice(0, 200));
  await clickText('Continue');
  if (document.querySelector('.flash') || !document.body.textContent!.includes('Time survived')) throw new Error('debrief should follow the unlock flash');
  if (!document.body.textContent!.includes('Wolf unlocked')) throw new Error('debrief unlock badge missing');
  if (!((q1('[data-action="again"]')?.compareDocumentPosition(q1('details[data-panel="experience"]')!) ?? 0) & 4 /* DOCUMENT_POSITION_FOLLOWING */)) throw new Error('Live again should come before the Experience sums');
  if (![...document.querySelectorAll('.card b')].some((b) => b.textContent!.startsWith('Wolf unlocked') && !!(b.compareDocumentPosition(q1('[data-action="again"]')!) & 4 /* DOCUMENT_POSITION_FOLLOWING */))) throw new Error('the unlock should show before Live again');
  console.log('unlock flash ok');
}
// v1.0: How to play, Settings (layout switch, save codes, erase), minimap travel, damaged saves
{
  const { createAccount, encodeSave } = await import('../src/engine');
  const typeInto = async (el: HTMLTextAreaElement, value: string) => {
    await act(async () => {
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
      el.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
    });
  };
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true } };

  // How to play opens from the menu and comes back
  await remount({ species_account_v1: JSON.stringify(played) });
  await clickText('How to play');
  if (!q1('[data-screen="guide"]') || !has('Dying is progress')) throw new Error('How to play screen missing');
  await clickText('Meters');
  if (!has('Amber is hungry, red is starving')) throw new Error('guide sections should open');
  // 2.0.1: How to play names a hidden species only once it is found
  const guideText = () => q1('[data-screen="guide"]')!.textContent!;
  await clickText('Species');
  if (/dormouse|mayfly \(hidden\)|the mayfly/i.test(guideText()) || /a mayfly lives/i.test(guideText())) throw new Error('How to play names a hidden species before it is found');
  await clickText('What carries over');
  if (/dormouse|the mayfly/i.test(guideText()) || !guideText().includes('Some species are hidden')) throw new Error('Unlocking species names a hidden species before it is found');
  await clickText('Back');
  await remount({ species_account_v1: JSON.stringify({ ...played, hiddenFound: { mayfly: true, dormouse: false } }) });
  await clickText('How to play');
  await clickText('Species');
  if (!guideText().includes('Mayfly (hidden)') || guideText().includes('Dormouse (hidden)')) throw new Error('How to play should show the mayfly once found, and still not the dormouse');
  await clickText('Back');
  if (!has('Live one life')) throw new Error('How to play should return to the menu');
  if (buttons().some((b) => b.textContent === 'Erase save')) throw new Error('Erase save belongs in Settings, not the menu');

  // minimap: every place drawn, fog on far places, a small copy in the scene's corner, tap a neighbour in the Map sheet to travel
  await clickText('Begin');
  await clickText('Field Mouse'); await click(q1('.card.choosing [data-sex="female"]') as HTMLElement);
  await clickText('Be born');
  await intoTheWild();
  {
    const corner = Array.from(document.querySelectorAll('[data-panel="cornermap"] [data-node]'));
    if (corner.length !== 8) throw new Error('the corner map should draw all eight places, got ' + corner.length);
    if (q1('[data-panel="cornermap"] .mnode.go')) throw new Error('the corner map only opens the map; travel happens in the Map sheet');
    if (!q1('[data-panel="cornermap"]')!.closest('button.cornermap')!.closest('[data-panel="environment"]')) throw new Error('the corner map belongs on the scene');
  }
  await openSheet('map');
  const nodes = () => Array.from(document.querySelectorAll('[data-sheet="map"] [data-panel="minimap"] [data-node]')) as HTMLElement[];
  if (nodes().length !== 8) throw new Error('minimap should draw all eight places, got ' + nodes().length);
  if (!nodes().some((n) => n.getAttribute('data-known') === 'false')) throw new Error('a fresh mouse should see fog on the minimap');
  if (document.querySelectorAll('[data-panel="minimap"] .mnode.here').length !== 1) throw new Error('minimap needs one "you are here" marker');
  if (!q1('[data-sheet="map"] [data-panel="surroundings"]')!.textContent!.includes('Sight: tier')) throw new Error('the Map sheet should hold the surroundings');
  await closeSheet('map');
  if (!q1('[data-panel="actions"]')!.classList.contains('grid2')) throw new Error('actions should default to the two-column grid');
  {
    let moved = false;
    for (let i = 0; i < 60 && !moved; i++) {
      const card = q1('.flashcard');
      if (card) { await click(card); continue; }
      if (has('Your legacy')) break;
      await openSheet('map');
      const go = document.querySelector('[data-sheet="map"] [data-panel="minimap"] .mnode.go') as HTMLElement | null;
      if (go) {
        // 1.10: a place with cover says so in its label for a mouse, after the name
        const dest = go.getAttribute('aria-label')!.replace('Travel to ', '').replace(/ \(cover, a mouse can nest\)$/, '');
        await click(go);
        if (sheetOpen()) throw new Error('travelling from the Map sheet should close it');
        if (q1('.flashcard')) await click(q1('.flashcard')!);
        if (placeName() !== dest) throw new Error(`tapping ${dest} on the minimap should travel there, at ${placeName()}`);
        moved = true;
      } else {
        // no travel this turn (a threat, or too tired): the map still opens, but nothing on it can be tapped
        await closeSheet('map');
        await click(liveActions()[0]);
      }
    }
    if (!moved) throw new Error('never got to travel by minimap (threats every turn?)');
  }
  await clickLabel('Guide');
  await clickText('Back to my life');
  // one screen: no tabs, no page footer and no old bottom buttons; the details wait in sheets
  if (!q1('.console.playing .playshell')) throw new Error('the Play screen should be the one-screen shell');
  if (has('Send feedback') || q1('.playfoot')) throw new Error('the Play screen should not carry the page footer or bottom buttons');
  if (q1('.playshell .tab')) throw new Error('the Log and Map tabs are gone; they open as sheets');
  if (sheetOpen() || q1('[data-panel="turn-log"]') || q1('[data-panel="surroundings"]')) throw new Error('no sheet should be open on return from How to play');
  if (!q1('[data-panel="actions"]')) throw new Error('How to play should return to the life in progress');
  await clickLabel('Menu');

  // Settings: layout switch, save code out and in, erase
  await clickText('Settings');
  await clickText('Actions as a single list');
  if (savedAccount().settings?.actionList !== true) throw new Error('layout switch not saved');
  await clickText('Show the intro again');
  if (!has('One life')) throw new Error('intro replay missing');
  await clickText('Skip');
  if (!q1('[data-screen="settings"]')) throw new Error('intro replay should return to Settings');
  const out = q1('textarea[aria-label="Your save code"]') as HTMLTextAreaElement;
  if (!out.value.startsWith('SPECIES1.')) throw new Error('save code missing');
  await clickText('Load a save code');
  const box = q1('textarea[aria-label="Save code to load"]') as HTMLTextAreaElement;
  await typeInto(box, out.value.slice(0, -3));
  await clickText('Load this code');
  await clickText('Tap again to replace');
  if (!has('incomplete or was changed')) throw new Error('a cut-short code must be refused with a reason');
  if (savedAccount().lives !== 3) throw new Error('a refused code must not change the save');
  const other = { ...createAccount(), lives: 9, xp: 500 };
  await typeInto(box, encodeSave(other as any));
  await clickText('Load this code');
  await clickText('Tap again to replace');
  if (!has('Save loaded: level 5, 9 lives lived.')) throw new Error('loading a code should confirm what was loaded: ' + document.body.textContent!.slice(0, 200));
  if (savedAccount().lives !== 9 || localStorage.getItem('species_run_v1')) throw new Error('loaded save not stored, or the old life was kept');
  await clickText('Settings');
  await clickText('Erase save');
  if (savedAccount().lives !== 9) throw new Error('erase must need a second tap');
  await clickText('Tap again to erase everything');
  if (savedAccount().lives !== 0 || !has('Live one life')) throw new Error('erase should reset and return to the menu');

  // damaged saves: the backup is used, and an unplayable life is dropped with a notice
  await remount({ species_account_v1: '{broken', species_account_backup_v1: JSON.stringify(played) });
  if (!has('Your last backup was restored') || !has('3 lives lived')) throw new Error('backup should be restored when the save is damaged');
  await remount({ species_account_v1: 'null{' });
  if (!has('Starting fresh') || !has('0 lives lived')) throw new Error('an unreadable save with no backup starts fresh with a notice');
  await remount({ species_account_v1: JSON.stringify(played), species_run_v1: JSON.stringify({ species: 'salmon', loc: 'nowhere' }) });
  if (!has('could not continue in this version') || has('Continue your life')) throw new Error('an unplayable life must be dropped with a notice');
  if (localStorage.getItem('species_run_v1')) throw new Error('the unplayable life should be removed from storage');
  // a v0.7.0 save loads and keeps its progress
  await remount({ species_account_v1: JSON.stringify({ version: 1, xp: 260, level: 4, lives: 7, unlocked: { mouse: true, deer: true, wolf: true },
    hiddenFound: { mayfly: false }, codex: { mouse: 20, deer: 0, wolf: 100, hawk: 12, fox: 4 }, mastery: { mouse: 90, deer: 40, wolf: 0 },
    gp: { mouse: 6, deer: 5, wolf: 3 }, wins: { mouse: 1, deer: 1, wolf: 0 }, traitUses: { zigzag: 11, keen_nose: 2, thick_coat: 0 },
    tutorial: { introSeen: true, tipsOff: false, coached: true, tipsSeen: { first_turn: true } } }) });
  const up = savedAccount();
  if (up.version !== 8 || up.lives !== 7 || up.codex.wolf !== 100 || up.gp.mouse !== 6 || up.youthDeaths !== 0 || up.settings.actionList !== false
    || !up.unlocked.wolf || up.traitUses.zigzag !== 11 || up.tutorial.tipsSeen.first_turn !== true) throw new Error('v0.7.0 save did not migrate cleanly: ' + JSON.stringify(up));
  // 2.2.0: species with mastery count as played once, so their signatures are open; the rest wait
  if (up.livesAs.mouse !== 1 || up.livesAs.deer !== 1 || up.livesAs.wolf !== 0 || up.traitUses.burrow_dash !== 0) throw new Error('old save lives per species wrong: ' + JSON.stringify(up.livesAs));
  // 1.12: a mouse win already on the save opens the hare at once, with its Gene Points; Deer mastery 40 is short of the moose
  if (!up.unlocked.hare || up.gp.hare !== 3 || up.unlocked.moose || up.unlocked.tiger || up.unlocked.mayfly || up.unlocked.hawk) throw new Error('old save should open only the species it already earned: ' + JSON.stringify(up));
  console.log('v1.0 screens and saves ok');
}
// v1.1: pixel scene, Classic view switch, TierZoo credit
{
  const { createAccount } = await import('../src/engine');
  const { resetCanvasCheck } = await import('../src/ui/pixel/PixelScene');
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true } };
  let blits = 0;
  dom.window.HTMLCanvasElement.prototype.getContext = (() => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData: (img: any) => { if (img.data.some((v: number) => v !== 0)) blits++; },
  })) as any;
  resetCanvasCheck();
  // jsdom has no layout: a stand-in ResizeObserver lets the test resize the stage the way a rotation would
  const observers: { cb: () => void; el: Element }[] = [];
  (globalThis as any).ResizeObserver = class {
    constructor(private cb: () => void) {}
    observe(el: Element) { observers.push({ cb: this.cb, el }); }
    disconnect() { for (let i = observers.length - 1; i >= 0; i--) if (observers[i].cb === this.cb) observers.splice(i, 1); }
  };
  await remount({ species_account_v1: JSON.stringify(played) });
  const credit = q1('[data-credit="tierzoo"]');
  if (!credit || !credit.textContent!.includes('Built on the foundation laid by TierZoo') || !credit.querySelector('a[href="https://www.tierzoo.com"]'))
    throw new Error('the menu needs the TierZoo credit with its link');
  if (!credit.textContent!.includes('not affiliated')) throw new Error('the credit must say the game is independent');
  // 1.9.2: the stores require a privacy policy link inside the app
  const privacy = credit.querySelector('a[data-link="privacy"]') as HTMLAnchorElement | null;
  if (!privacy || privacy.getAttribute('href') !== 'https://species.startswithakshay.workers.dev/privacy' || privacy.target !== '_blank')
    throw new Error('the menu needs a Privacy policy link that opens the hosted page');
  {
    // the policy must keep up with what leaves the device: Send log, the 90-day keep, and no stored network address
    const { readFileSync } = await import('node:fs');
    const policy = readFileSync(new URL('../public/privacy.html', import.meta.url), 'utf8');
    for (const must of ['Send log', '90 days', 'does not store your network']) {
      if (!policy.includes(must)) throw new Error(`the privacy policy should mention "${must}"`);
    }
  }
  await clickText('How to play');
  await clickText('Credits');
  if (!has('Patrick "Patch" Lacey')) throw new Error('How to play needs a Credits section');
  await clickText('Back');
  await clickText('Begin');
  await clickText('Deer'); await click(q1('.card.choosing [data-sex="female"]') as HTMLElement);
  await clickText('Be born');
  await intoTheWild('Fern');
  if (!q1('[data-scene="pixel"] canvas') || q1('[data-scene="classic"]')) throw new Error('the pixel scene should be the default');
  if (blits < 1) throw new Error('the pixel scene never drew anything');
  // the Play screen's scene fills its stage: more sky above the same picture on a tall stage, re-measured on a resize
  {
    const wrap = q1('[data-scene="pixel"]')!;
    const stage = q1('[data-panel="environment"] .scenestage')!;
    if (!wrap.classList.contains('fill') || wrap.parentElement !== stage) throw new Error('the Play scene should fill its stage');
    const resize = async (w: number, h: number) => {
      Object.defineProperty(stage, 'clientWidth', { configurable: true, value: w });
      Object.defineProperty(stage, 'clientHeight', { configurable: true, value: h });
      await act(async () => { for (const o of observers.filter((o) => o.el === stage)) o.cb(); });
    };
    const canvas = () => q1('[data-scene="pixel"] canvas')!;
    await resize(400, 500); // a tall portrait stage
    if (canvas().getAttribute('height') !== '200' || wrap.getAttribute('data-sky') !== '136')
      throw new Error(`a 400 by 500 stage should get a 160 by 200 canvas, got height ${canvas().getAttribute('height')}`);
    const tagBottom = () => (q1('.ptag.you') as HTMLElement).style.bottom;
    if (tagBottom() !== '21%') throw new Error('the You tag should stay just above the animal under a tall sky, got bottom ' + tagBottom());
    const drawn = blits;
    await resize(900, 300); // turned to landscape: the picture alone fills it
    if (canvas().getAttribute('height') !== '64' || tagBottom() !== '65.625%') throw new Error('a wide stage should drop the extra sky, got height ' + canvas().getAttribute('height'));
    if (blits <= drawn) throw new Error('the scene should redraw after a resize');
    await resize(400, 500); // and back to portrait
    if (canvas().getAttribute('height') !== '200') throw new Error('turning back to portrait should bring the sky back');
  }
  if (q1('.ptag.you')?.textContent !== 'Fern') throw new Error('the name tag over your animal should be its name, got ' + q1('.ptag.you')?.textContent);
  if (!q1('[data-scene="pixel"] canvas')!.getAttribute('aria-label')!.includes('Fern, your Deer')) throw new Error('the scene should say which animal you are');
  if (!q1('[data-scene="pixel"]')!.closest('[data-panel="environment"]')!.querySelector('[data-panel="scene-bars"] .scenebar.hp'))
    throw new Error('the Health bar should sit on the pixel scene too');
  // 2.3.0: with the pixel scene on, both maps are the tile map: a canvas with a tap target per place on top
  {
    const corner = q1('[data-panel="environment"] .cornermap [data-map="tiles"][data-panel="cornermap"]');
    if (!corner || !corner.querySelector('canvas') || corner.querySelectorAll('[data-node]').length !== 8 || corner.querySelector('.mnode.go'))
      throw new Error('the corner map should be the tile map, with nothing to tap on it');
    const before = blits;
    await openSheet('map');
    const sheetMap = q1('[data-sheet="map"] [data-map="tiles"][data-panel="minimap"]');
    if (!sheetMap || !sheetMap.querySelector('canvas')) throw new Error('the Map sheet should show the tile map');
    if (blits <= before) throw new Error('the tile map never drew');
    if (sheetMap.querySelectorAll('[data-node]').length !== 8 || sheetMap.querySelectorAll('.mnode.here').length !== 1)
      throw new Error('the tile map needs all eight places and one "you are here"');
    if (!/you are here$/.test(sheetMap.querySelector('.mnode.here')!.getAttribute('aria-label')!)) throw new Error('your place should say you are here');
    const key = q1('[data-sheet="map"] .mapkey')?.textContent ?? '';
    for (const k of ['Safe', 'Wary', 'Danger', 'Goal']) if (!key.includes(k)) throw new Error(`the map key should explain ${k}, got ${key}`);
    const go = sheetMap.querySelector('.mnode.go') as HTMLElement | null;
    if (go) {
      const dest = go.getAttribute('aria-label')!.replace('Travel to ', '').split(',')[0];
      await click(go);
      if (q1('.flashcard')) await click(q1('.flashcard')!);
      if (placeName() !== dest) throw new Error(`tapping ${dest} on the tile map should travel there, at ${placeName()}`);
    } else await closeSheet('map');
  }
  await clickLabel('Menu');
  await clickText('Settings');
  await clickText('Classic view');
  if (savedAccount().settings.classicScene !== true) throw new Error('Classic view switch not saved');
  await clickText('Back');
  await clickText('Continue your life');
  if (q1('[data-scene="pixel"]') || !q1('[data-scene="classic"] .sprite')) throw new Error('Classic view should bring the emoji scene back');
  if (q1('[data-map="tiles"]') || !q1('.cornermap svg.minimap')) throw new Error('Classic view keeps the drawn map');
  // a browser without canvas falls back to Classic by itself
  dom.window.HTMLCanvasElement.prototype.getContext = (() => null) as any;
  resetCanvasCheck();
  await remount({ species_account_v1: JSON.stringify(played) });
  await clickText('Begin'); await clickText('Field Mouse'); await click(q1('.card.choosing [data-sex="female"]') as HTMLElement); await clickText('Be born'); await intoTheWild();
  if (!q1('[data-scene="classic"]')) throw new Error('no canvas should mean the Classic scene');
  delete (globalThis as any).ResizeObserver;
  console.log('v1.1 pixel scene and credit ok');
}
// v1.3: one screen per turn. The Status button, the goal pill, the sheets and their focus, the ⓘ hints, threat hints, Details.
// These lives are seeded, so their dice are fixed and every check is the same on every run.
{
  const { actWhile, createAccount, foodState, getView, meterAlerts, rollBirth, startRun, SPECIES, act: playAct, getActions, NURSE_ALL, needsPlayer: needsPlayerX, openAllSpecies } = await import('../src/engine');
  type Run = ReturnType<typeof startRun>['run'];
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true } };
  // a young mouse in a calm turn: Forage, Rest and Travel are open, and the nest is greyed out until it is grown
  const mouse: Run = { ...startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 5), 11).run, event: null };
  // the same mouse with no hunters about, so its next turns stay calm (from 1.11.0 only a hunter at your place attacks)
  const calmMouse: Run = { ...mouse, world: { ...mouse.world, preds: [] } };
  // the calm mouse with an empty belly: resting costs it Health, so the turn gets a card (1.15: only hurts, threats, young and the end do)
  const starving: Run = { ...calmMouse, satiety: 0 };
  const resume = async (run: Run) => {
    await remount({ species_account_v1: JSON.stringify(played), species_run_v1: JSON.stringify(run) });
    await clickText('Continue your life');
    if (!q1('.playshell')) throw new Error('the seeded life did not load');
  };
  const statusBtn = () => q1('[data-panel="status"]') as HTMLButtonElement;
  const actionBtn = (label: string) => Array.from(document.querySelectorAll('[data-panel="actions"] .dockcell > button.btn'))
    .find((b) => b.textContent!.includes(label)) as HTMLButtonElement;
  const dockHint = () => q1('.dockhint')!.textContent!;
  const info = (label: string) => q1(`button.infobtn[aria-label="About ${label}"]`) as HTMLButtonElement;

  // the Status button names the most urgent meter, as meterAlerts ranks them, and its class carries the level
  const statusCases: { name: string; run: Run; label: string; level: string; more?: number }[] = [
    { name: 'full meters', run: { ...mouse, satiety: 80, energy: 80, safety: 80 }, label: 'Status', level: 'ok' },
    { name: 'a little hungry', run: { ...mouse, satiety: 20 }, label: 'Hungry', level: 'warn' },
    { name: 'starving', run: { ...mouse, satiety: 10 }, label: 'Hungry', level: 'bad' },
    { name: 'badly hurt', run: { ...mouse, hp: 1 }, label: 'Hurt', level: 'bad' },
    { name: 'hungry and exhausted', run: { ...mouse, satiety: 20, energy: 5 }, label: 'Tired', level: 'bad', more: 1 },
    { name: 'exposed', run: { ...mouse, satiety: 80, energy: 80, safety: 20 }, label: 'Exposed', level: 'warn' },
    { name: 'exhausted', run: { ...mouse, satiety: 80, energy: 0, safety: 80 }, label: 'Exhausted', level: 'bad' },
  ];
  for (const c of statusCases) {
    await resume(c.run);
    const view = getView(c.run);
    const alerts = meterAlerts(view);
    const btn = statusBtn();
    if ((alerts[0]?.label ?? 'Status') !== c.label) throw new Error(`test case "${c.name}" disagrees with meterAlerts: ${JSON.stringify(alerts)}`);
    if (btn.querySelector('.statuslabel')!.textContent !== c.label) throw new Error(`${c.name}: Status button should say ${c.label}, says ${btn.textContent}`);
    if (!btn.classList.contains(c.level)) throw new Error(`${c.name}: Status button should carry the ${c.level} class: ${btn.className}`);
    if ((btn.querySelector('.statusmore')?.textContent ?? '') !== (c.more ? `+${c.more}` : '')) throw new Error(`${c.name}: wrong count of other warnings`);
    const spoken = alerts.length ? `Status: ${alerts.map((a) => a.label).join(', ')}` : 'Status: all meters fine';
    if (btn.getAttribute('aria-label') !== spoken) throw new Error(`${c.name}: Status button should be read as "${spoken}"`);
    // the scene bars show the same Health and Food, and the Food bar's colour and acorn follow how hungry you are
    const hp = q1('[data-panel="scene-bars"] .scenebar.hp')!;
    const hun = q1('[data-panel="scene-bars"] .scenebar.food')!;
    const fs = foodState(view.satiety);
    if (!hun.classList.contains(fs)) throw new Error(`${c.name}: the Food bar should be ${fs}: ${hun.className}`);
    const acorn = hun.querySelector('[data-icon]')?.getAttribute('data-icon');
    if (acorn !== (fs === 'fed' ? 'food' : fs === 'hungry' ? 'food_half' : 'food_empty')) throw new Error(`${c.name}: wrong acorn for ${fs}: ${acorn}`);
    if (hp.getAttribute('aria-valuenow') !== String(view.hp) || hp.getAttribute('aria-valuemax') !== String(view.maxHp)) throw new Error(`${c.name}: Health bar on the scene is off`);
    if (hun.getAttribute('aria-valuenow') !== String(view.satiety)) throw new Error(`${c.name}: Food bar on the scene is off`);
    // the Status sheet lists the same warnings, each with its advice
    await openSheet('status');
    const items = Array.from(document.querySelectorAll('[data-sheet="status"] .alertlist li'));
    if (items.length !== alerts.length || items.some((li, i) => !li.classList.contains(alerts[i].level) || !li.textContent!.startsWith(alerts[i].label + ':')))
      throw new Error(`${c.name}: the Status sheet should list the warnings in order`);
    await closeSheet('status');
  }
  console.log('status button ok');

  // the goal pill: the short counter, with the whole goal one hover or screen-reader read away
  await resume({ ...mouse, litters: 1 });
  {
    const pill = q1('[data-panel="topbar"] .goalpill')!;
    const short = pill.querySelector('[aria-hidden="true"]')?.textContent;
    if (short !== 'Litters 1/2') throw new Error('mouse goal pill should read "Litters 1/2", got ' + short);
    const whole = `Goal: ${getView({ ...mouse, litters: 1 }).goalLine}`;
    if (pill.querySelector('.srhead')?.textContent !== whole) throw new Error('screen readers should hear the whole goal');
    if (pill.getAttribute('title') !== getView({ ...mouse, litters: 1 }).goalLine) throw new Error('the goal pill should show the whole goal on hover');
  }
  {
    const deer: Run = { ...startRun(createAccount(), 'deer', {}, [], rollBirth('deer', 4), 92).run, rank: 3, herd: 7 };
    await resume(deer);
    // the deer's two-part goal stacks on two lines, so the top bar never cuts it off
    const lines = Array.from(document.querySelectorAll('.goalpill .gline')).map((e) => e.textContent);
    if (lines.join('|') !== 'Rank 3|Herd 7/8' || !q1('.goalpill.twoline')) throw new Error('deer goal pill wrong: ' + lines.join('|'));
    // a tap on the goal opens the Goal sheet (1.14): the whole goal, the stages with one marked as now, and what is in the way
    await press(q1('.goalpill')!);
    const g = q1('[role="dialog"][data-sheet="goal"] [data-panel="goal"]');
    if (!g) throw new Error('the goal pill should open the Goal sheet');
    if (!g.textContent!.includes(SPECIES.deer.goal)) throw new Error('the Goal sheet should state the whole goal');
    if (g.querySelectorAll('.goalsteps li.now').length !== 1) throw new Error('the Goal sheet should mark one stage as now');
    if (!g.querySelector('.goalblock, .goalnext')) throw new Error('the Goal sheet should say what is in the way, or what to do next');
    await clickLabel('Close Goal');
    if (sheetOpen()) throw new Error('the Goal sheet did not close');
    if (document.activeElement !== q1('.goalpill')) throw new Error('closing the Goal sheet should hand focus back to the goal pill');
    // the Status sheet keeps the goal line, with a way into the Goal sheet
    await openSheet('status');
    if (!q1('[data-sheet="status"] .goal')) throw new Error('the Status sheet keeps the goal line');
    await click(q1('[data-sheet="status"] .goallink')!);
    if (!sheetOpen('goal' as SheetId)) throw new Error('Goal details in the Status sheet should open the Goal sheet');
    await clickLabel('Close Goal');
  }
  console.log('goal pill ok');

  // the young (1.14): a mouse that nests gets a card with its pups on it, and the card waits for a tap
  await resume({ ...calmMouse, age: 9, loc: 'clover_field', satiety: 90, energy: 90 });
  await click(actionBtn('Find a mate and nest'));
  {
    const moment = q1('.flashcard [data-panel="young"]');
    if (!moment) throw new Error('a birth should show the young on the card');
    const pups = moment.querySelectorAll('.speciessprite.young').length;
    if (pups < 1 || !moment.textContent!.includes('pups')) throw new Error('the birth card should draw the pups and say so');
    if (q1('.flashcard .cardtimer')) throw new Error('a birth card waits for a tap');
  }
  console.log('young card ok');

  // each sheet opens from its button, takes focus, and closes by its close button or Esc, handing focus back
  await resume(mouse);
  for (const id of ['status', 'log', 'map'] as const) {
    const opener = sheetOpener(id);
    for (const how of ['close button', 'Escape'] as const) {
      await openSheet(id);
      const sheet = sheetOpen(id)!;
      if (sheet.getAttribute('aria-modal') !== 'true') throw new Error(`the ${id} sheet should be a modal dialog`);
      const title = document.getElementById(sheet.getAttribute('aria-labelledby')!)?.textContent;
      if (title !== SHEET_TITLE[id]) throw new Error(`the ${id} sheet should be titled ${SHEET_TITLE[id]}, got ${title}`);
      if (document.activeElement?.getAttribute('aria-label') !== `Close ${SHEET_TITLE[id]}`) throw new Error(`focus should move into the ${id} sheet`);
      if (id === 'status' && statusBtn().getAttribute('aria-expanded') !== 'true') throw new Error('the Status button should say its sheet is open');
      if (how === 'Escape') await key('Escape');
      else await closeSheet(id);
      if (sheetOpen()) throw new Error(`${how} should close the ${id} sheet`);
      if (document.activeElement !== opener) throw new Error(`closing the ${id} sheet by ${how} should hand focus back to its button`);
    }
  }
  if (statusBtn().getAttribute('aria-expanded') !== 'false') throw new Error('the Status button should say its sheet is closed');
  for (const [id, panel] of [['status', 'meters'], ['log', 'turn-log'], ['map', 'surroundings']] as const) {
    await openSheet(id);
    if (!q1(`[data-sheet="${id}"] [data-panel="${panel}"]`)) throw new Error(`the ${id} sheet should hold the ${panel} panel`);
    // the Status button and the Log button open and close their own sheet
    if (id !== 'map') await press(sheetOpener(id));
    else await closeSheet(id);
    if (sheetOpen()) throw new Error(`a second tap on its button should close the ${id} sheet`);
  }
  {
    await openSheet('status');
    const meters = q1('[data-sheet="status"] [data-panel="meters"]')!.textContent!;
    for (const w of ['Health', 'Food', 'Energy', 'Safety', 'Goal: Litters weaned: 0/2']) if (!meters.includes(w)) throw new Error('Status sheet missing: ' + w);
    await closeSheet('status');
  }

  // while a sheet is open, only Esc reaches the game: number keys, Enter and Space do nothing behind it
  for (const id of ['status', 'log', 'map'] as const) {
    await openSheet(id);
    for (const k of ['1', '2', 'Enter', ' ']) await key(k);
    if (!sheetOpen(id) || q1('.flashcard') || turnNo() !== 1) throw new Error(`keys must do nothing while the ${id} sheet is open`);
    await key('Escape');
  }
  // a calm rest is a feed line, not a card (1.15); sheets show the newest turn
  await resume(calmMouse);
  await click(actionBtn('Rest'));
  await throughMenu();
  if (q1('.flashcard')) throw new Error('resting on a calm turn should not give a card');
  if (!/Nap/.test(q1('[data-panel="feed"]')?.textContent ?? '')) throw new Error('a nap on a calm turn should add a feed line');
  await openSheet('map');
  if (turnNo() !== 2) throw new Error('the sheet should show the new turn');
  await key('Escape');
  if (sheetOpen() || document.activeElement !== sheetOpener('map')) throw new Error('Esc should close the sheet and hand focus back to the map');
  console.log('sheets ok');

  // 2.3.1 (his test note: Burrow Dash worked and nothing on screen said so): a signature that works shows by name,
  // on the result card when the turn has one, and otherwise as a short note at the top of the scene
  {
    const sigMouse = (seed: number): Run => ({
      ...startRun(createAccount(), 'mouse', {}, ['burrow_dash'], rollBirth('mouse', 5), 11).run, traits: ['burrow_dash'], age: 8, energy: 80, rng: seed,
      event: { id: 't', name: 'Fox', text: 'A fox.', kind: 'threat', pred: 'fox' },
    } as Run);
    let seed = 1;
    while (seed < 300 && !playAct(sigMouse(seed), 'bolt').report?.sigs) seed++;
    if (seed >= 300) throw new Error('no seed where Burrow Dash works');
    await resume(sigMouse(seed));
    await click(actionBtn('Bolt'));
    const stamp = q1('.flashcard [data-panel="signature-fired"]');
    if (!stamp || !/Burrow Dash/.test(stamp.textContent!) || !/drop into a burrow/.test(stamp.textContent!)) throw new Error('Burrow Dash should show on the result card: ' + (q1('.flashcard')?.textContent ?? 'no card'));
    if (!stamp.querySelector('.speciessprite')) throw new Error('the signature note shows the species sprite, like its card');
    await click(q1('.flashcard')!);
    await act(async () => { await new Promise((res) => setTimeout(res, 450)); });
    if (!/Burrow Dash: You drop/.test(q1('[data-panel="feed"]')!.textContent!)) throw new Error('Burrow Dash gets a gold line in the feed: ' + q1('[data-panel="feed"]')!.textContent);
    if (q1('.sigtoast')) throw new Error('a signature shown on the card does not show again on the scene');
    // a routine turn has no card: the note sits on the scene, then goes
    let base: Run | null = null;
    for (let sd = 1; sd < 60 && !base; sd++) {
      let r: Run = { ...startRun(openAllSpecies(createAccount()), 'dormouse', {}, ['round_belly'], rollBirth('dormouse', sd), sd).run, traits: ['round_belly'] } as Run;
      for (let t = 0; t < 40 && !r.ended; t++) {
        if (r.event && needsPlayerX(r.event)) { r = { ...r, event: null }; }
        const eat = getActions(r).find((a) => a.id === 'eat');
        const food = eat?.foods?.find((o) => !o.disabled);
        if (!food) { r = playAct(r, 'rest', 'nap'); continue; }
        const next = playAct({ ...r, world: { ...r.world, preds: [] } }, 'eat', food.id);
        const rep = next.report!;
        if (rep.sigs && !rep.threat && !next.ended && rep.afterArrival.hp >= rep.before.hp && !rep.young && !rep.goal) { base = { ...r, world: { ...r.world, preds: [] } }; break; }
        r = next;
      }
    }
    if (!base) throw new Error('no routine meal where Round Belly works');
    await resume(base);
    await click(actionBtn('Forage'));
    await throughMenu();
    if (q1('.flashcard')) throw new Error('a routine meal has no card');
    const toast = q1('.scenestage > .sigtoast[data-panel="signature-fired"]');
    if (!toast || !/Round Belly/.test(toast.textContent!)) throw new Error('Round Belly should show on the scene after a routine meal');
    await act(async () => { await new Promise((res) => setTimeout(res, 3400)); });
    if (q1('.sigtoast')) throw new Error('the signature note goes by itself');
    console.log('2.3.1 signatures on screen ok');
  }

  // calm turn: hints sit behind ⓘ buttons and show in the line above the actions; a greyed-out action still says why
  await resume(calmMouse);
  {
    const view = getView(mouse);
    const withHint = view.actions.filter((a) => a.hint);
    if (document.querySelectorAll('[data-panel="actions"] .infobtn').length !== withHint.length) throw new Error('every action with a hint needs an ⓘ button');
    for (const a of view.actions) {
      const btn = actionBtn(a.label);
      const hint = btn.querySelector('.hint')?.textContent ?? '';
      if (a.disabled ? !hint.includes(a.disabled) : hint) throw new Error(`calm turn: ${a.label} should ${a.disabled ? 'say why it is greyed out' : 'keep its hint behind ⓘ'}`);
    }
    if (!dockHint().includes('Tap ⓘ')) throw new Error('the hint line should point at the ⓘ buttons');
    const rest = view.actions.find((a) => a.id === 'rest')!;
    const forage = view.actions.find((a) => a.id === 'eat')!;
    const breed = view.actions.find((a) => a.id === 'breed')!;
    await click(info(rest.label));
    if (info(rest.label).getAttribute('aria-pressed') !== 'true' || dockHint() !== `${rest.label}: ${rest.hint}`) throw new Error('ⓘ should show the hint above the actions: ' + dockHint());
    await click(info(forage.label));
    if (info(rest.label).getAttribute('aria-pressed') !== 'false' || !dockHint().startsWith(`${forage.label}: ${forage.hint}`)) throw new Error('another ⓘ should swap the hint');
    await click(info(forage.label));
    if (info(forage.label).getAttribute('aria-pressed') !== 'false' || !dockHint().includes('Tap ⓘ')) throw new Error('a second tap on ⓘ should hide the hint');
    await click(info(breed.label));
    if (!dockHint().includes(breed.hint!) || !dockHint().includes(breed.disabled!)) throw new Error('ⓘ on a greyed-out action should give its hint and why');
    await key('Escape');
    if (!dockHint().includes('Tap ⓘ')) throw new Error('Esc should hide the hint');
    // a new turn starts with no hint showing
    await click(info(rest.label));
    await click(actionBtn(rest.label));
    await throughMenu();
    await key('Enter');
    if (turnNo() !== 2 || document.querySelector('.infobtn[aria-pressed="true"]') || !dockHint().includes('Tap ⓘ')) throw new Error('a new turn should start with every hint hidden');
  }
  // threat: every hint is on its button, because the odds are the choice, and there are no ⓘ buttons
  {
    const threatened: Run = { ...mouse, event: { id: 'fox_stalk', name: 'Fox on the Prowl', text: 'A fox.', kind: 'threat', pred: 'fox' } };
    await resume(threatened);
    const view = getView(threatened);
    if (q1('[data-panel="actions"] .infobtn')) throw new Error('no ⓘ buttons during a threat');
    for (const a of view.actions) {
      if (!a.hint) continue;
      if (!actionBtn(a.label).querySelector('.hint')!.textContent!.includes(a.hint)) throw new Error(`during a threat ${a.label} should show "${a.hint}" on its button`);
    }
    if (dockHint()) throw new Error('the hint line should be empty during a threat: ' + dockHint());
  }
  console.log('action hints ok');

  // 2.0: one tap keeps going turn after turn; 2.1.0: Rest flips to its lengths, and Rest (3 turns) plays all three,
  // then one card says what happened
  {
    // a start that plays all three turns (a threat on the way stops it)
    const energy = 15;
    const rng = Array.from({ length: 40 }, (_, k) => mouse.rng + k).find((x) => actWhile({ ...mouse, rng: x, energy, satiety: 90, safety: 90 }, 'rest', undefined, 'rest').steps.length >= 3) ?? mouse.rng;
    const tired: Run = { ...mouse, rng, energy, satiety: 90, safety: 90 };
    const expect = actWhile(tired, 'rest', undefined, 'rest');
    const n = expect.steps.length;
    if (n !== 3) throw new Error('Rest should play three turns from one tap: ' + expect.why);
    await resume(tired);
    if (q1('[data-panel="actions"] button.ffbtn')) throw new Error('there is no separate ⏩ button any more');
    const restBtn = () => actionBtn('Rest') as HTMLButtonElement;
    const restThree = async () => {
      await click(restBtn());
      const three = q1('[data-panel="actions"].flipmenu [data-rest="rest"]');
      if (!three) throw new Error('Rest should flip to its lengths: ' + q1('[data-panel="actions"]')?.textContent);
      await click(three);
    };
    // reduced motion: straight to the summary
    await restThree();
    const card = () => q1('.flashcard.ffcard');
    if (!card()) throw new Error('one tap of Rest should play on and end on its summary card');
    const cut = !['reached', 'limit', 'ended'].includes(expect.stop);
    const title = cut ? `⚠ Interrupted after ${n} turns` : `⏩ ${n} turns passed`;
    if (!card()!.textContent!.includes(title)) throw new Error('the summary should count the turns: ' + card()!.textContent);
    if (cut !== card()!.classList.contains('ffcut') || cut !== !!q1('.ffflash')) throw new Error('a cut-short repeat should flash and say so loudly');
    if (!card()!.textContent!.includes(`Energy ${energy} to ${Math.round(expect.run.energy)}`)) throw new Error('the summary should say how Energy changed: ' + card()!.textContent);
    if (!card()!.textContent!.includes(expect.why.replace(/^Stopped( early)?: /, ''))) throw new Error('the summary should say why it stopped: ' + expect.why);
    if (JSON.parse(localStorage.getItem('species_run_v1')!).turnsTaken !== expect.run.turnsTaken) throw new Error('the repeat should save every turn it played');
    await key('Enter');
    if (card() || turnNo() !== getView(expect.run).turn) throw new Error('Enter should close the summary on the new turn');
    // with motion: a sun or moon crosses the sky, a badge counts the turns, and Pause is on screen
    g.__reduceMotion = false;
    await resume(tired);
    await restThree();
    if (!q1('.ffsky .fforb') || !q1('.ffsky .ffbit') || !q1('.ffbadge')!.textContent!.includes(`Turn 1 of ${n}`)) throw new Error('fast forward should show the sky sweep and a turn badge');
    if (turnNo() !== getView(tired).turn || card()) throw new Error('fast forward starts on the turn you were on, with no card yet');
    if (!dockHint().includes('Resting')) throw new Error('the dock should say what is playing: ' + dockHint());
    const pause = () => q1('[data-panel="actions"] .ffpause') as HTMLButtonElement | null;
    if (!pause()) throw new Error('Pause should be on screen while it plays');
    await wait(900);
    if (!q1('.ffbadge')!.textContent!.includes(`Turn 2 of ${n}`) || turnNo() !== getView(tired).turn + 1) throw new Error('each turn should go by in turn');
    await key('Enter');
    if (!card() || q1('.ffsky')) throw new Error('Enter should skip to the summary');
    await key('Enter');
    if (card()) throw new Error('a second Enter closes the summary');
    // Pause: the turn going by finishes, and the turns after it never happen
    await resume(tired);
    await restThree();
    await click(pause()!);
    if (!card() || !card()!.textContent!.includes('⏸ Paused after 1 turn') || q1('.ffsky')) throw new Error('Pause should stop after the turn going by: ' + card()?.textContent);
    if (JSON.parse(localStorage.getItem('species_run_v1')!).turnsTaken !== expect.steps[0].turnsTaken) throw new Error('a paused repeat keeps only the turns played');
    await key('Enter');
    if (card() || turnNo() !== getView(expect.steps[0]).turn || !restBtn()) throw new Error('after a pause the next turn is ready to play');
    g.__reduceMotion = true;
    // his test note: a goal stage done in a one-tap run (a mouse's litter weaned) pops up on the summary with the
    // checklist, and waits for you rather than going on by itself
    let nursing: Run | undefined;
    for (let seed = 1; seed <= 80 && !nursing; seed++) {
      const r0 = startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', seed), seed).run;
      const r: Run = { ...r0, age: 12, satiety: 90, energy: 90, hp: r0.hp, event: null, litters: 0,
        nest: { pups: 4, turnsLeft: 3, loc: r0.loc }, world: { ...r0.world, preds: [] } };
      if (!getActions(r).some((x) => x.id === NURSE_ALL && !x.disabled)) continue;
      const res = actWhile(r, NURSE_ALL);
      if (res.stop === 'reached' && res.run.report?.goalSteps?.some((x) => x.fresh)) nursing = r;
    }
    if (!nursing) throw new Error('found no mouse that weans a litter in one tap');
    await resume(nursing);
    await click(Array.from(document.querySelectorAll('[data-panel="actions"] .dockcell > button.btn')).find((b) => /\(\d+ turns\)/.test(b.textContent!)) as HTMLButtonElement);
    if (!card()?.querySelector('.goalcheck li.fresh') || !card()!.textContent!.includes('Done: Raise a first litter')) throw new Error('a litter weaned in one tap pops up the goal checklist: ' + card()?.textContent);
    if (card()!.querySelector('.cardtimer')) throw new Error('the goal moment waits for you');
    await wait(2200);
    if (!card()) throw new Error('the goal moment stays up until you go on');
    await key('Enter');
    if (card()) throw new Error('Enter closes the goal moment');
  }
  console.log('fast forward ok');

  // Details on the card takes the card away and opens the Log on the turn that just began
  await resume(starving);
  const hpMeter = () => Number(q1('[data-panel="scene-bars"] [aria-label="Health"]')!.getAttribute('aria-valuenow'));
  const hpBefore = hpMeter();
  await click(actionBtn('Rest'));
  await throughMenu();
  // 2.4.3: with the card up, the meters already show the turn's result (the card has no chips)
  if (!(hpMeter() < hpBefore)) throw new Error(`the Health meter should drop while the card is up (${hpBefore} -> ${hpMeter()})`);
  {
    // the card's line has the words only; the heading names the Health lost and the meters show the rest (2.4.3)
    const line = q1('.flashcard .resultline')!.textContent!;
    if (/(Health|Food|Energy) [+-]\d/.test(line) || !line.trim()) throw new Error('the card line should leave the sums out: ' + line);
    if (!/-\d+ Health/.test(q1('.flashcard .flashtitle')?.textContent ?? '')) throw new Error('the heading should show the Health lost: ' + q1('.flashcard')!.textContent);
    const details = Array.from(q1('.flashcard')!.querySelectorAll('button')).find((b) => b.textContent === 'Details')!;
    await press(details);
    if (q1('.flashcard')) throw new Error('Details should dismiss the card');
    if (!sheetOpen('log')) throw new Error('Details should open the Log');
    if (document.activeElement?.getAttribute('aria-label') !== 'Close Turn log') throw new Error('focus should move into the Log');
    const log = q1('[data-sheet="log"] [data-panel="turn-log"]')!.textContent!;
    const now = log.indexOf('Turn 2 begins');
    if (now < 0 || now > log.indexOf('Turn 1:')) throw new Error('the Log opened from Details should start with the newest turn: ' + log.slice(0, 200));
    await key('Escape');
    if (sheetOpen() || turnNo() !== 2 || !q1('[data-panel="actions"] .dockcell')) throw new Error('closing the Log should leave the new turn ready to play');
  }
  console.log('details ok');

  // jsdom draws nothing, so these read the stylesheet's own cascade for the elements on screen:
  // which rule wins for a property, by specificity and then by order, the way a browser picks it.
  {
    const css = document.createElement('style');
    css.textContent = readFileSync(new URL('../src/ui/styles.css', import.meta.url), 'utf8');
    document.head.appendChild(css);
    const specificity = (sel: string) => {
      const s = sel.replace(/::[\w-]+/g, '').replace(/:not\(/g, '(');
      const ids = (s.match(/#[\w-]+/g) ?? []).length;
      const classes = (s.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) ?? []).length;
      const types = (s.replace(/\[[^\]]*\]|[.#:][\w-]+/g, ' ').match(/(^|[\s>+~(])[a-z][\w-]*/gi) ?? []).length;
      return ids * 10000 + classes * 100 + types;
    };
    // the value that wins for el, from top-level rules only (the media queries only tighten sizes on narrow screens)
    const cascaded = (el: Element, prop: string) => {
      let best = -1, value = '';
      for (const rule of Array.from(css.sheet!.cssRules)) {
        if (!(rule instanceof dom.window.CSSStyleRule)) continue;
        const v = rule.style.getPropertyValue(prop);
        if (!v) continue;
        for (const part of rule.selectorText.split(',')) {
          let hit = false;
          try { hit = el.matches(part.trim()); } catch { /* a pseudo-element or a state jsdom can't match */ }
          const spec = specificity(part.trim());
          if (hit && spec >= best) { best = spec; value = v; }
        }
      }
      return value;
    };
    await resume(mouse);
    // the scene's spare height goes to the stage (the sky grows), not into an empty gap under the event
    const stage = q1('[data-panel="environment"] .scenestage')!;
    if (cascaded(stage, 'flex-grow') !== '1') throw new Error('the scene stage should take the spare height, got flex-grow ' + cascaded(stage, 'flex-grow'));
    for (const other of Array.from(stage.parentElement!.children).filter((c) => c !== stage))
      if (cascaded(other, 'flex-grow') === '1') throw new Error('only the stage should grow in the scene, not ' + other.className);
    // iOS keeps enlarged text after a turn to landscape unless the page opts out, and the buttons must grow with their text
    if (cascaded(document.documentElement, '-webkit-text-size-adjust') !== '100%') throw new Error('the page should stop iOS enlarging its text');
    // a held card hangs from the top of the stage, into the sky, so the picture and its Health and Hunger bars stay in view
    await resume(starving);
    await click(actionBtn('Rest'));
    await throughMenu();
    const card = q1('.scenestage > .flashcard')!;
    if (cascaded(card, 'top') !== '6px' || cascaded(card, 'bottom')) throw new Error(`the card should hang from the top of the stage, got top ${cascaded(card, 'top')} bottom ${cascaded(card, 'bottom')}`);
    const dock = q1('[data-panel="actions"]')!;
    for (const prop of ['min-height', 'height', 'flex-grow', 'justify-content'])
      if (cascaded(dock, prop) && cascaded(dock, prop) !== '0' && cascaded(dock, prop) !== 'normal') throw new Error(`under the card the dock should be only as tall as Continue, but it has ${prop}: ${cascaded(dock, prop)}`);
    await key('Escape');
    for (const btn of Array.from(document.querySelectorAll('[data-panel="actions"] .dockcell > .btn')))
      for (const prop of ['height', 'max-height', 'overflow'])
        if (cascaded(btn, prop)) throw new Error(`an action button must grow with its label, but it has ${prop}: ${cascaded(btn, prop)}`);
    // 1.14.2: Done and Back on the Gene Points screen stick to the bottom of the view. A sticky bar only sticks if no box
    // between it and the scroller hides its overflow, so the prep screen must not have overflow: hidden.
    {
      const prep = document.createElement('div');
      prep.className = 'screen pad stack prep';
      const bar = document.createElement('div');
      bar.className = 'stickybar';
      prep.appendChild(bar);
      document.body.appendChild(prep);
      if (cascaded(bar, 'position') !== 'sticky' || cascaded(bar, 'bottom') !== '0px' && cascaded(bar, 'bottom') !== '0')
        throw new Error(`the Done bar should stick to the bottom, got position ${cascaded(bar, 'position')} bottom ${cascaded(bar, 'bottom')}`);
      if (cascaded(prep, 'overflow') === 'hidden') throw new Error('the prep screen hides its overflow, so its Done bar cannot stick');
      prep.remove();
    }
    // 1.14.2: in a frame (itch.io turns the frame's scrolling off) the page is fixed and #root scrolls instead
    {
      const root = document.getElementById('root')!;
      if (cascaded(root, 'overflow-y')) throw new Error('on its own page #root should not scroll; the page does');
      document.documentElement.classList.add('framed');
      if (cascaded(root, 'overflow-y') !== 'auto') throw new Error('in a frame #root should scroll, got overflow-y ' + cascaded(root, 'overflow-y'));
      if (cascaded(document.body, 'overflow') !== 'hidden') throw new Error('in a frame the page itself should not scroll');
      // 1.14.3: no second scrolling box inside #root on the play screen, so a swipe that starts on a button scrolls
      const shell = document.createElement('div');
      shell.className = 'screen playshell';
      document.body.appendChild(shell);
      if (cascaded(shell, 'overflow') !== 'visible') throw new Error('in a frame the play screen should not scroll inside itself, got overflow ' + cascaded(shell, 'overflow'));
      shell.remove();
      if (cascaded(root, 'top')) throw new Error('outside an app browser #root should reach the top of the frame');
      document.documentElement.classList.add('inapp');
      if (!cascaded(root, 'top') || cascaded(root, 'top') === '0' || cascaded(root, 'top') === '0px')
        throw new Error('in an app browser #root should start below its top bar, got top ' + cascaded(root, 'top'));
      document.documentElement.classList.remove('framed', 'inapp');
    }
    // 1.14.3: which browsers count as an app's own browser
    {
      const { isInAppBrowser } = await import('../src/ui/frame');
      const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
      const cases: [string, boolean][] = [
        [`${ios} Version/18.5 Mobile/15E148 Safari/604.1`, false],
        [`${ios} CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1`, false],
        [`${ios} FxiOS/133.0 Mobile/15E148 Safari/605.1.15`, false],
        [`${ios} Mobile/15E148`, true],
        [`${ios} Mobile/15E148 Instagram 360.0.0.0`, true],
        [`${ios} Mobile/15E148 Safari/604.1 Reddit/Version 2026.49.0`, true],
        ['Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', false],
        ['Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36', false],
      ];
      for (const [ua, want] of cases)
        if (isInAppBrowser(ua, 5) !== want) throw new Error(`isInAppBrowser should be ${want} for ${ua}`);
    }
    // 1.14.4: Back and Send log pinned to the top of the Feedback screen; the paging arrow fixed to the frame's edge
    {
      const fb = document.createElement('div');
      fb.className = 'screen pad stack fbscreen';
      const bar = document.createElement('div');
      bar.className = 'stickytop';
      fb.appendChild(bar);
      const arrow = document.createElement('button');
      arrow.className = 'btn scrollhelp';
      document.body.append(fb, arrow);
      if (cascaded(bar, 'position') !== 'sticky' || !['0', '0px'].includes(cascaded(bar, 'top')))
        throw new Error(`the Feedback bar should stick to the top, got position ${cascaded(bar, 'position')} top ${cascaded(bar, 'top')}`);
      if (cascaded(fb, 'overflow') === 'hidden') throw new Error('the Feedback screen hides its overflow, so its top bar cannot stick');
      if (cascaded(arrow, 'position') !== 'fixed') throw new Error('the scroll arrow should be fixed to the frame, got ' + cascaded(arrow, 'position'));
      fb.remove(); arrow.remove();
    }
    // 1.14.4: in a frame the game counts swipes that scrolled nothing, shows the arrow until a swipe has worked, and says so in the log line
    {
      const frame = await import('../src/ui/frame');
      const { ScrollHelper } = await import('../src/ui/ScrollHelper');
      if (frame.frameNote() !== 'Frame: own page') throw new Error('outside a frame the log should say own page, got ' + frame.frameNote());
      document.documentElement.classList.add('framed');
      const box = document.createElement('div');
      box.id = 'root';
      const real = document.getElementById('root')!;
      real.id = 'root-real';
      document.body.appendChild(box);
      let top = 0;
      Object.defineProperty(box, 'scrollHeight', { configurable: true, get: () => 1500 });
      Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => 600 });
      Object.defineProperty(box, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = v; } });
      (box as any).scrollBy = ({ top: by }: { top: number }) => { top += by; };
      frame.watchScrolling();
      const holder = document.createElement('div');
      document.body.appendChild(holder);
      const r2 = createRoot(holder);
      await act(async () => { r2.render(React.createElement(ScrollHelper)); });
      const arrowBtn = () => holder.querySelector('[data-part="scrollhelp"]') as HTMLButtonElement | null;
      if (!arrowBtn() || arrowBtn()!.getAttribute('aria-label') !== 'Scroll down') throw new Error('a long framed screen should show the down arrow');
      await click(arrowBtn()!);
      if (top !== 450 || frame.scrollWatch.helperUsed !== 1) throw new Error(`the arrow should page down by 3/4 of the box, got ${top}`);
      // a scroll event the arrow caused is not a gesture, so the arrow stays
      await act(async () => { box.dispatchEvent(new dom.window.Event('scroll')); });
      if (frame.scrollWatch.gestureWorked || !arrowBtn()) throw new Error('the arrow\'s own scroll should not count as a working swipe');
      top = 900;
      await act(async () => { box.dispatchEvent(new dom.window.Event('scroll')); });
      if (!arrowBtn() || arrowBtn()!.getAttribute('aria-label') !== 'Scroll up') throw new Error('at the bottom the arrow should point up');
      // a swipe that moved nothing is counted and shows in the log line
      top = 0;
      const touch = (type: string, y: number) => {
        const ev = new dom.window.Event(type) as any;
        ev[type === 'touchend' ? 'changedTouches' : 'touches'] = [{ clientY: y }];
        box.dispatchEvent(ev);
      };
      await act(async () => { await new Promise((r) => setTimeout(r, 950)); });
      touch('touchstart', 500); touch('touchend', 300);
      await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
      if (frame.scrollWatch.deadSwipes !== 1) throw new Error('a swipe that scrolled nothing should be counted, got ' + frame.scrollWatch.deadSwipes);
      const note = frame.frameNote();
      if (!note.includes('dead swipes 1') || !note.includes('box 600 of 1500') || !note.includes('arrow used 1')) throw new Error('frame note: ' + note);
      // a real swipe hides the arrow, unless swipes have also failed (then it stays)
      await act(async () => { box.dispatchEvent(new dom.window.Event('scroll')); });
      if (!frame.scrollWatch.gestureWorked) throw new Error('a player scroll should count as a working gesture');
      if (!arrowBtn()) throw new Error('after a dead swipe the arrow should stay even once a swipe works');
      frame.scrollWatch.deadSwipes = 0;
      await act(async () => { box.dispatchEvent(new dom.window.Event('scroll')); });
      if (arrowBtn()) throw new Error('once swipes scroll the box the arrow should go');
      await act(async () => { r2.unmount(); });
      holder.remove(); box.remove();
      real.id = 'root';
      document.documentElement.classList.remove('framed');
      Object.assign(frame.scrollWatch, { gestureWorked: false, deadSwipes: 0, deadWheels: 0, helperUsed: 0 });
    }
    css.remove();
  }
  console.log('layout rules ok');
}
// v1.6: sound. The test runner has no Web Audio, so it checks which sounds the game asks for, and the switches.
{
  const { createAccount, rollBirth, startRun } = await import('../src/engine');
  const { sfxLog, initSound } = await import('../src/ui/sound/audio');
  initSound();
  type Run = ReturnType<typeof startRun>['run'];
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true } };
  const born = startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 5), 11).run;
  // no hunters about, so the second Rest is a calm turn too
  const mouse: Run = { ...born, event: null, world: { ...born.world, preds: [] } };
  const resume = async (acc: object, run: Run) => {
    await remount({ species_account_v1: JSON.stringify(acc), species_run_v1: JSON.stringify(run) });
    await clickText('Continue your life');
  };
  const actionBtn = (label: string) => Array.from(document.querySelectorAll('[data-panel="actions"] .dockcell > button.btn'))
    .find((b) => b.textContent!.includes(label)) as HTMLButtonElement;
  const newSounds = async (f: () => Promise<void>) => { sfxLog.length = 0; await f(); return [...sfxLog]; };

  // a save from before 1.6 starts with sound and music on
  await remount({ species_account_v1: JSON.stringify({ ...played, version: 3, settings: { actionList: false, classicScene: false } }) });
  if (savedAccount().settings.sound !== true || savedAccount().settings.music !== true) throw new Error('older saves should start with sound on');
  // a menu button clicks; an action makes its own sound, not the click
  if (!(await newSounds(() => clickText('Codex'))).includes('tap')) throw new Error('a menu button should click');
  await clickText('Back');
  await resume(played, mouse);
  const rest = await newSounds(async () => { await click(actionBtn('Rest')); await throughMenu(); });
  if (rest[0] !== 'rest' || rest.includes('tap')) throw new Error('Rest should make the rest sound and no click, got ' + rest.join(','));
  // the Sound effects switch silences them, and the menu toggle turns everything back on
  await clickLabel('Menu');
  await clickText('Settings');
  await clickText('Sound effects');
  if (savedAccount().settings.sound !== false || savedAccount().settings.music !== true) throw new Error('Sound effects switch not saved');
  await clickText('Music and nature sounds');
  if (savedAccount().settings.music !== false) throw new Error('Music switch not saved');
  await clickText('Back');
  if (!has('Sound off')) throw new Error('the menu should say the sound is off');
  await clickText('Continue your life');
  if ((await newSounds(async () => { await click(actionBtn('Rest')); await throughMenu(); })).length) throw new Error('no sounds once sound effects are off');
  await clickLabel('Menu');
  await clickText('Sound off');
  if (savedAccount().settings.sound !== true || savedAccount().settings.music !== true || !has('Sound on')) throw new Error('the menu toggle should turn sound back on');
  console.log('sound switches ok');
}

// --- 1.9.0: the play log, kept on the device and sent only from the feedback screen ---
{
  const { createAccount, startRun, rollBirth } = await import('../src/engine');
  const { loggedLives, LOG_KEY } = await import('../src/ui/playLog');
  type Run = ReturnType<typeof startRun>['run'];
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true } };
  const mouse: Run = { ...startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 5), 11, 'Pip').run, event: null };
  await remount({ species_account_v1: JSON.stringify(played), species_run_v1: JSON.stringify(mouse) });
  if (localStorage.getItem(LOG_KEY)) throw new Error('nothing should be logged before a turn is played');
  await clickText('Continue your life');
  const rest = Array.from(document.querySelectorAll('[data-panel="actions"] .dockcell > button.btn')).find((b) => b.textContent!.includes('Rest')) as HTMLElement;
  await click(rest);
  await throughMenu();
  const lives = loggedLives();
  if (lives.length !== 1) throw new Error('a life begun before logging should start a log on its next turn');
  const entry = lives[0].turns.join('\n');
  // the story is plain and holds nothing of the game's workings
  for (const w of ['Logging began at turn 1', '-- Turn 1 ·', 'Chose: Rest', 'Before: Health', 'After: Health']) {
    if (!entry.includes(w) && !lives[0].head.join('\n').includes(w)) throw new Error('log story missing: ' + w + '\n' + entry);
  }
  for (const w of ['Rolls:', 'rolled', 'Predators:', 'Offered:', 'luck', 'sight tier', 'seed']) {
    if (entry.includes(w) || lives[0].head.join('\n').includes(w)) throw new Error('the plain log should not show ' + w + '\n' + entry);
  }
  if (!lives[0].head.some((l) => l.includes('Settings: sound'))) throw new Error('log header should carry the settings');
  // the detail is sealed on the device, and only the server's key opens it
  const { sealingDone } = await import('../src/ui/playLog');
  const { openLog } = await import('../worker/seal');
  await act(async () => { await sealingDone(); });
  const sealed = loggedLives()[0].sealed ?? [];
  if (sealed.length < 2 || !sealed.every((l) => l.startsWith('#S1.' + sealPair.kid + '.'))) throw new Error('the detail should be sealed lines: ' + sealed.length);
  if (localStorage.getItem(LOG_KEY)!.includes('Rolls:')) throw new Error('no plain detail may be stored on the device');
  const opened = (await openLog(sealPair, sealed.join('\n'))).text;
  for (const w of ['== Opening ==', 'luck', '-- Turn 1 --', 'Rolls: Event', 'Offered:', 'Predators:', 'Taps: ', 'Continue your life']) {
    if (!opened.includes(w)) throw new Error('the sealed detail should hold ' + w + '\n' + opened.slice(0, 600));
  }

  // the feedback screen offers it; Send log uploads it to the game's server and shows a reference code
  await clickLabel('Menu');
  await clickText('Send feedback');
  if (!has("Send a life's log") || !has('Pip') || !has('in progress')) throw new Error('feedback screen should list the logged life: ' + document.querySelector('[data-part="log"]')?.textContent);
  if (!has('deleted after 90 days')) throw new Error('the log box should say how long a sent log is kept');
  await typeIntoArea(document.querySelector('textarea.fbtext') as HTMLTextAreaElement, 'never found a mate');
  const g = globalThis as any;
  const realFetch = g.fetch;
  const posts: { url: string; body: any }[] = [];
  let answer: () => Response = () => new Response(JSON.stringify({ code: 'K7Q-4MX' }), { status: 201 });
  g.fetch = async (url: string, init: any) => { if (isKeyUrl(url)) return keyAnswer(); posts.push({ url: String(url), body: JSON.parse(init.body) }); return answer(); };
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 20)); });
  await clickText('Send log');
  await settle();
  if (posts.length !== 1 || !posts[0].url.endsWith('/api/log')) throw new Error('Send log should post the log once: ' + JSON.stringify(posts.map((p) => p.url)));
  const up = posts[0].body;
  if (!up.log.includes('-- Turn 1 ·') || !up.log.includes("Player's note: [Idea] never found a mate") || !up.log.startsWith('Species play log')) {
    throw new Error('the uploaded log should hold the turns and the note');
  }
  if (!up.log.includes('== Detail (sealed') || !up.log.includes(sealed[0]) || up.log.includes('Rolls:')) throw new Error('the uploaded log should carry the sealed detail, not the plain one');
  if (up.species !== 'mouse' || up.turns !== 1 || up.note !== '[Idea] never found a mate' || typeof up.version !== 'string') throw new Error('upload details wrong: ' + JSON.stringify({ ...up, log: undefined }));
  if (!has('Your reference code is K7Q-4MX') || !has('Copy code')) throw new Error('Send log should show the reference code');
  if (!has('sent K7Q-4MX') || loggedLives()[0].sent?.[0] !== 'K7Q-4MX') throw new Error('the life should remember it was sent');
  // a refusal or no connection offers the other ways
  answer = () => new Response(JSON.stringify({ error: 'too many' }), { status: 429 });
  await clickText('Send log');
  await settle();
  if (!has('taking no more logs') || !has('share or copy the log instead') || has('Copy code')) throw new Error('a refused upload should say so and offer share or copy');
  g.fetch = async () => { throw new TypeError('network down'); };
  await clickText('Send log');
  await settle();
  if (!has('could not reach the server')) throw new Error('a failed upload should say so');
  g.fetch = realFetch;
  // Share log still hands it to the share sheet as a file
  const nav = globalThis.navigator as any;
  const shared: any[] = [];
  nav.canShare = () => true;
  nav.share = async (d: any) => { shared.push(d); };
  await clickText('Share log');
  if (shared.length !== 1 || !shared[0].files?.[0]?.name.startsWith('species-log-mouse')) throw new Error('Share log should share a log file');
  const sent = await shared[0].files[0].text();
  if (!sent.includes('-- Turn 1 ·') || sent.includes('Rolls:') || !sent.includes("Player's note: [Idea] never found a mate")) throw new Error('the shared log should hold the turns and the note');
  if (!has('Sent to the app you picked')) throw new Error('Share log should confirm');
  nav.share = async () => { const e = new Error('cancel'); e.name = 'AbortError'; throw e; };
  await clickText('Share log');
  if (!has('Not sent.')) throw new Error('a cancelled share should say so');
  delete nav.share; delete nav.canShare;
  await clickText('Clear logs');
  if (localStorage.getItem(LOG_KEY) || !has('No lives logged yet')) throw new Error('Clear logs should delete the logs');
  await clickText('Back to the game');
  console.log('play log ok');
}

// --- 2.1.0: food choices, rest lengths, weather, and the scene you can tap ---
{
  const { createAccount, startRun, rollBirth, getView, getActions, actWhile } = await import('../src/engine');
  const { resetCanvasCheck } = await import('../src/ui/pixel/PixelScene');
  type Run = ReturnType<typeof startRun>['run'];
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true, tourSeen: true } };
  const born = startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 5), 11).run;
  const hungry: Run = { ...born, event: null, satiety: 40, energy: 80, world: { ...born.world, preds: [] } };
  const resume = async (run: Run) => {
    await remount({ species_account_v1: JSON.stringify(played), species_run_v1: JSON.stringify(run) });
    await clickText('Continue your life');
  };
  const dock = () => q1('[data-panel="actions"]')!;
  const hint = () => q1('.dockhint')!.textContent!;
  const mainBtn = (label: string) => Array.from(document.querySelectorAll('[data-panel="actions"] .dockcell > button.btn'))
    .find((b) => b.textContent!.includes(label)) as HTMLButtonElement;
  const settle = async () => { for (let k = 0; k < 6 && (q1('.ffcard') || q1('.ffpause') || q1('.flashcard')); k++) { await key('Enter'); await wait(30); } };

  // the weather chip sits beside the season
  await resume(hungry);
  const chip = q1('[data-panel="topbar"] [data-panel="weather"]');
  if (!chip || !chip.textContent!.includes(getView(hungry).weather.name)) throw new Error('the top bar should show the weather: ' + chip?.textContent);

  // Forage flips the buttons over to the foods, numbered, each with its Food and Energy; Back flips them back
  const eat = getActions(hungry).find((a) => a.id === 'eat')!;
  if (!eat.foods || eat.foods.length > 4) throw new Error('the eat menu holds one to four foods');
  await click(mainBtn('Forage'));
  if (!dock().classList.contains('flipmenu')) throw new Error('Forage should flip the buttons over to the foods');
  const opts = Array.from(dock().querySelectorAll('button.foodopt')) as HTMLButtonElement[];
  if (opts.length !== eat.foods.length) throw new Error('every food on the menu gets a button');
  opts.forEach((b, i) => {
    if (b.querySelector('.key')?.textContent !== String(i + 1) || !/Food \+\d+, Energy -\d+/.test(b.textContent!)) throw new Error('a food button gives its number, Food and Energy: ' + b.textContent);
    if (!!eat.foods![i].disabled !== b.disabled) throw new Error('a locked food is greyed out');
  });
  await click(Array.from(dock().querySelectorAll('button')).find((b) => b.textContent === 'Back') as HTMLElement);
  if (dock().classList.contains('flipmenu') || !mainBtn('Forage')) throw new Error('Back should flip the buttons back');
  // the keys work too: 1 opens the menu, Esc closes it, 1 and 1 eat the first food
  await key('1');
  if (!dock().classList.contains('flipmenu')) throw new Error('key 1 should open the eat menu');
  await key('Escape');
  if (dock().classList.contains('flipmenu')) throw new Error('Esc should flip the menu back');
  const first = eat.foods.find((o) => !o.disabled)!;
  const firstAt = eat.foods.indexOf(first) + 1;
  await key('1');
  await key(String(firstAt));
  if (turnNo() === getView(hungry).turn && !q1('.ffcard') && !q1('.ffpause')) throw new Error('a number on the menu should eat that food');
  await settle();
  {
    const again = getActions(JSON.parse(localStorage.getItem('species_run_v1')!)).find((a) => a.id === 'eat_again');
    if (again && !mainBtn(again.label)) throw new Error('the last food stays on the main buttons, by its own name');
    if (again && /again/i.test(again.label)) throw new Error('the last food button has no "again" text');
  }

  // Rest flips to its lengths: a nap is one turn
  await resume(hungry);
  await click(mainBtn('Rest'));
  const lengths = Array.from(dock().querySelectorAll('button.restopt')).map((b) => (b as HTMLElement).dataset.rest);
  if (lengths.join(',') !== 'nap,rest,deep') throw new Error('Rest should offer a nap, a rest and a deep sleep: ' + lengths.join(','));
  await click(q1('[data-rest="nap"]')!);
  if (turnNo() !== getView(hungry).turn + 1 && !q1('.flashcard')) throw new Error('a nap is one turn');
  await settle();

  // a deep sleep in a safe place plays on, and Pause wakes you early, groggy
  {
    const safe: Run = { ...hungry, loc: 'birch_edge' as Run['loc'], satiety: 80, energy: 20, safety: 95 };
    const deep = getActions(safe).find((a) => a.id === 'rest')!.rests!.find((o) => o.id === 'deep')!;
    if (deep.disabled) throw new Error('a full mouse under cover with no hunter near can curl up tight: ' + deep.disabled);
    const expect = actWhile(safe, 'rest', undefined, 'deep');
    if (expect.steps.length >= 2) {
      g.__reduceMotion = false;
      await resume(safe);
      await click(mainBtn('Rest'));
      await click(q1('[data-rest="deep"]')!);
      const pause = q1('[data-panel="actions"] .ffpause') as HTMLButtonElement | null;
      if (!pause) throw new Error('a deep sleep should play on with Pause on screen');
      await click(pause);
      const saved = JSON.parse(localStorage.getItem('species_run_v1')!);
      if (saved.sleep || !saved.groggy) throw new Error('pausing a deep sleep should wake you, groggy');
      if (!q1('.ffcard')!.textContent!.includes('groggy')) throw new Error('the card should say you woke groggy');
      await settle();
      g.__reduceMotion = true;
    }
  }

  // the scene: the foods are drawn where you stand; a first tap shows a food and lights its button, a second eats
  {
    dom.window.HTMLCanvasElement.prototype.getContext = (() => ({
      createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      putImageData: () => {},
    })) as any;
    resetCanvasCheck();
    await resume(hungry);
    const taps = () => Array.from(document.querySelectorAll('[data-scene="pixel"] .scenetap.food')) as HTMLButtonElement[];
    if (taps().length !== Math.min(4, eat.foods.length)) throw new Error('each food on the menu is on the scene: ' + taps().length);
    const id = first.id;
    const tap = () => taps().find((b) => b.dataset.food === id)!;
    await click(tap());
    if (!dock().classList.contains('flipmenu') || !q1(`button.foodopt.chosen[data-food="${id}"]`)) throw new Error('a first tap on a food opens the menu with it lit');
    if (turnNo() !== getView(hungry).turn) throw new Error('a first tap on the scene never spends a turn');
    if (!hint().includes('Tap again')) throw new Error('the hint line should give the food and say to tap again: ' + hint());
    await click(tap());
    if (turnNo() === getView(hungry).turn && !q1('.ffcard') && !q1('.ffpause')) throw new Error('a second tap eats it');
    await settle();
    // tapping your animal opens Rest
    await resume(hungry);
    await click(q1('[data-scene="pixel"] .scenetap.you')!);
    if (!q1('[data-panel="actions"].flipmenu [data-rest="nap"]')) throw new Error('tapping your animal should open Rest');
    await key('Escape');
    // tapping the hunter says what it is and your odds
    await resume({ ...hungry, event: { id: 'fox_stalk', name: 'Fox on the Prowl', text: 'A fox.', kind: 'threat', pred: 'fox' } });
    await click(q1('[data-scene="pixel"] .scenetap.foe')!);
    if (!hint().includes('Fox on the Prowl') || !hint().includes('vs Fox')) throw new Error('tapping the hunter should give it and your odds: ' + hint());
    dom.window.HTMLCanvasElement.prototype.getContext = (() => null) as any;
    resetCanvasCheck();
  }
  console.log('2.1.0 food menus, rest lengths, weather chip and scene taps ok');
}

// 2.3.3 (his test note: on a tiger run the hunt "kept playing long after the turns were done" and over other turns):
// a meal plays once for its own key; a resize never starts it again; the shortcut cuts it short at once
{
  const { PixelScene, resetCanvasCheck } = await import('../src/ui/pixel/PixelScene');
  const { mealMs } = await import('../src/ui/pixel/meal');
  const was = { raf: g.requestAnimationFrame, caf: g.cancelAnimationFrame, now: performance.now, rm: g.__reduceMotion, ctx: dom.window.HTMLCanvasElement.prototype.getContext };
  let clock = 1000;
  let queue: { id: number; cb: (t: number) => void }[] = [];
  let nextId = 1;
  g.requestAnimationFrame = (cb: (t: number) => void) => { const id = nextId++; queue.push({ id, cb }); return id; };
  g.cancelAnimationFrame = (id: number) => { queue = queue.filter((q) => q.id !== id); };
  (performance as any).now = () => clock;
  g.__reduceMotion = false;
  dom.window.HTMLCanvasElement.prototype.getContext = (() => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {}, clearRect() {}, fillRect() {}, fillStyle: '',
  })) as any;
  resetCanvasCheck();
  const host = document.createElement('div');
  document.body.appendChild(host);
  const r2 = createRoot(host);
  const spec = { biome: 'forest', season: 1, place: 'p', player: 'tiger' } as any;
  const show = async (meal: any, still = false, place = 'p') => {
    await act(async () => { r2.render(React.createElement(PixelScene, { spec: { ...spec, place }, playerTag: 'You', playerLabel: 'You', meal, still })); });
  };
  const run = async (ms: number) => {
    const until = clock + ms;
    while (clock < until) {
      clock = Math.min(until, clock + 16);
      const due = queue; queue = [];
      await act(async () => { due.forEach((q) => q.cb(clock)); });
    }
  };
  const tagHidden = () => (host.querySelector('.ptag.you') as HTMLElement).style.visibility === 'hidden';
  const hunt = (n: number) => ({ key: `${n}:deer`, sprite: 'deer', kind: 'catch', big: true });
  await show(undefined);
  await show(hunt(1));
  await run(400);
  if (!queue.length || !tagHidden()) throw new Error('a new hunt should play, with you away from your spot');
  await run(mealMs('catch') + 100);
  if (queue.length || tagHidden()) throw new Error('a hunt should end with its set piece, with you back at your spot');
  // the same meal again (another render, a new place drawing, a resize) never plays it again
  await show(hunt(1));
  await show(hunt(1), false, 'q');
  if (queue.length || tagHidden()) throw new Error('a hunt already shown should not play again');
  // the shortcut starting cuts a playing hunt short at once
  await show(hunt(2));
  await run(300);
  if (!queue.length) throw new Error('a second hunt should play');
  await show(hunt(2), true);
  if (queue.length || tagHidden()) throw new Error('the shortcut should cut a playing hunt short at once');
  // during the shortcut a hunt shows only its end, and it does not play when the shortcut ends
  await show(hunt(3), true);
  if (queue.length || tagHidden()) throw new Error('a hunt during the shortcut should show only its end');
  await show(hunt(3), false);
  if (queue.length) throw new Error('a hunt shown during the shortcut should not play once it ends');
  // the next turn's meal-less scene clears it
  await show(hunt(4));
  await run(200);
  await show(undefined);
  if (queue.length || tagHidden()) throw new Error('the next turn should clear a hunt still playing');
  await act(async () => { r2.unmount(); });
  host.remove();
  g.requestAnimationFrame = was.raf; g.cancelAnimationFrame = was.caf; (performance as any).now = was.now; g.__reduceMotion = was.rm;
  dom.window.HTMLCanvasElement.prototype.getContext = was.ctx;
  resetCanvasCheck();
  console.log('2.3.3 hunt plays once and stops on time ok');
}

// 2.6.6 (his note: "The results banner should show AFTER the animation has played. Across the game."): a turn's result
// card waits while its moves play on the scene; Continue during the moves plays them to their end and shows the card
{
  const { createAccount, startRun, rollBirth } = await import('../src/engine');
  const { resetCanvasCheck } = await import('../src/ui/pixel/PixelScene');
  type Run = ReturnType<typeof startRun>['run'];
  const was = { rm: g.__reduceMotion, ctx: dom.window.HTMLCanvasElement.prototype.getContext };
  g.__reduceMotion = false;
  dom.window.HTMLCanvasElement.prototype.getContext = (() => ({
    createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    putImageData() {}, clearRect() {}, fillRect() {}, fillStyle: '',
  })) as any;
  resetCanvasCheck();
  const played = { ...createAccount(), lives: 3, xp: 140, tutorial: { introSeen: true, tipsOff: true, coached: true, tourSeen: true } };
  const born = startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 5), 11).run;
  const fox: Run = { ...born, age: 6, satiety: 80, energy: 80, hp: born.hp, event: { id: 'fox_stalk', name: 'Fox', text: 'A fox.', kind: 'threat', pred: 'fox' } as Run['event'] };
  const hideBtn = () => Array.from(document.querySelectorAll('[data-panel="actions"] button.btn')).find((b) => /hide|freeze/i.test(b.textContent!)) as HTMLButtonElement;
  const goOn = () => Array.from(document.querySelectorAll('[data-panel="actions"] button.btn')).find((b) => b.textContent!.startsWith('Continue')) as HTMLButtonElement | undefined;
  const resumeFox = async () => {
    await remount({ species_account_v1: JSON.stringify(played), species_run_v1: JSON.stringify(fox) });
    await clickText('Continue your life');
    if (!hideBtn()) throw new Error('a mouse facing a fox can hide');
  };
  // Continue while the fox's move plays: the move jumps to its end and the card shows
  await resumeFox();
  await click(hideBtn());
  if (q1('.flashcard')) throw new Error('the result card should wait while the fox plays out on the scene');
  if (!goOn()) throw new Error('Continue stays on the dock while the moves play');
  await click(goOn()!);
  if (!q1('.flashcard')) throw new Error('Continue during the moves should show the result card at once');
  // left alone, the card comes once the moves have played
  await resumeFox();
  await click(hideBtn());
  if (q1('.flashcard')) throw new Error('the result card should wait for the moves');
  let shownAfter = 0;
  for (let t = 0; t < 4000 && !q1('.flashcard'); t += 100) { await wait(100); shownAfter = t + 100; }
  if (!q1('.flashcard')) throw new Error('the result card should show once the moves have played');
  if (shownAfter < 800) throw new Error(`the card came too soon, at ${shownAfter} ms`);
  g.__reduceMotion = was.rm;
  dom.window.HTMLCanvasElement.prototype.getContext = was.ctx;
  resetCanvasCheck();
  // with reduced motion nothing moves, so the card shows straight away
  await resumeFox();
  await click(hideBtn());
  if (!q1('.flashcard')) throw new Error('with reduced motion the card shows at once');
  console.log(`2.6.6 result card waits for the moves ok (${shownAfter} ms)`);
}

console.log('UI smoke test passed');
process.exit(0);
