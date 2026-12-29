// 2.8.0 groundwork (Phaser preview only, with stepTravel on). His call (Dec 22): the whole board you see is one place.
// Every hex on it is part of that place, each with its own ground, food and danger. You walk hex by hex anywhere in it;
// walk toward an edge and you start to see the place that lies that way; reach the edge and you can cross into it.
// The direction you head picks where you go. Off everywhere else, so dev, test, live and the simulation are unchanged.
import { LOCATIONS } from './data';
import { pathStep } from './world';
import type { RunState } from './types';

export interface Hex { q: number; r: number }
/** Pointy-top axial directions: east, north-east, north-west, west, south-west, south-east. */
export const DIRS: Hex[] = [{ q: 1, r: 0 }, { q: 1, r: -1 }, { q: 0, r: -1 }, { q: -1, r: 0 }, { q: -1, r: 1 }, { q: 0, r: 1 }];
/** How far an area runs from its middle hex to its edge. Three rings: 37 hexes. */
export const AREA_R = 3;
/** How many hexes you can walk in one turn. */
export const WALK_REACH = 2;
/** 2.8.0 (his pick, Dec 22: "Three spots a turn"): how far the deer herd walks in one turn of following or leading. */
export const HERD_REACH = 3;

export const hexKey = (h: Hex) => `${h.q},${h.r}`;
export const parseHex = (s: string): Hex | null => {
  const m = /^(-?\d+),(-?\d+)$/.exec(s);
  return m ? { q: Number(m[1]), r: Number(m[2]) } : null;
};
export const hexDist = (a: Hex, b: Hex) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;
export const ringOf = (h: Hex) => hexDist(h, { q: 0, r: 0 });
export const scaleDir = (i: number, n: number): Hex => ({ q: DIRS[i].q * n, r: DIRS[i].r * n });
export const posOf = (run: RunState): Hex => run.pos ?? { q: 0, r: 0 };

/** Every hex of an area. */
export function areaHexes(): Hex[] {
  const out: Hex[] = [];
  for (let q = -AREA_R; q <= AREA_R; q++) for (let r = -AREA_R; r <= AREA_R; r++) if (ringOf({ q, r }) <= AREA_R) out.push({ q, r });
  return out;
}

/** The screen angle of a direction (y down, as on the map). */
const dirAngle = (d: Hex) => Math.atan2(1.5 * d.r, Math.sqrt(3) * (d.q + d.r / 2));
const gap = (a: number, b: number) => { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };

const sideCache = new Map<string, Map<string, number>>();
/** Which side of a place's area each place next door lies on: the hex direction closest to where it sits on the map. */
export function sidesOf(id: string): Map<string, number> {
  const hit = sideCache.get(id);
  if (hit) return hit;
  const me = LOCATIONS[id];
  const out = new Map<string, number>();
  const want = me.adj.map((n) => ({ n, a: Math.atan2(LOCATIONS[n].y - me.y, LOCATIONS[n].x - me.x) }));
  // the closest match first, so a crowded side goes to the place that fits it best
  const pairs = want.flatMap((w) => DIRS.map((d, i) => ({ n: w.n, i, g: gap(dirAngle(d), w.a) }))).sort((a, b) => a.g - b.g);
  const used = new Set<number>();
  for (const p of pairs) if (!out.has(p.n) && !used.has(p.i)) { out.set(p.n, p.i); used.add(p.i); }
  sideCache.set(id, out);
  return out;
}

/** The side of the edge a hex on the outer ring belongs to (its nearest corner), or -1 inside the area. */
export function sideOfEdge(h: Hex): number {
  if (ringOf(h) !== AREA_R) return -1;
  let best = 0, bd = 99;
  DIRS.forEach((_, i) => { const d = hexDist(h, scaleDir(i, AREA_R)); if (d < bd) { bd = d; best = i; } });
  return best;
}

/** The place you can cross into from where you stand, if you are on its edge. */
export function crossingFrom(run: RunState): string | undefined {
  const s = sideOfEdge(posOf(run));
  if (s < 0) return undefined;
  for (const [n, i] of sidesOf(run.loc)) if (i === s) return n;
  return undefined;
}

/** Where you come in when you cross from one place into the next: the edge facing the place you left. */
export function arrivalPos(from: string, to: string): Hex {
  const s = sidesOf(to).get(from);
  return s === undefined ? { q: 0, r: 0 } : scaleDir(s, AREA_R);
}

/**
 * 2.8.0 (his note, Dec 22: following the herd must not jump places in one tap): the spot within a turn's walk that
 * brings you closest to the edge facing `toward`, or null if that place is not next door. Ties go to the shorter walk.
 */
export function stepTowardPlace(run: RunState, toward: string, reach = WALK_REACH): Hex | null {
  const side = sidesOf(run.loc).get(toward);
  if (side === undefined) return null;
  const here = posOf(run);
  const edge = areaHexes().filter((h) => sideOfEdge(h) === side);
  let best: Hex | null = null, bd = 99, bs = 99;
  for (const h of areaHexes()) {
    const s = hexDist(h, here);
    if (s === 0 || s > reach) continue;
    const d = Math.min(...edge.map((e) => hexDist(e, h)));
    if (d < bd || (d === bd && s < bs)) { best = h; bd = d; bs = s; }
  }
  return best;
}

/**
 * 2.8.0 (his pick, Dec 22: "Show turns"): about how many turns it takes to walk from where you stand to `dest`,
 * crossing each place on the way edge to edge at `reach` spots a turn, plus a turn for each crossing.
 */
export function turnsTo(run: RunState, dest: string, reach = WALK_REACH): number {
  let loc = run.loc;
  let pos = posOf(run);
  let turns = 0;
  for (let guard = 0; loc !== dest && guard < 12; guard++) {
    const next = pathStep(loc, dest).next;
    if (!next) break;
    const side = sidesOf(loc).get(next);
    if (side !== undefined) {
      const edge = areaHexes().filter((h) => sideOfEdge(h) === side);
      const far = Math.min(...edge.map((e) => hexDist(e, pos)));
      turns += Math.ceil(far / reach);
    }
    turns += 1;
    pos = arrivalPos(loc, next);
    loc = next;
  }
  return turns;
}

/** How close you must be to an edge to see the place beyond it: one hex in from it. */
export function seesSide(pos: Hex, side: number): boolean {
  return areaHexes().some((h) => sideOfEdge(h) === side && hexDist(h, pos) <= 1);
}

function hash(s: string) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
const roll = (s: string) => (hash(s) % 1000) / 1000;

export type Patch = 'bare' | 'some' | 'rich';
export type Shelter = 'open' | 'part' | 'cover';
export interface AreaHex { food: Patch; shelter: Shelter }

/** One hex of an area: how much grows there and how much cover it gives. Fixed for a place and a life, so a
 * good patch stays good. The place's own richness and cover tilt the odds. */
export function areaHex(id: string, h: Hex, seed: number): AreaHex {
  const loc = LOCATIONS[id];
  const f = roll(`${seed}|${id}|${h.q},${h.r}|food`) + (loc.food - 4) * 0.08;
  const c = roll(`${seed}|${id}|${h.q},${h.r}|cover`) + (loc.cover - 2.5) * 0.12;
  return {
    food: f > 0.72 ? 'rich' : f > 0.3 ? 'some' : 'bare',
    shelter: c > 0.7 ? 'cover' : c > 0.32 ? 'part' : 'open',
  };
}

/** What standing where you are does to a meal: a rich patch gives more, bare ground less. */
export function patchYield(run: RunState): number {
  const p = areaHex(run.loc, posOf(run), run.birth?.seed ?? 0).food;
  return p === 'rich' ? 1.3 : p === 'bare' ? 0.6 : 1;
}

/** What standing where you are does to the odds a hunter finds you: cover hides you, open ground shows you. */
export function patchExposure(run: RunState): number {
  const s = areaHex(run.loc, posOf(run), run.birth?.seed ?? 0).shelter;
  return s === 'cover' ? 0.75 : s === 'open' ? 1.25 : 1;
}

let worldCache: Map<string, Hex> | null = null;
/** 2.8.0 groundwork (the zoomed-out world): each place as one hex, laid out so each place next door sits on the side
 * its area's edge faces. Walked out from the first place along the sides; the map is drawn so these agree. */
export function worldHexes(): Map<string, Hex> {
  if (worldCache) return worldCache;
  const ids = Object.keys(LOCATIONS);
  const out = new Map<string, Hex>([[ids[0], { q: 0, r: 0 }]]);
  const queue = [ids[0]];
  while (queue.length) {
    const id = queue.shift()!;
    const h = out.get(id)!;
    for (const [n, s] of sidesOf(id)) {
      if (out.has(n)) continue;
      out.set(n, { q: h.q + DIRS[s].q, r: h.r + DIRS[s].r });
      queue.push(n);
    }
  }
  worldCache = out;
  return out;
}
