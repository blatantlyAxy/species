// The side app's rules: one deer on one meadow grid. Plain TypeScript, no Phaser and no DOM, so the checks in
// scripts/check.ts can run them headless, as Mayfly's own engine checks do.
//
// Where Mayfly already has a rule, it is used as is: the deer's stats and per-turn drain (SPECIES), what higher
// stats cost each turn (upkeepOf), what foraging costs in Energy (foragingCost) and six-turn seasons (SEASON_LEN).
// Tile movement itself is new, so its numbers here are first guesses to play with, not balanced rules.

import { SEASON_LEN, SEASON_NAMES, SPECIES, foragingCost, upkeepOf } from '../../../src/engine';

export type TileKind = 'grass' | 'clover' | 'grazed' | 'brush' | 'water' | 'rock';

export interface TileDef {
  name: string;
  /** Energy one step onto this tile costs. Missing: you can't step here. */
  cost?: number;
  /** Food the tile starts with and grows back to, 0 to 4. */
  stock: number;
}

export const TILES: Record<TileKind, TileDef> = {
  grass: { name: 'Grass', cost: 1, stock: 2 },
  clover: { name: 'Clover', cost: 1, stock: 4 },
  grazed: { name: 'Grazed clover', cost: 1, stock: 0 },
  brush: { name: 'Tall brush', cost: 2, stock: 1 },
  water: { name: 'Stream', cost: 3, stock: 0 },
  rock: { name: 'Rocks', stock: 0 },
};

/** The order of tiles in the tile picture Phaser draws from (its tileset). */
export const TILE_ORDER: TileKind[] = ['grass', 'clover', 'grazed', 'brush', 'water', 'rock'];

// One meadow, 12 by 20 tiles. . grass, c clover, b tall brush, w stream, r rocks.
const MAP = [
  'rr....bb..rr',
  'r..c...b...r',
  '...cc.......',
  '..........bb',
  '.b....r....b',
  'bb...rr..c..',
  '.....r..ccc.',
  'w........c..',
  'ww..........',
  '.ww....bb...',
  '..ww...b....',
  'c..ww.......',
  'cc..ww...r..',
  'c....w...rr.',
  '.....ww.....',
  '..b...ww..c.',
  '.bb....w.cc.',
  '........ww..',
  'r...c....ww.',
  'rr.ccc....ww',
];
export const MAP_W = MAP[0].length;
export const MAP_H = MAP.length;
const LEGEND: Record<string, TileKind> = { '.': 'grass', c: 'clover', b: 'brush', w: 'water', r: 'rock' };

export interface Pos { x: number; y: number }
export const samePos = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y;

export interface Step extends Pos {
  /** Energy this step costs. */
  cost: number;
  /** Which turn the step lands in: 0 this turn, 1 the next, and so on. */
  turn: number;
}

export interface Plan {
  to: Pos;
  steps: Step[];
  /** Energy all the steps cost, not counting the drain at the end of each turn crossed. */
  energy: number;
  /** Turns that end on the way (0 when you arrive this turn). */
  turnsCrossed: number;
  /** Energy left on arrival, with each crossed turn's drain counted. */
  energyOnArrival: number;
}

export interface MeadowState {
  tiles: TileKind[][];
  stock: number[][];
  deer: Pos;
  facing: 1 | -1;
  energy: number;
  food: number;
  /** Turns lived since the side app started. */
  turn: number;
  stepsLeft: number;
}

const deer = SPECIES.deer;
const up = upkeepOf('deer', deer.baseStats);

/** Steps a deer can take in one turn. A first guess from Mobility: 2 plus half of it (6 gives 5). */
export const STEPS_PER_TURN = 2 + Math.floor(deer.baseStats.mobility / 2);
/** Energy and Food every turn costs, from Mayfly's own drain and upkeep. */
export const TURN_DRAIN = { energy: deer.drain.energy + up.energy, food: deer.drain.satiety + up.hunger };
/** Energy one Rest gives back. */
export const REST_GAIN = 25;

export function seasonOf(turn: number): number { return Math.floor(turn / SEASON_LEN) % 4; }
export function seasonName(turn: number): string { return SEASON_NAMES[seasonOf(turn)]; }

export function newMeadow(): MeadowState {
  const tiles = MAP.map((row) => [...row].map((ch) => LEGEND[ch] ?? 'grass'));
  return {
    tiles,
    stock: tiles.map((row) => row.map((k) => TILES[k].stock)),
    deer: { x: 5, y: 9 },
    facing: 1,
    energy: 80,
    food: 70,
    turn: 0,
    stepsLeft: STEPS_PER_TURN,
  };
}

export const inside = (p: Pos) => p.x >= 0 && p.y >= 0 && p.x < MAP_W && p.y < MAP_H;
export const tileAt = (s: MeadowState, p: Pos): TileKind => s.tiles[p.y][p.x];
export const stepCost = (s: MeadowState, p: Pos): number | undefined => (inside(p) ? TILES[tileAt(s, p)].cost : undefined);

/** The cheapest way to a tile, in Energy (fewest steps when Energy ties). Undefined when it can't be reached. */
export function planTo(s: MeadowState, to: Pos): Plan | undefined {
  if (!inside(to) || stepCost(s, to) === undefined || samePos(s.deer, to)) return undefined;
  const key = (p: Pos) => p.y * MAP_W + p.x;
  const best = new Map<number, { e: number; n: number; from?: Pos }>([[key(s.deer), { e: 0, n: 0 }]]);
  const open: Pos[] = [s.deer];
  while (open.length) {
    open.sort((a, b) => best.get(key(a))!.e - best.get(key(b))!.e || best.get(key(a))!.n - best.get(key(b))!.n);
    const cur = open.shift()!;
    const here = best.get(key(cur))!;
    if (samePos(cur, to)) break;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nxt = { x: cur.x + dx, y: cur.y + dy };
      const c = stepCost(s, nxt);
      if (c === undefined) continue;
      const e = here.e + c, n = here.n + 1;
      const old = best.get(key(nxt));
      if (!old || e < old.e || (e === old.e && n < old.n)) {
        best.set(key(nxt), { e, n, from: cur });
        if (!open.some((o) => samePos(o, nxt))) open.push(nxt);
      }
    }
  }
  if (!best.has(key(to))) return undefined;
  const path: Pos[] = [];
  for (let p: Pos | undefined = to; p && !samePos(p, s.deer); p = best.get(key(p))!.from) path.unshift(p);
  let left = s.stepsLeft, turn = 0, energy = 0, onArrival = s.energy;
  const steps: Step[] = path.map((p) => {
    if (left === 0) { turn++; left = STEPS_PER_TURN; onArrival -= TURN_DRAIN.energy; }
    left--;
    const cost = stepCost(s, p)!;
    energy += cost;
    onArrival -= cost;
    return { ...p, cost, turn };
  });
  return { to, steps, energy, turnsCrossed: turn, energyOnArrival: onArrival };
}

export type StepResult =
  | { ok: true; turnEnded: boolean; seasonChanged: boolean }
  | { ok: false; why: 'tired' | 'blocked' };

/** Take one step to a next-door tile. Ends the turn first if this turn's steps are used up. */
export function stepTo(s: MeadowState, p: Pos): StepResult {
  const c = stepCost(s, p);
  if (c === undefined || Math.abs(p.x - s.deer.x) + Math.abs(p.y - s.deer.y) !== 1) return { ok: false, why: 'blocked' };
  let turnEnded = false, seasonChanged = false;
  if (s.stepsLeft === 0) {
    seasonChanged = endTurn(s);
    turnEnded = true;
  }
  if (s.energy < c) return { ok: false, why: 'tired' };
  if (p.x !== s.deer.x) s.facing = p.x > s.deer.x ? 1 : -1;
  s.deer = { x: p.x, y: p.y };
  s.energy -= c;
  s.stepsLeft--;
  return { ok: true, turnEnded, seasonChanged };
}

/** End the turn: Mayfly's own drain, and the clover grows back a little. Says whether a new season began. */
export function endTurn(s: MeadowState): boolean {
  const before = seasonOf(s.turn);
  s.turn++;
  s.energy = Math.max(0, s.energy - TURN_DRAIN.energy);
  s.food = Math.max(0, s.food - TURN_DRAIN.food);
  s.stepsLeft = STEPS_PER_TURN;
  const winter = seasonOf(s.turn) === 3;
  for (let y = 0; y < MAP_H; y++) for (let x = 0; x < MAP_W; x++) {
    const max = s.tiles[y][x] === 'grazed' ? TILES.clover.stock : TILES[s.tiles[y][x]].stock;
    if (!winter && s.stock[y][x] < max) s.stock[y][x] = Math.min(max, s.stock[y][x] + 0.25);
    if (s.tiles[y][x] === 'grazed' && s.stock[y][x] >= 2) s.tiles[y][x] = 'clover';
  }
  return seasonOf(s.turn) !== before;
}

export interface EatPreview { food: number; energy: number; why?: string }

/** What eating here would give and cost. Foraging's Energy cost is Mayfly's own (foragingCost). */
export function eatPreview(s: MeadowState): EatPreview {
  const stock = s.stock[s.deer.y][s.deer.x];
  const kind = tileAt(s, s.deer);
  const energy = foragingCost(stock);
  const food = Math.round(stock * (kind === 'clover' ? 7 : 5));
  if (stock < 1) return { food: 0, energy, why: kind === 'grazed' ? 'Eaten down. It grows back.' : 'Nothing to eat here.' };
  if (s.energy < energy) return { food, energy, why: 'Too tired to forage. Rest first.' };
  return { food, energy };
}

/** Eat here. Eating takes the rest of the turn. */
export function eat(s: MeadowState): { ok: boolean; food: number; seasonChanged: boolean } {
  const p = eatPreview(s);
  if (p.why) return { ok: false, food: 0, seasonChanged: false };
  s.energy -= p.energy;
  s.food = Math.min(100, s.food + p.food);
  s.stock[s.deer.y][s.deer.x] = Math.max(0, s.stock[s.deer.y][s.deer.x] - 2);
  if (tileAt(s, s.deer) === 'clover' && s.stock[s.deer.y][s.deer.x] < 1) s.tiles[s.deer.y][s.deer.x] = 'grazed';
  return { ok: true, food: p.food, seasonChanged: endTurn(s) };
}

/** Rest: get Energy back. Resting takes the rest of the turn. */
export function rest(s: MeadowState): { gained: number; seasonChanged: boolean } {
  const before = s.energy;
  s.energy = Math.min(100, s.energy + REST_GAIN);
  const gained = s.energy - before;
  return { gained, seasonChanged: endTurn(s) };
}
