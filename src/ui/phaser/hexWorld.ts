// 2.8.0 groundwork: the hex board demo (Phaser preview only). A small world of its own, not the game's engine: a deer
// steps from hex to hex, eats what each hex holds, and reads danger from the colour of the hexes around it. Nothing
// here draws; HexScene.ts draws it and HexDemo.tsx holds the buttons. Pointy-top hexes in axial coordinates (q, r).
import type { FoodSpriteId } from '../pixel/art';

export type Hex = { q: number; r: number };
export type Terrain = 'meadow' | 'forest' | 'scrub' | 'water' | 'rock';
export type DangerBand = 'calm' | 'wary' | 'danger';
export type Seen = 'clear' | 'guess' | 'fog';

export const DIRS: Hex[] = [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }];
export const key = (h: Hex) => `${h.q},${h.r}`;
export const add = (a: Hex, b: Hex): Hex => ({ q: a.q + b.q, r: a.r + b.r });
export const dist = (a: Hex, b: Hex) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
export const neighbours = (h: Hex) => DIRS.map((d) => add(h, d));

/** Every hex within n steps of h, nearest first. */
export function around(h: Hex, n: number): Hex[] {
  const out: Hex[] = [];
  for (let q = -n; q <= n; q++) for (let r = Math.max(-n, -q - n); r <= Math.min(n, -q + n); r++) out.push({ q: h.q + q, r: h.r + r });
  return out.sort((a, b) => dist(a, h) - dist(b, h));
}

/** Where a hex sits, in units of its size (centre to corner). */
export const toXY = (h: Hex) => ({ x: Math.sqrt(3) * (h.q + h.r / 2), y: 1.5 * h.r });

// ---- the world, the same for a seed every time ---------------------------------------------------------------------

function hash(q: number, r: number, seed: number, salt: number): number {
  let h = (q * 374761393 + r * 668265263 + seed * 2246822519 + salt * 3266489917) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Smooth noise over the plane: a few hexes from one bump to the next, so woods and meadows come in patches. */
function noise(h: Hex, seed: number, salt: number, scale: number): number {
  const { x, y } = toXY(h);
  const fx = x / scale, fy = y / scale;
  const x0 = Math.floor(fx), y0 = Math.floor(fy);
  const sx = fx - x0, sy = fy - y0;
  const s = (t: number) => t * t * (3 - 2 * t);
  const v = (i: number, j: number) => hash(i, j, seed, salt);
  const a = v(x0, y0) + (v(x0 + 1, y0) - v(x0, y0)) * s(sx);
  const b = v(x0, y0 + 1) + (v(x0 + 1, y0 + 1) - v(x0, y0 + 1)) * s(sx);
  return a + (b - a) * s(sy);
}

export function terrainOf(h: Hex, seed: number): Terrain {
  if (h.q === 0 && h.r === 0) return 'meadow';
  const wet = noise(h, seed, 1, 3.2), wood = noise(h, seed, 2, 2.6);
  if (wet > 0.8) return 'water';
  if (wet < 0.16 && wood < 0.45) return 'rock';
  if (wood > 0.6) return 'forest';
  if (wood > 0.48) return 'scrub';
  return 'meadow';
}

export type FoodKind = { sprite: FoodSpriteId; label: string; food: number };
const FOODS: Record<Terrain, FoodKind[]> = {
  meadow: [{ sprite: 'grass', label: 'grass', food: 8 }, { sprite: 'clover', label: 'clover', food: 11 }, { sprite: 'flowers', label: 'flowers', food: 9 }],
  forest: [{ sprite: 'acorns', label: 'acorns', food: 15 }, { sprite: 'leaves', label: 'leaves', food: 9 }, { sprite: 'buds', label: 'buds', food: 10 }],
  scrub: [{ sprite: 'berries', label: 'berries', food: 13 }, { sprite: 'hips', label: 'rose hips', food: 11 }, { sprite: 'bramble', label: 'bramble', food: 7 }],
  water: [{ sprite: 'reeds', label: 'reeds', food: 7 }, { sprite: 'lily', label: 'water lilies', food: 9 }],
  rock: [{ sprite: 'heather', label: 'heather', food: 6 }],
};

/** What a hex grows, and how much when it is full (0 to 3). */
export function cropOf(h: Hex, seed: number): { kind: FoodKind; max: number } {
  const t = terrainOf(h, seed);
  const list = FOODS[t];
  const kind = list[Math.floor(hash(h.q, h.r, seed, 3) * list.length)];
  const roll = hash(h.q, h.r, seed, 4);
  const max = t === 'rock' ? (roll > 0.5 ? 1 : 0) : roll < 0.12 ? 0 : roll < 0.4 ? 1 : roll < 0.75 ? 2 : 3;
  return { kind, max: h.q === 0 && h.r === 0 ? 2 : max };
}

export const TERRAIN_NAME: Record<Terrain, string> = { meadow: 'Meadow', forest: 'Woods', scrub: 'Scrub', water: 'Stream', rock: 'Rocks' };

// ---- a life on the board --------------------------------------------------------------------------------------------

export type Meters = { food: number; energy: number; health: number };
export type HexState = {
  seed: number; turn: number; at: Hex; meters: Meters;
  /** hexes eaten from: how many are gone, and the turn the last one went */
  eaten: Record<string, { gone: number; since: number }>;
  /** the wolf pack's den of the moment: a point on the plane, drifting each turn (never drawn) */
  pack: { x: number; y: number }; packGoal: { x: number; y: number };
  ended: null | 'killed' | 'starved' | 'season';
  /** what the last turn did, for the line under the board */
  last: { kind: 'start' | 'step' | 'eat' | 'rest' | 'attack' | 'end'; text: string; hurt?: number; from?: Hex };
};

export const TURNS = 30;
export const STEP_COST = { food: 3, energy: 6 };
export const REGROW = 5; // turns for one bite to grow back

export function newHexLife(seed = Math.floor(Math.random() * 1e6)): HexState {
  const a = hash(0, 0, seed, 9) * Math.PI * 2;
  const pack = { x: Math.cos(a) * 3.3 * Math.sqrt(3), y: Math.sin(a) * 3.3 * 1.5 };
  return {
    seed, turn: 1, at: { q: 0, r: 0 }, meters: { food: 62, energy: 80, health: 100 }, eaten: {}, pack, packGoal: { ...pack },
    ended: null, last: { kind: 'start', text: 'Wolves hunt somewhere near. Tap a hex next to you to see what grows there and how safe it smells.' },
  };
}

/** How many bites a hex holds now. */
export function bitesLeft(s: HexState, h: Hex): number {
  const { max } = cropOf(h, s.seed);
  const e = s.eaten[key(h)];
  if (!e) return max;
  const grown = Math.floor((s.turn - e.since) / REGROW);
  return Math.min(max, max - e.gone + grown);
}

/** 0 (nothing near) to 1 (the pack is here). Open ground is a little worse, woods a little better. */
export function dangerAt(s: HexState, h: Hex): number {
  const p = toXY(h);
  const d = Math.hypot(p.x - s.pack.x, p.y - s.pack.y) / Math.sqrt(3); // in hexes
  const t = terrainOf(h, s.seed);
  const mod = t === 'meadow' ? 0.08 : t === 'forest' ? -0.1 : t === 'rock' ? -0.05 : 0;
  return Math.max(0, Math.min(1, 1 - d / 4.2 + mod));
}

export const bandOf = (x: number): DangerBand => (x >= 0.6 ? 'danger' : x >= 0.3 ? 'wary' : 'calm');

/** What your deer can tell about a hex: next door clearly, two steps away only as a guess (two-ring board), past that nothing. */
export function seenOf(s: HexState, h: Hex, rings: 1 | 2): Seen {
  const d = dist(h, s.at);
  if (d <= 1) return 'clear';
  if (d === 2 && rings === 2) return 'guess';
  return 'fog';
}

/** The danger band you see on a hex: a guess is rounded toward calm, since your nose only half reaches it. */
export function bandSeen(s: HexState, h: Hex, rings: 1 | 2): DangerBand | null {
  const seen = seenOf(s, h, rings);
  if (seen === 'fog') return null;
  const x = dangerAt(s, h);
  return bandOf(seen === 'guess' ? x - 0.12 : x);
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));

/** The end of each turn: the pack drifts, hunger bites, and on a dangerous hex the wolves may find you. */
function endTurn(s: HexState, base: HexState['last']): HexState {
  const next: HexState = { ...s, turn: s.turn + 1, meters: { ...s.meters }, last: base };
  // the pack drifts a little toward a wandering goal, and picks a new goal when it gets there
  const gx = s.packGoal.x - s.pack.x, gy = s.packGoal.y - s.pack.y;
  const gd = Math.hypot(gx, gy);
  if (gd < 0.8) {
    const me = toXY(s.at);
    const a = hash(s.turn, 7, s.seed, 11) * Math.PI * 2, far = 2 + hash(s.turn, 8, s.seed, 12) * 4;
    next.packGoal = { x: me.x + Math.cos(a) * far * Math.sqrt(3), y: me.y + Math.sin(a) * far * 1.5 };
    next.pack = s.pack;
  } else {
    const stepLen = Math.min(gd, 1.1);
    next.pack = { x: s.pack.x + (gx / gd) * stepLen, y: s.pack.y + (gy / gd) * stepLen };
  }
  // the wolves find you sometimes on a red hex, rarely on an amber one
  const x = dangerAt(next, s.at);
  const roll = hash(s.turn, s.at.q * 31 + s.at.r, s.seed, 13);
  if (roll < x * x * 0.55) {
    const hurt = terrainOf(s.at, s.seed) === 'forest' ? 14 : 24;
    next.meters.health = clamp(next.meters.health - hurt);
    // where they come from: the neighbour nearest the pack
    const from = neighbours(s.at).sort((a, b) => {
      const pa = toXY(a), pb = toXY(b);
      return Math.hypot(pa.x - next.pack.x, pa.y - next.pack.y) - Math.hypot(pb.x - next.pack.x, pb.y - next.pack.y);
    })[0];
    next.last = { kind: 'attack', hurt, from, text: `Wolves broke from cover and lunged at the herd. You got away, hurt (Health -${hurt}).` };
    // they hunted here, so they move on
    const me = toXY(s.at);
    const a = hash(s.turn, 9, s.seed, 14) * Math.PI * 2;
    next.packGoal = { x: me.x + Math.cos(a) * 5 * Math.sqrt(3), y: me.y + Math.sin(a) * 5 * 1.5 };
  }
  if (next.meters.health <= 0) { next.ended = 'killed'; next.last = { ...next.last, kind: 'end', text: 'The wolves caught you. Your life ends here.' }; }
  else if (next.meters.food <= 0) { next.ended = 'starved'; next.last = { kind: 'end', text: 'You grew too weak from hunger. Your life ends here.' }; }
  else if (next.turn > TURNS) { next.ended = 'season'; next.turn = TURNS; next.last = { kind: 'end', text: 'You lived through the season.' }; }
  return next;
}

export function canStep(s: HexState, to: Hex): string | null {
  if (s.ended) return 'Your life has ended.';
  if (dist(s.at, to) !== 1) return 'Too far to step in one turn.';
  if (s.meters.energy < STEP_COST.energy) return 'Too tired to move. Rest first.';
  return null;
}

export function step(s: HexState, to: Hex): HexState {
  if (canStep(s, to)) return s;
  const t = terrainOf(to, s.seed);
  const extra = t === 'water' ? 3 : t === 'rock' ? 2 : 0;
  const moved: HexState = {
    ...s, at: to,
    meters: { ...s.meters, food: clamp(s.meters.food - STEP_COST.food), energy: clamp(s.meters.energy - STEP_COST.energy - extra) },
  };
  return endTurn(moved, { kind: 'step', from: s.at, text: `You led the herd into the ${TERRAIN_NAME[t].toLowerCase()}.` });
}

export function canEat(s: HexState): string | null {
  if (s.ended) return 'Your life has ended.';
  return bitesLeft(s, s.at) > 0 ? null : 'Nothing left to eat here.';
}

export function eat(s: HexState): HexState {
  if (canEat(s)) return s;
  const { kind } = cropOf(s.at, s.seed);
  const k = key(s.at);
  const left = bitesLeft(s, s.at);
  const max = cropOf(s.at, s.seed).max;
  const eaten = { ...s.eaten, [k]: { gone: max - left + 1, since: s.turn } };
  const fed: HexState = { ...s, eaten, meters: { ...s.meters, food: clamp(s.meters.food + kind.food - 2), energy: clamp(s.meters.energy - 1) } };
  return endTurn(fed, { kind: 'eat', text: `You ate the ${kind.label} (Food +${kind.food - 2}).` });
}

export function rest(s: HexState): HexState {
  if (s.ended) return s;
  const rested: HexState = { ...s, meters: { food: clamp(s.meters.food - 3), energy: clamp(s.meters.energy + 22), health: clamp(s.meters.health + 6) } };
  return endTurn(rested, { kind: 'rest', text: 'You rested with the herd (Energy +22).' });
}
