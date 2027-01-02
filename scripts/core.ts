// Engine checks that need no UI: the map graph, save codes, account and run normalising, the mayfly rule, names.
import {
  LOCATIONS, LOC_IDS, PATHS, SAVE_VERSION, act, buildMap, createAccount, decodeSave, encodeSave,
  NAME_IDEAS, NAME_MAX, cleanName, exhaustionLoss, finishRun, getActions, getView, meterAlerts, normalizeAccount, normalizeRun, rollBirth, startRun,
  suggestName, triggeredTips, openAllSpecies, openAllSignatures, lockAllSignatures, SPECIES_ORDER, stageOf,
  CAUGHT_PENALTY, CRITICAL, FOOD_FULL, NURSE_ALL, RULES_VERSION, SEASON_LEN, SPECIES, START_OFFSETS, WHILE_MAX, WHILE_TARGET, actWhile, urgentNeed, foodState, wakeChance, PREDATORS,
} from '../src/engine';
import type { Account, RunState } from '../src/engine';
import { EVENTS, needsPlayer, foodMenu, restMenu, weatherOf, DEEP_SLEEP, TRAITS, SIGNATURE_OF, foodDef, companyOf, foodLabel, sexLabel, splitsBySex, traitName } from '../src/engine';
import { leadRoute, NPC_WIT } from '../src/engine/run';
import { goalDetail } from '../src/engine/goal';
import { FOODS } from '../src/engine/food';
import { CALF_GUARD, HAREM_NEED } from '../src/engine/turn/rut';
import { LATE_TURNS, PROVIDE_FEEDS } from '../src/engine/turn/hawkMale';
import { gpCapOf, mergeAccounts } from '../src/engine';
import { feedFor } from '../src/ui/Feed';
import { pickForTrace } from './policy';
import { turnSounds } from '../src/ui/sound/turnSounds';

const fail = (m: string): never => { throw new Error(m); };
const eq = (a: unknown, b: unknown, m: string) => { if (JSON.stringify(a) !== JSON.stringify(b)) fail(`${m}: got ${JSON.stringify(a)}, want ${JSON.stringify(b)}`); };
const throws = (f: () => unknown, m: string) => { try { f(); } catch { return; } fail(m); };

// --- map graph ---
{
  eq(LOC_IDS.length, 8, 'eight places');
  eq(PATHS.length, 10, 'ten paths');
  for (const id of LOC_IDS) {
    const l = LOCATIONS[id];
    for (const n of l.adj) if (!LOCATIONS[n].adj.includes(id)) fail(`one-way path ${id} to ${n}`);
    if (!(l.x >= 0 && l.x <= 100 && l.y >= 0 && l.y <= 100)) fail(`${id} needs a map position`);
  }
  // neighbour order is part of saved runs (random numbers are drawn while walking it)
  eq(LOCATIONS.reed_bank.adj, ['shallow_ford', 'clover_field'], 'reed bank neighbours');
  eq(LOCATIONS.sheltered_glen.adj, ['windy_ridge', 'deep_pines'], 'glen neighbours');
  eq(LOCATIONS.deep_pines.adj, ['birch_edge', 'windy_ridge', 'sheltered_glen'], 'pines neighbours');
  const place = (id: string) => ({ id, name: id, biome: 'meadow' as const, food: 1, cover: 1, x: 0, y: 0, blurb: '' });
  throws(() => buildMap([place('a'), place('b')], []), 'an unreachable place must be refused');
  throws(() => buildMap([place('a')], [['a', 'zz']]), 'a path to nowhere must be refused');
  throws(() => buildMap([place('a'), place('b')], [['a', 'b'], ['b', 'a']]), 'a repeated path must be refused');
}

// --- minimap view ---
{
  const acc = createAccount();
  const birth = { ...rollBirth('mouse', 4), loc: 'shallow_ford' };
  let run = startRun(acc, 'mouse', {}, [], birth, 77).run;
  const m0 = getView(run).map;
  eq(m0.nodes.filter((n) => n.here).map((n) => n.id), ['shallow_ford'], 'here marker');
  eq(m0.nodes.filter((n) => n.known).map((n) => n.id).sort(), ['open_meadow', 'reed_bank', 'shallow_ford'], 'tier 0 knows here and next door');
  if (m0.nodes.some((n) => n.danger)) fail('tier 0 shows no danger rings');
  run.event = null;
  run = act(run, 'travel', 'open_meadow');
  if (!run.ended) {
    const m1 = getView(run).map;
    if (m1.nodes.find((n) => n.id === 'reed_bank')!.known) fail('a place that is neither visited nor next door goes back to fog');
    if (!m1.nodes.find((n) => n.id === 'shallow_ford')!.known) fail('a visited place stays known');
    eq(run.visited, ['shallow_ford', 'open_meadow'], 'visited list');
  }
  const deer = startRun(acc, 'deer', {}, [], rollBirth('deer', 4), 78).run;
  const glen = getView(deer).map.nodes.find((n) => n.id === 'sheltered_glen')!;
  if (!glen.goal || !glen.known) fail('the deer always knows where the Glen is');
  const far = { ...deer, visibilityTier: 3 };
  if (getView(far).map.nodes.some((n) => !n.known)) fail('tier 3 clears the fog');
}

// --- save codes ---
{
  const acc: Account = { ...createAccount(), xp: 480, lives: 12 };
  acc.codex.wolf = 64;
  const code = encodeSave(acc);
  if (!/^SPECIES1\.[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(code)) fail('save code shape: ' + code.slice(0, 40));
  const back = decodeSave(`  ${code.slice(0, 30)}\n${code.slice(30)} `);
  eq([back.xp, back.lives, back.codex.wolf, back.level, back.version], [480, 12, 64, 5, SAVE_VERSION], 'save code round trip, whitespace ignored');
  throws(() => decodeSave(code.slice(0, -2)), 'a cut-short code must be refused');
  throws(() => decodeSave(code.replace('SPECIES1', 'OTHER')), 'a foreign code must be refused');
  throws(() => decodeSave('hello'), 'nonsense must be refused');
  throws(() => decodeSave(''), 'an empty code must be refused');
}

// --- account normalising ---
{
  const bad = normalizeAccount({ xp: 'lots', level: 99, lives: -4, codex: { wolf: 5000, dragon: 3 }, gp: { mouse: null }, unlocked: { mouse: false, wolf: 'yes' }, settings: 7 });
  eq([bad.xp, bad.level, bad.lives, bad.codex.wolf, (bad.codex as any).dragon, bad.gp.mouse, bad.unlocked.mouse, bad.unlocked.wolf, bad.settings.actionList],
    [0, 1, 0, 100, undefined, createAccount().gp.mouse, true, false, false], 'damaged values fall back to safe defaults');
  eq(normalizeAccount({ xp: 260, level: 1 }).level, 4, 'level is always derived from XP');
  eq(normalizeAccount([]).lives, 0, 'an array is not an account');
  eq(normalizeAccount({ version: 1, lives: 2 }).version, SAVE_VERSION, 'old saves are stamped with the current version');
  // 1.16: the first-play tour is for new players; a save that has played skips it, and a saved answer is kept
  eq([createAccount().tutorial.tourSeen, normalizeAccount({ lives: 0 }).tutorial.tourSeen, normalizeAccount({ lives: 4 }).tutorial.tourSeen,
    normalizeAccount({ lives: 4, tutorial: { tourSeen: false } }).tutorial.tourSeen], [false, false, true, false], 'tour seen: new, fresh, played, asked again');
  eq([createAccount().settings.shareStats, normalizeAccount({ settings: { shareStats: false } }).settings.shareStats], [true, false], 'anonymous play counts: on by default, a switch-off is kept');
}

// --- run normalising ---
{
  const acc = createAccount();
  const run = startRun(acc, 'mouse', {}, [], rollBirth('mouse', 9), 5).run;
  const json = () => JSON.parse(JSON.stringify(run));
  if (!normalizeRun(json())) fail('a healthy run must load');
  const old = json(); delete old.visited;
  eq(normalizeRun(old)!.visited, [run.loc], 'a run saved before 1.0 gets a visited list');
  for (const [label, damage] of [
    ['unknown species', (r: any) => { r.species = 'salmon'; }],
    ['unknown place', (r: any) => { r.loc = 'the_moon'; }],
    ['missing world', (r: any) => { delete r.world; }],
    ['missing stat', (r: any) => { delete r.stats.senses; }],
    ['predator in an unknown place', (r: any) => { r.world.preds[0].loc = 'nowhere'; }],
    ['missing food entry', (r: any) => { delete r.world.food.reed_bank; }],
  ] as [string, (r: any) => void][]) {
    const r = json(); damage(r);
    if (normalizeRun(r)) fail(`a run with ${label} must be refused`);
  }
  if (normalizeRun(null) || normalizeRun('x') || normalizeRun({})) fail('junk must be refused');
  // a loaded run plays on exactly like the original
  let a: RunState = run; let b: RunState = normalizeRun(json())!;
  for (let i = 0; i < 40 && !a.ended; i++) {
    const pick = getActions(a).find((x) => !x.disabled && !x.targets)!;
    a = act(a, pick.id); b = act(b, pick.id);
  }
  eq([b.age, b.hp, b.loc, b.rng, b.ended], [a.age, a.hp, a.loc, a.rng, a.ended], 'a reloaded run stays in step');
}

// --- mayfly (1.4): any life that ends without a single Rest turn, win or lose ---
{
  const born = (seed = 9) => startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 3), seed).run;
  const r0 = born();
  eq(r0.rests, 0, 'a new life has rested 0 times');
  const rested = act(r0, 'rest');
  eq([rested.rests, r0.rests], [1, 0], 'Rest counts once, on a copy');
  const pick = getActions(rested).find((x) => x.id !== 'rest' && !x.disabled && !x.targets)!;
  eq(act(rested, pick.id).rests, 1, 'other actions do not count as rest');
  const endAs = (type: 'death' | 'win' | 'old_age', rests: number | undefined, acc = createAccount()) => {
    const r = born();
    r.age = 2; r.turnsTaken = 2;
    if (rests === undefined) delete r.rests; else r.rests = rests;
    r.ended = { type, cause: 'The end.' };
    return finishRun(acc, r);
  };
  for (const type of ['death', 'win', 'old_age'] as const) {
    const f = endAs(type, 0);
    if (!f.account.hiddenFound.mayfly || !f.report.unlocks.some((u) => u.includes('mayfly'))) fail(`a ${type} with no rest should reveal the mayfly`);
  }
  if (endAs('win', 1).account.hiddenFound.mayfly) fail('a life with a Rest turn does not reveal the mayfly, even a win');
  if (endAs('death', undefined).account.hiddenFound.mayfly) fail('a run saved before rests were counted cannot reveal the mayfly');
  const once = endAs('death', 0).account;
  const again = endAs('death', 0, once);
  if (!again.account.hiddenFound.mayfly || again.report.unlocks.some((u) => u.includes('mayfly'))) fail('the mayfly is announced only the first time');
  eq([endAs('win', 0).report.hiddenSpecies, again.report.hiddenSpecies, endAs('win', 1).report.hiddenSpecies], [['mayfly'], undefined, undefined],
    'the report names a hidden species only on the life that first finds it, so the celebration plays once');
  // young deaths are still counted as a record, and no longer reveal anything by themselves
  let acc = createAccount();
  for (let i = 0; i < 3; i++) acc = endAs('death', 2, acc).account;
  eq([acc.youthDeaths, acc.hiddenFound.mayfly], [3, false], 'three young deaths with rests are only a record now');
  // a reloaded run keeps a sound count and drops a bad one
  const keep = normalizeRun(JSON.parse(JSON.stringify(rested)))!;
  eq(keep.rests, 1, 'a saved rest count survives a reload');
  const bad = normalizeRun({ ...JSON.parse(JSON.stringify(rested)), rests: -2 })!;
  eq(bad.rests, undefined, 'a bad rest count becomes unknown');
}
// --- exhaustion (1.5): each turn begun with no Energy costs one more Health than the last, until you rest ---
{
  eq([exhaustionLoss(undefined), exhaustionLoss(0), exhaustionLoss(1), exhaustionLoss(4), exhaustionLoss(-3)], [1, 1, 2, 5, 1], 'losses grow 1, 2, 3 …');
  const fresh = startRun(createAccount(), 'deer', {}, [], rollBirth('deer', 3), 21).run;
  eq([fresh.exhaustion, getView(fresh).exhaustion], [0, 0], 'a new life is not exhausted');
  const drained = (r: RunState): RunState => ({ ...r, energy: 0, satiety: 50, hp: 999 });
  const step = (r: RunState, id?: string) => {
    const pick = id ?? getActions(r).find((x) => x.id !== 'rest' && !x.disabled && !x.targets)!.id;
    const next = act(r, pick);
    const lost = (next.report?.envHits ?? []).filter((h) => h.cause === 'Exhaustion').map((h) => h.hp);
    return { next, lost };
  };
  let r = drained(fresh);
  const lostByTurn: number[][] = [];
  for (let i = 0; i < 3; i++) { const s = step(drained(r)); lostByTurn.push(s.lost); r = s.next; }
  eq([lostByTurn, r.exhaustion], [[[1], [2], [3]], 3], 'three turns on empty cost 1, then 2, then 3 Health');
  if (!r.history.some((l) => l.includes('turns without rest') || l.includes('Out of Energy'))) fail('the log says why Health is falling');
  const restedUp = step(drained(r), 'rest');
  eq([restedUp.lost, restedUp.next.exhaustion], [[], 0], 'Rest clears exhaustion, and the next turn begins with Energy');
  // getting Energy back any other way also ends the streak
  const recovered = step({ ...drained(r), energy: 60 });
  eq([recovered.lost, recovered.next.exhaustion], [[], 0], 'a turn begun with Energy costs nothing and resets the count');
  const fatal = step({ ...drained(r), hp: 2 });
  eq(fatal.next.ended?.cause, 'You collapsed from exhaustion.', 'running on empty long enough can kill');
  eq(normalizeRun(JSON.parse(JSON.stringify({ ...r, exhaustion: 2 })))!.exhaustion, 2, 'a saved streak survives a reload');
  eq(normalizeRun(JSON.parse(JSON.stringify({ ...r, exhaustion: 1.5 })))!.exhaustion, undefined, 'a bad saved streak is dropped');
}
// --- names (1.4): the player names each animal at birth ---
{
  eq(cleanName('  Pip  '), 'Pip', 'trimmed');
  eq(cleanName('Sir   Nibbles'), 'Sir Nibbles', 'spaces collapsed');
  eq(cleanName('<b>Pip</b>'), 'bPipb', 'markup characters dropped');
  eq(cleanName('Tilly-Mae O’Hare'), 'Tilly-Mae O’Ha', `cut to ${NAME_MAX} characters`);
  eq(cleanName('चूहा'), 'चूहा', 'names in any script are kept whole');
  eq([cleanName(''), cleanName('   '), cleanName('!!!'), cleanName(42)], ['', '', '', ''], 'nothing usable is empty');
  for (const sp of ['mouse', 'deer', 'wolf'] as const) {
    for (const n of NAME_IDEAS[sp]) if (cleanName(n) !== n) fail(`suggested name ${n} must already be clean`);
    for (let i = 0; i < 20; i++) {
      const cur = NAME_IDEAS[sp][i % NAME_IDEAS[sp].length];
      const next = suggestName(sp, i / 20, cur);
      if (next === cur || !NAME_IDEAS[sp].includes(next)) fail(`a suggestion should be a new ${sp} name, got ${next} after ${cur}`);
    }
    if (!suggestName(sp, 0.999999)) fail('a suggestion at the top of the range is still a name');
  }
  const named = startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 3), 9, '  Pip ').run;
  eq(named.name, 'Pip', 'the run keeps the cleaned name');
  eq(startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 3), 9, '***').run.name, undefined, 'an unusable name is left off');
  eq(normalizeRun(JSON.parse(JSON.stringify({ ...named, name: '<i>x</i>' })))!.name, 'ixi', 'a saved name is cleaned on load');
  eq(normalizeRun(JSON.parse(JSON.stringify({ ...named, name: 7 })))!.name, undefined, 'a bad saved name is dropped');
  const done = { ...named, age: 3, ended: { type: 'death' as const, cause: 'x' } };
  eq(finishRun(createAccount(), done).report.name, 'Pip', 'the debrief knows the name');
}
// --- pixel scene art ---
{
  const { PAL, SPRITES, SCENE_W, SCENE_H, drawScene } = await import('../src/ui/pixel/art');
  for (const [id, rows] of Object.entries(SPRITES)) {
    if (rows.length !== 16) fail(`sprite ${id} needs 16 rows, has ${rows.length}`);
    rows.forEach((r, i) => {
      if (r.length !== 16) fail(`sprite ${id} row ${i} needs 16 columns, has ${r.length}`);
      for (const ch of r) if (ch !== '.' && !PAL[ch]) fail(`sprite ${id} row ${i} uses "${ch}", which is not in the palette`);
    });
    if (!rows.some((r) => /[^.]/.test(r))) fail(`sprite ${id} is empty`);
  }
  if (Object.keys(PAL).length > 16) fail('the shared palette is capped at 16 colours');
  const base = { biome: 'meadow', season: 1, place: 'open_meadow', player: 'mouse', frame: 0 } as const;
  const key = (f: { px: Uint32Array }) => f.px.join(',');
  const a = drawScene(base);
  eq([a.w, a.h, a.px.length], [SCENE_W, SCENE_H, SCENE_W * SCENE_H], 'scene size');
  if (a.px.some((v) => v === 0)) fail('every scene pixel must be painted');
  eq(key(drawScene(base)), key(a), 'the same place and frame always draws the same picture');
  for (const [label, change] of [
    ['biome', { biome: 'forest' }], ['season', { season: 3 }], ['place', { place: 'clover_field' }], ['foe', { foe: 'hawk' }],
    ['player', { player: 'deer' }], ['companions', { companions: 3 }], ['nest', { nest: true }], ['frame', { frame: 1 }],
  ] as [string, object][]) {
    if (key(drawScene({ ...base, ...change } as any)) === key(a)) fail(`changing the ${label} should change the picture`);
  }
  for (const biome of ['meadow', 'forest', 'river', 'highlands']) for (let season = 0; season < 4; season++) {
    if (drawScene({ ...base, biome, season } as any).px.some((v) => v === 0)) fail(`unpainted pixels in ${biome}, season ${season}`);
  }
  // v1.3.2: a tall stage gets more sky drawn above the same picture, never a flat empty band
  const { SKY_MAX } = await import('../src/ui/pixel/art');
  const { skyRowsFor } = await import('../src/ui/pixel/PixelScene');
  eq(key(drawScene(base, 0)), key(a), 'no extra sky draws the plain picture');
  for (const biome of ['meadow', 'forest', 'river', 'highlands']) for (let season = 0; season < 4; season++) for (const sky of [1, 30, 136, SKY_MAX]) {
    const spec = { ...base, biome, season } as any;
    const tall = drawScene(spec, sky);
    if (tall.w !== SCENE_W || tall.h !== SCENE_H + sky) fail(`a scene with ${sky} sky rows should be ${SCENE_W} by ${SCENE_H + sky}, got ${tall.w} by ${tall.h}`);
    if (tall.px.some((v) => v === 0)) fail(`unpainted sky in ${biome}, season ${season}, ${sky} rows`);
    // 2.8.0 polish: far ridges may paint over the picture's sky, but its ground, animals and near hills stay the same
    const plain = drawScene(spec).px; const under = tall.px.subarray(sky * SCENE_W);
    for (let y = 38; y < SCENE_H; y++) for (let x = 0; x < SCENE_W; x++) {
      if (under[y * SCENE_W + x] !== plain[y * SCENE_W + x]) { fail(`the ground under the sky should be unchanged in ${biome}, season ${season}`); y = SCENE_H; break; }
    }
    // the far land sits right behind the picture's hills, so a tall scene isn't mostly empty sky
    if (sky >= 30) {
      let changed = 0;
      for (let y = 0; y < 38; y++) for (let x = 0; x < SCENE_W; x++) if (under[y * SCENE_W + x] !== plain[y * SCENE_W + x]) changed++;
      if (changed < 200) fail(`a tall scene should show far land behind the hills in ${biome}, season ${season}`);
    }
  }
  {
    const tall = drawScene(base, 200);
    if (new Set(Array.from(tall.px.subarray(0, 40 * SCENE_W))).size < 3) fail('a tall sky should have bands and clouds, not one flat colour');
  }
  eq(drawScene(base, 9999).h, SCENE_H + SKY_MAX, 'extra sky is capped');
  eq(drawScene(base, -5).h, SCENE_H, 'negative sky is none');
  eq(key(drawScene(base, 120)), key(drawScene(base, 120)), 'the same sky always draws the same picture');
  eq(skyRowsFor(400, 160), 0, 'a stage exactly the picture\'s shape needs no sky');
  eq(skyRowsFor(400, 100), 0, 'a short stage needs no sky');
  eq(skyRowsFor(400, 500), 136, 'a tall stage gets enough sky to reach its top');
  eq(skyRowsFor(390, 401), Math.ceil((160 * 401) / 390) - 64, 'sky rows round up so the canvas always reaches the top');
  eq(skyRowsFor(300, 5000), SKY_MAX, 'sky rows are capped');
  eq([skyRowsFor(0, 500), skyRowsFor(400, 0), skyRowsFor(NaN, 500)], [0, 0, 0], 'an unmeasured stage gets no sky');
}
// 2.10.16: the opening splash (the stag that trots up and bows) draws every moment fully, the valley alone first
{
  const { SPLASH_W, SPLASH_H, SPLASH_MS, SPLASH_GREET_MS, VALLEY_W, splashFrame, splashWidth } = await import('../src/ui/pixel/splash');
  const { valleyPixels } = await import('./pngread');
  const valley = await valleyPixels();
  for (const w of [SPLASH_W, 100, VALLEY_W]) {
    const f0 = splashFrame(valley, w, 0);
    if (f0.length !== w * SPLASH_H) fail(`splash frame size at ${w}`);
    for (let t = 0; t <= SPLASH_MS + 100; t += 50) if (splashFrame(valley, w, t).some((v) => v === 0)) fail(`unpainted pixels in the splash at ${t} ms, ${w} wide`);
    if (splashFrame(valley, w, SPLASH_GREET_MS).join(',') === f0.join(',')) fail('the stag should be close by the greeting');
    if (splashFrame(valley, w, SPLASH_MS).join(',') !== f0.join(',')) fail('the stag should be gone by the end of the splash');
  }
  if (splashFrame(valley, SPLASH_W, 1200).join(',') !== splashFrame(valley, SPLASH_W, 1200).join(',')) fail('a splash moment should always draw the same');
  eq([splashWidth(393, 852), splashWidth(1920, 1080), splashWidth(320, 900), splashWidth(0, 0)], [69, 126, 69, 69], 'the splash takes the screen\'s shape, within the valley');
  const { readFileSync } = await import('node:fs');
  if (!readFileSync('public/splash-0.png').subarray(1, 4).equals(Buffer.from('PNG'))) fail('public/splash-0.png is missing; run npm run splash');
  if (!readFileSync('index.html', 'utf8').includes('id="splash"')) fail('index.html should hold the splash');
}
// 2.11.0: achievements (his sheet, Jan 2 2027): every one has a badge, and the checks earn them from a life's changes
{
  const mem: Record<string, string> = {};
  const g = globalThis as unknown as { localStorage?: Storage };
  const hadStorage = g.localStorage;
  g.localStorage = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v; }, removeItem: (k: string) => { delete mem[k]; } } as unknown as Storage;
  const A = await import('../src/ui/roam/roamAchievements');
  const W = await import('../src/ui/roam/roamWorld');
  A.resetAchievements();
  eq(A.ACHIEVEMENTS.length, 28, 'his sheet has 28 achievements');
  eq(new Set(A.ACHIEVEMENTS.map((a) => a.id)).size, 28, 'achievement ids are unique');
  for (const a of A.ACHIEVEMENTS) if (!A.badgeArt(a, true) || !A.badgeArt(a, false)) fail(`no badge for ${a.title}`);
  const got: string[] = [];
  const off = A.onEarned((a) => got.push(a.id));
  const h = W.newRoam(101, 'hawk', 'female'); A.achStart(h);
  A.achChange(h, { ...h, pos: { x: W.REGION.falls.x0, y: 2 } });
  const m1 = W.newRoam(401, 'mayfly', 'female'); A.achStart(m1); A.achChange(m1, { ...m1, ended: 'won' });
  const m2 = W.newRoam(402, 'mayfly', 'female'); A.achStart(m2); A.achChange(m2, { ...m2, ended: 'won' });
  let d = W.newRoam(202, 'deer', 'female'); A.achStart(d);
  for (let i = 0; i < 3; i++) { const dusk = { ...d, t: 0.6 }; A.achChange({ ...d, t: 0.5 }, dusk); const n = { ...dusk, day: dusk.day + 1, t: 0.1 }; A.achChange(dusk, n); d = n; }
  eq(got.sort(), ['gen_awake', 'gen_still', 'hawk_falls', 'mayfly_again', 'mayfly_win'], 'the hawk under the Falls, two mayfly wins, two still nights and three sleepless nights');
  // his pick (Jan 2): a moose swims across the river, and only a moose may
  const y = 40, row = W.REGION.ground[y], w0 = row.findIndex((t) => t === 'water' || t === 'ford');
  let mo = { ...W.newRoam(808, 'moose', 'female'), wanderers: [], hinds: [] } as typeof d; mo = { ...mo, pos: { x: w0 - 1, y } };
  A.achStart(mo);
  for (let i = 0; i < 8; i++) { const n = W.step(mo, 'right'); A.achChange(mo, n); mo = n; }
  if (!got.includes('moose_glen')) fail('a moose swimming across the river should earn Sail ahoy!');
  const dr = { ...W.newRoam(809, 'deer', 'female'), wanderers: [], hinds: [] } as typeof d;
  if (W.groundAt(W.step({ ...dr, pos: { x: w0 - 1, y } }, 'right').pos) === 'water') fail('only a moose swims the river');
  // 2.11.3, his notes (Jan 2): a hawk over the river keeps dry feet; Top tier view needs every place's heart;
  // Into the thick of it is the ringed clearing
  let hk = { ...W.newRoam(810, 'hawk', 'female'), wanderers: [] } as typeof d; hk = { ...hk, pos: { x: w0 - 2, y } };
  A.resetAchievements(); got.length = 0;
  A.achStart(hk);
  for (let i = 0; i < 10; i++) { const n = { ...hk, pos: { x: hk.pos.x + 1, y } }; A.achChange(hk, n); hk = n; }
  if (got.includes('gen_river')) fail('a hawk flying over the river must not earn Wet feet');
  const ids = Object.keys(W.REGION.centre);
  { const c = W.REGION.centre.windy_ridge; hk = { ...W.newRoam(811, 'hawk', 'male'), wanderers: [], pos: { x: Math.round(c.x), y: Math.round(c.y) } } as typeof d; A.achStart(hk); }
  for (const id of ids.filter((i) => i !== 'shallow_ford')) { const c = W.REGION.centre[id]; const n = { ...hk, pos: { x: Math.round(c.x), y: Math.round(c.y) } }; A.achChange(hk, n); hk = n; }
  if (got.includes('hawk_places')) fail('Top tier view without Shallow Ford');
  { const c = W.REGION.centre.shallow_ford; const n = { ...hk, pos: { x: Math.round(c.x), y: Math.round(c.y) } }; A.achChange(hk, n); hk = n; }
  if (!got.includes('hawk_places')) fail('every place seen should earn Top tier view');
  const pocket = A.DEEPEST_PINES();
  if (pocket.length < 10 || !pocket.includes('22,22')) fail('the ringed clearing should be the deepest place');
  const before = got.length;
  A.achChange(d, { ...d, day: d.day + 1 });
  eq(got.length, before, 'an achievement is earned once');
  off(); A.resetAchievements();
  g.localStorage = hadStorage;
}
// --- the card's line leaves the sums to its chips ---
{
  const { cardLine } = await import('../src/ui/PlayParts');
  eq(cardLine('You eat well. Hunger -22, Energy -5.'), 'You eat well.', 'forage line without its sums');
  eq(cardLine('You eat well (a windfall!). Hunger -40, Energy -5.'), 'You eat well (a windfall!).', 'windfall line without its sums');
  eq(cardLine('Slim pickings. You search a long while. Hunger -6, Energy -10.'), 'Slim pickings. You search a long while.', 'slim line without its sums');
  eq(cardLine('You rest and recover.'), 'You rest and recover.', 'a line with no sums is kept');
  eq(cardLine('Hunger -6, Energy -10.'), 'Hunger -6, Energy -10.', 'a line that is only sums is kept rather than left empty');
  eq(cardLine('Health -2 from the bite, and you run.'), 'Health -2 from the bite, and you run.', 'sums inside a sentence are kept');
}
// --- meter warnings and the short goal ---
{
  const ok = { hp: 30, maxHp: 30, satiety: 80, energy: 80, safety: 80 };
  eq(meterAlerts(ok), [], 'full meters need no warning');
  eq(meterAlerts({ ...ok, satiety: 29 }).map((a) => [a.label, a.level]), [['Hungry', 'warn']], 'hunger warns below 30 satiety');
  eq(meterAlerts({ ...ok, satiety: 14 }).map((a) => a.level), ['bad'], 'hunger is critical below 15 satiety');
  eq(meterAlerts({ ...ok, hp: 10 }).map((a) => [a.label, a.level]), [['Hurt', 'warn']], 'a third of Health warns');
  eq(meterAlerts({ ...ok, hp: 6 }).map((a) => a.level), ['bad'], 'a fifth of Health is critical');
  eq(meterAlerts({ ...ok, energy: 20, safety: 10 }).map((a) => a.meter), ['safety', 'energy'], 'critical comes before a warning');
  eq(meterAlerts({ ...ok, energy: 5 }).map((a) => [a.label, a.level]), [['Tired', 'bad']], 'low Energy is Tired');
  eq(meterAlerts({ ...ok, energy: 0 }).map((a) => [a.label, a.level]), [['Exhausted', 'bad']], 'no Energy at all is Exhausted, which costs Health');
  // the running-low tip and the warning share thresholds; low Safety alone is not a reason to eat or rest
  const acc = createAccount();
  const run = startRun(acc, 'mouse', {}, [], rollBirth('mouse', 4), 91).run;
  const tips = (r: RunState) => triggeredTips({ run: r, view: getView(r), cardUp: false });
  if (tips({ ...run, satiety: 25 }).indexOf('meter_low') < 0) fail('low Hunger should offer the running-low tip');
  if (tips({ ...run, safety: 5 }).includes('meter_low')) fail('low Safety alone should not offer the running-low tip');
  eq(getView({ ...run, litters: 1 }).goalShort, 'Litters 1/2', 'mouse goal counter');
  const deer = startRun(acc, 'deer', {}, [], rollBirth('deer', 4), 92).run;
  eq(getView({ ...deer, rank: 3, herd: 7 }).goalShort, 'Rank 3 · Herd 7/8', 'deer goal counter');
}
// --- sound: every effect is defined, short and quiet, and each turn asks for the right ones ---
{
  const { SFX, sfxLength } = await import('../src/ui/sound/recipes');
  const { turnSounds, MEAL_SFX } = await import('../src/ui/sound/turnSounds');
  for (const [id, voices] of Object.entries(SFX)) {
    if (!voices.length) fail(`sound ${id} has no voices`);
    for (const v of voices) {
      if (!(v.vol > 0 && v.vol <= 0.4)) fail(`sound ${id} is too loud or silent: ${v.vol}`);
      if (!(v.dur > 0)) fail(`sound ${id} has a voice with no length`);
      if (v.wave !== 'noise' && !(v.f?.length && v.f.every((f) => f > 20 && f < 12000))) fail(`sound ${id} has a pitch out of hearing`);
    }
    if (sfxLength(id as keyof typeof SFX) > 3) fail(`sound ${id} runs over 3 seconds`);
  }
  // 2.4.2: every place has its own background sound, and every call in it (and in each season) is short and quiet
  {
    const { PLACE_SOUNDS, SEASON_SOUNDS, SEASONS } = await import('../src/ui/sound/places');
    const { LOC_IDS: ids } = await import('../src/engine');
    for (const id of ids) if (!PLACE_SOUNDS[id]) fail(`place ${id} has no background sound`);
    const scapes = [...Object.entries(PLACE_SOUNDS), ...SEASONS.map((s) => [s, { bed: null, ...SEASON_SOUNDS[s] }] as const)];
    for (const [id, sc] of scapes) {
      for (const L of [...(sc.bed ? [sc.bed] : []), ...sc.loops]) {
        if (!(L.vol > 0 && L.vol <= 0.13)) fail(`${id} has a loop too loud or silent: ${L.vol}`);
        if (!(L.ff > 20 && L.ff < 12000)) fail(`${id} has a loop filtered out of hearing`);
      }
      for (const k of sc.calls) {
        if (!(k.every[0] > 0 && k.every[1] >= k.every[0])) fail(`${id} ${k.name} has no sensible gap`);
        for (let n = 0; n < 20; n++) {
          const vs = k.make();
          if (!vs.length) fail(`${id} ${k.name} makes no sound`);
          for (const v of vs) {
            if (!(v.vol > 0 && v.vol <= 0.06)) fail(`${id} ${k.name} is too loud or silent: ${v.vol}`);
            if ((v.at ?? 0) + v.dur > 3.5) fail(`${id} ${k.name} runs too long`);
            if (v.wave !== 'noise' && !(v.f?.length && v.f.every((f) => f > 20 && f < 12000))) fail(`${id} ${k.name} has a pitch out of hearing`);
          }
        }
      }
    }
  }
  const acc = createAccount();
  eq([acc.settings.sound, acc.settings.music], [true, true], 'sound and music start on');
  eq(normalizeAccount({ version: 3, settings: { actionList: true, classicScene: false } }).settings,
    { actionList: true, classicScene: false, sound: true, music: true, shareStats: true, vibration: true, reduceMotion: false }, 'a 1.5 save gains the sound switches, on');
  const calm: RunState = { ...startRun(acc, 'mouse', {}, [], rollBirth('mouse', 5), 11).run, event: null };
  const rested = act(calm, 'rest');
  eq(rested.report?.actionId, 'rest', 'the turn report names the action taken');
  eq(turnSounds(calm, rested).now[0], 'rest', 'resting sounds like resting');
  const forage = getActions(calm).find((a) => a.id === 'eat')!;
  // 2.3.0: a meal sounds like its food (berries burst, seeds crack); every food look has a sound
  const ate = act(calm, forage.id);
  const sprite = foodDef(ate.report!.target!)!.sprite;
  eq(turnSounds(calm, ate).now[0], MEAL_SFX[sprite], 'foraging sounds like the food eaten');
  for (const f of FOODS) if (!MEAL_SFX[f.sprite]) fail(`${f.id} has no eating sound`);
  eq(turnSounds(calm, calm), { now: [], next: [] }, 'no turn, no sound');
  // a life that ends plays its ending and nothing after
  const dying: RunState = { ...calm, hp: 1, energy: 0, exhaustion: 3 };
  const dead = act(dying, 'forage');
  if (dead.ended?.type === 'death') eq(turnSounds(dying, dead).now.slice(-1), ['death'], 'death plays after the action');
  else fail('the exhausted mouse should collapse');
  // a predator that arrives cries out once its turn shows, not with the result
  let r = calm; let found = false;
  for (let i = 0; i < 60 && !r.ended && !found; i++) {
    const n = act(r, getActions(r).find((a) => !a.disabled && (a.id === 'rest' || a.id === 'hide'))?.id ?? 'rest');
    if (n.event?.kind === 'threat' && n.event.name === n.report?.newEvent) {
      const s = turnSounds(r, n);
      if (!s.next.includes(`threat_${n.event.pred}` as never)) fail('a new predator should sound when its turn shows: ' + JSON.stringify(s));
      found = true;
    }
    r = n;
  }
  if (!found) fail('no predator arrived in 60 turns of the seeded mouse');
  // 1.12.3: every hunter has an arrival sound with a recipe. A missing one (swallow, trout, rival tiger in 1.12.0)
  // broke the game the moment it arrived with sound on.
  const { THREAT_SFX } = await import('../src/ui/sound/turnSounds');
  for (const id of Object.keys(PREDATORS) as (keyof typeof PREDATORS)[]) {
    if (!THREAT_SFX[id] || !SFX[THREAT_SFX[id]]?.length) fail(`predator ${id} has no arrival sound`);
  }
  // and every sound a turn asks for exists, for every species, over many lives
  for (const sp of SPECIES_ORDER) {
    for (let seed = 1; seed <= 40; seed++) {
      let run = startRun(openAllSignatures(openAllSpecies(createAccount())), sp, {}, [], rollBirth(sp, seed), seed * 7919, 'T').run;
      for (let i = 0; i < 80 && !run.ended; i++) {
        const acts = getActions(run).filter((a) => !a.disabled);
        const next = act(run, acts[(seed + i) % acts.length].id);
        const s = turnSounds(run, next);
        for (const id of [...s.now, ...s.next]) if (!SFX[id]?.length) fail(`${sp}: turn asked for sound ${id}, which has no recipe`);
        run = next;
      }
    }
  }
  console.log('1.12.3 sounds ok: every hunter and every turn sound has a recipe');
}

// --- 2.4.0: set pieces, weather and the new sounds ---
{
  const { ARRIVE_PREDS, RESULT_PREDS, pieceAt, pieceMs, pieceSounds } = await import('../src/ui/pixel/piece');
  const { SFX } = await import('../src/ui/sound/recipes');
  const { weatherLook, weatherMood } = await import('../src/ui/pixel/weather');
  const { HUNT_SFX, YOUNG_SFX, LOSS_SFX } = await import('../src/ui/sound/turnSounds');
  // every hunter has an arrival and a result move, so no attack falls back to a plain cut
  for (const id of Object.keys(PREDATORS)) {
    if (!ARRIVE_PREDS.includes(id)) fail(`hunter ${id} has no arrival move`);
    if (!RESULT_PREDS.includes(id)) fail(`hunter ${id} has no result move`);
    for (const outcome of ['safe', 'hurt', 'killed'] as const) {
      const spec = { key: 'k', player: 'deer' as const, result: { pred: id, foe: 'wolf' as const, outcome }, arrive: { pred: id, foe: 'wolf' as const } };
      const ms = pieceMs(spec);
      if (!(ms > 0 && ms <= 4000)) fail(`${id} ${outcome}: the piece runs ${ms} ms`);
      for (const s of pieceSounds(spec)) if (!SFX[s.id]?.length) fail(`${id} ${outcome}: piece sound ${s.id} has no recipe`);
      const end = pieceAt(spec, ms + 1);
      if (outcome === 'killed' && !end.hidePlayer) fail(`${id}: a kill leaves you on the scene`);
    }
  }
  // 2.4.1: one hunter's whole attack (the Test sheet) comes in first, then strikes, with its sounds in that order
  {
    const whole = (pred: string) => ({ key: 'k', player: 'deer' as const, arrive: { pred, foe: 'fox' as const }, result: { pred, foe: 'fox' as const, outcome: 'hurt' as const }, approachFirst: true });
    eq(pieceSounds(whole('fox'))[0], { at: 0, id: 'rustle' }, 'the fox rustles in the grass before it pounces');
    eq(pieceSounds(whole('wolf'))[0], { at: 200, id: 'growl' }, 'the pack growls as it creeps in, before it lunges');
    if (pieceAt(whole('fox'), 300).tail === null) fail('the fox shows its tail in the grass first');
    const sw = whole('swallow');
    if (pieceAt(sw, pieceMs(sw) + 1).hideFoe !== true) fail('the swallows are gone once the attack is over');
    const kill = { ...whole('hawk'), result: { pred: 'hawk', foe: 'hawk' as const, outcome: 'killed' as const } };
    if (pieceAt(kill, 1200).hidePlayer) fail('a hawk takes you only after it has arrived and dived');
    if (!pieceAt(kill, pieceMs(kill) + 1).hidePlayer) fail('a hawk that takes you leaves you gone');
    const hurt = { ...whole('fox'), marks: 'you' as const };
    if (pieceAt(hurt, 300).specks.length) fail('no blood before the fox has struck');
    if (!pieceAt(hurt, pieceMs(hurt) + 1).specks.length) fail('the fox leaves its mark once it has struck');
  }
  // a pack that takes a calf leaves you standing and one fewer in the herd
  const took = pieceAt({ key: 'k', player: 'deer', result: { pred: 'wolf', foe: 'wolf', outcome: 'safe', mateLost: true }, marks: 'mate' }, 5000);
  const youThere = !took.hidePlayer || took.actors.some((x) => x.sprite === 'deer' && x.scale !== 1);
  if (!youThere || took.hideMates !== 1 || !took.specks.length) fail('the pack takes one of the herd and leaves its mark');
  for (const m of [HUNT_SFX, YOUNG_SFX, LOSS_SFX]) for (const id of Object.values(m)) if (id && !SFX[id]?.length) fail(`sound ${id} has no recipe`);
  // a summer Rain Storm thunders; spring and autumn ones are rain only
  eq([weatherLook('rain_storm', 'rain', 1), weatherLook('rain_storm', 'rain', 0), weatherLook('rain_storm', 'rain', 2)], ['storm', 'rain', 'rain'], 'only summer storms thunder');
  eq([weatherLook('mist', 'fair', 0), weatherLook('cold_snap', 'cold', 3), weatherLook(undefined, 'snow', 3), weatherLook(undefined, 'fair', 1)], ['mist', 'cold', 'snow', 'none'], 'weather looks');
  eq([weatherMood('storm'), weatherMood('none', 'still_air'), weatherMood('none')], ['storm', 'still', undefined], 'weather sounds');
  console.log('2.4.0 checks ok: every hunter arrives and strikes on screen, kills and losses leave the scene right, summer storms thunder');
}

// --- v1.6.1: the illustrated map ---
{
  const acc = createAccount();
  const run = startRun(acc, 'mouse', {}, [], rollBirth('mouse', 4), 7).run;
  const m = getView(run).map;
  eq(m.season, 0, 'a new life starts in spring, and the map knows it');
  const { layout } = await import('../src/ui/Minimap');
  const areas = layout(m.nodes, m.paths);
  eq(areas.map((a) => a.id), LOC_IDS, 'every place has an area of land');
  for (const a of areas) {
    if (!a.d.startsWith('M') || !a.d.endsWith('Z')) fail(`${a.id} has no outline`);
    if (a.deco.length < 4) fail(`${a.id} needs something drawn on it, got ${a.deco.length}`);
    for (const d of a.deco) if (d.x < 0 || d.x > 100 || d.y < 0 || d.y > 56) fail(`${a.id} draws off the map at ${d.x},${d.y}`);
  }
  const kinds = (id: string) => new Set(areas.find((a) => a.id === id)!.deco.map((d) => d.k));
  for (const [id, k] of [['deep_pines', 'pine'], ['birch_edge', 'birch'], ['reed_bank', 'reed'], ['windy_ridge', 'peak'], ['sheltered_glen', 'hill'], ['clover_field', 'clover'], ['shallow_ford', 'stone']] as const) {
    if (!kinds(id).has(k)) fail(`${id} should show ${k}`);
  }
  eq(JSON.stringify(layout(m.nodes, m.paths)), JSON.stringify(areas), 'the map is drawn the same way every time');
}

// --- 2.3.0: the tile map ---
{
  const acc = createAccount();
  for (const k of Object.keys(SPECIES)) (acc.unlocked as Record<string, boolean>)[k] = true;
  const { paintMap, plateRect, mapSite, cornerWindow, textW, MAP_W, MAP_H, RING_R, MARK_R } = await import('../src/ui/pixel/mapArt');
  // the food pips only show where the game already says how much food there is: here, and next door from Sight 2
  const seen = (sp: string, tier: number) => {
    const run = { ...startRun(acc, sp as never, {}, [], { ...rollBirth(sp as never, 4), loc: 'open_meadow' }, 9).run, visibilityTier: tier };
    return getView(run);
  };
  for (const [sp, kind] of [['mouse', 'plants'], ['deer', 'plants'], ['wolf', 'prey'], ['hawk', 'prey']] as const) {
    const v1 = seen(sp, 1); const v2 = seen(sp, 2);
    const here = v1.map.nodes.find((n) => n.here)!;
    if (here.food === undefined || here.foodKind !== kind) fail(`${sp}: the map should show ${kind} where you stand`);
    if (v1.map.nodes.some((n) => !n.here && n.food !== undefined)) fail(`${sp}: Sight 1 shows no food next door`);
    if (!v2.map.nodes.some((n) => n.adjacent && n.food !== undefined)) fail(`${sp}: Sight 2 shows food next door`);
    if (v2.map.nodes.some((n) => !n.here && !n.adjacent && n.food !== undefined)) fail(`${sp}: food only shows here and next door`);
    for (const n of v2.map.nodes) if (n.food !== undefined && (n.food < 0 || n.food > 3)) fail(`${sp}: food pips run 0 to 3, got ${n.food}`);
  }
  if (seen('mayfly', 3).map.nodes.some((n) => n.food !== undefined)) fail('mayflies do not eat, so their map shows no food');
  // name plates: inside the map, clear of each other and of every marker, with every mark a place can carry at once
  const run = { ...startRun(acc, 'deer', {}, [], rollBirth('deer', 4), 7).run, visibilityTier: 3 };
  const m = getView(run).map;
  const full = m.nodes.map((n) => ({ ...n, known: true, food: 3, goal: true, exposed: n.biome === 'highlands' }));
  const plates = full.map((n) => [n.id, plateRect(n)!] as const);
  const over = (a: { x: number; y: number; w: number; h: number }, b: typeof a) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  for (const [id, r] of plates) {
    if (r.x < 0 || r.y < 0 || r.x + r.w > MAP_W || r.y + r.h > MAP_H) fail(`${id}: its name plate runs off the map`);
    for (const [id2, r2] of plates) if (id < id2 && over(r, r2)) fail(`${id} and ${id2}: name plates overlap`);
    for (const n of full) {
      const [x, y] = mapSite(n);
      if (over(r, { x: x - RING_R, y: y - RING_R, w: RING_R * 2 + 1, h: RING_R * 2 + 1 }) && n.id !== id) fail(`${id}: its name plate covers the marker of ${n.id}`);
    }
  }
  for (const n of full) {
    const [x, y] = mapSite(n);
    if (x - RING_R < 0 || y - RING_R - 16 < 0 || x + RING_R >= MAP_W) fail(`${n.id}: its marker (and an animal on it) must fit on the map`);
    if (textW(n.name) <= 0) fail(`${n.id}: the pixel font can spell its name`);
  }
  // the same map paints the same picture; fog, season and the animal change it
  const a = paintMap(m, { labels: true, canTravel: true, sprite: 'deer' });
  const b = paintMap(m, { labels: true, canTravel: true, sprite: 'deer' });
  eq(a.px.length, MAP_W * MAP_H, 'the map picture is the full size');
  if (a.px.some((v, i) => v !== b.px[i])) fail('the tile map paints the same way every time');
  const diff = (p: { px: Uint32Array }) => a.px.some((v, i) => v !== p.px[i]);
  if (!diff(paintMap({ ...m, season: 3 }, { labels: true, canTravel: true, sprite: 'deer' }))) fail('winter should change the map');
  if (!diff(paintMap(m, { labels: true, canTravel: true, sprite: null }))) fail('your animal should stand on its place');
  if (!diff(paintMap({ ...m, nodes: m.nodes.map((n) => ({ ...n, known: n.here || n.adjacent })) }, { labels: true, canTravel: true, sprite: 'deer' }))) fail('fog should hide unknown places');
  // 2.3.2 (his design): gold paths with arrows to places you can go; a place with scant food is dimmed; no food marks
  if (!diff(paintMap(m, { labels: true, canTravel: false, sprite: 'deer' }))) fail('places you can go should get a gold path');
  const next = m.nodes.find((n) => n.adjacent && !n.here)!;
  const withFood = (f: number) => paintMap({ ...m, nodes: m.nodes.map((n) => (n.id === next.id ? { ...n, known: true, food: f } : n)) }, { labels: true, canTravel: true, sprite: 'deer' });
  const f0 = withFood(0); const f1 = withFood(1); const f3 = withFood(3);
  if (!f0.px.some((v, i) => v !== f1.px[i])) fail('a place with scant food should be dimmed');
  if (f1.px.some((v, i) => v !== f3.px[i])) fail('food above scant should not change the map (no food marks)');
  // the corner map's window holds you and stays on the map
  for (const n of m.nodes) {
    const nodes = m.nodes.map((o) => ({ ...o, here: o.id === n.id }));
    const w = cornerWindow(nodes);
    const [x, y] = mapSite(n);
    if (w.x < 0 || w.y < 0 || w.x + w.w > MAP_W || w.y + w.h > MAP_H) fail(`corner map at ${n.id} runs off the map`);
    if (x - MARK_R < w.x || x + MARK_R >= w.x + w.w || y - MARK_R - 16 < w.y || y + MARK_R >= w.y + w.h) fail(`corner map at ${n.id} should hold you and your animal`);
  }
  console.log('2.3.0 tile map ok');
}

// --- 2.3.2 (his note on the tiger: "Show the prey on the edge of the screen and Tiger going, then eating and coming
// back"): on a hunt you go out to the prey at the edge, eat it there, and come back; a plant still comes to you ---
{
  const { mealAt, mealMs, PREY_X, AT_PREY_X, MOUTH_X } = await import('../src/ui/pixel/meal');
  const { PLAYER_X, drawScene } = await import('../src/ui/pixel/art');
  const catchM = { key: 'c', sprite: 'deer' as const, kind: 'catch' as const, big: true };
  const missM = { key: 'm', sprite: 'hare' as const, kind: 'miss' as const, big: false };
  const plantM = { key: 'p', sprite: 'berries' as const, kind: 'plant' as const, big: false };
  for (const flyer of [false, true]) {
    const at0 = mealAt(catchM, 0, flyer);
    if (at0.hunter) fail('a hunt starts with you at your spot');
    eq(at0.item?.x, PREY_X, 'the prey starts at the edge of the scene');
    let far = 0;
    for (let t = 0; t <= mealMs('catch'); t += 25) {
      const d = mealAt(catchM, t, flyer);
      if (d.item && d.item.x !== PREY_X) fail('a caught prey stays where it stood');
      if (d.hunter) far = Math.max(far, d.hunter.x);
    }
    eq(far, AT_PREY_X, 'you go all the way to the prey');
    const end = mealAt(catchM, mealMs('catch'), flyer);
    if (end.hunter || end.item) fail('at the end of a catch you are back and the prey is eaten');
    if (!end.specks.length || end.specks.some((sp) => sp.x < PREY_X)) fail('a big kill leaves its specks where it was eaten');
    if (mealAt(missM, 900, flyer).item) fail('a prey that got away is gone');
    if (mealAt(missM, mealMs('miss'), flyer).hunter) fail('after a miss you come back');
    if (!mealAt(missM, 700, flyer).hunter) fail('on a miss you still go after it');
  }
  for (let t = 0; t <= mealMs('plant'); t += 50) {
    const d = mealAt(plantM, t);
    if (d.hunter) fail('you do not move for a plant');
    if (d.item && d.item.x !== MOUTH_X) fail('a plant sits by your mouth');
  }
  if (mealAt(catchM, 400).hunter!.x <= PLAYER_X) fail('you move out toward the prey');
  // while you are away the scene leaves you out, so you are not drawn twice
  const spec = { biome: 'forest', season: 1, place: 'p', player: 'tiger', frame: 0 } as Parameters<typeof drawScene>[0];
  const home = drawScene(spec); const out = drawScene({ ...spec, away: true });
  if (!home.px.some((v, i) => v !== out.px[i])) fail('the scene should leave you out while you are away on a hunt');
  console.log('2.3.2 hunt ok');
}

// --- 2.3.1 (his test note: "I chose the signature ability of the mouse, but it never showed up on the screen after
// being triggered"): every signature that works is on the turn report by name, for the screen, not only in the log ---
{
  const fired = new Set<string>();
  for (const sp of SPECIES_ORDER) {
    const sg = SIGNATURE_OF[sp];
    const name = TRAITS[sg].name;
    for (let seed = 1; seed <= 40; seed++) {
      const acc = createAccount();
      acc.unlocked[sp] = true; acc.livesAs[sp] = 1; acc.traitUses[sg] = 99;
      let run = startRun(acc, sp, {}, [sg], rollBirth(sp, seed), seed * 7 + 1).run;
      for (let g = 0; g < 200 && !run.ended; g++) {
        const a = pickForTrace(run);
        const next = act(run, a.id, a.target);
        const before = run;
        run = next.turnsTaken === run.turnsTaken && !next.ended ? act(run, 'rest') : next;
        const rep = run.report!;
        if ((run as RunState).sigHits) fail('the signature scratch list is never kept on the run');
        const logged = [...rep.resolve, ...rep.arrival].filter((l) => l.startsWith(`${name}: `));
        const onReport = (rep.sigs ?? []).find((x) => x.id === sg);
        if (logged.length && !onReport) fail(`${name} worked (${logged[0]}) but the turn report does not carry it`);
        if (!logged.length && onReport) fail(`${name} is on the report but not in the log`);
        if (!onReport) continue;
        fired.add(sg);
        if (onReport.lines.some((l) => !/^[A-Z+]/.test(l))) fail(`${name}'s lines start with a capital: ${onReport.lines.join(' | ')}`);
        const feed = feedFor(run, () => true);
        const line = feed.find((e) => e.kind === 'sig');
        if (!line || !line.text.startsWith(`${name}: `)) fail(`${name} gets its own line in the feed`);
        if (feed.some((e) => e.kind !== 'sig' && e.kind !== 'act' && e.text.startsWith(`${name}: `))) fail(`${name}'s line shows twice in the feed`);
        if (rep.turn > 0 && !turnSounds(before, run).now.includes('sig')) fail(`${name} working plays its sound`);
      }
    }
  }
  const missing = SPECIES_ORDER.map((sp) => SIGNATURE_OF[sp]).filter((s) => !fired.has(s));
  if (missing.length) fail(`every signature should show on screen when it works; never saw: ${missing.join(', ')}`);
  console.log('2.3.1 signatures on screen ok: all nine reach the turn report, the feed and a sound');
}

// --- v1.7.0: pixel font ---
{
  const { GLYPHS, pixelTextWidth, pixelRuns } = await import('../src/ui/pixel/PixelText');
  for (const [ch, g] of Object.entries(GLYPHS)) if (g.length !== 35 || /[^.#]/.test(g)) fail(`glyph ${ch} should be 5x7`);
  for (const t of ['Mayfly', 'Species', 'Choose a species', 'Settings', 'Codex', 'Account', 'How to play', 'Send feedback', 'Victory', 'A full life?']) {
    for (const ch of t.toUpperCase()) if (ch !== ' ' && !(ch in GLYPHS)) fail(`the pixel font is missing "${ch}" for "${t}"`);
  }
  eq(pixelTextWidth('AB'), 11, 'two letters are 5 wide with a 1 pixel gap');
  if (pixelRuns('I').length === 0) fail('a letter should draw something');
}

// --- 1.8.0: tester feedback. Food bar states, livelier quiet turns, caught resting, the ⏩ shortcut, older saves ---
{
  eq([foodState(100), foodState(30), foodState(29), foodState(15), foodState(14), foodState(0)],
    ['fed', 'fed', 'hungry', 'hungry', 'starving', 'starving'], 'Food bar states');
  eq(SEASON_LEN, 6, 'six turns a season');
  eq([SPECIES.mouse.maxAge, SPECIES.deer.maxAge, SPECIES.wolf.maxAge, SPECIES.tiger.maxAge], [24, 30, 30, 34], 'shorter lives');
  eq([SPECIES.wolf.adultAt, SPECIES.tiger.adultAt], [3, 4], '2.6.4: wolves and tigers grow up 2 turns sooner, for the family life');
  for (const sp of ['mouse', 'deer', 'wolf'] as const) {
    const d = SPECIES[sp];
    if (!(d.adultAt < d.elderAt && d.elderAt < d.maxAge)) fail(`${sp}: life stages out of order`);
  }

  const life = (sp: 'mouse' | 'deer' | 'wolf', seed: number, traits: string[] = []): RunState =>
    ({ ...startRun(createAccount(), sp, {}, traits as any, rollBirth(sp, seed), seed).run, event: null });

  // quiet turns: long runs of nothing happening should be rare now
  {
    let quiet = 0; let turns = 0; let longest = 0;
    for (let seed = 1; seed <= 150; seed++) {
      let r = life('mouse', seed);
      let streak = 0;
      for (let t = 0; t < 20 && !r.ended; t++) {
        r = act(r, r.event?.kind === 'threat' ? 'hide' : t % 2 ? 'rest' : 'forage');
        turns++;
        if (!r.event || r.event.kind === 'quiet') { quiet++; streak++; longest = Math.max(longest, streak); } else streak = 0;
      }
    }
    if (quiet / turns > 0.45) fail(`too many quiet turns: ${Math.round((quiet / turns) * 100)}%`);
    if (longest > 6) fail(`a run of ${longest} quiet turns`);
  }

  // caught resting: a threat on a Rest turn may catch you asleep; then there is no bolting, and Keen Nose always wakes you
  {
    for (const pid of Object.keys(PREDATORS)) {
      const w = wakeChance(life('mouse', 3), PREDATORS[pid as keyof typeof PREDATORS]);
      if (!(w >= 10 && w <= 95)) fail(`wake chance out of range for ${pid}: ${w}`);
    }
    let caught = 0; let woke = 0; let nosed = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const r = act(life('mouse', seed), 'rest');
      if (r.event?.kind === 'threat') {
        const ids = getActions(r).map((a) => a.id);
        if (r.event.caught) {
          caught++;
          if (ids.includes('bolt')) fail('a mouse caught resting cannot bolt');
          if (!r.event.text.includes('wake too late')) fail('the event should say you woke too late');
        } else if (r.event.text.includes('You wake in time')) {
          woke++;
          if (!ids.includes('bolt')) fail('a mouse that wakes in time can still bolt');
        }
      }
      const k = act(life('mouse', seed, ['keen_nose']), 'rest');
      if (k.event?.kind === 'threat') {
        if (k.event.caught) fail('Keen Nose always wakes you');
        if (!k.event.text.includes('keen nose')) fail('the event should credit Keen Nose');
        nosed++;
      }
      // a threat on any other turn never catches you
      const f = act(life('mouse', seed), 'forage');
      if (f.event?.caught) fail('only a rest can be caught out');
    }
    if (!caught || !woke || !nosed) fail(`caught resting should happen both ways: caught ${caught}, woke ${woke}, keen nose ${nosed}`);
    if (CAUGHT_PENALTY <= 0) fail('being caught should cost something');
  }

  // 2.0 / 2.1.0: one tap keeps going. A food from the eat menu plays until Food is full or something needs you;
  // Rest plays its three turns and stops only for a threat. A threat is never answered for you.
  {
    const firstRepeat = (r: RunState) => getActions(r).find((a) => a.id === 'eat')?.foods?.find((o) => !o.disabled && o.repeat)?.id;
    const stops = new Set<string>();
    let throughRoutine = 0;
    for (let seed = 1; seed <= 200; seed++) {
      for (const [id, start] of [['rest', { energy: 15, satiety: 90 }], ['eat', { satiety: 25, energy: 90 }]] as const) {
        const r0 = { ...life(seed % 3 ? 'mouse' : 'deer', seed), safety: 90, ...start };
        const target = id === 'rest' ? 'rest' : firstRepeat(r0);
        if (!target) fail(`seed ${seed}: something on the menu should keep going from one tap`);
        const res = actWhile(r0, id, undefined, target);
        stops.add(res.stop);
        if (!res.steps.length || res.steps.length > WHILE_MAX) fail(`${id}: ${res.steps.length} turns`);
        if (id === 'rest' && res.steps.length > 3) fail('Rest is three turns at most');
        if (res.run !== res.steps[res.steps.length - 1]) fail('the result is the last turn');
        res.steps.forEach((s, i) => {
          if (s.turnsTaken !== r0.turnsTaken + i + 1) fail('one turn per step');
          if (s.report?.actionId !== id) fail(`every step is a ${id}: ${s.report?.actionId}`);
          if (s.report?.threat) fail('the repeat never answers a threat');
          if (i < res.steps.length - 1 && s.event?.kind === 'threat') fail('it stops on a threat');
          if (id === 'rest') return;
          if (i < res.steps.length - 1 && needsPlayer(s.event, id)) fail('it stops on the first event that needs you');
          if (i < res.steps.length - 1 && s.event && s.event.kind !== 'quiet') throughRoutine++;
          // eating never plays on past Food or Energy dropping into the red, or past lost Health
          const prev = i ? res.steps[i - 1] : r0;
          if (i < res.steps.length - 1 && (s.hp < prev.hp || (['satiety', 'energy'] as const).some((m) => prev[m] >= CRITICAL && s[m] < CRITICAL))) fail('it stops when Health is lost or a meter goes red');
        });
        if (res.stop === 'reached') {
          if (id === 'rest' && res.steps.length !== 3) fail('a finished Rest is three turns');
          if (id === 'eat' && res.run.satiety < FOOD_FULL) fail('eating reached means Food is full');
        }
        if (!['reached', 'ended', 'limit'].includes(res.stop) && !res.why.startsWith('Stopped')) fail('an early stop says so: ' + res.why);
        if (res.stop === 'threat' && res.run.event?.kind !== 'threat') fail('a threat stop leaves the threat waiting');
        // the same turns, one at a time, end in the same place: the repeat is only a faster way to play them
        let manual: RunState = r0;
        for (let i = 0; i < res.steps.length; i++) manual = act(manual, id, target);
        eq(manual, res.run, 'the repeat plays exactly the turns you would have played');
      }
    }
    for (const s of ['reached', 'threat']) if (!stops.has(s)) fail(`the repeat should sometimes stop with ${s}`);
    if (throughRoutine < 20) fail(`routine events should play through the repeat (${throughRoutine} did)`);
    // 1.15: what needs you, and what does not
    const ev = (id: string) => { const d = EVENTS.find((e) => e.id === id)!; return { id: d.id, name: d.name, kind: d.kind, pred: d.pred, text: d.text }; };
    for (const id of ['hawk_shadow', 'mate_call', 'carcass']) if (!needsPlayer(ev(id), 'rest') || !needsPlayer(ev(id), 'eat')) fail(`${id} needs you`);
    // 2.1.0: a windfall is a new food on the list, not a stop
    for (const id of ['scent', 'mist', 'rain_storm', 'cold_snap', 'find_seeds', 'quiet_day', 'distant_howl', 'witness_hunt', 'fresh_tracks', 'berries']) {
      if (needsPlayer(ev(id), 'rest')) fail(`${id} is routine`);
    }
    // 2.1.0: a harmless event never met before does not stop a repeat
    for (let seed = 1; seed <= 80; seed++) {
      const r0 = { ...life('mouse', seed), safety: 90, energy: 90, satiety: 20 };
      const t = firstRepeat(r0);
      const res = actWhile(r0, 'eat', () => false, t);
      if ((res.stop as string) === 'new') fail('a new harmless event should not stop a repeat');
      if (res.stop === 'event' && !needsPlayer(res.run.event, 'eat')) fail('an event stop is always one that needs you');
    }
    // eating is not stopped by Energy running low, only by Energy going red; and red asks once
    {
      let wentRed = 0, keptGoing = 0;
      for (let seed = 1; seed <= 120; seed++) {
        const r0 = { ...life('mouse', seed), safety: 90, satiety: 30, energy: 40, event: null };
        const t = firstRepeat(r0);
        const res = actWhile(r0, 'eat', () => true, t);
        if (res.stop === 'warning') {
          wentRed++;
          if (!/Energy is down to \d+/.test(res.why) && !/Food is down to \d+/.test(res.why)) fail('a red stop names the meter: ' + res.why);
          // tapping again while in the red carries on until Health is next lost (or something else needs you)
          const again = actWhile({ ...res.run, event: null }, 'eat', () => true, firstRepeat({ ...res.run, event: null }));
          if (again.stop === 'warning') fail('red asks only once: ' + again.why);
          if (again.steps.length > 1) keptGoing++;
        }
        // a warning (amber) on the other meter never stops it
        res.steps.slice(0, -1).forEach((s) => { if (s.energy < CRITICAL) fail('it should have stopped when Energy went red'); });
      }
      if (!wentRed) fail('eating should sometimes run Energy into the red');
      if (!keptGoing) fail('tapping again in the red should sometimes play more than one turn');
    }
    // Food already full: one ordinary turn. A nap is one turn and never repeats; Rest is three.
    for (let seed = 1; seed <= 20; seed++) {
      const full = { ...life('mouse', seed), satiety: 99, energy: 90, safety: 90, event: null };
      eq(actWhile(full, 'eat', () => true, firstRepeat(full)).steps.length, 1, 'eating when full is one turn');
      eq(actWhile({ ...life('mouse', seed), energy: 80, safety: 90, event: null }, 'rest', () => true, 'nap').stop, 'unavailable', 'a nap is one turn');
      const three = actWhile({ ...life('mouse', seed), energy: 20, safety: 90, event: null }, 'rest', () => true, 'rest');
      if (three.stop !== 'threat' && three.stop !== 'ended' && three.stop !== 'goal' && three.steps.length !== 3) fail(`Rest plays three turns: ${three.stop} ${three.steps.length}`);
    }
    // nursing repeats until the litter is weaned, and does not rest
    {
      let weaned = 0;
      for (let seed = 1; seed <= 60; seed++) {
        const m = { ...life('mouse', seed), age: 12, satiety: 90, energy: 90, safety: 90, loc: 'birch_edge' as const, event: null };
        const nested = act(m, 'breed');
        if (!nested.nest) continue;
        const acts = getActions({ ...nested, event: null });
        if (acts.find((a) => a.id === 'nurse')?.repeat) fail('a plain Nurse is one turn');
        const all = acts.find((a) => a.id === NURSE_ALL);
        if (!all?.repeat || !/until weaned \(3 turns\)/.test(all.label)) fail('Nurse until weaned is an option of its own: ' + all?.label);
        const one = act({ ...nested, event: null }, 'nurse');
        if (one.nest?.turnsLeft !== 2 && one.nest) fail('one Nurse is one turn');
        if (act({ ...nested, event: null }, NURSE_ALL).turnsTaken !== one.turnsTaken) fail('Nurse until weaned, played as one turn, is a Nurse');
        if (one.nest?.turnsLeft === 1 && getActions({ ...one, event: null }).some((a) => a.id === NURSE_ALL)) fail('no Nurse until weaned with one turn left');
        const res = actWhile({ ...nested, event: null }, NURSE_ALL, () => true);
        res.steps.forEach((s, i) => { if (s.report?.actionId !== 'nurse') fail('every step is a nurse'); if (i && s.energy > res.steps[i - 1].energy + 5) fail('nursing does not rest'); });
        if (res.stop === 'reached') { weaned++; if (res.run.nest || !/weaned/.test(res.why)) fail('nursing stops when the litter is weaned: ' + res.why); }
      }
      if (!weaned) fail('nursing should sometimes run all the way to weaning');
    }
    eq(actWhile({ ...life('mouse', 7), energy: 80 }, 'travel').stop, 'unavailable', 'only rest, eating and nursing repeat');
    eq(actWhile({ ...life('mouse', 7), energy: 80 }, 'nurse').stop, 'unavailable', 'a plain Nurse does not repeat');
    // every animal: Rest has its three-turn length, and something to eat repeats (the mayfly only naps and does not eat)
    for (const sp of SPECIES_ORDER) {
      const r = { ...startRun(openAllSignatures(openAllSpecies(createAccount())), sp, {}, [], rollBirth(sp, 5), 5).run, event: null, energy: 30, satiety: 40, safety: 90 };
      const rest = getActions(r).find((a) => a.id === 'rest')!;
      if (sp === 'mayfly') { if (rest.rests) fail('a mayfly only naps'); continue; }
      if (!rest.rests?.some((o) => o.id === 'rest' && !o.disabled)) fail(`${sp}: Rest should have its three-turn length`);
      if (!firstRepeat(r)) fail(`${sp}: something to eat should keep going`);
      const ate = act(r, 'eat', firstRepeat(r));
      if (!ate.ended && !ate.event && !getActions(ate).find((a) => a.id === 'eat_again')?.repeat) fail(`${sp}: the food just eaten has a one-tap again button`);
    }
    const threatened = { ...life('mouse', 7), energy: 20, event: { id: 'fox_stalk', name: 'Fox', text: 'A fox.', kind: 'threat' as const, pred: 'fox' as const } };
    if (getActions(threatened).some((a) => a.repeat)) fail('no repeat during a threat');
  }

  // a mouse that cannot nest is told why and what to do
  {
    const m = { ...life('mouse', 5), age: 10, satiety: 80, energy: 80, loc: 'open_meadow' as const };
    const breed = getActions(m).find((a) => a.id === 'breed')!;
    if (!/^Needs cover · (Clover Field|Birch Edge) is next door$/.test(breed.disabled ?? '') || !/cover/.test(breed.hint!) || !/Clover Field|Birch Edge/.test(breed.hint!)) fail('an open place should say it needs cover and name a place nearby: ' + breed.hint);
    const young = getActions({ ...m, age: 0, loc: 'birch_edge' as const }).find((a) => a.id === 'breed')!;
    if (!/^You need to mature, \d+ turns? away$/.test(young.disabled ?? '') || !/from turn \d+/.test(young.hint!)) fail('a young mouse should say when it can nest: ' + young.hint);
    // the turn a mouse grows up it is told it can nest now, and where
    let r: RunState = { ...life('mouse', 5), age: 0, loc: 'open_meadow' as const, hp: 99, satiety: 90, energy: 90 };
    let grownLine = '';
    for (let i = 0; i < 12 && !grownLine && !r.ended; i++) {
      r = act({ ...r, loc: 'open_meadow' as const, event: null, hp: 99, satiety: 90, energy: 90 }, 'rest');
      grownLine = (r.report?.arrival ?? []).find((l) => l.startsWith('You are mature')) ?? '';
    }
    if (!/can mate/.test(grownLine) || !/Cover needed/.test(grownLine) || !/Clover Field|Birch Edge/.test(grownLine)) fail('growing up should say a mouse can nest and where: ' + grownLine);
    // arriving somewhere with cover says so
    const moved = act({ ...m, event: null }, 'travel', 'birch_edge');
    if (!(moved.report?.resolve ?? []).some((l) => /cover here for a nest/.test(l))) fail('arriving at cover should say a nest is possible');
  }

  // 1.10: the cover rule is taught where a player looks, not only behind the info button
  {
    if (!/only under cover/.test(SPECIES.mouse.goal)) fail('the mouse goal should name the cover rule');
    const m = { ...life('mouse', 5), age: 10, satiety: 80, energy: 80, loc: 'open_meadow' as const, event: null };
    if (!/only under cover/.test(getView(m).goalLine)) fail('the Status goal line should name the cover rule');
    // the travel list says which places a mouse can nest in
    const travel = getActions(m).find((a) => a.id === 'travel')!;
    for (const t of travel.targets!) {
      const want = LOCATIONS[t.id].cover >= 2 ? 'Cover: can nest' : 'Open: no nest';
      if (t.note !== want) fail(`travel note for ${t.id}: ${t.note}`);
    }
    if (getActions({ ...life('deer', 5), event: null }).find((a) => a.id === 'travel')!.targets!.some((t) => t.note)) fail('only a mouse gets nest notes');
    // the map marks known places with cover, for a mouse only
    const nodes = getView(m).map.nodes;
    for (const n of nodes) if (!!n.nest !== (n.known && LOCATIONS[n.id].cover >= 2)) fail(`nest mark on ${n.id}`);
    if (getView({ ...life('deer', 5), event: null }).map.nodes.some((n) => n.nest)) fail('a deer map has no nest marks');
    if (getView({ ...m, litters: 2 }).map.nodes.some((n) => n.nest)) fail('no nest marks once the goal is met');
    // the shortcut stops the turn a mouse grows up, and says where to nest
    const eatOn = (r: RunState) => actWhile(r, 'eat', undefined, getActions(r).find((a) => a.id === 'eat')?.foods?.find((o) => !o.disabled && o.repeat)?.id);
    // (a mouse may grow up on a turn that stops for a threat, so a few lives are tried)
    let res = eatOn({ ...life('mouse', 5), age: 0, loc: 'open_meadow' as const, hp: 99, satiety: 10, energy: 90, event: null });
    for (let seed = 5; seed < 25 && res.stop !== 'grown'; seed++) {
      let young: RunState = { ...life('mouse', seed), age: 0, loc: 'open_meadow' as const, hp: 99, satiety: 10, energy: 90, event: null };
      res = eatOn(young);
      for (let i = 0; i < 12 && res.stop !== 'grown' && !res.run.ended && stageOf(res.run) === 'juvenile'; i++) {
        young = { ...res.run, loc: 'open_meadow' as const, hp: 99, satiety: 10, energy: 90, event: null };
        res = eatOn(young);
      }
    }
    if (res.stop !== 'grown' || !/Cover needed/.test(res.why) || !/Clover Field|Birch Edge/.test(res.why)) fail('the shortcut should stop when a mouse grows up: ' + res.stop + ' ' + res.why);
  }

  // older saves: a life saved under the 8-turn seasons is moved onto the 6-turn calendar once, with its age scaled
  {
    const r = life('deer', 9);
    const old = JSON.parse(JSON.stringify({ ...r, rules: undefined, startOffset: 16, age: 20, birth: r.birth ? { ...r.birth, startOffset: 16 } : r.birth }));
    const n = normalizeRun(old)!;
    eq([n.startOffset, n.age, n.rules], [START_OFFSETS[2], 15, RULES_VERSION], 'an 8-turn-season life moves to the new calendar');
    if (n.birth) eq(n.birth.startOffset, START_OFFSETS[2], 'its birth row moves too');
    const again = normalizeRun(JSON.parse(JSON.stringify(n)))!;
    eq([again.startOffset, again.age], [n.startOffset, n.age], 'a migrated life is not moved twice');
    const elder = normalizeRun(JSON.parse(JSON.stringify({ ...r, rules: undefined, age: 39 })))!;
    if (elder.age >= SPECIES.deer.maxAge) fail('an old life is not ended by the move');
  }
}

// --- 1.9.0: dice notes for the play log ---
{
  const acc = createAccount();
  const born = startRun(acc, 'deer', {}, [], rollBirth('deer', 9), 31).run;
  if (!born.report?.rolls?.some((r) => r.what === 'Event')) throw new Error('the first turn should note its event roll');
  let run = born;
  const seen = new Set<string>();
  for (let i = 0; i < 400 && seen.size < 3; i++) {
    if (run.ended) run = startRun(acc, 'deer', {}, [], rollBirth('deer', 100 + i), 200 + i).run;
    const a = getActions(run).find((x) => !x.disabled && !x.targets)!;
    const before = run.rng;
    run = act(run, a.id);
    for (const r of run.report?.rolls ?? []) {
      seen.add(r.what === 'Event' ? 'event' : r.chance !== undefined && r.detail?.includes(' vs ') ? 'contest' : 'other');
      if (r.chance !== undefined && (r.chance < 0 || r.chance > 100)) throw new Error('a chance should be a percent');
    }
    if (run.turnsTaken && run.rng === before && run.report?.rolls?.length) throw new Error('rolls were noted but none drawn');
  }
  for (const k of ['event', 'contest']) if (!seen.has(k)) throw new Error('no ' + k + ' roll was noted in 400 deer turns');
  // a probe for the shortcut never leaves notes on the real turn
  const r2 = act(born, 'rest');
  if ((r2.report?.rolls ?? []).filter((r) => r.what === 'Event').length !== 1) throw new Error('one turn should note exactly one event roll');
}
console.log('core checks ok: map graph, minimap view, save codes, account and run normalising, mayfly rule, exhaustion, names, pixel art and its sky, card lines, meter warnings, sound, illustrated map, pixel font, 1.8 food bar, quiet turns, caught resting, shortcut, save move, play log rolls');

// ---- 1.11.0: gaps from a playthrough log ----
{
  const { presence, GORGES_FOR_DORMOUSE, NEST_ENERGY } = await import('../src/engine/run');
  if (presence(0) !== 0 || !(presence(2) > presence(1))) fail('only hunters at your place attack, and more of them attack more');
  const acc = createAccount();
  let wolves = 0;
  let healedSilently = 0;
  let nestSaid = false;
  for (let life = 0; life < 80; life++) {
    let run = startRun(acc, 'mouse', {}, [], rollBirth('mouse', 500 + life), 900 + life).run;
    for (let t = 0; t < 40 && !run.ended; t++) {
      const ev = run.event;
      if (ev?.kind === 'threat') {
        if (!run.world.preds.some((p) => p.loc === run.loc && p.id === ev.pred)) fail(`a ${ev.pred} attacked with none at ${run.loc}`);
        if (ev.pred === 'wolf') wolves++;
      }
      const acts = getActions(run).filter((a) => !a.disabled && !a.targets);
      const a = acts.find((x) => x.id === 'breed') ?? acts.find((x) => x.id === 'nurse') ?? acts[(t * 7 + life) % acts.length];
      const before = run;
      run = act(run, a.id);
      const said = [...(run.report?.resolve ?? []), ...(run.report?.arrival ?? [])].join(' ');
      if (a.id === 'breed' && run.nest && !before.nest) { nestSaid = true; if (!/pups are born/.test(said)) fail('nesting should say the pups are born: ' + said); }
      if (run.hp > before.hp && !run.ended && !said.includes('Health +') && !/Rested|Napped/.test(said)) healedSilently++; // 2.1.0: rest shows its gains in the bars only (his call)
    }
  }
  if (!wolves) fail('wolves should sometimes attack a mouse that shares their place');
  if (!nestSaid) fail('no mouse nested in 80 lives');
  if (healedSilently) fail(`${healedSilently} turns gained Health without saying so`);
  // eating past full says so, and three big meals in one life find the dormouse
  {
    let run = startRun(acc, 'mouse', {}, [], rollBirth('mouse', 77), 78).run;
    run = { ...run, event: null, satiety: 99 };
    const fed = act(run, 'forage');
    const said = (fed.report?.resolve ?? []).join(' ');
    if (!/Food \+\d+ \(full\)|Food \+0/.test(said) && fed.satiety >= 100) fail('a meal that fills you should say (full): ' + said);
    const glutton = { ...fed, gorges: GORGES_FOR_DORMOUSE, ended: { type: 'old_age', cause: 'You died of old age.' } } as RunState;
    const out = finishRun(createAccount(), glutton);
    if (!out.account.hiddenFound.dormouse) fail('three gorges in one life should find the dormouse');
    if (finishRun(createAccount(), { ...glutton, gorges: GORGES_FOR_DORMOUSE - 1 }).account.hiddenFound.dormouse) fail('two gorges are not enough');
  }
  // forage words follow what was found, not only what the place has left
  {
    const { forageWords, LOW_ENERGY } = await import('../src/engine/run');
    if (forageWords(20, true, 5) !== 'You eat well' || forageWords(11, true, 2) !== 'A fair meal' || forageWords(8, true, 1.5) !== 'Slim pickings') fail('forage words by amount found');
    if (forageWords(6, true, 0.2) !== 'Only scraps are left') fail('forage words on a stripped place');
    // a low roll at a rich place still reads as a good meal, a high roll at a poor one as slim
    if (forageWords(19, true, 5) !== 'You eat well' || forageWords(9, true, 0.8) !== 'Slim pickings') fail('forage words should match the food, not the roll alone');
    // Energy: a nudge as it drops to LOW_ENERGY, another near empty, and none while it stays high
    let run = { ...startRun(acc, 'mouse', {}, [], rollBirth('mouse', 61), 62).run, event: null, energy: LOW_ENERGY + 6 } as RunState;
    run = { ...run, world: { ...run.world, preds: [] } };
    const said = (r: RunState) => [...(r.report?.resolve ?? []), ...(r.report?.arrival ?? [])].join(' ');
    const r1 = act(run, 'forage');
    if (r1.energy > LOW_ENERGY || !said(r1).includes('Energy low (')) fail('dropping to low Energy should say so: ' + said(r1));
    const r2 = act({ ...r1, event: null }, 'forage');
    if (r2.energy > LOW_ENERGY / 2 || !said(r2).includes('Energy nearly gone (')) fail('nearing empty should say so: ' + Math.round(r2.energy) + ' ' + said(r2));
    const high = act({ ...run, energy: 80 }, 'forage');
    if (/Energy (low|nearly gone) \(/.test(said(high))) fail('no Energy nudge while it is high');
  }
  console.log('1.11.0 checks ok: hunters present, wolves on mice, healing said, nest energy said, (full), dormouse, forage words, Energy nudges');
}

// ---- 1.9.2: phone app helpers stay out of the way on the website ----
{
  const native = await import('../src/ui/native');
  if (native.isNativeApp()) throw new Error('outside the phone apps isNativeApp must be false');
  const { saveBackend } = await import('../src/ui/saveBackend');
  if (saveBackend().name !== 'web') throw new Error('outside the phone apps saves must use the web backend');
  native.celebrateBuzz(); // no navigator here: must not throw
  console.log('phone app helpers ok on the web');
}

// ---- 1.12.0: eight species. Each new species' own rules, its goal, its unlock, and old saves ----
{
  const E = await import('../src/engine/run');
  const { SPECIES_ORDER } = await import('../src/engine/data');
  const M = await import('../src/engine/meta');
  eq(SPECIES_ORDER.length, 9, 'nine species (the hawk since 1.18)');
  for (const sp of SPECIES_ORDER) {
    const d = SPECIES[sp];
    if (!(d.adultAt < d.elderAt && d.elderAt < d.maxAge)) fail(`${sp}: life stages out of order`);
    if (!d.group) fail(`${sp}: no group`);
  }
  eq(SPECIES_ORDER.filter((s) => SPECIES[s].group === 'regular').length, 4, 'four wild animals');
  eq(SPECIES_ORDER.filter((s) => SPECIES[s].group === 'predator').length, 3, 'three predators');
  eq(SPECIES_ORDER.filter((s) => SPECIES[s].group === 'hidden').length, 2, 'two hidden species');
  const fresh = createAccount();
  eq(SPECIES_ORDER.filter((s) => fresh.unlocked[s]), ['mouse', 'deer'], 'only mouse and deer open at the start');
  const life = (sp: (typeof SPECIES_ORDER)[number], seed: number): RunState => {
    const a = createAccount(); a.unlocked[sp] = true;
    const r = startRun(a, sp, {}, [], rollBirth(sp, seed), seed).run;
    return { ...r, event: null, world: { ...r.world, preds: [] } };
  };
  const ids = (r: RunState) => getActions(r).map((a) => a.id);
  const ok = (r: RunState, id: string) => !!getActions(r).find((a) => a.id === id && !a.disabled);
  const grown = (r: RunState): RunState => ({ ...r, age: SPECIES[r.species].adultAt + 2 });

  // every new species plays a whole life without throwing, and its view has a goal line
  for (const sp of SPECIES_ORDER) {
    for (let seed = 1; seed <= 40; seed++) {
      let r = life(sp, seed);
      for (let t = 0; t < 60 && !r.ended; t++) {
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts[(seed + t) % acts.length];
        r = act(r, a.id, a.targets?.[0]?.id);
      }
      if (!getView(r).goalLine) fail(`${sp}: no goal line`);
    }
  }
  // the mayfly is born in spring or summer, eats nothing and tells the time of day
  for (let seed = 1; seed <= 60; seed++) {
    if (rollBirth('mayfly', seed).startOffset > 6 || rollBirth('dormouse', seed).startOffset > 6) fail('mayfly and dormouse are born in spring or summer');
  }
  {
    let r = life('mayfly', 5);
    if (ids(r).includes('forage')) fail('a mayfly has no forage');
    if (getView(r).seasonName !== 'Morning') fail('a mayfly starts in the morning');
    r = { ...r, age: E.DUSK, loc: 'shallow_ford' };
    if (!ok(r, 'swarm')) fail('the swarm rises at dusk over the river: ' + JSON.stringify(getActions(r).find((a) => a.id === 'swarm')));
    if (ok({ ...r, loc: 'birch_edge' }, 'swarm')) fail('no swarm away from the river');
    if (ok({ ...r, age: E.DUSK - 1 }, 'swarm')) fail('no swarm before dusk');
    const laid = act({ ...r, mated: true }, 'lay');
    if (laid.ended?.type !== 'win') fail('laying eggs wins');
    const night = act({ ...r, age: SPECIES.mayfly.maxAge - 1 }, 'rest');
    if (night.ended?.type !== 'old_age' || !night.ended.cause.includes('one day')) fail('night ends a mayfly\'s day');
  }
  // the dormouse stores fat past full and sleeps through to spring on it
  {
    let r = life('dormouse', 7);
    r = { ...r, satiety: 95, fat: 0 };
    const fed = act({ ...r, world: { ...r.world, food: { ...r.world.food, [r.loc]: 6 } } }, 'forage');
    if (!((fed.fat ?? 0) > 0)) fail('eating past full stores fat');
    const autumn = { ...grown(r), startOffset: 12, age: 7, loc: 'deep_pines', fat: 100 } as RunState;
    if (!ok(autumn, 'hibernate')) fail('a fat dormouse can hibernate in autumn under cover');
    if (ok({ ...autumn, fat: 10 }, 'hibernate')) fail('too thin to hibernate');
    if (ok({ ...autumn, loc: 'open_meadow' }, 'hibernate')) fail('no hibernating in the open');
    if (ok({ ...autumn, startOffset: 0, age: 7 }, 'hibernate')) fail('no hibernating in summer');
    const slept = act(autumn, 'hibernate');
    if (slept.ended?.type !== 'win') fail('a well-fed sleeper in deep cover wakes in spring');
    const thin = act({ ...autumn, fat: E.FAT_TO_SLEEP }, 'hibernate');
    if (thin.ended?.type !== 'death') fail('a sleeper whose fat runs out never wakes');
  }
  // 2.6.2 (his ask): who is with a wolf follows its life, and the deer hunt says so. The pack only while home,
  // alone after leaving, the mate once paired, the pups once born; a tigress's cubs at the den and on hunts.
  {
    const a = createAccount(); a.unlocked.wolf = true; a.unlocked.tiger = true;
    const w0 = startRun(a, 'wolf', {}, [], rollBirth('wolf', 5), 5, undefined, 'female').run;
    const at = (r: RunState, breed: RunState['breed']) => ({ ...r, breed });
    const label = (r: RunState) => foodLabel(r, foodDef('pack_deer')!);
    const co = (r: RunState) => { const c = companyOf(r); return `${c.pack}/${c.mate ? 1 : 0}/${c.young}`; };
    const want: [RunState['breed'], string, string][] = [
      [{ stage: 'home' }, '3/0/0', 'Hunt deer with the pack'],
      [{ stage: 'alone' }, '0/0/0', 'Hunt a deer alone'],
      [{ stage: 'paired' }, '0/1/0', 'Hunt deer with your mate'],
      [{ stage: 'carrying', left: 2 }, '0/1/0', 'Hunt deer with your mate'],
      [{ stage: 'den', left: 2, loc: w0.loc, young: 4 }, '0/1/4', 'Hunt deer with your mate and pups'],
      [{ stage: 'den', left: 2, loc: LOC_IDS.find((id) => id !== w0.loc)!, young: 4 }, '0/0/0', 'Hunt a deer alone'],
      [{ stage: 'teach', hunts: 0, young: 3 }, '0/1/3', 'Hunt deer with your mate and pups'],
    ];
    for (const [b, c, l] of want) {
      const r = at(w0, b);
      if (co(r) !== c) fail(`wolf ${b!.stage}: company ${co(r)}, want ${c}`);
      if (label(r) !== l) fail(`wolf ${b!.stage}: hunt reads "${label(r)}", want "${l}"`);
    }
    if (co({ ...w0, breed: undefined }) !== '3/0/0') fail('a wolf saved before 2.6.0 still runs with its pack');
    const menu = foodMenu({ ...at(w0, { stage: 'alone' }), event: null, world: { ...w0.world, deer: Object.fromEntries(Object.keys(w0.world.deer).map((k) => [k, 3])) } });
    if (menu.find((o) => o.id === 'pack_deer')?.label !== 'Hunt a deer alone') fail('the food menu should say the lone wolf hunts alone');
    const t0 = startRun(a, 'tiger', {}, [], rollBirth('tiger', 9), 9, undefined, 'female').run;
    if (co(t0) !== '0/0/0') fail('a tigress starts alone');
    if (co(at(t0, { stage: 'den', left: 2, loc: t0.loc, young: 2 })) !== '0/0/2') fail('a tigress at her den is with her cubs');
    if (co(at(t0, { stage: 'teach', hunts: 0, young: 2 })) !== '0/0/2') fail('a teaching tigress has her cubs with her');
    const m0 = startRun(a, 'tiger', {}, [], rollBirth('tiger', 9), 9, undefined, 'male').run;
    if (co(m0) !== '0/0/0') fail('a male tiger is always alone');
    console.log('2.6.2 company and hunt words ok');
  }
  // the tiger (2.6.0): a tigress marks, calls a mate, carries, dens in thick cover, nurses, then teaches on two kills;
  // a male marks two places away from his mother's ground, keeps them fresh, and courts two tigresses
  {
    const a = createAccount(); a.unlocked.tiger = true;
    const she0 = startRun(a, 'tiger', {}, [], rollBirth('tiger', 9), 9, undefined, 'female').run;
    let r: RunState = { ...grown(she0), event: null, world: { ...she0.world, preds: [] } };
    if (r.sex !== 'female' || r.breed) fail('a tigress starts with no family');
    if ((r.territory ?? []).length !== 0) fail('a tiger is born with no territory');
    r = { ...r, satiety: 90, energy: 90 };
    if (ok(r, 'mate')) fail('no calling for a mate before a territory');
    r = act(r, 'mark');
    if ((r.territory ?? []).length !== 1) fail('marking makes a territory');
    r = { ...r, event: null, satiety: 90, energy: 90, cooldown: 0 };
    if (!ok(r, 'mate')) fail('a tigress in her territory can call for a mate');
    const away = LOC_IDS.find((id) => !(r.territory ?? []).includes(id))!;
    if (ok({ ...r, loc: away }, 'mate')) fail('calling must be in the territory');
    let calls = 0;
    while (!r.breed && calls++ < 40) r = act({ ...r, event: null, satiety: 90, energy: 90, hp: 50, cooldown: 0 }, 'mate');
    if (r.breed?.stage !== 'carrying') fail('a male who answers leaves her carrying cubs');
    for (let k = 0; k < 6 && r.breed?.stage === 'carrying'; k++) r = act({ ...r, event: null, satiety: 90, energy: 90, hp: 50 }, 'rest');
    if (r.breed?.stage !== 'ready') fail('after carrying, the cubs are ready to come');
    const open = LOC_IDS.find((id) => LOCATIONS[id].cover < 3)!;
    const thick = LOC_IDS.find((id) => LOCATIONS[id].cover >= 3)!;
    if (ok({ ...r, loc: open }, 'den')) fail('no den in the open');
    r = act({ ...r, loc: thick, event: null, satiety: 90, energy: 90 }, 'den');
    if (r.breed?.stage !== 'den' || !(r.breed.young! > 0)) fail('a den in thick cover brings the cubs');
    // wild dogs at the den: standing ground or moving the cubs
    const dogs = { ...r, event: { id: 'dholes_den', name: 'Wild dogs', kind: 'threat', pred: 'dholes', text: '' } } as RunState;
    if (!ids(dogs).includes('fight') || !ids(dogs).includes('submit')) fail('wild dogs at the den: stand your ground or move the cubs');
    const to = E.denMoveTo(dogs);
    if (to) {
      const moved = act(dogs, 'submit');
      if (moved.breed?.loc !== to || moved.loc !== to) fail('moving the cubs takes the den next door');
      if ((moved.breed?.left ?? 0) !== (r.breed!.left ?? 0) + 1) fail('a moved den takes a turn more of nursing');
    }
    for (let k = 0; k < 6 && r.breed?.stage === 'den'; k++) r = act({ ...r, event: null, satiety: 90, energy: 90, hp: 50 }, 'tend');
    if (r.breed?.stage !== 'teach') fail('nursing ends in lessons');
    if (r.ended) fail('nursing alone does not win');
    // a tigress's 'wild dogs' never come to a male or away from the den
    const male0 = startRun(a, 'tiger', {}, [], rollBirth('tiger', 9), 9).run;
    if (male0.sex !== 'male') fail('a tiger with no sex picked is a male (old saves)');
    let m: RunState = { ...grown(male0), event: null, world: { ...male0.world, preds: [] }, satiety: 90, energy: 90 };
    if (ok(m, 'mark')) fail('a male does not mark his mother\'s ground');
    const p1 = LOC_IDS.find((id) => id !== m.loc)!;
    const p2 = LOC_IDS.find((id) => id !== m.loc && id !== p1)!;
    m = act({ ...m, loc: p1 }, 'mark');
    m = act({ ...m, loc: p2, event: null, satiety: 90, energy: 90 }, 'mark');
    if ((m.territory ?? []).length !== 2) fail('a male holds two places');
    if (ok({ ...m, event: null, scent: undefined }, 'court')) fail('no courting without a tigress\'s scent');
    let fathered = 0;
    for (let k = 0; k < 60 && !m.ended; k++) {
      m = { ...m, event: null, satiety: 90, energy: 90, hp: 50, cooldown: 0, scent: { loc: m.loc, left: 3 } };
      const before = m.litters;
      m = act(m, 'court');
      if (m.litters > before) fathered++;
    }
    if (m.ended?.type !== 'win' || fathered !== 2) fail('two litters fathered win for a male tiger: ' + JSON.stringify(m.ended));
    // marks fade when he stays away, once both are held
    let f: RunState = { ...m, ended: null, territory: [p1, p2], marks: { [p1]: 0, [p2]: 0 }, age: 20, loc: p2, litters: 0, event: null };
    f = act({ ...f, satiety: 90, energy: 90 }, 'rest');
    if ((f.territory ?? []).includes(p1)) fail('a mark not walked for a long time fades');
    if (!(f.territory ?? []).includes(p2)) fail('the mark he stands on stays');
  }
  // the moose: the rut only in autumn, two wins in one autumn; it swims to escape wolves at the river
  {
    const r = { ...grown(life('moose', 4)), startOffset: 6, age: 8, satiety: 90, energy: 90 } as RunState;
    if (!ok(r, 'rut')) fail('a grown moose can rut in autumn');
    if (ok({ ...r, startOffset: 0 }, 'rut')) fail('no rut in summer');
    if (E.progressOf({ ...r, standing: 1 }) !== 0.5) fail('one rut win is half way');
    const threat = { ...r, loc: 'shallow_ford', event: { id: 'wolf_moose', name: 'Wolves', kind: 'threat', pred: 'wolf', text: '' } } as RunState;
    if (!ids(threat).includes('swim')) fail('a moose at the river can swim from wolves');
    if (ids({ ...threat, loc: 'birch_edge' }).includes('swim')) fail('no swimming away from the river');
  }
  // the hare: young anywhere, leverets left behind are not abandoned
  {
    let r = { ...grown(life('hare', 3)), loc: 'open_meadow', satiety: 90, energy: 90 } as RunState;
    if (!ok(r, 'breed')) fail('a hare can have young in the open');
    r = act(r, 'breed');
    if (!r.nest) fail('leverets are born');
    const moved = act({ ...r, event: null, energy: 90 }, 'travel', 'clover_field');
    if (!moved.nest) fail('a hare that travels does not abandon its leverets');
    if (ok({ ...moved, event: null }, 'nurse')) fail('a hare feeds its leverets only where they lie');
    if (ok({ ...moved, event: null }, NURSE_ALL)) fail('nor all the turns at once');
    const all = getActions({ ...r, event: null }).find((a) => a.id === NURSE_ALL);
    if (!all?.repeat || !/^Feed the leverets until weaned \(4 turns\)$/.test(all.label)) fail('a hare can feed its leverets until weaned: ' + all?.label);
    const fed = actWhile({ ...r, event: null, energy: 90, satiety: 90, safety: 90 }, NURSE_ALL, () => true);
    if (fed.steps.some((s) => s.report?.actionId !== 'nurse')) fail('every step feeds the leverets');
    if (fed.stop === 'reached' && (fed.run.nest || fed.steps.length !== 4)) fail('four feeds wean the leverets');
  }
  // unlocks: hare from a mouse win, moose from Deer mastery 2, tiger from a wolf win; found hidden species are playable
  {
    const base = createAccount();
    const won = (sp: 'mouse' | 'wolf'): RunState => ({ ...life(sp, 2), ended: { type: 'win', cause: 'test' } });
    const a1 = M.finishRun(base, won('mouse')).account;
    if (!a1.unlocked.hare || a1.gp.hare !== SPECIES.hare.startGp) fail('a mouse win opens the hare');
    const nearly = { ...base, mastery: { ...base.mastery, deer: 79 } };
    const a2 = M.finishRun(nearly, { ...life('deer', 2), age: 1, ended: { type: 'death', cause: 'test' } }).account;
    if (!a2.unlocked.moose) fail('Deer mastery level 2 opens the moose');
    const a3 = M.finishRun({ ...base, unlocked: { ...base.unlocked, wolf: true } }, won('wolf')).account;
    if (!a3.unlocked.tiger) fail('a wolf win opens the tiger');
    const a4 = M.finishRun(base, { ...life('mouse', 2), rests: 0, ended: { type: 'death', cause: 'test' } }).account;
    if (!a4.unlocked.mayfly || !a4.hiddenFound.mayfly) fail('finding the mayfly makes it playable');
    const old = M.normalizeAccount({ version: 4, unlocked: { mouse: true, deer: true, wolf: false }, hiddenFound: { mayfly: false, dormouse: true } });
    if (!old.unlocked.dormouse || old.gp.dormouse !== SPECIES.dormouse.startGp) fail('an old save with the dormouse found can play it');
    if (old.unlocked.hare || old.unlocked.tiger) fail('an old save opens only what it earned');
  }
  // old mouse, deer and wolf lives load as before; a new species' extra fields are checked on load
  {
    const t = life('tiger', 5);
    const back = E.normalizeRun(JSON.parse(JSON.stringify({ ...t, territory: ['deep_pines', 'nowhere', 'deep_pines'] })));
    eq(back?.territory, ['deep_pines'], 'territory cleaned on load');
    const m = E.normalizeRun(JSON.parse(JSON.stringify({ ...life('mouse', 5), fat: 9 })));
    if (m && 'fat' in m) fail('a mouse carries no fat');
  }
  console.log('1.12.0 checks ok: 8 species in 3 groups, mayfly day, dormouse sleep, tiger territory, moose rut, hare leverets, unlocks, saves');
}

// ---- 1.14.0: the Goal sheet (stages and what is in the way), and the young ----
{
  const { SPECIES_ORDER } = await import('../src/engine/data');
  const { goalDetail } = await import('../src/engine/goal');
  const M = await import('../src/engine/meta');
  const life = (sp: (typeof SPECIES_ORDER)[number], seed: number): RunState => {
    const a = createAccount(); a.unlocked[sp] = true;
    return startRun(a, sp, {}, [], rollBirth(sp, seed), seed).run;
  };
  // the action that moves the stage you are on forward, if there is one
  const goalAction = (r: RunState): string | null => {
    switch (r.species) {
      case 'mouse': return r.litters >= 2 ? null : r.nest ? 'nurse' : 'breed';
      case 'hare': return r.litters >= 1 ? null : r.nest ? 'nurse' : 'breed';
      case 'hawk': return r.litters >= 1 ? null : r.nest ? 'nurse' : 'breed';
      case 'tiger': return (r.territory ?? []).length ? 'mate' : 'mark';
      case 'moose': return 'rut';
      case 'mayfly': return r.mated ? 'lay' : 'swarm';
      case 'dormouse': return 'hibernate';
      case 'deer': return r.rank > 1 ? 'vie' : null;
      case 'wolf': return 'challenge';
    }
    return null;
  };
  let checked = 0;
  for (const sp of SPECIES_ORDER) {
    for (let seed = 1; seed <= 30; seed++) {
      let r = life(sp, seed);
      for (let t = 0; t < 60 && !r.ended; t++) {
        const g = goalDetail(r);
        if (!g.goal) fail(`${sp}: no goal text`);
        if (g.steps.filter((s) => s.state === 'now').length !== 1) fail(`${sp}: the Goal sheet should mark exactly one stage as now`);
        const threat = r.event?.kind === 'threat';
        if (threat && !g.blockers[0]?.includes('Deal with it first')) fail(`${sp}: a threat comes first on the Goal sheet`);
        const id = goalAction(r);
        const a = id ? getActions(r).find((x) => x.id === id) : undefined;
        if (!threat && a) {
          if (a.disabled && !g.blockers.length) fail(`${sp} turn ${r.age + 1}: ${id} is greyed (${a.disabled}) but the Goal sheet names nothing in the way`);
          if (!a.disabled && g.blockers.length && !g.outOfReach && sp !== 'dormouse') fail(`${sp} turn ${r.age + 1}: ${id} can be done but the Goal sheet says: ${g.blockers.join(' | ')}`);
          if (!a.disabled && !g.blockers.length && !g.next) fail(`${sp}: nothing in the way, so the Goal sheet should say what to do next`);
          checked++;
        }
        // play on: the goal action when it can be done, else something sensible
        const acts = getActions(r).filter((x) => !x.disabled);
        const pick = acts.find((x) => x.id === id) ?? acts.find((x) => x.id === 'hide' || x.id === 'fight')
          ?? (r.energy < 40 ? acts.find((x) => x.id === 'rest') : undefined)
          ?? acts.find((x) => x.id === 'forage' || x.id === 'hunt_small' || x.id === 'stalk') ?? acts[0];
        r = act(r, pick.id, pick.targets?.[0]?.id);
      }
      const end = goalDetail(r);
      if (r.ended && (end.steps.length || !end.next)) fail(`${sp}: an ended life shows only how it ended`);
    }
  }
  if (checked < 500) fail('too few Goal sheet checks: ' + checked);
  // a dormouse in autumn with too little fat to reach spring is warned, though the button is open
  {
    const d = life('dormouse', 3);
    const autumn = ((12 - d.startOffset) % 24 + 24) % 24 + 1;
    const g = goalDetail({ ...d, age: autumn, loc: 'deep_pines', fat: 25, event: null });
    if (!g.blockers.some((b) => b.includes('Fat to reach spring'))) fail('a thin dormouse in autumn is told it would not wake');
  }
  // a deer whose herd is under 6 is told plainly that this life cannot reach the goal
  {
    const g = goalDetail({ ...life('deer', 2), age: 8, rank: 1, herd: 5, event: null });
    if (!g.outOfReach) fail('a deer with 5 in the herd cannot reach the goal');
  }

  // the young: born and weaned on the card, kept for the end screen
  {
    let r = { ...life('mouse', 4), age: 8, loc: 'clover_field', satiety: 90, energy: 90, event: null, world: { ...life('mouse', 4).world, preds: [] } } as RunState;
    r = act(r, 'breed');
    if (r.report?.young?.moment !== 'born' || r.report.young.kind !== 'pups' || r.report.young.count !== r.nest?.pups) fail('the birth card shows the pups');
    eq(r.young?.length, 1, 'one litter recorded');
    for (let i = 0; i < 3 && r.nest; i++) r = act({ ...r, event: null, satiety: 90, energy: 90 }, 'nurse');
    if (r.report?.young?.moment !== 'weaned') fail('the weaning card shows the young');
    if (r.young?.[0].raised !== r.report?.young?.count) fail('weaned pups counted as raised');
    if (act({ ...r, event: null }, 'rest').report?.young) fail('an ordinary turn has no young on its card');
    const done = M.finishRun(createAccount(), { ...r, ended: { type: 'win', cause: 'test' } }).report;
    eq(done.young?.length, 1, 'the end screen gets the litters');
    // old saves and bad records load cleanly
    const back = normalizeRun(JSON.parse(JSON.stringify({ ...r, young: [{ kind: 'pups', born: 3, place: 'x', turn: 2 }, null, { born: 'many' }], youngNote: { x: 1 } })));
    eq(back?.young?.length, 1, 'bad young records dropped on load');
    if (back && 'youngNote' in back) fail('the card note is never saved');
  }
  {
    // a tiger's cubs, 2 to 4, without touching the dice
    let t = { ...life('tiger', 6), age: 9, territory: ['deep_pines'], loc: 'deep_pines', satiety: 90, energy: 90, cooldown: 0, event: null } as RunState;
    let born = 0;
    for (let i = 0; i < 12 && t.litters < 3 && !t.ended; i++) {
      t = act({ ...t, event: null, satiety: 90, energy: 90, cooldown: 0, world: { ...t.world, preds: [] } }, 'mate');
      if (t.report?.young) { born++; const c = t.report.young.count; if (c < 2 || c > 4 || t.report.young.kind !== 'cubs') fail('a tiger litter is 2 to 4 cubs'); }
    }
    if (born !== (t.young?.length ?? 0) || born !== t.litters) fail('each mating records one litter of cubs');
  }
  console.log(`1.14.0 checks ok: Goal sheet agrees with the actions (${checked} turns), young on the card and the end screen, saves`);
}

// ---- 1.18.0: the hawk, the first animal that flies ----
{
  const E = await import('../src/engine/run');
  const M = await import('../src/engine/meta');
  const { goalDetail } = await import('../src/engine/goal');
  const { threatsAt } = await import('../src/engine/world');
  const hawk = (seed: number, over: Partial<RunState> = {}): RunState => {
    const a = createAccount(); a.unlocked.hawk = true;
    const r = startRun(a, 'hawk', {}, [], rollBirth('hawk', seed), seed).run;
    return { ...r, event: null, world: { ...r.world, preds: [] }, satiety: 90, energy: 90, ...over } as RunState;
  };
  const { seasonAt } = await import('../src/engine/world');
  const springAge = (r: RunState) => { for (let k = 6; k < 60; k++) if (seasonAt(r.startOffset, k) === 0) return k; return 6; };
  // flight: one move reaches every place within two paths, and costs less than walking next door
  {
    const r = hawk(1, { loc: 'open_meadow' });
    const t = getActions(r).find((a) => a.id === 'travel')!;
    if (t.label !== 'Fly') fail('a hawk flies');
    const far = (t.targets ?? []).map((x) => x.id).filter((id) => !LOCATIONS.open_meadow.adj.includes(id));
    if (!far.length) fail('a hawk reaches places two paths away');
    const went = act(r, 'travel', far[0]);
    if (went.loc !== far[0]) fail('a hawk lands two paths away in one move');
    const mouseT = getActions({ ...r, species: 'mouse' } as RunState).find((a) => a.id === 'travel')!;
    if ((mouseT.targets ?? []).some((x) => far.includes(x.id))) fail('a mouse still walks next door only');
    if (!getView(r).map.nodes.some((n) => n.id === far[0] && n.adjacent)) fail('the map lets a hawk tap a place two paths away');
  }
  // soaring: no ground hunter can reach it, it sees everything, and the next dive is better aimed
  {
    const r = act(hawk(2, { loc: 'open_meadow' }), 'soar');
    if (!r.aloft || !r.trackBonus) fail('soaring keeps the hawk aloft and aims its next dive');
    if (r.event?.kind !== 'threat' && getView(r).safety < 95) fail('a soaring hawk is safe from the ground');
    for (let seed = 1; seed <= 60; seed++) {
      const fox = { ...hawk(seed, { loc: 'open_meadow', age: 10 }) };
      const up = act({ ...fox, world: { ...fox.world, preds: [{ id: 'fox' as const, loc: 'open_meadow' }] } }, 'soar');
      if (up.event?.kind === 'threat' && up.event.pred === 'fox') fail('no fox reaches a soaring hawk');
    }
    const after = act({ ...r, event: null }, 'rest');
    if (after.aloft) fail('landing ends the soar');
    if (E.normalizeRun(JSON.parse(JSON.stringify({ ...life0('mouse'), aloft: true })))?.aloft) fail('only a hawk can be aloft');
  }
  // threats: only the fox on the map; the rival hawk and the crows come as events; taking to the air is the escape
  {
    const w = hawk(3).world;
    const world = { ...w, preds: [{ id: 'fox' as const, loc: 'open_meadow' }, { id: 'hawk' as const, loc: 'open_meadow' }, { id: 'wolf' as const, loc: 'open_meadow' }] };
    eq(threatsAt(world, 'open_meadow', 'hawk'), ['fox'], 'a hawk fears only the fox on the map');
    const ev = EVENTS.find((e) => e.id === 'rival_hawk')!;
    const r = hawk(3, { age: 10, event: { id: ev.id, name: ev.name, text: ev.text, kind: 'threat', pred: 'rival_hawk' } as any });
    const ids = getActions(r).map((a) => a.id);
    for (const id of ['bolt', 'fight', 'submit']) if (!ids.includes(id)) fail(`a hawk facing a rival can ${id}`);
    if (!getActions(r).find((a) => a.id === 'bolt')?.label) fail('the escape has a label');
    for (const e of EVENTS.filter((x) => x.species?.includes('hawk'))) if (e.species!.length !== 1) fail(`${e.id} is the hawk's alone`);
  }
  // the goal: a nest high up in spring or summer, then feeds until the chicks fledge, then the win
  {
    const base = hawk(4);
    const age = springAge(base);
    let r = { ...base, age, loc: 'open_meadow' } as RunState;
    const low = getActions(r).find((a) => a.id === 'breed');
    if (!low?.disabled?.startsWith('Needs a tall tree')) fail('a hawk cannot nest on open ground: ' + low?.disabled);
    if (!goalDetail(r).blockers.some((b) => b.includes('No high places'))) fail('the Goal sheet says why');
    r = act({ ...r, loc: 'deep_pines' }, 'breed');
    if (!r.nest || r.report?.young?.kind !== 'chicks') fail('a hawk nests high and its chicks hatch');
    const all = getActions({ ...r, event: null }).find((a) => a.id === NURSE_ALL);
    if (!all?.repeat || !/^Feed the chicks until they fledge/.test(all.label)) fail('a hawk can feed until they fledge: ' + all?.label);
    const feeds = r.nest!.turnsLeft;
    for (let i = 0; i < feeds && r.nest && !r.ended; i++) {
      const before = r.satiety;
      r = act({ ...r, event: null, energy: 90, satiety: Math.max(r.satiety, 60), world: { ...r.world, preds: [] } }, 'nurse');
      if (r.nest && r.satiety >= Math.max(before, 60)) fail('feeding the chicks shares your food');
    }
    if (r.litters !== 1 || r.report?.young?.moment !== 'weaned') fail('the chicks fledge after their feeds');
    if (r.ended?.type !== 'win') fail('fledged chicks win the hawk its life');
  }
  // the unlock: a full Hawk entry in the codex; an old save already full gets the hawk on load
  {
    const base = createAccount();
    if (base.unlocked.hawk) fail('the hawk starts locked');
    const full = { ...base, codex: { ...base.codex, hawk: 100 } };
    const a = M.finishRun(full, { ...life0('mouse'), ended: { type: 'death', cause: 'test' } }).account;
    if (!a.unlocked.hawk || a.gp.hawk !== SPECIES.hawk.startGp) fail('a full Hawk entry opens the hawk');
    const old = normalizeAccount({ version: 6, codex: { hawk: 100 }, unlocked: { mouse: true, deer: true } });
    if (!old.unlocked.hawk || old.gp.hawk !== SPECIES.hawk.startGp) fail('an old save with the Hawk entry full can fly');
    const notYet = normalizeAccount({ version: 6, codex: { hawk: 99 } });
    if (notYet.unlocked.hawk) fail('99 is not full');
    if (M.speciesUnlockStatus(base, 'hawk') !== 'Gain familiarity with hawks') fail('the lock says what it needs');
  }
  // a hawk plays whole lives without throwing
  for (let seed = 1; seed <= 40; seed++) {
    let r = hawk(seed, { satiety: 70, energy: 80 });
    r = { ...r, world: hawk(seed).world };
    for (let t = 0; t < 40 && !r.ended; t++) {
      const acts = getActions(r).filter((a) => !a.disabled);
      const a = acts[(seed + t) % acts.length];
      r = act(r, a.id, a.targets?.[(seed + t) % (a.targets.length || 1)]?.id);
      if (!getView(r).goalLine && !r.ended) fail('hawk: no goal line');
    }
  }
  console.log('1.18.0 checks ok: the hawk flies two paths, soars, fears the fox on the map and rivals in the air, nests high, feeds its chicks to fledging, unlocks from the codex');
}
// 2.1.0: food menus, rest lengths, weather
{
  const fail = (m: string) => { console.error('2.1.0 FAIL:', m); process.exit(1); };
  for (const sp of SPECIES_ORDER) {
    for (let seed = 1; seed <= 12; seed++) {
      let r: RunState = startRun(openAllSignatures(openAllSpecies(createAccount())), sp, {}, [], rollBirth(sp, seed), seed).run;
      for (let t = 0; t < 30 && !r.ended; t++) {
        const menu = foodMenu(r);
        if (sp === 'mayfly' && menu.length) fail('the mayfly never eats');
        if (menu.length > 4) fail(`${sp}: more than 4 foods shown`);
        if (new Set(menu.map((o) => o.id)).size !== menu.length) fail(`${sp}: a food shown twice`);
        const plant = ['mouse', 'deer', 'hare', 'moose', 'dormouse'].includes(sp);
        const open = menu.filter((o) => !o.disabled);
        // 2.3.0: named foods only. Two or more are always here; when tired, only the cheap one may be open
        const here = menu.filter((o) => !o.disabled || /Energy/.test(o.disabled));
        if (plant && open.length && here.length < 2) fail(`${sp}: a plant eater with food here has fewer than 2 foods here`);
        if (r.energy < 20 && menu.length && !menu.some((o) => !o.disabled && o.energy <= 3) && plant) fail(`${sp}: nothing cheap to eat when tired`);
        const rests = restMenu(r);
        if (sp !== 'mayfly' && rests.length && rests.map((o) => o.id).join() !== 'nap,rest,deep') fail(`${sp}: rest lengths ${rests.map((o) => o.id)}`);
        const w = weatherOf(r);
        if (!w) fail(`${sp}: no weather`);
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts[(seed + t) % acts.length];
        const pick = a.foods?.find((o) => !o.disabled)?.id ?? a.rests?.find((o) => !o.disabled)?.id ?? a.targets?.[0]?.id;
        r = act(r, a.id, pick);
      }
    }
    if (sp !== 'mayfly' && !DEEP_SLEEP[sp]) fail(`${sp}: no deep sleep name`);
  }
  // a rank or herd change is a goal moment on the report, and the card holds for it
  {
    let seen = 0;
    for (const sp of ['deer', 'wolf'] as const) for (let seed = 1; seed <= 30; seed++) {
      let r: RunState = startRun(openAllSignatures(openAllSpecies(createAccount())), sp, {}, [], rollBirth(sp, seed), seed).run;
      for (let t = 0; t < 40 && !r.ended; t++) {
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts.find((x) => x.id === 'vie' || x.id === 'challenge') ?? acts[(seed + t) % acts.length];
        const n = act(r, a.id, a.foods?.find((o) => !o.disabled)?.id ?? a.rests?.[0]?.id ?? a.targets?.[0]?.id);
        const g = n.report?.goal;
        const moved = n.rank !== r.rank || (sp === 'deer' && n.herd !== r.herd) || !!g?.some((x) => x.line.startsWith('Done: '));
        if (!n.ended && moved !== !!g?.length) fail(`${sp}: goal moment ${JSON.stringify(g)} vs rank ${r.rank}->${n.rank} herd ${r.herd}->${n.herd}`);
        if (g?.length) seen++;
        r = n;
      }
    }
    if (!seen) fail('no goal moment seen');
  }
  // Adam's notes: each goal stage pops up once, with the whole goal as a checklist
  {
    const stages = new Map<string, number>();
    for (const sp of ['mouse', 'deer', 'wolf', 'hare'] as const) for (let seed = 1; seed <= 25; seed++) {
      let r: RunState = startRun(openAllSignatures(openAllSpecies(createAccount())), sp, {}, [], rollBirth(sp, seed), seed).run;
      const fired = new Set<string>();
      for (let t = 0; t < 120 && !r.ended; t++) {
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts.find((x) => ['vie', 'challenge', 'lead', 'breed', 'nest', 'settle'].includes(x.id)) ?? acts[(seed + t) % acts.length];
        const n = act(r, a.id, a.foods?.find((o) => !o.disabled)?.id ?? a.rests?.[0]?.id ?? a.targets?.[0]?.id);
        for (const line of n.report?.goal ?? []) {
          if (!line.line.startsWith('Done: ')) continue;
          const label = line.line.slice(6);
          if (fired.has(label)) fail(`${sp}: "${label}" popped up twice in one life`);
          fired.add(label);
          stages.set(`${sp}: ${label}`, (stages.get(`${sp}: ${label}`) ?? 0) + 1);
          const steps = n.report!.goalSteps;
          if (!steps?.some((x) => x.label === label && x.done && x.fresh)) fail(`${sp}: the checklist marks "${label}" as just done`);
        }
        if (n.report?.goal && !n.report.goalSteps?.length) fail(`${sp}: a goal moment comes with the checklist`);
        r = n;
      }
    }
    if (![...stages.keys()].some((k) => k.startsWith('deer: Reach Sheltered Glen'))) fail('reaching the Glen with the herd is a goal moment');
    if (![...stages.keys()].some((k) => k.startsWith('mouse: '))) fail('a mouse stage is a goal moment');
    // a deer's Lead flips to a warning when it can see danger on the next step, with a safe way round that builds rank
    let warned = 0; let roundTaken = 0; let scented = 0;
    for (let seed = 1; seed <= 200 && (roundTaken < 5 || !scented); seed++) {
      let r: RunState = startRun(openAllSignatures(openAllSpecies(createAccount())), 'deer', {}, [], rollBirth('deer', seed), seed).run;
      if (seed % 2) r = { ...r, visibilityTier: 1 };
      for (let t = 0; t < 40 && !r.ended; t++) {
        if (r.visibilityTier === 0 && !r.sensed && leadRoute(r)) fail('a deer that cannot see next door is warned only after the wind or a stir told it');
        const lead = getActions(r).find((x) => x.id === 'lead' || x.id === 'follow');
        const round = leadRoute(r);
        if (lead && !!round !== !!lead.targets) fail('Lead has choices only when danger is seen on the next step');
        if (lead && round && !lead.disabled) {
          warned++;
          if (r.visibilityTier === 0) scented++;
          if (!lead.menuNote) fail('the Lead warning has a line');
          const alt = lead.targets!.find((x) => x.id === round.alt);
          if (round.alt && !alt) fail('the way round is offered');
          if (alt) {
            const n = act({ ...r, energy: Math.max(r.energy, 30) }, lead.id, alt.id);
            if (!n.ended) {
              if (n.loc !== alt.id) fail('the way round goes where it says');
              if (n.standing < r.standing + 0.5 - 1e-9 && n.rank === r.rank) fail('the way round builds rank progress');
              roundTaken++;
            }
          }
        }
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts[(seed * 7 + t) % acts.length];
        r = act(r, a.id, a.foods?.find((o) => !o.disabled)?.id ?? a.rests?.[0]?.id ?? a.targets?.[0]?.id);
      }
    }
    if (!scented) fail('the wind telling a deer of wolves next door makes Lead warn it');
    if (!warned || !roundTaken) fail(`Lead warning seen ${warned} times, way round taken ${roundTaken} times`);
  }
  // an older save gets the season's weather and drops odd new fields
  {
    const r = startRun(createAccount(), 'mouse', {}, [], rollBirth('mouse', 3), 3).run as any;
    const old = { ...r, weather: { kind: 'hail', turns: 99 }, lastFood: 'cake', groggy: 'yes' };
    const n = normalizeRun(JSON.parse(JSON.stringify(old)))!;
    if (!n) fail('an odd 2.1.0 save still loads');
    if ((n as any).weather || (n as any).lastFood || (n as any).groggy) fail('odd 2.1.0 fields are dropped');
    if (!weatherOf(n)) fail('a save with no weather spell gets the season default');
  }
  // his test notes: food buttons that start with a verb. 2.3.0 (his note): no scraps, quick bite or "eat anything"
  // for plant eaters, only named foods with their costs; an older save's scraps eat the cheapest named food here
  {
    const acc = openAllSignatures(openAllSpecies(createAccount()));
    const deer = startRun(acc, 'deer', {}, [], { ...rollBirth('deer', 2), loc: 'clover_field' }, 2).run;
    const menu = foodMenu(deer);
    if (menu.some((o) => ['pick_at', 'anything'].includes(o.id))) fail('Clover Field offers only named foods');
    if (menu.filter((o) => !o.disabled).length < 2) fail('a deer in Clover Field has two named foods or more');
    const old = act({ ...deer, energy: 60 }, 'eat', 'pick_at');
    if (JSON.stringify(old.report).includes('scraps')) fail('an older save\'s scraps eat a named food now');
    const winterDormouse = { ...startRun(acc, 'dormouse', {}, [], rollBirth('dormouse', 2), 2).run, loc: 'birch_edge', age: 8, startOffset: 3 * 6 - 8 + 48 } as RunState;
    if (foodMenu(winterDormouse).filter((o) => !o.disabled).length < 2) fail('a dormouse awake in winter has two named foods');
    const bare = { ...deer, energy: 60, world: { ...deer.world, food: { ...deer.world.food, clover_field: 0.5 } } };
    if (foodMenu(bare).some((o) => o.id === 'pick_at') || foodMenu(bare).filter((o) => !o.disabled).length < 2) fail('a picked-bare place still offers named foods');
    const nouns = /^(Seeds|Grubs|Berries|Acorns|Twigs|Clover|Fresh|Flowers|Caterpillars|Hazelnuts|Worms|A burst|A flush|Bushes|Thick|Voles)\b/;
    for (const sp of SPECIES_ORDER) for (let seed = 1; seed <= 30; seed++) {
      let r: RunState = startRun(acc, sp, {}, [], rollBirth(sp, seed), seed).run;
      for (let t = 0; t < 30 && !r.ended; t++) {
        for (const o of foodMenu(r)) if (nouns.test(o.label)) fail(`${sp}: "${o.label}" starts with what you do`);
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts[(seed * 7 + t) % acts.length];
        r = act(r, a.id, a.foods?.find((o) => !o.disabled)?.id ?? a.rests?.[0]?.id ?? a.targets?.[0]?.id);
      }
    }
  }
  // his deer life: a season-timed goal counts any time in that season, and the chip warns when time is short
  {
    const acc = openAllSignatures(openAllSpecies(createAccount()));
    const base = startRun(acc, 'deer', {}, [], rollBirth('deer', 5), 5).run;
    // the last turn of winter: in the Glen, leader, herd of 6
    const last = { ...base, startOffset: 3, age: 20, loc: 'sheltered_glen', rank: 1, herd: 6, event: null, cooldown: 0 } as RunState;
    if (getView(last).seasonName !== 'Winter') fail('the test deer stands in winter');
    const a = getActions(last).find((x) => x.id === 'settle') ?? getActions(last).find((x) => x.id === 'rest')!;
    const won = act(last, a.id, a.rests?.[0]?.id);
    if (won.ended?.type !== 'win') fail(`a deer that has it all on the last turn of winter wins (got ${won.ended?.cause ?? 'no end'})`);
    // early in winter, not yet leader: the chip shows winter's turns left, in amber, and the sheet says what is missing
    const early = { ...base, startOffset: 3, age: 16, loc: 'sheltered_glen', rank: 3, herd: 7, event: null } as RunState;
    const v = getView(early);
    if (!v.goalTight || !/Winter: \d+ left/.test(v.goalShort) || !v.goalShort.startsWith('Rank 3')) fail(`a deer in winter without the lead sees the time left on the chip (got ${v.goalShort})`);
    const g = goalDetail(early);
    if (!g.notes[0]?.startsWith('Winter ends in') || !g.notes[0].includes('become the herd leader')) fail(`the Goal sheet says winter is ending and what is missing (got ${g.notes[0]})`);
    // autumn, five turns to winter, two steps from the Glen: warned before winter
    const before = { ...base, startOffset: 3, age: 10, rank: 1, herd: 7, loc: 'birch_edge', event: null } as RunState;
    const vb = getView(before);
    if (!vb.goalTight || !/Winter in \d+/.test(vb.goalShort)) fail(`a deer close to winter sees it coming on the chip (got ${vb.goalShort})`);
    // spring, far from winter: no warning
    const calm = { ...base, startOffset: 0, age: 7, event: null } as RunState;
    if (getView(calm).goalTight) fail('no warning while winter is far off');
    // the moose's rut, the hawk's summer and the dormouse's winter warn the same way
    const moose = { ...startRun(acc, 'moose', {}, [], rollBirth('moose', 5), 5).run, startOffset: 0, age: 14, event: null } as RunState;
    if (stageOf(moose) !== 'juvenile' && !/Autumn: \d+ left/.test(getView(moose).goalShort)) fail(`a moose in autumn sees the rut's turns left (got ${getView(moose).goalShort})`);
    const hawk = { ...startRun(acc, 'hawk', {}, [], rollBirth('hawk', 5), 5).run, startOffset: 0, age: 8, event: null, nest: null, litters: 0 } as RunState;
    if (stageOf(hawk) !== 'juvenile' && !/Summer: \d+ left/.test(getView(hawk).goalShort)) fail(`a hawk with no nest in summer sees summer's turns left (got ${getView(hawk).goalShort})`);
  }
  // 2.6.7: the mouse and the hare play female and male; old saves are female
  {
    const acc = openAllSpecies(createAccount());
    const ids = (r: RunState) => getActions(r).map((x) => x.id);
    const ok = (r: RunState, id: string) => !!getActions(r).find((x) => x.id === id && !x.disabled);
    const grown = (r: RunState): RunState => ({ ...r, age: SPECIES[r.species].adultAt + 2 });
    eq([sexLabel('hare', 'female'), sexLabel('hare', 'male'), sexLabel('mouse', 'male')], ['\u2640 Jill', '\u2642 Jack', '\u2642 Male'], 'hare and mouse sex labels');
    for (const sp of ['mouse', 'hare'] as const) {
      const old = startRun(acc, sp, {}, [], rollBirth(sp, 5), 5).run;
      if (old.sex !== 'female') fail(`a ${sp} with no sex picked is a female (old saves)`);
      const m0 = startRun(acc, sp, {}, [], rollBirth(sp, 5), 5, undefined, 'male').run;
      let m: RunState = { ...grown(m0), event: null, world: { ...m0.world, preds: [] }, satiety: 90, energy: 90, startOffset: 0 };
      if (ids(m).includes('nest') || ids(m).includes('breed')) fail(`a male ${sp} makes no nest of his own`);
      if (ok({ ...m, scent: undefined }, 'court')) fail(`no courting without a female's scent (${sp})`);
      const here = LOC_IDS.find((id) => ok({ ...m, loc: id, scent: { loc: id, left: 3 } }, 'court'));
      if (!here) { fail(`a male ${sp} can court somewhere`); continue; }
      let fathered = 0;
      for (let k = 0; k < 80 && !m.ended; k++) {
        m = { ...m, loc: here, sired: [], event: null, satiety: 90, energy: 90, hp: 50, cooldown: 0, scent: { loc: here, left: 3 }, ...(sp === 'hare' ? { age: 23, startOffset: 0 } : {}) };
        const before = m.litters;
        m = act(m, 'court');
        if (m.litters > before) {
          fathered++;
          if (!m.young?.at(-1)?.sired) fail(`a male ${sp}'s litter is marked as fathered`);
          if (m.nest) fail(`a male ${sp} has no nest to tend`);
        }
      }
      if (m.ended?.type !== 'win' || fathered !== 2) fail(`two litters fathered win for a male ${sp}: ` + JSON.stringify(m.ended));
    }
  }
  // 2.6.10: the deer and the moose play female and male. The doe and the bull keep their old lives (and old saves)
  {
    const acc = openAllSpecies(createAccount());
    const ids = (r: RunState) => getActions(r).map((x) => x.id);
    const ok = (r: RunState, id: string) => !!getActions(r).find((x) => x.id === id && !x.disabled);
    const at = (r: RunState, season: number): RunState => ({ ...r, startOffset: season * 6 - r.age + 48 });
    eq([sexLabel('deer', 'female'), sexLabel('deer', 'male'), sexLabel('moose', 'female'), sexLabel('moose', 'male')],
      ['\u2640 Doe', '\u2642 Stag', '\u2640 Cow', '\u2642 Bull'], 'deer and moose sex labels');
    if (startRun(acc, 'deer', {}, [], rollBirth('deer', 5), 5).run.sex !== 'female') fail('a deer with no sex picked is a doe (old saves)');
    if (startRun(acc, 'moose', {}, [], rollBirth('moose', 5), 5).run.sex !== 'male') fail('a moose with no sex picked is a bull (old saves)');

    // the stag: spar in the ranks, roar in the rut, hold three hinds in the Glen
    const s0 = startRun(acc, 'deer', {}, [], rollBirth('deer', 5), 5, undefined, 'male').run;
    if (s0.rank > 4) fail('a stag starts at stag rank 4 or 3');
    let st: RunState = at({ ...s0, age: 8, event: null, world: { ...s0.world, preds: [] }, satiety: 90, energy: 90, cooldown: 0 }, 1);
    for (const id of ['lead', 'follow', 'vie', 'settle']) if (ids(st).includes(id)) fail(`a stag does not ${id} the doe herd`);
    if (!ok(st, 'spar')) fail('a grown stag can spar in summer');
    if (ok(st, 'roar')) fail('a stag roars only in the autumn rut');
    if (!ok(at(st, 2), 'roar')) fail('a stag can roar in the autumn rut');
    if (ok(at(st, 3), 'spar')) fail('no sparring in winter');
    let rose = false;
    for (let k = 0; k < 30 && !rose; k++) { const r = act({ ...st, rng: k + 1, cooldown: 0, energy: 90, event: null }, 'spar'); if (r.rank < st.rank) rose = true; }
    if (!rose) fail('a won spar lowers the stag rank number');
    let hinds = 0;
    for (let k = 0; k < 40 && hinds < 1; k++) hinds = act({ ...at(st, 2), rng: k + 7, energy: 90, event: null }, 'roar').hinds ?? 0;
    if (hinds < 1) fail('a won roar gathers a hind');
    const home = act({ ...at(st, 3), loc: 'sheltered_glen', hinds: HAREM_NEED, event: null }, 'rest');
    if (home.ended?.type !== 'win') fail('three hinds held in the Glen in winter win for a stag: ' + JSON.stringify(home.ended));
    if (!home.young?.at(-1)?.sired) fail("the stag's calves are marked as fathered");
    if (act({ ...at(st, 3), loc: 'open_meadow', hinds: HAREM_NEED, event: null }, 'rest').ended?.type === 'win') fail('a stag away from the Glen has not won');
    // the rut's last turn counts: a stag born in autumn has his first rut at the end of his life
    const lastAutumn = { ...st, startOffset: 17 - st.age + 48, loc: 'sheltered_glen', hinds: HAREM_NEED, event: null };
    if (act(lastAutumn, 'rest').ended?.type !== 'win') fail("three hinds in the Glen on the rut's last turn win for a stag");
    const spring = act({ ...st, startOffset: 23 - st.age + 48, hinds: 2, event: null }, 'rest');
    if (!spring.ended && (spring.hinds ?? 0) !== 0) fail('a stag\'s hinds leave him in spring');

    // the cow: call from the water in the rut, carry through winter, guard the calf through its first spring
    const c0 = startRun(acc, 'moose', {}, [], rollBirth('moose', 5), 5, undefined, 'female').run;
    let cow: RunState = at({ ...c0, age: 10, event: null, world: { ...c0.world, preds: [] }, satiety: 90, energy: 90, cooldown: 0, loc: 'shallow_ford' }, 2);
    if (ids(cow).includes('rut')) fail('a moose cow does not clash in the rut');
    if (!ok(cow, 'call')) fail('a cow can call from the water in the autumn rut');
    if (ok({ ...cow, loc: 'open_meadow' }, 'call')) fail('a cow calls only from the water');
    if (ok(at(cow, 1), 'call')) fail('a cow calls only in autumn');
    let carry: RunState | undefined;
    for (let k = 0; k < 40 && !carry; k++) { const r = act({ ...cow, rng: k + 3, cooldown: 0, energy: 90, event: null }, 'call'); if (r.calf) carry = r; }
    if (!carry || carry.calf?.stage !== 'carry') { fail('a cow who calls well carries a calf'); }
    else {
      let r: RunState = { ...carry, startOffset: 23 - carry.age + 48, event: null, world: { ...carry.world, preds: [] }, satiety: 95, energy: 90 };
      r = act(r, 'rest');
      if (r.calf?.stage !== 'with') fail('the calf is born in spring: ' + JSON.stringify(r.calf));
      for (let k = 0; k < CALF_GUARD + 2 && !r.ended; k++) r = act({ ...r, event: null, satiety: 95, energy: 90, world: { ...r.world, preds: [] } }, 'rest');
      if (r.ended?.type !== 'win') fail('a calf kept through its first spring wins for a cow: ' + JSON.stringify(r.ended));
      if (!r.young?.at(-1)?.raised) fail("the cow's calf counts as raised");
    }
  }
  // 2.6.11: the hawk plays female and male. The female keeps her old life; the male hunts and carries each catch home.
  // The cow moose's Broad Antlers has its own name (his call: a cow has no antlers).
  {
    const acc = openAllSpecies(createAccount());
    const ok = (r: RunState, id: string) => !!getActions(r).find((x) => x.id === id && !x.disabled);
    eq([sexLabel('hawk', 'female'), sexLabel('hawk', 'male')], ['\u2640 Female', '\u2642 Male'], 'hawk sex labels');
    if (startRun(acc, 'hawk', {}, [], rollBirth('hawk', 5), 5).run.sex !== 'female') fail('a hawk with no sex picked is a female (old saves)');
    eq([traitName('broad_antlers', 'female'), traitName('broad_antlers', 'male'), traitName('broad_antlers')], ['Strong Kick', 'Broad Antlers', 'Broad Antlers'], "the cow's mutation name");
    const h0 = startRun(acc, 'hawk', {}, [], rollBirth('hawk', 5), 5, undefined, 'male').run;
    const nestAt = 'deep_pines';
    const base: RunState = { ...h0, age: 8, event: null, world: { ...h0.world, preds: [] }, satiety: 90, energy: 90, cooldown: 0, loc: nestAt,
      nest: { pups: 3, turnsLeft: PROVIDE_FEEDS, loc: nestAt }, late: 0 };
    if (ok(base, 'nurse')) fail('a male hawk does not feed the chicks from his own crop');
    if (!ok(base, 'provide')) fail('a male hawk with chicks can hunt for them');
    // a catch made by the nest goes straight up
    let up: RunState | undefined;
    for (let k = 0; k < 40 && !up; k++) { const r = act({ ...base, rng: k + 1, event: null }, 'provide'); if ((r.nest?.turnsLeft ?? 0) < PROVIDE_FEEDS) up = r; }
    if (!up) fail('a catch by the nest reaches the chicks');
    else if (up.carrying || up.late !== 1) fail('a catch by the nest is not left in his talons: ' + JSON.stringify([up.carrying, up.late]));
    // away from the nest, a catch is carried, and flying home drops it on the nest
    const away0: RunState = { ...base, loc: 'open_meadow' };
    let held: RunState | undefined;
    for (let k = 0; k < 40 && !held; k++) { const r = act({ ...away0, rng: k + 1, event: null }, 'provide'); if (r.carrying) held = r; }
    if (!held) fail('a catch away from the nest is carried');
    else {
      if (!ok({ ...held, event: null }, 'eatcatch')) fail('a carried catch can be eaten');
      const ate = act({ ...held, event: null }, 'eatcatch');
      if (ate.carrying || ate.satiety <= held.satiety - 12) fail('eating the catch feeds him');
      const home = act({ ...held, event: null, energy: 90 }, 'travel', nestAt);
      if (home.loc === nestAt && (home.carrying || home.nest?.turnsLeft !== PROVIDE_FEEDS - 1)) fail('flying home drops the catch on the nest');
    }
    // too long with nothing brought costs a chick; his own hunger does not
    let late: RunState = { ...base, loc: 'open_meadow', satiety: 10 };
    late = act({ ...late, event: null, satiety: 10 }, 'rest');
    if (late.nest?.pups !== 3) fail("a male hawk's hunger alone does not starve the chicks");
    for (let k = 0; k < LATE_TURNS; k++) late = act({ ...late, event: null, satiety: 90, energy: 90, world: { ...late.world, preds: [] } }, 'rest');
    if ((late.nest?.pups ?? 0) >= 3) fail('a chick weakens when nothing reaches the nest for too long');
    // the last catch fledges the chicks: a win
    let last: RunState = { ...base, nest: { pups: 2, turnsLeft: 1, loc: nestAt } };
    for (let k = 0; k < 40 && last.nest; k++) last = act({ ...base, nest: { pups: 2, turnsLeft: 1, loc: nestAt }, rng: k + 1, event: null }, 'provide');
    if (last.ended?.type !== 'win') fail('the last catch home fledges the chicks and wins: ' + JSON.stringify(last.ended));
  }
  // 2.6.12: wolves have no rank. Backing down from a strange wolf costs a little bond when paired, the long way round otherwise.
  {
    const acc = openAllSpecies(createAccount());
    const w0 = startRun(acc, 'wolf', {}, [], rollBirth('wolf', 5), 5, undefined, 'female').run;
    const strange = (stage: string, extra: Partial<RunState> = {}) => ({ ...w0, age: 8, energy: 60, standing: 2,
      breed: { stage, loc: w0.loc, left: 2, hunts: 0 } as any, event: { id: 'rival_wolf', name: 'A Strange Wolf', text: '', kind: 'threat', pred: 'rival' } as any, ...extra }) as RunState;
    const hint = (r: RunState) => getActions(r).find((a) => a.id === 'submit')?.hint ?? '';
    for (const st of ['home', 'alone', 'paired', 'den', 'teach']) if (/rank/i.test(hint(strange(st)))) fail(`a ${st} wolf's back-down hint says rank`);
    if (hint(strange('paired')) !== 'Costs a little bond.') fail('a paired wolf backing down costs bond: ' + hint(strange('paired')));
    const p = act(strange('paired'), 'submit');
    if (p.standing !== 1.5 || p.energy < 50) fail('backing down with a mate costs half a bond and no extra Energy: ' + JSON.stringify([p.standing, p.energy]));
    for (const st of ['home', 'alone', 'den']) {
      const r = act(strange(st), 'submit');
      if (r.standing !== 2) fail(`a ${st} wolf backing down keeps its standing`);
      if (!r.last.some((l) => /long way round/.test(l))) fail(`a ${st} wolf goes the long way round`);
    }
    const wide = act(strange('den'), 'submit');
    if (wide.energy > p.energy - 5) fail('going the long way round costs Energy: ' + JSON.stringify([wide.energy, p.energy]));
  }
  // goal moments in a one-tap run are on the turn it stops on, so the summary card can pop them up for every species
  {
    const fired = new Set<string>();
    // 2.6.4: tigers and wolves play both sexes, since a tiger grown at turn 4 has its first goal moments as a tigress
    for (const sp of SPECIES_ORDER) for (const sex of (splitsBySex(sp) ? ['male', 'female'] as const : [undefined])) for (let seed = 1; seed <= 20; seed++) {
      let r: RunState = startRun(openAllSignatures(openAllSpecies(createAccount())), sp, {}, [], rollBirth(sp, seed), seed, undefined, sex).run;
      for (let t = 0; t < 80 && !r.ended; t++) {
        const acts = getActions(r).filter((a) => !a.disabled);
        const a = acts.find((x) => ['vie', 'challenge', 'lead', 'breed', 'nest', 'settle', 'mark', 'mate', 'rut', 'hibernate', 'lay', 'swarm', 'spar', 'roar', 'call', 'provide'].includes(x.id))
          ?? acts.find((x) => x.repeat) ?? acts[(seed + t) % acts.length];
        if (a.repeat) {
          const res = actWhile(r, a.id, undefined, a.target);
          res.steps.forEach((st, i) => {
            if (st.report?.goal?.length && !st.ended) {
              if (i !== res.steps.length - 1) fail(`${sp}: a one-tap run stops on a goal moment (it went on ${res.steps.length - 1 - i} more)`);
              if (!st.report.goalSteps?.length) fail(`${sp}: a one-tap goal moment has its checklist`);
              fired.add(sp);
            }
          });
          r = res.run;
        } else r = act(r, a.id, a.foods?.find((o) => !o.disabled)?.id ?? a.rests?.[0]?.id ?? a.targets?.[0]?.id);
      }
    }
    for (const sp of ['mouse', 'hare', 'wolf', 'hawk', 'tiger', 'moose', 'dormouse'] as const) if (!fired.has(sp)) fail(`${sp}: some goal stage pops up during a one-tap run`);
  }
  // his test note: a hare had only scraps and droppings; then his check of every species. Each one now has a food of
  // its own at every place, in every season and weather (prey on hand for the hunters). The dormouse sleeps the winter.
  {
    const acc = openAllSignatures(openAllSpecies(createAccount()));
    const full = Object.fromEntries(LOC_IDS.map((id) => [id, 3]));
    for (const sp of ['mouse', 'deer', 'hare', 'moose', 'dormouse', 'wolf', 'tiger', 'hawk'] as const) {
      const base = startRun(acc, sp, {}, [], rollBirth(sp, 3), 3).run;
      for (const loc of LOC_IDS) for (const season of [0, 1, 2, 3]) {
        for (const w of season === 3 ? [null, 'snow'] : [null, 'rain', 'mist', 'cold']) {
          const r = { ...base, world: { ...base.world, deer: full, mouse: full }, loc, age: 8, startOffset: season * 6 - 8 + 48, satiety: 60, energy: 60, event: null,
            ...(w ? { weather: { kind: w, turns: 2 } } : {}) } as RunState;
          const own = foodMenu(r).filter((o) => !o.disabled && !['pick_at', 'reeat', 'anything'].includes(o.id));
          if (!own.length) fail(`a ${sp} at ${loc} in season ${season}${w ? ` in ${w}` : ''} has a food of its own (got ${foodMenu(r).map((o) => o.label).join(', ')})`);
        }
      }
    }
  }
  // his call: only the leader leads or settles the herd; below rank 1 you follow, and following builds a little trust
  {
    const acc = openAllSignatures(openAllSpecies(createAccount()));
    const base = { ...startRun(acc, 'deer', {}, [], rollBirth('deer', 4), 4).run, age: 8, energy: 60, satiety: 70, herd: 7, event: null, predators: [] } as RunState;
    for (const rank of [4, 3, 2, 1]) {
      const r = { ...base, rank, loc: 'open_meadow' } as RunState;
      const ids = getActions(r).map((a) => a.id);
      const leader = rank === 1;
      if (ids.includes('lead') !== leader) fail(`rank ${rank}: Lead the herd ${leader ? 'shows' : 'does not show'}`);
      if (ids.includes('follow') === leader) fail(`rank ${rank}: Follow the herd ${leader ? 'does not show' : 'shows'}`);
      const glen = getActions({ ...r, loc: 'sheltered_glen' }).map((a) => a.id);
      if (glen.includes('settle') !== leader) fail(`rank ${rank}: Settle the herd ${leader ? 'shows' : 'does not show'} in the Glen`);
      for (const a of getActions(r)) for (const t of a.targets ?? []) if (!leader && /^Lead/.test(t.label)) fail(`rank ${rank}: no Lead wording below the leader (${t.label})`);
    }
    for (const a of getActions({ ...base, rank: 1 })) if (a.id === 'vie' && !a.disabled) fail('the leader has no one left to challenge');
    const f = act({ ...base, rank: 3, loc: 'open_meadow', standing: 0 }, 'follow');
    if (!f.ended && f.standing < 0.25 - 1e-9) fail(`following the herd builds rank progress (got ${f.standing})`);
    if (NPC_WIT[1] !== 6) fail('the lead doe has wits 6');
  }
  console.log('2.1.0 checks ok: menus stay at 4 or fewer, plant eaters always get a second pick, three rest lengths, weather on every turn, rank and herd changes are goal moments, each goal stage pops up once with a checklist, Lead warns of danger with a way round, old saves load, only named foods (2.3.0), food buttons start with a verb, a winter goal counts all winter and warns when time is short, one-tap runs pop up goal moments, only the leader leads and settles, following builds rank progress, every species has a food of its own everywhere it lives');
}
// --- 2.2.0: signature mutations ---
{
  const odds = (hint?: string) => Number(/\((\d+)%\)/.exec(hint ?? '')?.[1] ?? NaN);
  const SIGS = ['burrow_dash', 'sentinel', 'scattered_young', 'broad_antlers', 'rally_howl', 'ghost_stripes', 'razor_talons', 'early_swarm', 'round_belly'] as const;
  eq(SAVE_VERSION, 8, 'save version 8');
  const fresh = createAccount();
  for (const id of SPECIES_ORDER) {
    const t = TRAITS[SIGNATURE_OF[id]];
    if (t.species !== id) fail(`${id}'s signature belongs to it`);
    if (!(t.tier2Uses >= 4 && t.tier2Uses <= 15)) fail(`${t.name} reaches Tier II after 4 to 15 uses`);
    if (fresh.livesAs[id] !== 0) fail('a new account has played no species');
  }
  for (const t of SIGS) if (fresh.traitUses[t] !== 0) fail(`traitUses starts ${t} at 0`);
  eq(TRAITS.razor_talons.name, 'Razor Talons', "the hawk's signature is Razor Talons");
  // an older save: every species it has played (mastery above 0) counts as played once
  const old = normalizeAccount({ version: 7, lives: 3, mastery: { mouse: 12, deer: 0 }, traitUses: { zigzag: 4 } });
  eq([old.livesAs.mouse, old.livesAs.deer, old.version, old.traitUses.zigzag, old.traitUses.burrow_dash], [1, 0, 8, 4, 0], 'a 2.1 save counts lives already played');
  eq(normalizeAccount({ ...fresh, livesAs: { mouse: 3 } }).livesAs.mouse, 3, 'lives per species are kept');
  // a signature goes into a life only for its own species, and only from the second life as it
  const first = startRun(fresh, 'mouse', {}, ['burrow_dash'], rollBirth('mouse', 5), 5).run;
  eq(first.traits, [], 'a locked signature is not carried');
  const played = { ...fresh, livesAs: { ...fresh.livesAs, mouse: 1 } };
  eq(startRun(played, 'mouse', {}, ['burrow_dash'], rollBirth('mouse', 5), 5).run.traits, ['burrow_dash'], 'an open signature is carried');
  eq(startRun(played, 'mouse', {}, ['sentinel'], rollBirth('mouse', 5), 5).run.traits, [], "another species' signature is not carried");
  eq(startRun(played, 'mouse', {}, ['burrow_dash', 'zigzag'], rollBirth('mouse', 5), 5).run.traits, ['burrow_dash'], 'a signature shares the one slot');
  // the first life as a species opens the signature on the life summary, once
  let fa = fresh;
  let r1 = startRun(fa, 'mouse', {}, [], rollBirth('mouse', 6), 6);
  let end = finishRun(r1.account, { ...r1.run, ended: { type: 'death', cause: 'test' } });
  eq(end.report.signatureOpened, 'burrow_dash', 'the first life opens the signature');
  eq(end.account.livesAs.mouse, 1, 'a life as a mouse is counted');
  fa = end.account;
  r1 = startRun(fa, 'mouse', {}, ['burrow_dash'], rollBirth('mouse', 7), 7);
  end = finishRun(r1.account, { ...r1.run, ended: { type: 'death', cause: 'test' } });
  if (end.report.signatureOpened) fail('the second life opens nothing new');
  for (const id of SPECIES_ORDER) if (openAllSpecies(fresh).livesAs[id] !== 0) fail('open all species leaves the signatures locked');
  for (const id of SPECIES_ORDER) if (openAllSignatures(fresh).livesAs[id] < 1) fail('open all signatures opens every signature');
  for (const id of SPECIES_ORDER) if (lockAllSignatures(openAllSignatures(played)).livesAs[id] !== 0) fail('lock all signatures locks every one again');
  // Tier II per signature
  const t2 = { ...played, traitUses: { ...played.traitUses, burrow_dash: 8 } };
  eq(startRun(t2, 'mouse', {}, ['burrow_dash'], rollBirth('mouse', 5), 5).run.traitTiers.burrow_dash, 2, 'Burrow Dash wakes at 8');
  eq(startRun({ ...t2, traitUses: { ...t2.traitUses, burrow_dash: 7 } }, 'mouse', {}, ['burrow_dash'], rollBirth('mouse', 5), 5).run.traitTiers.burrow_dash, 1, 'not at 7');
  const all = openAllSignatures(openAllSpecies({ ...fresh, level: 4, xp: 99999 }));
  const withSig = (sp: (typeof SPECIES_ORDER)[number], over: Partial<RunState> = {}, tier = 1): RunState => {
    const r = startRun(all, sp, {}, [SIGNATURE_OF[sp]], rollBirth(sp, 9), 9).run;
    return { ...r, showOdds: true, traitTiers: { [SIGNATURE_OF[sp]]: tier }, event: null, ...over } as RunState;
  };
  const without = (r: RunState): RunState => ({ ...r, traits: [] });
  const threat = (pred: string) => ({ id: 't', name: 'T', text: '', kind: 'threat', pred }) as RunState['event'];
  const respOdds = (r: RunState, id: string) => odds(getActions(r).find((a) => a.id === id)?.hint);
  // Burrow Dash: Tier II +1 on Bolt for cover; a bolt that works sends the mouse down a burrow, safe next turn
  {
    const m = withSig('mouse', { event: threat('fox'), age: 8, energy: 80 }, 2);
    eq(respOdds(m, 'bolt') - respOdds(without(m), 'bolt'), 8, 'awakened Burrow Dash is +1 on Bolt for cover');
    let seen = 0;
    for (let seed = 1; seed < 200 && seen < 20; seed++) {
      const after = act({ ...withSig('mouse', { event: threat('fox'), age: 8, energy: 80, loc: 'clover_field' }), rng: seed }, 'bolt');
      if (after.ended || !after.report?.resolve.some((l) => l.includes('burrow'))) continue;
      seen++;
      if (after.event?.kind === 'threat' && !['rival', 'rival_tiger', 'swallow', 'trout', 'rival_hawk', 'crows'].includes(after.event.pred!)) fail('no hunter finds a mouse down a burrow');
    }
    if (seen < 5) fail(`bolts that worked should send the mouse down a burrow (${seen})`);
  }
  // Sentinel: a warning that works gives +2 rank progress
  {
    let ok = 0;
    for (let seed = 1; seed < 80 && !ok; seed++) {
      const d = withSig('deer', { event: threat('wolf'), age: 8, standing: 0, rng: seed });
      const after = act(d, 'warn');
      if (after.report?.resolve.some((l) => l.includes('sends the herd away'))) { ok++; if (after.standing < 2) fail(`Sentinel doubles rank progress (got ${after.standing})`); }
    }
    if (!ok) fail('a Sentinel warning should work sometimes');
    const g = withSig('deer', { age: 8 });
    const graze = (r: RunState) => foodMenu(r).find((o) => o.id === 'graze_open')?.food ?? NaN;
    eq(graze(without(g)) - graze(g), 2, 'Sentinel grazes 2 less Food');
  }
  // Razor Talons: +2 against a rival hawk, +1 against crows, -1 on taking to the air
  {
    const h = withSig('hawk', { event: threat('rival_hawk'), age: 10 });
    eq(respOdds(h, 'fight') - respOdds(without(h), 'fight'), 16, 'Razor Talons is +2 against a rival hawk');
    const c = withSig('hawk', { event: threat('crows'), age: 10 });
    eq(respOdds(c, 'fight') - respOdds(without(c), 'fight'), 8, 'Razor Talons is +1 against crows');
    eq(respOdds(without(h), 'bolt') - respOdds(h, 'bolt'), 8, 'Razor Talons is -1 on Break away');
    const hv = withSig('hawk', { age: 10, loc: 'open_meadow' });
    const dive = (r: RunState) => foodMenu(r).find((o) => o.id === 'dive')?.odds ?? NaN;
    eq(dive(without(hv)) - dive(hv), 0, 'Razor Talons leaves Dive on voles alone');
  }
  // Early Swarm: the swarm rises a turn earlier, and Energy drains 1 more
  {
    const f = withSig('mayfly', { age: 4, loc: 'shallow_ford', energy: 80 });
    const swarm = (r: RunState) => getActions(r).find((a) => a.id === 'swarm')?.disabled;
    eq([swarm(f), swarm(without(f))], [undefined, 'The swarm rises at dusk'], 'Early Swarm dances from turn 5');
  }
  // Round Belly: half again as much Fat past full
  {
    const dm = withSig('dormouse', { age: 6, satiety: 95, fat: 0, loc: 'birch_edge' });
    const food = foodMenu(dm).find((o) => !o.disabled && o.food >= 20) ?? fail('a dormouse at Birch Edge has a meal');
    {
      const a = act({ ...dm, rng: 3 }, 'eat', food.id);
      const b = act({ ...without(dm), rng: 3 }, 'eat', food.id);
      if (!((a.fat ?? 0) > (b.fat ?? 0))) fail(`Round Belly stores more Fat (${a.fat} vs ${b.fat})`);
    }
  }
  // Broad Antlers: Birch Edge and Deep Pines cost 3 more Energy to walk into
  {
    const mo = withSig('moose', { age: 8, loc: 'open_meadow', energy: 80 });
    getActions(mo).find((a) => a.id === 'travel')?.targets?.find((t) => t.id === 'birch_edge') ?? fail('a moose in the meadow can walk to Birch Edge');
    {
      const a = act({ ...mo, rng: 4 }, 'travel', 'birch_edge');
      const b = act({ ...without(mo), rng: 4 }, 'travel', 'birch_edge');
      if (!(b.energy - a.energy >= 3)) fail(`Broad Antlers snag in the trees (${a.energy} vs ${b.energy})`);
    }
  }
  // Rally Howl: an answered howl rallies a pack-mate, +1 on the next deer hunt with the pack
  {
    let rallied: RunState | null = null;
    for (let seed = 1; seed < 40 && !rallied; seed++) {
      const w = act(withSig('wolf', { age: 8, energy: 80, rng: seed }), 'howl');
      if (w.rallied) rallied = w;
    }
    if (!rallied) fail('an answered Rally Howl rallies a pack-mate');
    // 2.2.3: a signature that works says so in the log, by name
    const said = [...(rallied!.report?.resolve ?? []), ...(rallied!.report?.arrival ?? []), ...rallied!.last];
    if (!said.some((l) => l.startsWith('Rally Howl: '))) fail('an answered Rally Howl says so in the log: ' + said.join(' | '));
    const hunt = (r: RunState) => foodMenu({ ...r, event: null, world: { ...r.world, deer: Object.fromEntries(Object.keys(r.world.deer).map((k) => [k, 3])) } }).find((o) => o.id === 'pack_deer')?.odds ?? NaN;
    eq(hunt(rallied!) - hunt({ ...rallied!, rallied: undefined }), 16, 'a rallied pack-mate is +2 on Hunt deer with the pack');
    const meal = (r: RunState) => foodMenu({ ...r, event: null, world: { ...r.world, deer: Object.fromEntries(Object.keys(r.world.deer).map((k) => [k, 3])) } }).find((o) => o.id === 'pack_deer')?.food ?? NaN;
    eq(meal({ ...rallied!, rallied: undefined }) - meal(rallied!), 4, 'the rallied pack-mate eats first: 4 less Food');
    eq(meal({ ...rallied!, rallied: undefined }), meal({ ...rallied!, rallied: undefined, traits: [] }), 'without a rallied pack-mate the hunt gives full Food');
  }
  // the birth quirk was called mutation up to 2.1.0
  {
    const saved = JSON.parse(JSON.stringify(first));
    delete saved.birthQuirk;
    saved.mutation = 'Birth quirk: Senses +1 for this life.';
    eq(normalizeRun(saved)?.birthQuirk, 'Birth quirk: Senses +1 for this life.', 'an old run keeps its birth quirk');
  }
  {
    // his test note: the hawk's hare stoop in Sheltered Glen said only "Needs…" on a phone; the reason now says why
    const hk = openAllSignatures(openAllSpecies(createAccount()));
    let found = false;
    for (let seed = 1; seed < 400 && !found; seed++) {
      const r = { ...startRun(hk, 'hawk', {}, [], rollBirth('hawk', seed), seed).run, loc: 'sheltered_glen' as const };
      const st = foodMenu(r).find((o) => o.id.includes('hare') || /hare/i.test(o.label));
      if (st?.disabled) { found = true; if (!/^Needs open ground/.test(st.disabled)) fail('stoop reason: ' + st.disabled); }
    }
    if (!found) fail('no locked hare stoop for the hawk in Sheltered Glen');
  }
  // 2.2.1 (his test note): a rest card shows its turns once, never spelled out again in the hint
  for (const sp of SPECIES_ORDER) {
    const r = startRun(openAllSpecies(createAccount()), sp, {}, [], rollBirth(sp, 3), 3).run;
    for (const o of restMenu(r)) {
      if (/\b(one|two|three|four|five) turns?\b/i.test(o.hint ?? '')) fail(`${sp} ${o.id} rest hint repeats its turns: ${o.hint}`);
    }
  }
  // 2.2.3 (his notes on the 2.2.2 test)
  {
    // 2.3.0: every plant eater, everywhere, in every season and weather, has two named foods or more, one of them
    // cheap (3 Energy or less) that needs no full larder, and keeps the 2.2.3 trade: a bigger meal costs more
    const acct = openAllSpecies(createAccount());
    const full = Object.fromEntries(LOC_IDS.map((id) => [id, 3]));
    let menus = 0;
    for (const sp of ['mouse', 'deer', 'hare', 'moose', 'dormouse'] as const) {
      const base = startRun(acct, sp, {}, [], rollBirth(sp, 3), 3).run;
      for (const loc of LOC_IDS) for (const season of [0, 1, 2, 3]) {
        for (const w of season === 3 ? [null, 'snow', 'frost'] : [null, 'rain', 'mist', 'cold', 'warm']) {
          // a full larder: a picked-over place makes its stock foods poor on purpose, so the trade is checked where they are at their best
          const r = { ...base, world: { ...base.world, deer: full, mouse: full, food: Object.fromEntries(LOC_IDS.map((id) => [id, 5])) }, loc, age: 8, startOffset: season * 6 - 8 + 48, satiety: 40, energy: 60, event: null,
            ...(w ? { weather: { kind: w, turns: 2 } } : {}) } as RunState;
          const menu = foodMenu(r).filter((o) => !o.disabled && !['reeat'].includes(o.id));
          const where = `${sp} at ${loc} in season ${season}${w ? ` in ${w}` : ''}`;
          if (menu.some((o) => ['pick_at', 'anything'].includes(o.id))) fail(`${where}: scraps on the menu`);
          if (menu.length < 2) fail(`${where}: fewer than two named foods (${menu.map((o) => o.label).join(', ')})`);
          const cheap = FOODS.filter((f) => menu.some((o) => o.id === f.id) && f.energy <= 3);
          if (!cheap.length) fail(`${where}: no cheap food (${menu.map((o) => o.label).join(', ')})`);
          // (weather can tip one food past another, as rain brings up the worms, so the trade is checked on a plain day)
          if (!w) for (const o of menu) for (const q of menu) {
            if (o !== q && !o.odds && !q.odds && o.food < q.food && o.energy > q.energy) fail(`${where}: ${o.label} gives less than ${q.label} and costs more`);
          }
          menus++;
        }
      }
    }
    if (menus < 300) fail('too few menus checked: ' + menus);
    // the rest cards in his words
    for (const sp of SPECIES_ORDER) {
      const r = startRun(acct, sp, {}, [], rollBirth(sp, 3), 3).run;
      const rest = restMenu(r).find((o) => o.id === 'rest');
      if (rest && rest.hint !== 'Only a threat stops it.') fail(`${sp} Rest hint: ${rest.hint}`);
      const deep = restMenu(r).find((o) => o.id === 'deep');
      if (deep && !/every turn\./.test(deep.hint ?? '')) fail(`${sp} deep sleep hint: ${deep.hint}`);
    }
    // young call for food now and then, never with no young and never on the turn you fed them; it stops a meal you keep eating
    if (!EVENTS.some((e) => e.id === 'young_hungry')) fail('the hungry young event is missing');
    if (!needsPlayer({ id: 'young_hungry', name: 'Hungry Young', text: '', kind: 'sight' })) fail('hungry young should stop a repeat');
    const hare = startRun(acct, 'hare', {}, [], rollBirth('hare', 5), 5).run;
    const withNest = { ...hare, age: 14, energy: 80, satiety: 70, safety: 80, nest: { pups: 2, turnsLeft: 6, loc: hare.loc } };
    let called = 0;
    for (let seed = 1; seed <= 400; seed++) {
      if (act({ ...withNest, rng: seed }, 'rest', 'nap').event?.id === 'young_hungry') called++;
      if (act({ ...withNest, rng: seed }, 'nurse').event?.id === 'young_hungry') fail('the young call right after being fed');
      if (act({ ...withNest, nest: null, rng: seed }, 'rest', 'nap').event?.id === 'young_hungry') fail('young call with no young');
    }
    if (called < 5 || called > 80) fail(`hungry young should be rare but present: ${called} in 400`);
    // 2.2.4: Gene Points stop at half of what maxing every stat costs, so no saved-up lives buy a life at every cap
    eq([gpCapOf('mouse'), gpCapOf('deer'), gpCapOf('mayfly')], [6, 6, 5], 'Gene Point caps');
    for (const sp of SPECIES_ORDER) {
      const d = SPECIES[sp];
      const all = Object.fromEntries(Object.keys(d.caps).map((s) => [s, (d.caps as any)[s] - (d.baseStats as any)[s]]));
      const a = { ...acct, gp: { ...acct.gp, [sp]: 999 } };
      const held = normalizeAccount(JSON.parse(JSON.stringify(a))).gp[sp];
      if (held !== gpCapOf(sp)) fail(`${sp}: a save with 999 Gene Points should load at the cap, got ${held}`);
      let maxed = true;
      try { startRun({ ...a, gp: { ...a.gp, [sp]: held } }, sp, all, [], rollBirth(sp, 1), 1); } catch { maxed = false; }
      if (maxed) fail(`${sp}: a full Gene Point bank still raises every stat to its cap`);
      if (SPECIES[sp].startGp > gpCapOf(sp)) fail(`${sp} starts above its cap`);
    }
    {
      const full = { ...acct, gp: { ...acct.gp, mouse: gpCapOf('mouse') } };
      const st = startRun(full, 'mouse', {}, [], rollBirth('mouse', 4), 4);
      let r = st.run;
      for (let i = 0; i < 300 && !r.ended; i++) r = act(r, 'rest');
      const fin = finishRun(st.account, r);
      if (fin.account.gp.mouse !== gpCapOf('mouse')) fail('Gene Points went past the cap: ' + fin.account.gp.mouse);
      if (fin.report.payout.gpGain !== 0 || !fin.report.payout.gpLost) fail('a full bank should report the points lost');
      if (!fin.report.notes.some((n) => /full at 6/.test(n))) fail('a full bank should say so on the life summary');
      const merged = mergeAccounts(createAccount(), { ...createAccount(), unlocked: { ...createAccount().unlocked, hare: true }, gp: { ...createAccount().gp, hare: 40 } });
      if (merged.gp.hare !== gpCapOf('hare')) fail('a merged copy should not bring Gene Points past the cap');
    }
    // 2.2.4: a meal line names the meal once ("Gnaw roots and bark: You eat well."), never twice
    for (const sp of SPECIES_ORDER) {
      for (let seed = 1; seed <= 30; seed++) {
        const r0 = startRun(acct, sp, {}, [], rollBirth(sp, seed), seed).run;
        for (const o of foodMenu(r0).filter((f) => !f.disabled)) {
          const r1 = act(r0, 'eat', o.id);
          if (r1 === r0 || !r1.report) continue;
          const lead = `${r1.report.action}:`.toLowerCase();
          if ((r1.report.resolve[0] ?? '').toLowerCase().startsWith(lead)) fail(`${sp} ${o.id}: the meal line repeats the action: ${r1.report.resolve[0]}`);
          for (const e of feedFor(r1, () => true)) if (/^(.{3,60}?): \1:/i.test(e.text)) fail(`${sp} ${o.id}: doubled feed line: ${e.text}`);
        }
      }
    }
  }
  console.log('2.2.0 checks ok: nine signatures, one per species, open from the second life (older saves count lives already played), shared slots, Tier II per signature, Burrow Dash, Sentinel, Razor Talons, Early Swarm, Round Belly, Broad Antlers, Rally Howl, birth quirk renamed');
}
function life0(sp: 'mouse'): RunState {
  const a = createAccount();
  return startRun(a, sp, {}, [], rollBirth(sp, 2), 2).run;
}
