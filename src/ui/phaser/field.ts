// 2.8.0 groundwork: the first tile scene. The place you stand in, seen from above as a small field of tiles, so your
// animal can be seen moving tile by tile. Plain data and pure functions (no Phaser, no DOM), so the layout and the
// paths can be tested. Game rules are untouched: walking to a food is only the picture of the Eat the game plays.
import type { Biome } from '../pixel/art';

/** Every number the tile scene uses, in one place. Lengths are art pixels. */
export const FIELD = {
  /** Small enough that a phone shows all of its width at twice size. */
  cols: 11,
  rows: 10,
  /** One tile is the size of one animal. */
  tile: 16,
  /** How many tiles each food on the eat menu grows on. */
  foodTiles: 2,
  /** Foods grow this near to where you start, in tiles (closest, furthest). */
  foodNear: 2,
  foodFar: 5,
  /** Foods grow within this many rows of where you start, so a short phone screen still shows them. */
  foodRows: 2,
  /** Step diagonally too; false keeps to up, down, left and right, so every hop is one whole tile. */
  diagonal: false,
  /** One hop, in milliseconds, how high it lifts, and how much the animal squashes when it lands. */
  hopMs: 150,
  hopPx: 3,
  squash: 0.16,
  /** How long the animal eats on its tile. */
  munchMs: 650,
  /** The smallest zoom: each art pixel is at least this many screen pixels. */
  zoom: 2,
};

/** What a tile holds: open ground you can stand on, or something in the way. */
export const OPEN = 0;
export const BUSH = 1;
export const TREE = 2;
export const ROCK = 3;
export const WATER = 4;
export type Terrain = typeof OPEN | typeof BUSH | typeof TREE | typeof ROCK | typeof WATER;

export interface Field {
  place: string;
  biome: Biome;
  cols: number;
  rows: number;
  /** One entry per tile, row by row (index = row * cols + col). */
  ground: Terrain[];
  /** The tile you stand on when you arrive. */
  start: number;
  /** Tiles you can reach from the start, in the order a walk would find them. */
  reach: Set<number>;
}

/** A small, fast random number source from a seed, so each place is always laid out the same way. */
export function seeded(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const tileOf = (f: { cols: number }, c: number, r: number) => r * f.cols + c;
export const colOf = (f: { cols: number }, i: number) => i % f.cols;
export const rowOf = (f: { cols: number }, i: number) => Math.floor(i / f.cols);
/** Steps between two tiles, the way a walk counts them. */
export const steps = (f: { cols: number }, a: number, b: number) => {
  const dc = Math.abs(colOf(f, a) - colOf(f, b)); const dr = Math.abs(rowOf(f, a) - rowOf(f, b));
  return FIELD.diagonal ? Math.max(dc, dr) : dc + dr;
};

function neighbours(f: Field, i: number): number[] {
  const c = colOf(f, i); const r = rowOf(f, i);
  const dirs = FIELD.diagonal
    ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
    : [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const out: number[] = [];
  for (const [dc, dr] of dirs) {
    const nc = c + dc; const nr = r + dr;
    if (nc < 0 || nr < 0 || nc >= f.cols || nr >= f.rows) continue;
    // no cutting a corner past something in the way
    if (dc && dr && (f.ground[tileOf(f, nc, r)] !== OPEN || f.ground[tileOf(f, c, nr)] !== OPEN)) continue;
    out.push(tileOf(f, nc, nr));
  }
  return out;
}

/** The way from one tile to the nearest of some others, one tile per hop, around anything in the way. */
export function findWay(f: Field, from: number, to: number[], avoid: Set<number> = new Set()): number[] | null {
  const goals = new Set(to.filter((t) => f.ground[t] === OPEN));
  if (!goals.size) return null;
  if (goals.has(from)) return [];
  const prev = new Map<number, number>([[from, -1]]);
  const queue = [from];
  while (queue.length) {
    const i = queue.shift()!;
    for (const n of neighbours(f, i)) {
      if (prev.has(n) || f.ground[n] !== OPEN || (avoid.has(n) && !goals.has(n))) continue;
      prev.set(n, i);
      if (goals.has(n)) {
        const way = [n];
        let k = i;
        while (k !== from) { way.unshift(k); k = prev.get(k)!; }
        return way;
      }
      queue.push(n);
    }
  }
  return null;
}

/** Lay out a place: open ground with a few things in the way, by biome, always the same for the same place. */
export function makeField(place: string, biome: Biome): Field {
  const cols = FIELD.cols; const rows = FIELD.rows;
  const r = seeded(`field:${place}`);
  const ground: Terrain[] = new Array(cols * rows).fill(OPEN);
  const start = tileOf({ cols }, Math.floor(cols / 2), Math.floor(rows / 2) - 1);
  const f: Field = { place, biome, cols, rows, ground, start, reach: new Set() };
  const keepClear = (i: number) => steps(f, i, start) <= 1;
  const put = (c: number, rr: number, t: Terrain) => {
    if (c < 0 || rr < 0 || c >= cols || rr >= rows) return;
    const i = tileOf(f, c, rr);
    if (!keepClear(i)) ground[i] = t;
  };
  if (biome === 'river') {
    // a stream across the lower part of the field, with a ford two tiles wide
    const ford = 3 + Math.floor(r() * (cols - 8));
    for (let c = 0; c < cols; c++) {
      const wob = Math.floor(Math.sin(c * 0.7 + r() * 0.5) * 0.9);
      if (c === ford || c === ford + 1) continue;
      put(c, rows - 3 + wob, WATER);
      put(c, rows - 2 + wob, WATER);
    }
    for (let k = 0; k < 4; k++) put(Math.floor(r() * cols), Math.floor(r() * (rows - 4)), BUSH);
  } else {
    const kind: Terrain = biome === 'forest' ? TREE : biome === 'highlands' ? ROCK : BUSH;
    const count = biome === 'forest' ? 11 : biome === 'highlands' ? 7 : 5;
    for (let k = 0; k < count; k++) {
      const c = Math.floor(r() * cols); const rr = Math.floor(r() * rows);
      put(c, rr, kind);
      // trees stand in small clumps, rocks sometimes come in pairs
      if (biome === 'forest' && r() < 0.5) put(c + (r() < 0.5 ? 1 : -1), rr, TREE);
      if (biome === 'highlands' && r() < 0.35) put(c + 1, rr, ROCK);
    }
  }
  // what can be reached from where you start
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const i = queue.shift()!;
    for (const n of neighbours(f, i)) if (!seen.has(n) && ground[n] === OPEN) { seen.add(n); queue.push(n); }
  }
  f.reach = seen;
  return f;
}

/**
 * Where each food on the eat menu grows: FIELD.foodTiles tiles each, the same tiles every time for the same place and
 * food. A tile you have grazed is skipped, so the food shows up on its next tile instead.
 */
export function foodTiles(f: Field, foods: string[], grazed: Set<number>, blocked: Iterable<number> = []): Map<string, number[]> {
  const out = new Map<string, number[]>();
  const taken = new Set<number>([f.start, ...blocked]);
  const near = [...f.reach].filter((i) => {
    const d = steps(f, i, f.start);
    return d >= FIELD.foodNear && d <= FIELD.foodFar && Math.abs(rowOf(f, i) - rowOf(f, f.start)) <= FIELD.foodRows;
  }).sort((a, b) => a - b);
  for (const id of foods) {
    const r = seeded(`food:${f.place}:${id}`);
    const order = near.slice();
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const mine = order.filter((t) => !grazed.has(t) && !taken.has(t)).slice(0, FIELD.foodTiles);
    mine.forEach((t) => taken.add(t));
    out.set(id, mine);
  }
  return out;
}

/** Things you can hide beside: bushes, trees and rocks with open ground next to them that you can reach. */
export function coverTiles(f: Field): number[] {
  return f.ground.map((g, i) => i).filter((i) => (f.ground[i] === BUSH || f.ground[i] === TREE || f.ground[i] === ROCK)
    && besideOf(f, i).length > 0);
}

/** Open tiles you can reach right beside a tile (up, down, left, right). */
export function besideOf(f: Field, i: number): number[] {
  const c = colOf(f, i); const r = rowOf(f, i);
  return [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dc, dr]) => [c + dc, r + dr])
    .filter(([nc, nr]) => nc >= 0 && nr >= 0 && nc < f.cols && nr < f.rows)
    .map(([nc, nr]) => tileOf(f, nc, nr))
    .filter((n) => f.ground[n] === OPEN && f.reach.has(n));
}

/**
 * Where the way to each neighbouring place leaves the field: a tile on the edge, on the side the place lies on the
 * map (dx, dy point from here to there). Each way out gets its own tile.
 */
export function exitTiles(f: Field, ways: { id: string; dx: number; dy: number }[]): Map<string, number> {
  const out = new Map<string, number>();
  const edge = [...f.reach].filter((i) => {
    const c = colOf(f, i); const r = rowOf(f, i);
    return c === 0 || r === 0 || c === f.cols - 1 || r === f.rows - 1;
  });
  const sc = colOf(f, f.start) + 0.5; const sr = rowOf(f, f.start) + 0.5;
  const taken = new Set<number>();
  for (const w of ways) {
    const want = Math.atan2(w.dy, w.dx);
    let best = -1; let bestCost = Infinity;
    for (const i of edge) {
      if (taken.has(i)) continue;
      const a = Math.atan2(rowOf(f, i) + 0.5 - sr, colOf(f, i) + 0.5 - sc);
      let d = Math.abs(a - want);
      if (d > Math.PI) d = 2 * Math.PI - d;
      // two ways out never stand side by side
      const crowd = [...taken].some((t) => steps(f, t, i) <= 1) ? 1 : 0;
      const cost = d + crowd;
      if (cost < bestCost) { bestCost = cost; best = i; }
    }
    if (best >= 0) { out.set(w.id, best); taken.add(best); }
  }
  return out;
}
