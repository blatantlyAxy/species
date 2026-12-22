// 2.8.0 groundwork: the real game on the hex board (Phaser preview only). The place you are in is the centre hex; the
// places next door sit around it, each on the side of the map it lies on; with two rings, the places beyond them sit
// on the outer ring. Each hex shows its ground (the place's biome and the season), how much there is to eat as far as
// you can tell, and its danger as a colour. Hexes that are no place are drawn as fog. Placements are kept from turn
// to turn, so when you travel the board slides one hex and the places you know stay where they were.
import type { FoodSpriteId, SpriteId } from '../pixel/art';
import type { MapNode, RunView, Neighbour } from '../../engine';
import { DIRS, add, dist, key, type DangerBand, type Hex, type Terrain } from './hexWorld';
import type { BoardHex, BoardModel } from './hexBoard';

const TERRAIN: Record<string, Terrain> = { meadow: 'meadow', forest: 'forest', river: 'water', highlands: 'rock' };
const PLANT: Record<string, FoodSpriteId> = { meadow: 'grass', forest: 'acorns', river: 'reeds', highlands: 'heather' };
/** What a hunter's food looks like on a hex next door. */
const PREY: Partial<Record<string, FoodSpriteId>> = { wolf: 'deer', tiger: 'deer', hawk: 'vole', fox: 'vole' };

export const bandOfDanger = (d?: string): DangerBand | null => (d === 'dangerous' ? 'danger' : d === 'wary' ? 'wary' : d === 'calm' ? 'calm' : null);

/** Where each place sits on the board: kept across turns, so the board only slides when you travel. */
export type Placement = Map<string, Hex>;

function angleOf(a: MapNode, b: MapNode) { return Math.atan2(b.y - a.y, b.x - a.x); }
/** The angle of a hex direction on the screen (pointy-top: x = q + r/2, y = 1.5 r). */
function dirAngle(d: Hex) { return Math.atan2(1.5 * d.r, Math.sqrt(3) * (d.q + d.r / 2)); }
function angleGap(a: number, b: number) { const d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; }

/** 2.8.0 groundwork, his note "one area represents the visible space in the game, and travel isn't instantaneous":
 * each place is one hex, and the places next door sit two hexes away along a straight line, with one trail hex between.
 * Walking next door takes two turns: out onto the trail hex, then in. Placements are kept from turn to turn. */
export function placeAround(view: RunView, here: string, keep: Placement): Placement {
  const nodes = new Map(view.map.nodes.map((n) => [n.id, n]));
  const adj = new Map<string, Set<string>>();
  for (const [a, b] of view.map.paths) {
    if (!adj.has(a)) adj.set(a, new Set()); if (!adj.has(b)) adj.set(b, new Set());
    adj.get(a)!.add(b); adj.get(b)!.add(a);
  }
  const out: Placement = new Map();
  const centre = keep.get(here) ?? { q: 0, r: 0 };
  out.set(here, centre);
  const taken = new Set([key(centre), ...DIRS.map((d) => key(add(centre, d)))]);
  const me = nodes.get(here)!;
  const ring = [...(adj.get(here) ?? [])].sort((a, b) => Number(!keep.has(a)) - Number(!keep.has(b)));
  const usedDirs = new Set<number>();
  for (const id of ring) {
    const n = nodes.get(id);
    if (!n) continue;
    const old = keep.get(id);
    const oldDir = old ? DIRS.findIndex((d) => old.q === centre.q + 2 * d.q && old.r === centre.r + 2 * d.r) : -1;
    let di = oldDir >= 0 && !usedDirs.has(oldDir) ? oldDir : -1;
    if (di < 0) {
      const a = angleOf(me, n);
      const free = DIRS.map((d, i) => i).filter((i) => !usedDirs.has(i));
      if (!free.length) continue;
      di = free.sort((x, y) => angleGap(dirAngle(DIRS[x]), a) - angleGap(dirAngle(DIRS[y]), a))[0];
    }
    usedDirs.add(di);
    const h = { q: centre.q + 2 * DIRS[di].q, r: centre.r + 2 * DIRS[di].r };
    out.set(id, h); taken.add(key(h));
  }
  return out;
}

/** The trail hex between two places two steps apart. */
export const midHex = (a: Hex, b: Hex): Hex => ({ q: (a.q + b.q) / 2, r: (a.r + b.r) / 2 });

export function gameModel(a: {
  view: RunView; here: string; trail?: { from: string; to: string }; place: Placement; species: string; player: SpriteId;
  foodsHere: FoodSpriteId[]; mates: number; young: number; travelTo: Set<string>; lifeKey: string; turn: number;
  last?: 'eat' | 'rest'; ended: boolean;
}): BoardModel {
  const { view, place } = a;
  const nodes = new Map(view.map.nodes.map((n) => [n.id, n]));
  const nb = new Map<string, Neighbour>(view.neighbours.map((n) => [n.id, n]));
  const home = place.get(a.here)!;
  const trailTo = a.trail ? place.get(a.trail.to) : undefined;
  const at = trailTo ? midHex(home, trailTo) : home;
  const hexes: BoardHex[] = [];
  const band = (id: string) => bandOfDanger(nodes.get(id)?.danger ?? nb.get(id)?.danger);
  const terrainOfPlace = (id: string): Terrain => TERRAIN[nodes.get(id)?.biome ?? 'meadow'] ?? 'meadow';
  const worse = (x: DangerBand | null, y: DangerBand | null): DangerBand | null => {
    const r = (b: DangerBand | null) => (b === 'danger' ? 3 : b === 'wary' ? 2 : b === 'calm' ? 1 : 0);
    return r(x) >= r(y) ? x : y;
  };
  for (const [id, h] of place) {
    const n = nodes.get(id);
    if (!n) continue;
    const isHome = id === a.here;
    const d = dist(h, home);
    if (d > 2) continue;
    const known = n.known || isHome || n.adjacent;
    const seen = !known ? 'fog' : 'clear';
    const prey = n.foodKind === 'prey';
    const sprite: FoodSpriteId = isHome && a.foodsHere.length ? a.foodsHere[0] : prey ? (PREY[a.species] ?? 'grubs') : PLANT[n.biome] ?? 'grass';
    const food = n.food;
    const ends = a.trail && (id === a.trail.to || id === a.trail.from);
    hexes.push({
      h, id, terrain: terrainOfPlace(id), seen,
      crop: seen === 'fog' || food === undefined ? undefined : { sprite, left: food, max: Math.max(food, isHome ? 3 : food) },
      band: seen === 'fog' ? null : band(id),
      step: a.trail ? !!ends : false, goal: n.goal && seen !== 'fog',
      label: !isHome && seen !== 'fog' ? n.name : (a.trail && isHome ? n.name : undefined),
    });
    // the trail from your place to this one
    if (!isHome && d === 2) {
      const m = midHex(home, h);
      hexes.push({
        h: m, id: `trail:${id}`, terrain: terrainOfPlace(id), seen: 'clear', trail: { q: (h.q - home.q) / 2, r: (h.r - home.r) / 2 },
        band: worse(band(id), band(a.here)), step: !a.trail && a.travelTo.has(id),
      });
    }
  }
  return {
    key: a.lifeKey, turn: a.turn, season: view.map.season, at, hexes, fogTo: 4, fit: { w: 8.7, h: 8.2 },
    seed: [...a.lifeKey].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7),
    herd: { player: a.player, mates: Math.min(2, a.mates), young: Math.min(1, a.young) }, last: a.last, ended: a.ended,
  };
}
