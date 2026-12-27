// Free roam slice (dev preview only, ?roam). His Dec 27 direction: walk the whole map with a D-pad, the places say
// what they hold (tall grass = food and danger, the river = water where everyone goes, your own kind standing in a
// clearing = mates), one action button that shows only when there is something to do, and only the choices are turns.
// Time runs on the day itself: the light changes while you roam and holds still while a choice is on screen.
// The map and movement live here; everything an animal does runs on the game's own engine (see the second half): its
// meters, what it can eat, its threats and their odds, growing up, the rut and its goal. Each choice runs the engine's
// own action; each dawn runs the rest of an engine turn (the world moves, upkeep, a new event, a day older). Water is
// the one meter the engine doesn't have yet: it lives here. Pure functions, no DOM; the real game's saves are untouched.

export const TILE = 16;
export const COLS = 22;
export const ROWS = 34;

export type Ground = 'ground' | 'grass' | 'water' | 'ford' | 'bank' | 'tree' | 'bush' | 'clear';
export type FoodKind = 'clover' | 'berries' | 'grass';
export interface Pos { x: number; y: number }
export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIR: Record<Dir, Pos> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export interface Region {
  ground: Ground[][];
  foods: { at: Pos; kind: FoodKind }[];
  /** the column the river's left bank starts at, per row */
  riverX: number[];
  clearing: { x: number; y: number; w: number; h: number };
}

/** A seeded random number source (mulberry32). */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The river's left bank in art pixels at a given height: one smooth curve, so the water has no stair steps. */
export const riverLeft = (py: number) => 14 * TILE + 1.4 * TILE * Math.sin(py / (4.2 * TILE));
export const RIVER_W = 3 * TILE;

/** The slice's one hand-made region: a river down the right, a ford, two tall-grass patches, the hinds' clearing, a thicket. */
export function makeRegion(): Region {
  const g: Ground[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => 'ground' as Ground));
  const riverX: number[] = [];
  for (let y = 0; y < ROWS; y++) {
    const x0 = Math.round(riverLeft((y + 0.5) * TILE) / TILE);
    riverX.push(x0);
    g[y][x0 - 1] = 'bank';
    for (let x = x0; x < x0 + 3; x++) g[y][x] = 'water';
    if (x0 + 3 < COLS) g[y][x0 + 3] = 'bank';
  }
  // the ford: stones across the river where you can wade over
  for (const y of [16, 17]) for (let x = riverX[y]; x < riverX[y] + 3; x++) g[y][x] = 'ford';
  // tall grass: a big patch on the left, a smaller one across the river
  const blob = (cx: number, cy: number, rx: number, ry: number) => {
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
      const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + 0.15 * Math.sin(x * 1.7 + y * 0.9);
      if (d < 1 && g[y][x] === 'ground') g[y][x] = 'grass';
    }
  };
  blob(3.5, 15, 4.6, 6.5);
  blob(19.5, 25, 2.2, 3.4);
  // the hinds' clearing at the top
  const clearing = { x: 4, y: 3, w: 7, h: 4 };
  for (let y = clearing.y; y < clearing.y + clearing.h; y++) for (let x = clearing.x; x < clearing.x + clearing.w; x++) g[y][x] = 'clear';
  // trees round the edge and a few inside; a thicket of bushes at the bottom left
  const trees: Pos[] = [{ x: 0, y: 0 }, { x: 1, y: 1 }, { x: 0, y: 4 }, { x: 12, y: 1 }, { x: 0, y: 25 }, { x: 1, y: 29 }, { x: 8, y: 30 },
    { x: 11, y: 22 }, { x: 0, y: 33 }, { x: 12, y: 32 }, { x: 19, y: 8 }, { x: 20, y: 2 }, { x: 21, y: 16 }, { x: 20, y: 31 }, { x: 9, y: 11 }];
  for (const t of trees) if (g[t.y][t.x] === 'ground' || g[t.y][t.x] === 'grass') g[t.y][t.x] = 'tree';
  for (const b of [{ x: 2, y: 27 }, { x: 3, y: 27 }, { x: 2, y: 28 }, { x: 4, y: 28 }, { x: 3, y: 29 }, { x: 5, y: 29 }, { x: 4, y: 30 }]) g[b.y][b.x] = 'bush';
  const F = (x: number, y: number, kind: FoodKind) => ({ at: { x, y }, kind });
  const foods: Region['foods'] = [F(6, 13, 'clover'), F(2, 18, 'berries'), F(5, 19, 'clover'), F(4, 10, 'grass'),
    F(19, 24, 'berries'), F(8, 25, 'grass'), F(6, 31, 'clover')];
  return { ground: g, foods, riverX, clearing };
}

export const REGION = makeRegion();

export const groundAt = (p: Pos): Ground | 'edge' => (p.x < 0 || p.y < 0 || p.x >= COLS || p.y >= ROWS ? 'edge' : REGION.ground[p.y][p.x]);
export const walkable = (p: Pos) => { const t = groundAt(p); return t !== 'edge' && t !== 'water' && t !== 'tree'; };
export const near = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);


// ---------- the engine underneath ----------
import { createAccount, foodDef, foodMenu, getActions, getView, goalDetail, maxHpOf, rollBirth, SEASON_LEN, SPECIES, startRun } from '../../engine';
import type { Action, FoodOption, RunState } from '../../engine';
import { perform, checkWin } from '../../engine/turn/actions';
import { beginTurn } from '../../engine/turn/turnStart';
import { stageOf } from '../../engine/turn/animal';
import { rnd } from '../../engine/turn/dice';
import { seasonOf, worldStep } from '../../engine/world';

/** The engine place this region stands for: a ford on the river, where everything comes to drink. */
export const ROAM_LOC = 'shallow_ford';

// ---------- the day ----------
/** One day on the clock: light and dark together, in real time while you roam. One day is one engine turn. */
export const DAY_MS = 75_000;
export type TimeOfDay = 'morning' | 'day' | 'dusk' | 'night';
export function timeOf(t: number): TimeOfDay { return t < 0.15 ? 'morning' : t < 0.55 ? 'day' : t < 0.7 ? 'dusk' : 'night'; }

export interface Hind { id: number; at: Pos; face: 1 | -1 }
export interface Wolf { at: Pos; seen: boolean }
export type Meter = 'health' | 'food' | 'water' | 'energy';
export interface Choice { id: string; label: string; hint: string }
export interface Encounter {
  title: string; text: string;
  choices: Choice[];
  done?: { choice: string; outcome: 'safe' | 'hurt' | 'killed'; text: string };
}
export interface RoamState {
  seed: number;
  run: RunState;
  pos: Pos; face: Dir;
  water: number;
  /** days lived on the map, and how far through today (0 to 1) */
  day: number; t: number;
  hinds: Hind[];
  /** food tiles eaten today, as "x,y" */
  eaten: string[];
  wolf: Wolf | null;
  encounter: Encounter | null;
  line: string;
  ended: null | 'won' | 'died' | 'old';
  steps: number;
  foundClearing: boolean;
}

const clamp = (v: number, hi = 100) => Math.max(0, Math.min(hi, Math.round(v * 10) / 10));
const lastLine = (run: RunState) => run.last.filter(Boolean).join(' ');

/** A new life on the engine: a young stag, born late in summer, so he grows up just as the autumn rut opens. */
export function newRoam(seed = Date.now() % 100000): RoamState {
  const birth = rollBirth('deer', seed);
  const { run } = startRun(createAccount(), 'deer', {}, [], birth, seed, 'Stag', 'male');
  run.loc = ROAM_LOC;
  run.startOffset = SEASON_LEN * 2 - 4;
  run.event = null;
  const hinds: Hind[] = [{ id: 0, at: { x: 5, y: 4 }, face: 1 }, { id: 1, at: { x: 8, y: 5 }, face: -1 }, { id: 2, at: { x: 7, y: 3 }, face: 1 }];
  return {
    seed, run, pos: { x: 11, y: 20 }, face: 'right', water: 45,
    day: 1, t: 0.22, hinds, eaten: [], wolf: null, encounter: null,
    line: 'Your water is low. The river is to the right.', ended: null, steps: 0, foundClearing: false,
  };
}

/** The four meters as the screen shows them, each 0 to 100. Health, Food and Energy are the engine's. */
export function metersOf(s: RoamState): Record<Meter, number> {
  return { health: clamp((100 * s.run.hp) / Math.max(1, maxHpOf(s.run))), food: clamp(s.run.satiety), water: clamp(s.water), energy: clamp(s.run.energy) };
}
export const seasonNow = (s: RoamState) => seasonOf(s.run);
export const isGrown = (s: RoamState) => stageOf(s.run) !== 'juvenile';
export const hindsWon = (s: RoamState) => s.run.hinds ?? 0;

/** True while the clock is stopped: a choice or its result is on screen, or the life is over. */
export const clockStopped = (s: RoamState) => !!s.encounter || !!s.ended;

function endFrom(s: RoamState): RoamState {
  const e = s.run.ended;
  if (!e || s.ended) return s;
  return { ...s, ended: e.type === 'win' ? 'won' : e.type === 'death' ? 'died' : 'old', line: e.cause };
}

/** Dawn: the rest of an engine turn. The world moves, a day of upkeep is paid, a new day's event comes, you are a day older. */
function dawn(s: RoamState): RoamState {
  const run = structuredClone(s.run);
  run.last = [];
  worldStep(run, () => rnd(run));
  if (run.cooldown > 0) run.cooldown--;
  const wasYoung = stageOf(run) === 'juvenile';
  run.age++;
  if (s.water <= 0) run.hp = Math.max(0, run.hp - 2);
  if (run.age >= SPECIES[run.species].maxAge) run.ended = { type: 'old_age', cause: 'You have grown old. Your time is done.' };
  else beginTurn(run, false);
  if (!run.ended && run.hp <= 0) run.ended = { type: 'death', cause: 'You went too long without water.' };
  let next: RoamState = { ...s, run, eaten: [], wolf: null };
  const grew = wasYoung && stageOf(run) !== 'juvenile';
  const said = lastLine(run);
  next.line = grew ? 'You wake with full antlers. You are grown, and the hinds will look at you now.' : said || next.line;
  // a hunter at the ford this morning: the engine's own threat, as a choice
  if (!run.ended && run.event?.kind === 'threat' && run.event.pred) next = openThreat(next, run.event.text);
  return endFrom(next);
}

/** Let real time pass while you roam: the day moves on and Water drains; at dawn the engine takes its turn. */
export function passTime(s: RoamState, ms: number): RoamState {
  if (clockStopped(s) || ms <= 0) return s;
  const dt = ms / DAY_MS;
  let next: RoamState = { ...s, water: clamp(s.water - 46 * dt), t: s.t + dt };
  if (next.t >= 1) next = dawn({ ...next, t: next.t - 1, day: next.day + 1 });
  const tod = timeOf(next.t);
  if (!next.wolf && !next.encounter && (tod === 'dusk' || tod === 'night')) next = { ...next, wolf: { at: WOLF_DENS[next.day % WOLF_DENS.length], seen: false } };
  if (next.wolf && tod === 'morning') next = { ...next, wolf: null };
  return next;
}

/** Where the night's wolf comes out: one edge of the region or another, a different one each night. */
const WOLF_DENS: Pos[] = [{ x: 18, y: 4 }, { x: 1, y: 22 }, { x: 10, y: 33 }];

/** The next tile on the shortest way from `a` to `b` over walkable ground (or `a` if there is none). */
function nextToward(a: Pos, b: Pos): Pos {
  const key = (p: Pos) => p.y * COLS + p.x;
  const prev = new Map<number, number>([[key(a), -1]]);
  const q: Pos[] = [a];
  while (q.length) {
    const c = q.shift()!;
    if (c.x === b.x && c.y === b.y) break;
    for (const d of Object.values(DIR)) {
      const n = { x: c.x + d.x, y: c.y + d.y };
      if (prev.has(key(n)) || (!walkable(n) && !(n.x === b.x && n.y === b.y))) continue;
      prev.set(key(n), key(c)); q.push(n);
    }
  }
  if (!prev.has(key(b))) return a;
  let k = key(b);
  while (prev.get(k) !== key(a) && prev.get(k) !== -1) k = prev.get(k)!;
  return { x: k % COLS, y: Math.floor(k / COLS) };
}
const hiddenAt = (p: Pos) => groundAt(p) === 'grass' || groundAt(p) === 'bush';

/** The wolf's own move: it wanders until it spots you on open ground, then comes straight at you. */
export function wolfTick(s: RoamState): RoamState {
  if (!s.wolf || clockStopped(s)) return s;
  const w = s.wolf;
  const seen = !hiddenAt(s.pos) && near(w.at, s.pos) <= 9;
  let to = w.at;
  if (seen) to = nextToward(w.at, s.pos);
  else {
    const pick = Object.values(DIR)[Math.floor(rng(s.seed + s.steps * 13 + Math.floor(s.t * 1000))() * 4)];
    const cand = { x: w.at.x + pick.x, y: w.at.y + pick.y };
    if (walkable(cand) && groundAt(cand) !== 'grass') to = cand;
  }
  const next = { ...s, wolf: { at: to, seen } };
  if (near(to, s.pos) <= 1) return openThreat({ ...next, wolf: null }, 'A wolf has run you down in the open.');
  return next;
}

/** One step with the D-pad. Tall grass can hide a pack: each step there might start a choice. */
export function step(s: RoamState, dir: Dir): RoamState {
  if (clockStopped(s)) return s;
  const to = { x: s.pos.x + DIR[dir].x, y: s.pos.y + DIR[dir].y };
  if (!walkable(to) || s.hinds.some((h) => h.at.x === to.x && h.at.y === to.y)) return { ...s, face: dir };
  const run = structuredClone(s.run);
  run.energy = Math.max(0, run.energy - 0.15);
  let next: RoamState = { ...s, run, pos: to, face: dir, steps: s.steps + 1, line: lineFor(to, s), foundClearing: s.foundClearing || groundAt(to) === 'clear' };
  if (groundAt(to) === 'grass') {
    const tod = timeOf(s.t);
    const chance = tod === 'night' ? 0.1 : tod === 'dusk' ? 0.07 : 0.03;
    if (rng(s.seed + next.steps * 7919)() < chance) next = openThreat(next, 'The grass moves. Wolves were lying low here.');
  }
  return next;
}

function lineFor(p: Pos, s: RoamState): string {
  const g = groundAt(p);
  if (g === 'grass') return 'Tall grass: good food, but something could be lying in it.';
  if (g === 'ford') return 'Stones under the water. You can cross here.';
  if (g === 'clear') { const roar = engineAct(s, 'roar'); return !roar ? '' : roar.disabled ? `The hinds' ground. ${roar.disabled}.` : 'The hinds watch you. Roar to gather them.'; }
  if (g === 'bush') return 'A thicket. Safe cover for the night.';
  return s.line;
}

// ---------- what the action button offers where you stand ----------
export type ActId = 'drink' | 'eat' | 'roar' | 'spar' | 'sleep' | 'rest';
export interface Act { id: ActId; label: string; icon: 'drop' | 'leaf' | 'heart' | 'moon' | 'zz' }

const engineAct = (s: RoamState, id: string): Action | undefined => getActions(s.run).find((a) => a.id === id);
/** The engine food each food tile holds today: what this stag can really eat here, this season. */
export function foodOn(s: RoamState, at: Pos): FoodOption | undefined {
  const i = REGION.foods.findIndex((f) => f.at.x === at.x && f.at.y === at.y);
  if (i < 0 || s.eaten.includes(`${at.x},${at.y}`)) return undefined;
  const menu = foodMenu(s.run).filter((o) => !o.disabled);
  return menu.length ? menu[i % menu.length] : undefined;
}
export const foodSprite = (o: FoodOption) => foodDef(o.id)?.sprite ?? 'grass';
const besideWater = (p: Pos) => [p, ...Object.values(DIR).map((d) => ({ x: p.x + d.x, y: p.y + d.y }))].some((q) => groundAt(q) === 'water' || groundAt(q) === 'ford');
const atClearing = (s: RoamState) => groundAt(s.pos) === 'clear' || s.hinds.some((h) => near(h.at, s.pos) === 1);
const nearTree = (p: Pos) => Object.values(DIR).some((d) => groundAt({ x: p.x + d.x, y: p.y + d.y }) === 'tree');
const inCover = (p: Pos) => hiddenAt(p) || nearTree(p);

/** One button, two at most: the thing under your feet first. Each is an engine action the engine allows right now. */
export function actsHere(s: RoamState): Act[] {
  if (s.ended || s.encounter) return [];
  const out: Act[] = [];
  const f = foodOn(s, s.pos);
  if (f) out.push({ id: 'eat', label: f.label, icon: 'leaf' });
  if (besideWater(s.pos)) out.push({ id: 'drink', label: 'Drink', icon: 'drop' });
  if (atClearing(s)) {
    const roar = engineAct(s, 'roar');
    if (roar && !roar.disabled) out.push({ id: 'roar', label: 'Roar', icon: 'heart' });
    const spar = engineAct(s, 'spar');
    if (spar && !spar.disabled && out.length < 2) out.push({ id: 'spar', label: 'Spar', icon: 'heart' });
  }
  const tod = timeOf(s.t);
  if ((tod === 'night' || tod === 'dusk') && out.length < 2) out.push({ id: 'sleep', label: 'Sleep', icon: 'moon' });
  else if (s.run.energy < 25 && out.length < 2) out.push({ id: 'rest', label: 'Rest', icon: 'zz' });
  return out.slice(0, 2);
}

/** Run one engine action now, within today: its real effects, without a new turn (dawn brings the turn). */
function runEngine(s: RoamState, id: string, target?: string): RoamState {
  const run = structuredClone(s.run);
  run.last = [];
  perform(run, id, target);
  if (!run.ended) checkWin(run);
  if (run.event && run.event.kind !== 'threat') run.event = null;
  return endFrom({ ...s, run, line: lastLine(run) || s.line });
}

/** A choice made with the action button. Each takes a little of the day. */
export function act(s: RoamState, id: ActId): RoamState {
  if (clockStopped(s)) return s;
  let next: RoamState;
  if (id === 'drink') next = { ...s, water: clamp(s.water + 50), t: s.t + 0.03, line: 'You drink deep. Everyone comes here to drink, so keep an eye out.' };
  else if (id === 'eat') {
    const f = foodOn(s, s.pos);
    if (!f) return s;
    next = runEngine({ ...s, eaten: [...s.eaten, `${s.pos.x},${s.pos.y}`], t: s.t + 0.04 }, 'eat', f.id);
  } else if (id === 'roar' || id === 'spar') next = runEngine({ ...s, t: s.t + 0.05 }, id);
  else if (id === 'rest') next = runEngine({ ...s, t: s.t + 0.08 }, 'rest', 'nap');
  else {
    // sleep: a nap's rest, then the night passes and the engine's dawn comes
    const slept = runEngine(s, 'rest', 'nap');
    const open = !inCover(s.pos);
    next = dawn({ ...slept, t: 0.02, day: s.day + 1, water: clamp(s.water - 12) });
    if (!next.encounter && open && rng(s.seed + s.day * 101)() < 0.35) next = openThreat(next, 'You wake to wolves. Sleeping in the open was a risk.');
    else if (!next.encounter) next = { ...next, line: next.line || (open ? 'You sleep out in the open.' : 'You sleep in cover and wake at dawn.') };
  }
  if (next.t >= 1) next = dawn({ ...next, t: next.t - 1, day: next.day + 1 });
  return next;
}

// ---------- the choice: a hunter, on the engine's own threat rules and odds ----------
function openThreat(s: RoamState, text: string): RoamState {
  const run = structuredClone(s.run);
  if (!run.event || run.event.kind !== 'threat') run.event = { id: 'roam_wolves', name: 'Wolves', text, kind: 'threat', pred: 'wolf' };
  let acts = getActions(run).filter((a) => !a.disabled);
  // his rule: four buttons at most; the risky keep-eating choice goes first, then the herd warning
  for (const drop of ['risky', 'warn']) if (acts.length > 4) acts = acts.filter((a) => a.id !== drop);
  const choices = acts.slice(0, 4).map((a) => ({ id: a.id, label: a.label, hint: a.hint ?? '' }));
  return { ...s, run, wolf: null, encounter: { title: `${run.event.name}!`, text: run.event.text || text, choices } };
}

export function choose(s: RoamState, id: string): RoamState {
  const e = s.encounter;
  if (!e || e.done) return s;
  const hp0 = s.run.hp;
  const run = structuredClone(s.run);
  run.last = [];
  perform(run, id);
  run.event = null;
  if (!run.ended) checkWin(run);
  const outcome: 'safe' | 'hurt' | 'killed' = run.ended?.type === 'death' ? 'killed' : run.hp < hp0 ? 'hurt' : 'safe';
  return { ...s, run, t: s.t + 0.04, encounter: { ...e, done: { choice: id, outcome, text: lastLine(run) || (outcome === 'safe' ? 'You get away.' : 'They catch you.') } } };
}

/** Back to the map once the result has played. */
export function closeEncounter(s: RoamState): RoamState {
  if (!s.encounter?.done) return s;
  return endFrom({ ...s, encounter: null, line: s.encounter.done.text });
}

// ---------- the goal, from the engine's own goal sheet, always in view ----------
export interface GoalStep { label: string; state: 'done' | 'now' | 'later' | 'locked'; note?: string; why?: string }
export interface GoalView { goal: string; chip: string; locked: boolean; steps: GoalStep[]; next: string; target: Pos | null }
const CLEARING_MID: Pos = { x: REGION.clearing.x + Math.floor(REGION.clearing.w / 2), y: REGION.clearing.y + Math.floor(REGION.clearing.h / 2) };
/** The Sheltered Glen lies beyond this region, up the valley to the north-east; the arrow points off the map there. */
const GLEN_WAY: Pos = { x: COLS + 6, y: -8 };

function nearestOf(s: RoamState, pick: (p: Pos) => boolean): Pos | null {
  let best: Pos | null = null, bd = 1e9;
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const p = { x, y };
    if (!pick(p)) continue;
    const d = near(p, s.pos);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
const coverNear = (s: RoamState) => nearestOf(s, (p) => groundAt(p) === 'bush' || (walkable(p) && nearTree(p)));
const foodNear = (s: RoamState) => nearestOf(s, (p) => !!foodOn(s, p));
/** A step's label cut to fit the chip at the top of the map. */
const shortLabel = (t: string) => (t.length <= 22 ? t : `${t.slice(0, 21).replace(/\s+\S*$/, '')}…`);
/** Turn counts in the engine's words become days here: one turn is one day on the map. */
const days = (t: string) => t.replace(/\bturns?\b/g, (w) => (w === 'turn' ? 'day' : 'days'));

/**
 * The engine's goal sheet for this life (goalDetail), with the arrow on top: it points to the step's place, or, when
 * the step is locked (his note, Dec 27), to whatever unlocks it: food when Food is short, cover to rest or sleep in when
 * Energy is, and while you wait to grow up or for the season, to food or cover so the waiting is spent well.
 */
export function goalOf(s: RoamState): GoalView {
  const g = goalDetail(s.run);
  const nowIdx = g.steps.findIndex((x) => x.state === 'now');
  const blocker = g.blockers[0];
  const steps: GoalStep[] = g.steps.map((x, i) => ({
    label: days(x.label), note: x.note ? days(x.note) : undefined,
    state: i === nowIdx && blocker ? 'locked' : x.state,
    why: i === nowIdx && blocker ? days(blocker) : undefined,
  }));
  const now = g.steps[nowIdx];
  const won = s.ended === 'won';
  const short = getView(s.run).goalShort;
  let target: Pos | null = null, chip = short || (now ? shortLabel(days(now.label)) : 'Goal');
  const b = (blocker ?? '').toLowerCase();
  if (won) { target = null; chip = 'Goal won'; }
  else if (blocker) {
    if (/matur|grow|young|juvenile/.test(b)) { target = s.run.satiety < 60 ? foodNear(s) : coverNear(s); chip = 'Grow up first'; }
    else if (/\bfood\b/.test(b)) { target = foodNear(s); chip = 'Eat first'; }
    else if (/energy|rest/.test(b)) { target = coverNear(s); chip = 'Rest first'; }
    else if (/autumn|season|winter|spring|summer/.test(b)) { target = s.run.satiety < 60 ? foodNear(s) : CLEARING_MID; chip = 'Wait for the rut'; }
    else target = CLEARING_MID;
  } else if (now && /glen/i.test(now.label)) target = GLEN_WAY;
  else target = CLEARING_MID;
  if (!s.foundClearing && !blocker && !won) { target = CLEARING_MID; }
  return {
    goal: days(g.goal), chip, locked: !!blocker && !won, steps,
    next: blocker
      ? (target && foodNear(s) && target.x === foodNear(s)!.x && target.y === foodNear(s)!.y ? 'The arrow points to the nearest food.'
        : target && /glen/i.test(now?.label ?? '') ? 'The arrow points the way to the Glen.' : target ? 'The arrow points to cover, to rest and stay safe.' : '')
      : days(g.next ?? g.notes[0] ?? ''),
    target,
  };
}
