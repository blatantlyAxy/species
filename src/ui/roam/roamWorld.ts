// Free roam slice (dev preview only, ?roam). His Dec 27 direction: walk the whole map with a D-pad, the places say
// what they hold (tall grass = food and danger, the river = water where everyone goes, your own kind standing in a
// clearing = mates), one action button that shows only when there is something to do, and only the choices are turns.
// Time runs on the day itself: the light changes while you roam and holds still while a choice is on screen.
// The map and movement live here; everything an animal does runs on the game's own engine (see the second half): its
// meters, what it can eat, its threats and their odds, growing up, the rut and its goal. Each choice runs the engine's
// own action; each dawn runs the rest of an engine turn (the world moves, upkeep, a new event, a day older). Water is
// the one meter the engine doesn't have yet: it lives here. Pure functions, no DOM; the real game's saves are untouched.

export * from './roamMap';
import { COLS, DIR, REGION, ROWS, throughGap, groundAt, near, placeBlurb, placeName, rng, walkable, zoneAt, type Dir, type Pos } from './roamMap';

// ---------- the engine underneath ----------
import { createAccount, foodDef, foodMenu, getActions, getView, goalDetail, maxHpOf, rollBirth, SEASON_LEN, SPECIES, startRun } from '../../engine';
import type { Action, FoodOption, RunState } from '../../engine';
import { perform, checkWin } from '../../engine/turn/actions';
import { beginTurn } from '../../engine/turn/turnStart';
import { stageOf } from '../../engine/turn/animal';
import { rnd } from '../../engine/turn/dice';
import { pathStep, seasonOf, worldStep } from '../../engine/world';

/** The engine place this region stands for: a ford on the river, where everything comes to drink. */
export const ROAM_LOC = 'shallow_ford';

// ---------- the day ----------
/** One day on the clock: light and dark together, in real time while you roam. One day is one engine turn. */
export const DAY_MS = 75_000;
export type TimeOfDay = 'morning' | 'day' | 'dusk' | 'night';
export function timeOf(t: number): TimeOfDay { return t < 0.15 ? 'morning' : t < 0.55 ? 'day' : t < 0.7 ? 'dusk' : 'night'; }

export interface Hind { id: number; at: Pos; face: 1 | -1; home: Pos }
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
  /** the stag's last few tiles, newest first: the hinds he has won walk in them behind him */
  trail: Pos[];
}

/** Other animals at the water, there for the look: everyone comes to the river. */
export interface Drinker { sp: 'hare' | 'moose'; at: Pos; face: 1 | -1 }
function besideRiver(y: number, side: 1 | -1): Pos {
  // the first walkable tile just off the bank on that side of the river, on this row
  const row = REGION.ground[y];
  const w0 = row.indexOf('water'), w1 = row.lastIndexOf('water');
  const x = side < 0 ? w0 - 2 : w1 + 2;
  return { x, y };
}
export const DRINKERS: Drinker[] = [
  { sp: 'hare', at: besideRiver(39, -1), face: 1 },
  { sp: 'moose', at: besideRiver(59, 1), face: -1 },
];
const blocked = (s: RoamState, p: Pos) =>
  s.hinds.some((h) => h.id >= hindsWon(s) && h.at.x === p.x && h.at.y === p.y) || DRINKERS.some((d) => d.at.x === p.x && d.at.y === p.y);

const clamp = (v: number, hi = 100) => Math.max(0, Math.min(hi, Math.round(v * 10) / 10));
const lastLine = (run: RunState) => run.last.filter(Boolean).join(' ');

/** A new life on the engine: a young stag, born late in summer, so he grows up just as the autumn rut opens. */
export function newRoam(seed = Date.now() % 100000): RoamState {
  const birth = rollBirth('deer', seed);
  const { run } = startRun(createAccount(), 'deer', {}, [], birth, seed, 'Stag', 'male');
  run.loc = ROAM_LOC;
  run.startOffset = SEASON_LEN * 2 - 4;
  run.event = null;
  run.visited = [ROAM_LOC];
  const c = REGION.clearing;
  const hinds: Hind[] = [{ x: c.x + 1, y: c.y + 1 }, { x: c.x + 4, y: c.y + 2 }, { x: c.x + 3, y: c.y }]
    .map((at, id) => ({ id, at, home: at, face: id === 1 ? -1 : 1 }));
  const ford = REGION.centre[ROAM_LOC];
  const start = { x: Math.round(ford.x) + 3, y: Math.round(ford.y) - 2 };
  return {
    seed, run, pos: start, face: 'left', water: 45,
    day: 1, t: 0.22, hinds, eaten: [], wolf: null, encounter: null,
    line: 'Your water is low. The river is right beside you.', ended: null, steps: 0, foundClearing: false, trail: [],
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
  if (!run.ended) checkWin(run);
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
  if (!next.wolf && !next.encounter && !next.ended && (tod === 'dusk' || tod === 'night')) { const at = wolfDen(next); if (at) next = { ...next, wolf: { at, seen: false } }; }
  if (next.wolf && tod === 'morning') next = { ...next, wolf: null };
  return next;
}

/** Where the night's wolf comes out: somewhere a little way off, out of sight, a different spot each night. */
function wolfDen(s: RoamState): Pos | null {
  const r = rng(s.seed * 31 + s.day * 977);
  for (let i = 0; i < 40; i++) {
    const a = r() * Math.PI * 2, d = 10 + r() * 4;
    const p = { x: Math.round(s.pos.x + Math.cos(a) * d), y: Math.round(s.pos.y + Math.sin(a) * d) };
    if (walkable(p) && groundAt(p) !== 'ford') return p;
  }
  return null;
}

/** The next tile on the shortest way from `a` to `b` over walkable ground (or `a` if there is none). */
function nextToward(a: Pos, b: Pos): Pos {
  const key = (p: Pos) => p.y * COLS + p.x;
  const prev = new Map<number, number>([[key(a), -1]]);
  const q: Pos[] = [a];
  while (q.length) {
    const c = q.shift()!;
    if (c.x === b.x && c.y === b.y) break;
    if (near(c, a) > 24) continue;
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

/** The D-pad's eight ways: the four arrows and the corners between them (his note, Dec 27: allow sideways movement). */
export type Move = Dir | 'upleft' | 'upright' | 'downleft' | 'downright';
export const MOVE: Record<Move, Pos> = { ...DIR, upleft: { x: -1, y: -1 }, upright: { x: 1, y: -1 }, downleft: { x: -1, y: 1 }, downright: { x: 1, y: 1 } };
const free = (s: RoamState, p: Pos) => walkable(p) && !blocked(s, p);
/** Where a move lands: a corner step needs one of its two sides open (no slipping between two trees); against a wall,
 *  a corner step slides along it, so walking into a tree line at an angle keeps you moving. */
function landing(s: RoamState, m: Move): { to: Pos; dir: Dir } | null {
  const d = MOVE[m];
  const hx: Dir = d.x < 0 ? 'left' : 'right', vy: Dir = d.y < 0 ? 'up' : 'down';
  if (d.x === 0 || d.y === 0) { const to = { x: s.pos.x + d.x, y: s.pos.y + d.y }; return free(s, to) ? { to, dir: m as Dir } : null; }
  const side = { x: s.pos.x + d.x, y: s.pos.y }, up = { x: s.pos.x, y: s.pos.y + d.y }, corner = { x: s.pos.x + d.x, y: s.pos.y + d.y };
  if (free(s, corner) && (free(s, side) || free(s, up))) return { to: corner, dir: hx };
  if (free(s, side)) return { to: side, dir: hx };
  if (free(s, up)) return { to: up, dir: vy };
  return null;
}

/** One step with the D-pad. Tall grass can hide a pack: each step there might start a choice. */
export function step(s: RoamState, m: Move): RoamState {
  if (clockStopped(s)) return s;
  const land = landing(s, m);
  const dir: Dir = land?.dir ?? (MOVE[m].x < 0 ? 'left' : MOVE[m].x > 0 ? 'right' : (m as Dir));
  if (!land) return { ...s, face: dir };
  const to = land.to;
  const run = structuredClone(s.run);
  run.energy = Math.max(0, run.energy - 0.15);
  // the place you stand in is the engine's place: cross a gap and you are in the next one, as the game's Travel would
  const place = zoneAt(to);
  const entered = place !== run.loc;
  if (entered) {
    run.loc = place;
    if (!(run.visited ??= []).includes(place)) run.visited.push(place);
  }
  // the hinds you have won walk in your tracks
  const trail = [s.pos, ...s.trail].slice(0, 8);
  const won = hindsWon(s);
  const hinds = s.hinds.map((h) => (h.id < won ? { ...h, at: trail[h.id * 2] ?? h.at, face: (dir === 'left' ? -1 : dir === 'right' ? 1 : h.face) as 1 | -1 } : { ...h, at: h.home }));
  let next: RoamState = { ...s, run, pos: to, face: dir, steps: s.steps + 1, trail, hinds,
    line: entered ? `${placeName(place)}. ${placeBlurb(place)}` : lineFor(to, s), foundClearing: s.foundClearing || groundAt(to) === 'clear' };
  if (entered) checkWin(run);
  next = endFrom(next);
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
/** What the engine's food menu holds in a place, for this animal now (kept per run, since a run is never changed in place). */
const menus = new WeakMap<RunState, Map<string, FoodOption[]>>();
function menuIn(run: RunState, place: string): FoodOption[] {
  let m = menus.get(run);
  if (!m) { m = new Map(); menus.set(run, m); }
  let out = m.get(place);
  if (!out) { out = foodMenu(place === run.loc ? run : { ...run, loc: place }).filter((o) => !o.disabled); m.set(place, out); }
  return out;
}
const FOOD_AT = new Map(REGION.foods.map((f, i) => [`${f.at.x},${f.at.y}`, i]));
/** The engine food each food tile holds today: what this stag can really eat in that place, this season. */
export function foodOn(s: RoamState, at: Pos): FoodOption | undefined {
  const key = `${at.x},${at.y}`;
  const i = FOOD_AT.get(key);
  if (i === undefined || s.eaten.includes(key)) return undefined;
  const menu = menuIn(s.run, REGION.foods[i].zone);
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
/** The Sheltered Glen, the winter range, up the valley beyond the Deep Pines. */
const GLEN_MID: Pos = { x: Math.round(REGION.centre.sheltered_glen.x), y: Math.round(REGION.centre.sheltered_glen.y) };

/** The way to a spot in another place goes through the gaps: the arrow points to the gap into the next place on the engine's path. */
function routeTo(s: RoamState, goal: Pos | null): { at: Pos | null; via: string } {
  if (!goal) return { at: goal, via: '' };
  const from = zoneAt(s.pos), to = zoneAt(goal);
  if (from === to) return { at: goal, via: '' };
  const next = pathStep(from, to).next;
  // aim a few steps through the gap, so the arrow leads you on through it, not onto it
  const through = next ? throughGap(from, next) : null;
  return through ? { at: through, via: next! } : { at: goal, via: '' };
}

function nearestOf(s: RoamState, pick: (p: Pos) => boolean): Pos | null {
  let best: Pos | null = null, bd = 1e9;
  for (let y = Math.max(0, s.pos.y - 14); y < Math.min(ROWS, s.pos.y + 15); y++) for (let x = Math.max(0, s.pos.x - 14); x < Math.min(COLS, s.pos.x + 15); x++) {
    const p = { x, y };
    if (!pick(p)) continue;
    const d = near(p, s.pos);
    if (d < bd) { bd = d; best = p; }
  }
  return best;
}
const coverNear = (s: RoamState) => nearestOf(s, (p) => groundAt(p) === 'bush' || (walkable(p) && nearTree(p)));
function foodNear(s: RoamState): Pos | null {
  // the nearest food in this place first, then anywhere
  let best: Pos | null = null, bd = 1e9;
  const here = zoneAt(s.pos);
  for (const f of REGION.foods) {
    if (!foodOn(s, f.at)) continue;
    const d = near(f.at, s.pos) + (f.zone === here ? 0 : 40);
    if (d < bd) { bd = d; best = f.at; }
  }
  return best;
}
/** A step's label cut to fit the chip at the top of the map. */
const shortLabel = (t: string) => (t.length <= 22 ? t : `${t.slice(0, 21).replace(/\s+\S*$/, '')}…`);
/** Turn counts in the engine's words become days here: one turn is one day on the map. */
const days = (t: string) => t.replace(/\bturns?\b/g, (w) => (w === 'turn' ? 'day' : 'days'))
  // the engine counts the way in places (a D-pad step is something else here)
  .replace(/\b(\d+) steps? away\b/g, (_, n) => `${n} place${n === '1' ? '' : 's'} away`);

/** Somewhere with water to drink: the riverbank or the Glen's pool, the nearest one. */
function waterNear(s: RoamState): Pos | null {
  const here = nearestOf(s, (p) => walkable(p) && besideWater(p));
  if (here) return here;
  const spots = [REGION.centre.shallow_ford, REGION.centre.reed_bank, { x: REGION.pool.x, y: REGION.pool.y + 2 }].map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));
  return spots.sort((a, b) => near(a, s.pos) - near(b, s.pos))[0];
}
/** The nearest place this animal hasn't been to yet, by the engine's paths. */
function unexplored(s: RoamState): string | null {
  const seen = s.run.visited ?? [];
  let best: string | null = null, bd = 99;
  for (const id of Object.keys(REGION.centre)) {
    if (seen.includes(id)) continue;
    const d = pathStep(s.run.loc, id).dist;
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}
/**
 * While the goal waits (growing up, or the season), the arrow points to something worth doing now (his note, Dec 27:
 * it sat on a tree all day): cover only once dusk comes, to sleep in; before that water when it's low, then food until
 * he's well fed, then a place he hasn't seen yet, then the hinds' meadow.
 */
function meanwhile(s: RoamState): { at: Pos | null; note: string } {
  const tod = timeOf(s.t);
  if (tod === 'dusk' || tod === 'night') return { at: coverNear(s), note: 'It is getting late. The arrow points to cover, to sleep in safely.' };
  if (s.water < 60) return { at: waterNear(s), note: 'The arrow points to water. Drink while it is light.' };
  const food = s.run.satiety < 85 ? foodNear(s) : null;
  if (food) return { at: food, note: 'The arrow points to food. Eat well while you wait to grow.' };
  const place = unexplored(s);
  if (place) return { at: { x: Math.round(REGION.centre[place].x), y: Math.round(REGION.centre[place].y) }, note: `The arrow points the way to ${placeName(place)}, a place you haven't seen yet.` };
  return { at: CLEARING_MID, note: 'The arrow points to the hinds in the Open Meadow.' };
}

/**
 * The engine's goal sheet for this life (goalDetail), with the arrow on top: it points to the step's place, or, when
 * the step is locked (his note, Dec 27), to whatever unlocks it: food when Food is short, cover to rest or sleep in when
 * Energy is, and while you wait to grow up or for the season, to food or cover so the waiting is spent well.
 */
let goalMemo: { key: string; run: RunState; v: GoalView } | null = null;
export function goalOf(s: RoamState): GoalView {
  const key = `${s.pos.x},${s.pos.y}|${s.eaten.length}|${s.foundClearing}|${s.ended}|${timeOf(s.t)}|${s.water < 60}|${s.water < 25}|${s.run.satiety < 20}`;
  if (goalMemo && goalMemo.run === s.run && goalMemo.key === key) return goalMemo.v;
  const v = goalNow(s);
  goalMemo = { key, run: s.run, v };
  return v;
}
function goalNow(s: RoamState): GoalView {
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
  const short = days(getView(s.run).goalShort ?? '');
  let target: Pos | null = null, chip = short || (now ? shortLabel(days(now.label)) : 'Goal');
  const b = (blocker ?? '').toLowerCase();
  let aimNote = '';
  const toGlen = hindsWon(s) >= 3 || /glen/i.test(short);
  const lock = !!blocker && !toGlen;
  if (won) { target = null; chip = 'Goal won'; }
  else if (lock) {
    if (/matur|grow|young|juvenile/.test(b)) { const m = meanwhile(s); target = m.at; aimNote = m.note; chip = 'Grow up first'; }
    else if (/\bfood\b/.test(b)) { target = foodNear(s); chip = 'Eat first'; }
    else if (/energy|rest/.test(b)) { target = coverNear(s); aimNote = 'The arrow points to cover, to rest and stay safe.'; chip = 'Rest first'; }
    else if (/autumn|season|winter|spring|summer/.test(b)) { const m = meanwhile(s); target = m.at; aimNote = m.note; chip = 'Wait for the rut'; }
    else target = CLEARING_MID;
  } else if ((now && /glen/i.test(now.label)) || /glen/i.test(short) || hindsWon(s) >= 3) target = GLEN_MID; // the chip and the arrow agree: with the hinds won, the Glen
  else target = CLEARING_MID;
  if (!s.foundClearing && !lock && !toGlen && !won) { target = CLEARING_MID; }
  // whatever the goal, a parched or starving animal is pointed to water or food first
  if (!won && s.water < 25) { target = waterNear(s); aimNote = 'You are very thirsty. The arrow points to water.'; }
  else if (!won && s.run.satiety < 20 && foodNear(s)) { target = foodNear(s); aimNote = 'You are starving. The arrow points to food.'; }
  const route = routeTo(s, target);
  target = route.at;
  const via = route.via ? placeName(route.via) : '';
  return {
    goal: days(g.goal), chip, locked: lock && !won, steps,
    next: lock || aimNote
      ? (aimNote || (target ? 'The arrow points to the nearest food.' : ''))
      : `${days(g.next ?? g.notes[0] ?? '')}${via ? ` The arrow points to the path into ${via}.` : ''}`.trim(),
    target,
  };
}
