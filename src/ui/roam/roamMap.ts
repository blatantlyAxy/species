// Free roam: the one map. The game's eight places are stitched into a single valley you walk across, laid out the
// way the engine's own map has them (LOCATIONS x and y). Each place is an area of its own look (meadow, wood, river,
// highland), walled from its neighbours by trees or rock, with a gap and a dirt path wherever the engine has a path
// between the two places. So the walk is the engine's map: the Glen is reached through the Deep Pines, as in the game.
// Pure functions, no DOM.
import { LOCATIONS } from '../../engine/data';
import type { Biome } from '../../engine/types';

export const TILE = 16;
export const COLS = 60;
export const ROWS = 72;

export type Ground = 'ground' | 'grass' | 'water' | 'ford' | 'bank' | 'tree' | 'bush' | 'clear' | 'rock' | 'path' | 'cliff';
export type FoodKind = 'clover' | 'berries' | 'grass';
/** What a food spot sits beside, so the food on it fits (his note, Dec 28): water plants by water, grass foods by tall grass, nuts and leaves by trees. */
export type FoodSpot = 'water' | 'grass' | 'tree' | 'open';
export interface Pos { x: number; y: number }
export type Dir = 'up' | 'down' | 'left' | 'right';
export const DIR: Record<Dir, Pos> = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export interface Gap { a: string; b: string; at: Pos; /** a spot a few steps through the gap, on each side, by place */ into: Record<string, Pos> }
export interface Region {
  ground: Ground[][];
  /** which engine place each tile belongs to */
  zone: string[][];
  foods: { at: Pos; kind: FoodKind; zone: string; spot: FoodSpot }[];
  /** the hinds' clearing, in the Open Meadow */
  clearing: { x: number; y: number; w: number; h: number };
  /** the middle of each place, in tiles */
  centre: Record<string, Pos>;
  /** where each engine path crosses the wall between two places */
  gaps: Gap[];
  /** the Glen's spring pool */
  pool: { x: number; y: number; rx: number; ry: number };
  /** the Falls (his idea, Dec 28): where the river starts, pouring off the ridge. Tiles: the fall's columns, the cliff's rows */
  falls: { x0: number; x1: number; cliffTop: number; base: number; streamTop: number; cliffRight: number };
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

/** Each place's middle on this map, from the engine's own map (0 to 100 each way). */
const centreOf = (id: string): Pos => ({ x: 4 + LOCATIONS[id].x * 0.52, y: 4 + LOCATIONS[id].y * 0.66 });
const PLACE_IDS = Object.keys(LOCATIONS);

/** The river's middle, in tiles, at a height in tiles: it comes in at the left edge, runs down past the ford to the reeds. */
const lowMid = (ty: number) => 2 + (ty - 20) * 0.33 + 2.2 * Math.sin(ty / 5);
/**
 * The Falls (his note, Dec 28): the river starts at the very top of the map, pouring over a cliff that is the map's
 * edge, with nothing above it. FALL_MID is the fall's middle, in tiles; the river bends from its pool down to the ford.
 */
const FALL_MID = 10, FALL_ROWS = 7, POOL_ROWS = 3, JOIN = 21;
const riverMid = (ty: number) => {
  if (ty >= JOIN) return lowMid(ty);
  const k = Math.max(0, Math.min(1, (ty - FALL_ROWS - 1) / (JOIN - FALL_ROWS - 1)));
  return FALL_MID + (lowMid(JOIN) - FALL_MID) * (k * k * (3 - 2 * k)) + 0.5 * Math.sin(ty / 2.6) * k * (1 - k) * 4;
};
export const RIVER_W = 3 * TILE;
/** Where the river leaves the Falls' pool and runs on, in tiles. */
const RIVER_TOP = FALL_ROWS + POOL_ROWS - 1;
/** The river's left bank in art pixels at a height in art pixels; NaN above where the river starts. */
export const riverLeft = (py: number) => (py < RIVER_TOP * TILE ? NaN : riverMid(py / TILE) * TILE - RIVER_W / 2);

/** A soft wobble for the borders between places, so they do not look ruled. */
const wobble = (x: number, y: number) => 1.6 * Math.sin(x * 0.45 + y * 0.21) + 1.1 * Math.sin(y * 0.53 - x * 0.17);

function zoneOfTile(x: number, y: number, centre: Record<string, Pos>): string {
  let best = PLACE_IDS[0], bd = 1e9;
  for (const id of PLACE_IDS) {
    const c = centre[id];
    const d = Math.hypot(x + 0.5 - c.x, (y + 0.5 - c.y) * 0.95) + wobble(x, y) * (id.charCodeAt(0) % 2 ? 1 : -1);
    if (d < bd) { bd = d; best = id; }
  }
  return best;
}

const linked = (a: string, b: string) => LOCATIONS[a].adj.includes(b);

export function makeWorld(): Region {
  const centre: Record<string, Pos> = Object.fromEntries(PLACE_IDS.map((id) => [id, centreOf(id)]));
  const zone: string[][] = Array.from({ length: ROWS }, (_, y) => Array.from({ length: COLS }, (_, x) => zoneOfTile(x, y, centre)));
  const g: Ground[][] = Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => 'ground' as Ground));
  const inMap = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const r = rng(2027);
  const biome = (x: number, y: number): Biome => LOCATIONS[zone[y][x]].biome;

  // the river and its banks
  for (let y = RIVER_TOP; y < ROWS; y++) {
    const x0 = Math.round(riverMid(y + 0.5) - 1.5);
    for (let x = x0; x < x0 + 3; x++) if (inMap(x, y)) g[y][x] = 'water';
    if (inMap(x0 - 1, y)) g[y][x0 - 1] = 'bank';
    if (inMap(x0 + 3, y)) g[y][x0 + 3] = 'bank';
  }
  // the Glen's spring pool, sheltered and still
  const gc = centre.sheltered_glen;
  const pool = { x: gc.x + 2, y: gc.y - 3, rx: 2.4, ry: 1.6 };
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = ((x + 0.5 - pool.x) / pool.rx) ** 2 + ((y + 0.5 - pool.y) / pool.ry) ** 2;
    if (d < 1) g[y][x] = 'water';
    else if (d < 1.9 && g[y][x] === 'ground') g[y][x] = 'bank';
  }

  // what grows in each place: tall grass, trees, bushes and rock, as much as the engine's own food and cover say
  const blob = (cx: number, cy: number, rx: number, ry: number, only: string) => {
    for (let y = Math.max(0, Math.floor(cy - ry - 2)); y < Math.min(ROWS, cy + ry + 2); y++)
      for (let x = Math.max(0, Math.floor(cx - rx - 2)); x < Math.min(COLS, cx + rx + 2); x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + 0.15 * Math.sin(x * 1.7 + y * 0.9);
        if (d < 1 && g[y][x] === 'ground' && zone[y][x] === only) g[y][x] = 'grass';
      }
  };
  const tilesOf = (id: string) => {
    const out: Pos[] = [];
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) if (zone[y][x] === id) out.push({ x, y });
    return out;
  };
  for (const id of PLACE_IDS) {
    const loc = LOCATIONS[id];
    const tiles = tilesOf(id);
    const pick = () => tiles[Math.floor(r() * tiles.length)];
    // tall grass: more where there is more to eat; reeds along the water at the Reed Bank
    const patches = loc.biome === 'highlands' ? 2 : loc.biome === 'forest' ? 2 : Math.max(1, Math.round(loc.food / 1.6));
    for (let i = 0; i < patches; i++) { const p = pick(); blob(p.x, p.y, 1.6 + r() * 2.4, 1.6 + r() * 2.6, id); }
    if (id === 'reed_bank') for (const p of tiles) {
      const nearWater = [-2, -1, 1, 2].some((dx) => inMap(p.x + dx, p.y) && g[p.y][p.x + dx] === 'water');
      if (nearWater && g[p.y][p.x] === 'ground' && r() < 0.75) g[p.y][p.x] = 'grass';
    }
    // trees in the woods, a few elsewhere; rock on the high ground
    const treeOdds = id === 'deep_pines' ? 0.2 : id === 'birch_edge' ? 0.11 : id === 'sheltered_glen' ? 0.08 : loc.biome === 'highlands' ? 0.015 : 0.012;
    const rockOdds = id === 'windy_ridge' ? 0.07 : id === 'sheltered_glen' ? 0.02 : 0;
    const bushOdds = loc.cover >= 3 ? 0.03 : 0.006;
    for (const p of tiles) {
      if (g[p.y][p.x] !== 'ground' && g[p.y][p.x] !== 'grass') continue;
      const v = r();
      if (v < treeOdds) g[p.y][p.x] = 'tree';
      else if (v < treeOdds + rockOdds) g[p.y][p.x] = 'rock';
      else if (v < treeOdds + rockOdds + bushOdds) g[p.y][p.x] = 'bush';
    }
  }
  // the hinds' clearing, in the middle of the Open Meadow
  const mc = centre.open_meadow;
  const clearing = { x: Math.round(mc.x - 3.5), y: Math.round(mc.y - 3), w: 7, h: 4 };
  for (let y = clearing.y - 1; y < clearing.y + clearing.h + 1; y++) for (let x = clearing.x - 1; x < clearing.x + clearing.w + 1; x++) {
    const inside = y >= clearing.y && y < clearing.y + clearing.h && x >= clearing.x && x < clearing.x + clearing.w;
    g[y][x] = inside ? 'clear' : g[y][x] === 'tree' || g[y][x] === 'rock' ? 'ground' : g[y][x];
  }

  // walls between places: a line of trees in the woods and the lowlands, rock on the high ground; the map's own edge too
  const wallOf = (x: number, y: number): Ground => (biome(x, y) === 'highlands' ? 'rock' : 'tree');
  const borderWith = (x: number, y: number): string | null => {
    for (const d of Object.values(DIR)) {
      const nx = x + d.x, ny = y + d.y;
      if (inMap(nx, ny) && zone[ny][nx] !== zone[y][x]) return zone[ny][nx];
    }
    return null;
  };
  // the gaps: for each engine path, the border tile nearest the middle between the two places
  const gaps: Gap[] = [];
  for (const a of PLACE_IDS) for (const b of LOCATIONS[a].adj) {
    if (a > b) continue;
    const mid = { x: (centre[a].x + centre[b].x) / 2, y: (centre[a].y + centre[b].y) / 2 };
    let best: Pos | null = null, bd = 1e9;
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) {
      if (zone[y][x] !== a) continue;
      if (!Object.values(DIR).some((d) => zone[y + d.y][x + d.x] === b)) continue;
      if (g[y][x] === 'water') continue;
      const d = Math.hypot(x - mid.x, y - mid.y);
      if (d < bd) { bd = d; best = { x, y }; }
    }
    if (best) gaps.push({ a, b, at: best, into: {} });
  }
  const inGap = (x: number, y: number) => gaps.some((gp) => Math.hypot(x - gp.at.x, y - gp.at.y) < 2.6);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    if (g[y][x] === 'water' || g[y][x] === 'bank' || g[y][x] === 'clear') continue;
    const edge = x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1;
    const other = borderWith(x, y);
    if (edge || (other && !inGap(x, y))) g[y][x] = wallOf(x, y);
    else if (other && inGap(x, y) && (g[y][x] === 'tree' || g[y][x] === 'rock' || g[y][x] === 'bush')) g[y][x] = 'ground';
  }

  // dirt paths from each place's middle to its gaps, so the way on is plain to see
  const carve = (from: Pos, to: Pos) => {
    const n = Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) * 2);
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const cx = from.x + (to.x - from.x) * k + 0.8 * Math.sin(k * Math.PI * 2 + from.x);
      const cy = from.y + (to.y - from.y) * k;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1]]) {
        const x = Math.round(cx) + dx, y = Math.round(cy) + dy;
        if (!inMap(x, y) || x === 0 || y === 0 || x === COLS - 1 || y === ROWS - 1) continue;
        const here = g[y][x];
        if (here === 'water' || here === 'clear' || here === 'ford') continue;
        if (borderWith(x, y) && !inGap(x, y)) continue;
        g[y][x] = here === 'bank' ? 'bank' : 'path';
      }
    }
  };
  for (const gp of gaps) { carve(centre[gp.a], gp.at); carve(centre[gp.b], gp.at); }

  // the ford: stones across the river at the Shallow Ford, where you can wade over
  const fc = centre.shallow_ford;
  for (const y of [Math.round(fc.y), Math.round(fc.y) + 1]) for (let x = 0; x < COLS; x++) if (g[y][x] === 'water' && zone[y][x] === 'shallow_ford') g[y][x] = 'ford';

  // the Falls (his idea, Dec 28; redone on his note the same day): the map's top edge is a cliff, and the river pours
  // straight down it from the edge into a round plunge pool. Nothing is above it: the Falls are where the land begins.
  const fx0 = Math.round(FALL_MID - 2), fx1 = fx0 + 3;
  const falls = { x0: fx0, x1: fx1, cliffTop: 0, base: FALL_ROWS, streamTop: 0, cliffRight: fx1 + 4 };
  for (let y = 0; y < FALL_ROWS; y++) for (let x = 0; x <= falls.cliffRight + Math.max(0, 4 - y); x++) g[y][x] = x >= fx0 && x <= fx1 ? 'water' : 'cliff';
  const pcx = FALL_MID, pcy = FALL_ROWS + 1.1;
  for (let y = FALL_ROWS; y < FALL_ROWS + POOL_ROWS + 1; y++) for (let x = 0; x <= fx1 + 5; x++) {
    const dd = ((x + 0.5 - pcx) / 3.8) ** 2 + ((y + 0.5 - pcy) / 2.1) ** 2;
    if (dd < 1) g[y][x] = 'water'; else if (dd < 1.5 && g[y][x] !== 'water') g[y][x] = 'bank';
  }
  // the river on from the pool to where it always ran, and nothing walkable left of it (the map's edge)
  for (let y = FALL_ROWS + 1; y < JOIN + 2; y++) {
    const x0 = Math.round(riverMid(y + 0.5) - 1.5);
    for (let x = 0; x < x0; x++) if (inMap(x, y) && (y < JOIN || g[y][x] !== 'water')) g[y][x] = 'rock';
    for (let x = x0; x < x0 + 3; x++) if (inMap(x, y)) g[y][x] = 'water';
    if (inMap(x0 + 3, y) && g[y][x0 + 3] !== 'water') g[y][x0 + 3] = 'bank';
    // nothing tall right on the bank, so the water reads from end to end
    if (inMap(x0 + 4, y) && ['tree', 'rock', 'bush'].includes(g[y][x0 + 4])) g[y][x0 + 4] = 'ground';
  }
  // open ground round the pool, so you can walk up to the Falls and stand in its spray
  for (let y = FALL_ROWS; y < FALL_ROWS + 4; y++) for (let x = fx1 + 2; x <= fx1 + 7; x++) if (inMap(x, y) && ['tree', 'rock', 'bush', 'cliff'].includes(g[y][x]) && !(y < FALL_ROWS)) g[y][x] = 'ground';
  // no sealed pockets: open ground that trees and rock wall off gets a way in through the nearest of them, and a
  // scrap of ground nothing can open (between the cliff, the river and the map's edge) becomes rock
  {
    const open = (x: number, y: number) => inMap(x, y) && !['edge', 'water', 'tree', 'rock', 'cliff'].includes(g[y][x]);
    const soft = (x: number, y: number) => inMap(x, y) && (g[y][x] === 'tree' || g[y][x] === 'rock') && y > 0 && x > 0 && y < ROWS - 1 && x < COLS - 1;
    const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let pass = 0; pass < 40; pass++) {
      const seen = new Int8Array(COLS * ROWS);
      const c0 = centre.open_meadow, q: number[] = [Math.round(c0.y) * COLS + Math.round(c0.x)];
      seen[q[0]] = 1;
      for (let i = 0; i < q.length; i++) { const x = q[i] % COLS, y = (q[i] / COLS) | 0; for (const [dx, dy] of N4) { const k = (y + dy) * COLS + x + dx; if (open(x + dx, y + dy) && !seen[k]) { seen[k] = 1; q.push(k); } } }
      let lost = -1;
      for (let k = 0; k < COLS * ROWS && lost < 0; k++) if (!seen[k] && open(k % COLS, (k / COLS) | 0)) lost = k;
      if (lost < 0) break;
      // walk out from the pocket through trees and rock to the nearest open ground that is reached
      const from = new Int32Array(COLS * ROWS).fill(-2), bq = [lost];
      from[lost] = -1;
      let hit = -1;
      for (let i = 0; i < bq.length && hit < 0; i++) {
        const x = bq[i] % COLS, y = (bq[i] / COLS) | 0;
        for (const [dx, dy] of N4) {
          const nx = x + dx, ny = y + dy, k = ny * COLS + nx;
          if (!inMap(nx, ny) || from[k] !== -2) continue;
          if (open(nx, ny) && seen[k]) { from[k] = bq[i]; hit = k; break; }
          if (open(nx, ny) || soft(nx, ny)) { from[k] = bq[i]; bq.push(k); }
        }
      }
      if (hit < 0) { for (const k of bq) if (open(k % COLS, (k / COLS) | 0)) g[(k / COLS) | 0][k % COLS] = 'rock'; continue; }
      for (let k = from[hit]; k >= 0; k = from[k]) { const x = k % COLS, y = (k / COLS) | 0; if (!open(x, y)) g[y][x] = 'ground'; }
    }
  }
  // food: as many spots as the engine's own Food for the place says
  const foods: Region['foods'] = [];
  const kinds: FoodKind[] = ['clover', 'berries', 'grass'];
  const beside = (p: Pos, t: Ground[]) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([dx, dy]) => inMap(p.x + dx, p.y + dy) && t.includes(g[p.y + dy][p.x + dx]));
  const spotOf = (p: Pos): FoodSpot => beside(p, ['water', 'ford']) ? 'water' : beside(p, ['grass']) ? 'grass' : beside(p, ['tree']) ? 'tree' : 'open';
  for (const id of PLACE_IDS) {
    // one more than the place's Food, and two at least, so a small animal or a hunter always has a meal near (Dec 27, was the Food alone)
    const want = Math.max(2, LOCATIONS[id].food + 1);
    const tiles = tilesOf(id).filter((p) => (g[p.y][p.x] === 'ground' || g[p.y][p.x] === 'grass') && !borderWith(p.x, p.y));
    // the spots that make the place's promise true come first (his note, Dec 28: tall grass said good food and had
    // none near): one by the water where the place has water, two at the edge of its tall grass, then any
    const firsts: FoodSpot[] = ['water', 'grass', 'grass'];
    for (let i = 0; i < want && tiles.length; i++) {
      const sought = firsts[i];
      const fit = sought ? tiles.filter((p) => g[p.y][p.x] === 'ground' && spotOf(p) === sought) : [];
      const pool = fit.length ? fit : tiles;
      const at = pool[Math.floor(r() * pool.length)];
      tiles.splice(tiles.indexOf(at), 1);
      // food sits on open ground, so tall grass never hides it (his note, Dec 27: food was hard to make out)
      g[at.y][at.x] = 'ground';
      foods.push({ at, kind: kinds[i % 3], zone: id, spot: spotOf(at) });
    }
  }
  // a few steps through each gap on each side, on open ground: where the arrow aims, so it leads you through
  for (const gp of gaps) for (const side of [gp.a, gp.b]) {
    const c = centre[side], d = Math.hypot(c.x - gp.at.x, c.y - gp.at.y) || 1;
    const want = { x: gp.at.x + ((c.x - gp.at.x) / d) * 4, y: gp.at.y + ((c.y - gp.at.y) / d) * 4 };
    let best = gp.at, bd = 1e9;
    for (let y = Math.max(0, Math.floor(want.y) - 4); y < Math.min(ROWS, want.y + 5); y++) for (let x = Math.max(0, Math.floor(want.x) - 4); x < Math.min(COLS, want.x + 5); x++) {
      const t = g[y][x];
      if (zone[y][x] !== side || t === 'water' || t === 'tree' || t === 'rock') continue;
      const dd = Math.hypot(x - want.x, y - want.y);
      if (dd < bd) { bd = dd; best = { x, y }; }
    }
    gp.into[side] = best;
  }
  return { ground: g, zone, foods, clearing, centre, gaps, pool, falls };
}

export const REGION = makeWorld();

export const groundAt = (p: Pos): Ground | 'edge' => (p.x < 0 || p.y < 0 || p.x >= COLS || p.y >= ROWS ? 'edge' : REGION.ground[p.y][p.x]);
export const zoneAt = (p: Pos): string => REGION.zone[Math.max(0, Math.min(ROWS - 1, p.y))][Math.max(0, Math.min(COLS - 1, p.x))];
export const near = (a: Pos, b: Pos) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

// ---------- landmarks (2.10.10, his ask, Dec 31: "add more landmarks like the waterfall for players to find") ----------
export type LandmarkId = 'old_pine' | 'great_boulder' | 'beaver_lodge' | 'hollow_log';
/** Where each landmark stands: the tile under it (on land it is solid, like a tree) and the place it is in. The beaver
 *  lodge sits out in the river, so it blocks nothing. Each is put on open ground with open ground all round it, so it
 *  never closes a way through. */
export const LANDMARKS: { id: LandmarkId; at: Pos; onWater?: boolean }[] = (() => {
  const foods = new Set(REGION.foods.map((f) => `${f.at.x},${f.at.y}`));
  const g = (x: number, y: number) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? 'edge' : REGION.ground[y][x]);
  const roomy = (x: number, y: number) => {
    for (let dy = -2; dy <= 1; dy++) for (let dx = -2; dx <= 2; dx++) { const t = g(x + dx, y + dy); if (t !== 'ground' || foods.has(`${x + dx},${y + dy}`)) return false; }
    return true;
  };
  const nearest = (want: Pos, ok: (x: number, y: number) => boolean): Pos => {
    let best: Pos | null = null, bd = 1e9;
    for (let y = 1; y < ROWS - 1; y++) for (let x = 1; x < COLS - 1; x++) if (ok(x, y)) { const d = Math.abs(x - want.x) + Math.abs(y - want.y); if (d < bd) { bd = d; best = { x, y }; } }
    return best ?? want;
  };
  const pine = nearest({ x: 47, y: 33 }, roomy);
  const boulder = nearest({ x: 26, y: 6 }, roomy);
  const log = nearest({ x: 46, y: 58 }, roomy);
  // the lodge: a river tile with the bank beside it on its left, low on the river
  const lodge = nearest({ x: 10, y: 55 }, (x, y) => g(x, y) === 'water' && g(x - 1, y) === 'bank' && g(x + 1, y) === 'water' && g(x, y - 1) === 'water' && g(x, y + 1) === 'water');
  return [{ id: 'old_pine', at: pine }, { id: 'great_boulder', at: boulder }, { id: 'beaver_lodge', at: lodge, onWater: true }, { id: 'hollow_log', at: log }];
})();
const LANDMARK_TILES = new Set(LANDMARKS.filter((l) => !l.onWater).flatMap((l) => (l.id === 'hollow_log' ? [-1, 0] : [0]).map((dx) => `${l.at.x + dx},${l.at.y}`)));
export const walkable = (p: Pos) => { const t = groundAt(p); return t !== 'edge' && t !== 'water' && t !== 'tree' && t !== 'rock' && t !== 'cliff' && !LANDMARK_TILES.has(`${p.x},${p.y}`); };
/** Where the path from one place into its neighbour crosses the wall. */
export const gapBetween = (a: string, b: string): Pos | null => REGION.gaps.find((g) => (g.a === a && g.b === b) || (g.a === b && g.b === a))?.at ?? null;
/** A spot a few steps into place `b` through its gap from place `a`. */
export const throughGap = (a: string, b: string): Pos | null => REGION.gaps.find((g) => (g.a === a && g.b === b) || (g.a === b && g.b === a))?.into[b] ?? null;
export const placeName = (id: string) => LOCATIONS[id]?.name ?? '';
export const placeBlurb = (id: string) => LOCATIONS[id]?.blurb ?? '';
export const linkedPlaces = linked;
