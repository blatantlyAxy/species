// Free roam slice (dev preview only, ?roam). His Dec 27 direction: walk the whole map with a D-pad, the places say
// what they hold (tall grass = food and danger, the river = water where everyone goes, your own kind standing in a
// clearing = mates), one action button that shows only when there is something to do, and only the choices are turns.
// Time runs on the day itself: the light changes while you roam and holds still while a choice is on screen.
// This file is the slice's own small rule set (pure data and functions, no DOM): a stag in one autumn region, out to win
// three hinds. It does not touch the game engine, saves or the real game.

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
const near = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// ---------- the day ----------
/** One day on the clock: light and dark together, in real time while you roam. Tuned by play. */
export const DAY_MS = 75_000;
export type TimeOfDay = 'morning' | 'day' | 'dusk' | 'night';
/** Where in the day `t` (0 to 1) falls: morning to 0.15, day to 0.55, dusk to 0.7, then night. */
export function timeOf(t: number): TimeOfDay { return t < 0.15 ? 'morning' : t < 0.55 ? 'day' : t < 0.7 ? 'dusk' : 'night'; }
export const LIFE_DAYS = 10;

export interface Hind { id: number; at: Pos; won: boolean; face: 1 | -1 }
export interface Wolf { at: Pos; seen: boolean }
export type Meter = 'health' | 'food' | 'water' | 'energy';
export interface Choice { id: 'bolt' | 'hide' | 'fight'; label: string; hint: string }
export interface Encounter {
  kind: 'wolves';
  title: string; text: string;
  choices: Choice[];
  done?: { choice: Choice['id']; outcome: 'safe' | 'hurt' | 'killed'; text: string };
}
export interface RoamState {
  seed: number;
  pos: Pos; face: Dir;
  meters: Record<Meter, number>;
  /** days lived, and how far through today (0 to 1) */
  day: number; t: number;
  hinds: Hind[]; won: number;
  /** foods eaten today, as "x,y" */
  eaten: string[];
  wolf: Wolf | null;
  encounter: Encounter | null;
  /** one short line about what just happened */
  line: string;
  ended: null | 'won' | 'died' | 'old';
  steps: number;
  /** the first-life hints still to show */
  firstHint: boolean;
  /** you have found the hinds' clearing */
  foundClearing: boolean;
  /** your antlers have grown: the hinds take only a grown stag */
  grown: boolean;
}

export const GOAL = 3;
const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v * 10) / 10));

export function newRoam(seed = Date.now() % 100000): RoamState {
  const hinds: Hind[] = [
    { id: 0, at: { x: 5, y: 4 }, won: false, face: 1 },
    { id: 1, at: { x: 8, y: 5 }, won: false, face: -1 },
    { id: 2, at: { x: 7, y: 3 }, won: false, face: 1 },
  ];
  return {
    seed, pos: { x: 11, y: 20 }, face: 'right',
    meters: { health: 100, food: 70, water: 45, energy: 80 },
    day: 1, t: 0.22, hinds, won: 0, eaten: [], wolf: null, encounter: null,
    line: 'Your water is low. The river is to the right.', ended: null, steps: 0, firstHint: true, foundClearing: false, grown: false,
  };
}

/** True while the clock is stopped: a choice or its result is on screen, or the life is over. */
export const clockStopped = (s: RoamState) => !!s.encounter || !!s.ended;

/** Let real time pass while you roam: the day moves on, and Food and Water drain with it. */
export function passTime(s: RoamState, ms: number): RoamState {
  if (clockStopped(s) || ms <= 0) return s;
  const dt = ms / DAY_MS;
  const m = { ...s.meters };
  m.food = clamp(m.food - 34 * dt);
  m.water = clamp(m.water - 46 * dt);
  m.energy = clamp(m.energy - 8 * dt);
  if (m.food <= 0 || m.water <= 0) m.health = clamp(m.health - 60 * dt);
  let t = s.t + dt;
  let day = s.day;
  let eaten = s.eaten;
  if (t >= 1) { t -= 1; day += 1; eaten = []; }
  let next: RoamState = { ...s, t, day, meters: m, eaten };
  if (day !== s.day) next = growAtDawn(next);
  // dusk and night: a wolf comes out on the open ground and starts to hunt
  const tod = timeOf(t);
  if (!next.wolf && (tod === 'dusk' || tod === 'night')) next = { ...next, wolf: { at: WOLF_DENS[day % WOLF_DENS.length], seen: false } };
  if (next.wolf && tod === 'morning') next = { ...next, wolf: null };
  return endCheck(next);
}

/** Food to go to sleep on for your antlers to grow overnight. */
export const GROW_FOOD = 40;
/** At dawn a young stag grows his antlers, if he went to sleep fed. */
function growAtDawn(s: RoamState): RoamState {
  if (s.grown) return s;
  return s.meters.food >= GROW_FOOD
    ? { ...s, grown: true, line: 'Your antlers have grown. The hinds will look at you now.' }
    : { ...s, line: 'You slept hungry, so your antlers did not grow. Eat well before night.' };
}

function endCheck(s: RoamState): RoamState {
  if (s.ended) return s;
  if (s.meters.health <= 0) return { ...s, ended: 'died', line: s.meters.water <= 0 ? 'You went too long without water.' : 'You went too long without food.' };
  if (s.day > LIFE_DAYS) return { ...s, ended: 'old', line: 'Winter comes, and the rut is over for this year.' };
  return s;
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

/** The wolf's own move, every so often: it wanders until it spots you on open ground, then comes straight at you. */
export function wolfTick(s: RoamState): RoamState {
  if (!s.wolf || clockStopped(s)) return s;
  const w = s.wolf;
  const hidden = groundAt(s.pos) === 'grass' || groundAt(s.pos) === 'bush';
  const d = near(w.at, s.pos);
  const seen = !hidden && d <= 9;
  let to = w.at;
  const r = rng(s.seed + s.steps * 13 + Math.floor(s.t * 1000))();
  if (seen) {
    to = nextToward(w.at, s.pos);
  } else {
    const dirs = Object.values(DIR);
    const pick = dirs[Math.floor(r * 4)];
    const cand = { x: w.at.x + pick.x, y: w.at.y + pick.y };
    if (wolfCan(cand)) to = cand;
  }
  const next = { ...s, wolf: { at: to, seen } };
  if (near(to, s.pos) <= 1) return startWolves(next, 'A wolf has run you down in the open.');
  return next;
}
const wolfCan = (p: Pos) => walkable(p) && groundAt(p) !== 'grass';

/** One step with the D-pad. Tall grass can hide a pack: each step there might start a choice. */
export function step(s: RoamState, dir: Dir): RoamState {
  if (clockStopped(s)) return s;
  const to = { x: s.pos.x + DIR[dir].x, y: s.pos.y + DIR[dir].y };
  if (!walkable(to) || s.hinds.some((h) => h.at.x === to.x && h.at.y === to.y)) return { ...s, face: dir };
  const m = { ...s.meters, energy: clamp(s.meters.energy - 0.3) };
  let next: RoamState = { ...s, pos: to, face: dir, meters: m, steps: s.steps + 1, line: lineFor(to, s), foundClearing: s.foundClearing || groundAt(to) === 'clear' };
  if (groundAt(to) === 'grass') {
    const tod = timeOf(s.t);
    const chance = tod === 'night' ? 0.12 : tod === 'dusk' ? 0.09 : 0.04;
    if (rng(s.seed + next.steps * 7919)() < chance) next = startWolves(next, 'The grass moves. Wolves were lying low here.');
  }
  return next;
}

function lineFor(p: Pos, s: RoamState): string {
  const g = groundAt(p);
  if (g === 'grass') return 'Tall grass: good food, but something could be lying in it.';
  if (g === 'ford') return 'Stones under the water. You can cross here.';
  if (g === 'clear') return !s.grown ? 'The hinds turn away from a young stag. Grow your antlers first.' : s.hinds.some((h) => !h.won) ? 'The hinds watch you come.' : 'The clearing is yours.';
  if (g === 'bush') return 'A thicket. Safe cover for the night.';
  return s.line && s.firstHint ? s.line : '';
}

// ---------- what the action button offers where you stand ----------
export type ActId = 'drink' | 'eat' | 'court' | 'sleep' | 'rest';
export interface Act { id: ActId; label: string; icon: 'drop' | 'leaf' | 'heart' | 'moon' | 'zz' }

const FOOD_LABEL: Record<FoodKind, string> = { clover: 'Eat clover', berries: 'Eat berries', grass: 'Graze' };
export const foodHere = (s: RoamState) => REGION.foods.find((f) => f.at.x === s.pos.x && f.at.y === s.pos.y && !s.eaten.includes(`${f.at.x},${f.at.y}`));
const besideWater = (p: Pos) => [p, ...Object.values(DIR).map((d) => ({ x: p.x + d.x, y: p.y + d.y }))].some((q) => groundAt(q) === 'water' || groundAt(q) === 'ford');
export const hindNext = (s: RoamState) => (s.grown ? s.hinds.find((h) => !h.won && near(h.at, s.pos) === 1) : undefined);

/** One button, two at most: the thing under your feet first. */
export function actsHere(s: RoamState): Act[] {
  if (s.ended || s.encounter) return [];
  const out: Act[] = [];
  const f = foodHere(s);
  if (f) out.push({ id: 'eat', label: FOOD_LABEL[f.kind], icon: 'leaf' });
  if (besideWater(s.pos)) out.push({ id: 'drink', label: 'Drink', icon: 'drop' });
  if (hindNext(s)) out.push({ id: 'court', label: 'Court', icon: 'heart' });
  const tod = timeOf(s.t);
  if ((tod === 'night' || tod === 'dusk') && out.length < 2) out.push({ id: 'sleep', label: 'Sleep', icon: 'moon' });
  else if (s.meters.energy < 30 && out.length < 2) out.push({ id: 'rest', label: 'Rest', icon: 'zz' });
  return out.slice(0, 2);
}

/** A choice made with the action button. Each takes a little of the day. */
export function act(s: RoamState, id: ActId): RoamState {
  if (clockStopped(s)) return s;
  const m = { ...s.meters };
  let next: RoamState = { ...s, firstHint: false };
  if (id === 'drink') {
    m.water = clamp(m.water + 50);
    next = { ...next, meters: m, t: s.t + 0.03, line: 'You drink deep. Everyone comes here to drink, so keep an eye out.' };
  } else if (id === 'eat') {
    const f = foodHere(s);
    if (!f) return s;
    const gain = f.kind === 'berries' ? 20 : f.kind === 'clover' ? 28 : 18;
    m.food = clamp(m.food + gain);
    next = { ...next, meters: m, eaten: [...s.eaten, `${f.at.x},${f.at.y}`], t: s.t + 0.04, line: `You eat. Food +${gain}. It grows back tomorrow.` };
  } else if (id === 'court') {
    const h = hindNext(s);
    if (!h) return s;
    if (m.energy < 25) return { ...next, line: 'You are too tired to court. Rest or sleep first.' };
    m.energy = clamp(m.energy - 18);
    const r = rng(s.seed + s.steps * 31 + h.id)();
    const ok = r < 0.45 + m.health / 400;
    const hinds = s.hinds.map((x) => (x.id === h.id && ok ? { ...x, won: true } : x));
    const won = s.won + (ok ? 1 : 0);
    next = { ...next, meters: m, hinds, won, t: s.t + 0.05,
      line: ok ? (won >= GOAL ? 'The last hind joins you.' : 'She stays with you.') : 'She walks off. Try again later.' };
    if (won >= GOAL) next = { ...next, ended: 'won' };
  } else if (id === 'sleep' || id === 'rest') {
    const safe = groundAt(s.pos) === 'bush' || groundAt(s.pos) === 'grass' || nearTree(s.pos);
    if (id === 'rest') {
      m.energy = clamp(m.energy + 30);
      next = { ...next, meters: m, t: s.t + 0.08, line: 'You rest a while.' };
    } else {
      const fed = m.food >= GROW_FOOD;
      m.energy = 100; m.food = clamp(m.food - 10); m.water = clamp(m.water - 12);
      next = { ...next, meters: m, t: 0.02, day: s.day + 1, eaten: [], wolf: null, line: safe ? 'You sleep in cover and wake at dawn.' : 'You sleep out in the open.' };
      if (!s.grown) next = fed ? { ...next, grown: true, line: 'You wake at dawn with grown antlers. The hinds will look at you now.' }
        : { ...next, line: 'You slept hungry, so your antlers did not grow. Eat well before night.' };
      if (!safe && rng(s.seed + s.day * 101)() < 0.4) next = startWolves(next, 'You wake to wolves. Sleeping in the open was a risk.');
    }
  }
  if (next.t >= 1) next = { ...next, t: next.t - 1, day: next.day + 1, eaten: [] };
  return endCheck(next);
}
const nearTree = (p: Pos) => Object.values(DIR).some((d) => groundAt({ x: p.x + d.x, y: p.y + d.y }) === 'tree');

// ---------- the choice: wolves ----------
function startWolves(s: RoamState, text: string): RoamState {
  const inGrass = groundAt(s.pos) === 'grass' || groundAt(s.pos) === 'bush';
  const choices: Choice[] = [
    { id: 'bolt', label: 'Bolt', hint: s.meters.energy >= 50 ? 'You have the legs for it' : 'Tired legs, a risk' },
    { id: 'hide', label: 'Hide', hint: inGrass ? 'The cover here is good' : 'Little cover here' },
    { id: 'fight', label: 'Fight', hint: 'Antlers against teeth' },
  ];
  return { ...s, wolf: null, encounter: { kind: 'wolves', title: 'Wolves!', text, choices } };
}

export function choose(s: RoamState, id: Choice['id']): RoamState {
  const e = s.encounter;
  if (!e || e.done) return s;
  const r = rng(s.seed + s.steps * 17 + s.day)();
  const inGrass = groundAt(s.pos) === 'grass' || groundAt(s.pos) === 'bush';
  const p = id === 'bolt' ? 0.35 + s.meters.energy / 160 : id === 'hide' ? (inGrass ? 0.7 : 0.3) : 0.3;
  const m = { ...s.meters };
  let outcome: 'safe' | 'hurt' | 'killed' = 'safe';
  if (id === 'bolt') m.energy = clamp(m.energy - 20);
  if (r >= p) { m.health = clamp(m.health - (id === 'fight' ? 30 : 40)); outcome = m.health <= 0 ? 'killed' : 'hurt'; }
  else if (id === 'fight') m.health = clamp(m.health - 10);
  const text = outcome === 'safe'
    ? (id === 'bolt' ? 'You outrun them.' : id === 'hide' ? 'They pass you by.' : 'You drive them off, bruised.')
    : outcome === 'hurt' ? 'They catch you, but you tear free.' : 'The wolves take you.';
  return { ...s, meters: m, t: s.t + 0.04, encounter: { ...e, done: { choice: id, outcome, text } } };
}

/** Back to the map once the result has played. */
export function closeEncounter(s: RoamState): RoamState {
  if (!s.encounter?.done) return s;
  const killed = s.encounter.done.outcome === 'killed';
  return endCheck({ ...s, encounter: null, line: s.encounter.done.text, ...(killed ? { ended: 'died' as const } : {}) });
}

// ---------- the goal, always in view (his note, Dec 27: keep a clear view of the goal and its steps) ----------
export interface GoalStep { label: string; state: 'done' | 'now' | 'later' | 'locked'; note?: string; why?: string }
export interface GoalView { goal: string; chip: string; locked: boolean; steps: GoalStep[]; next: string; target: Pos | null }
const CLEARING_MID: Pos = { x: REGION.clearing.x + Math.floor(REGION.clearing.w / 2), y: REGION.clearing.y + Math.floor(REGION.clearing.h / 2) };

/** The closest tile of a kind, by walking distance as the crow flies (fine for one region). */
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
const foodNear = (s: RoamState) => nearestOf(s, (p) => REGION.foods.some((f) => f.at.x === p.x && f.at.y === p.y && !s.eaten.includes(`${p.x},${p.y}`)));

/**
 * What the goal is, which step you are on, and where the arrow points. When the next step is locked (his note, Dec 27:
 * "where does the arrow point if you can't reach your next goal until you've matured"), the arrow points to whatever
 * unlocks it (food so your antlers grow, cover to sleep or rest in), and the steps list shows the locked step and why.
 */
export function goalOf(s: RoamState): GoalView {
  const daysLeft = Math.max(0, LIFE_DAYS - s.day + 1);
  const found = s.foundClearing || s.won > 0;
  const tod = timeOf(s.t);
  const late = tod === 'dusk' || tod === 'night';
  const tired = s.meters.energy < 25;
  const lock = !s.grown ? (s.meters.food < GROW_FOOD ? 'food' : 'sleep') : tired ? 'rest' : null;
  const winWhy = lock === 'food' || lock === 'sleep' ? 'The hinds only take a grown stag. Your antlers grow overnight if you sleep fed.'
    : lock === 'rest' ? 'Courting takes energy. Rest or sleep first.' : undefined;
  const steps: GoalStep[] = [
    { label: 'Grow your antlers', state: s.grown ? 'done' : 'now', note: s.grown ? undefined : 'by dawn, if fed' },
    { label: 'Find the hinds in their clearing', state: found ? 'done' : 'now' },
    { label: `Win ${GOAL} hinds`, state: s.won >= GOAL ? 'done' : lock ? 'locked' : found ? 'now' : 'later', note: `${s.won}/${GOAL}`, why: s.won >= GOAL ? undefined : winWhy },
    { label: 'Do it before winter comes', state: s.ended === 'won' ? 'done' : 'later', note: `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left` },
  ];
  let chip: string, next: string, target: Pos | null;
  if (s.won >= GOAL) { chip = `Hinds ${GOAL}/${GOAL}`; next = 'You won the rut.'; target = null; }
  else if (lock === 'food') {
    chip = 'Eat to grow'; target = foodNear(s);
    next = `Your antlers grow overnight if you sleep with Food at ${GROW_FOOD} or more. The arrow points to the nearest food.`;
  } else if (lock === 'sleep' && late) {
    chip = 'Sleep to grow'; target = coverNear(s);
    next = 'You are fed. Sleep in cover and your antlers grow by dawn. The arrow points to cover.';
  } else if (!found) {
    chip = 'Find the hinds'; target = CLEARING_MID;
    next = lock === 'sleep' ? 'You are fed. Find where the hinds wait, then sleep in cover at dusk so your antlers grow.'
      : 'The hinds wait in a clearing to the north. Follow the arrow.';
  } else if (lock === 'sleep') {
    chip = 'Wait for night'; target = coverNear(s);
    next = 'You are fed. When the light turns to dusk, sleep in cover and your antlers grow by dawn. The arrow points to cover.';
  } else if (lock === 'rest') { chip = 'Rest first'; target = coverNear(s); next = 'Courting takes energy. Rest or sleep in cover, then go back to the hinds.'; }
  else { chip = `Hinds ${s.won}/${GOAL}`; target = CLEARING_MID; next = 'Walk up next to a hind and press Court.'; }
  return { goal: `Win the rut: win ${GOAL} hinds before winter.`, chip, locked: !!lock && s.won < GOAL, steps, next, target };
}
