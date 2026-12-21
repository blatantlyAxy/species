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

/** Put the places near you on hexes: next door on the first ring, the places beyond them on the second. */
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
  const taken = new Set([key(centre)]);
  const me = nodes.get(here)!;
  const put = (id: string, parent: Hex, from: MapNode, want: (h: Hex) => boolean) => {
    const n = nodes.get(id);
    if (!n || out.has(id)) return;
    const old = keep.get(id);
    if (old && want(old) && !taken.has(key(old))) { out.set(id, old); taken.add(key(old)); return; }
    const a = angleOf(from, n);
    const free = DIRS.map((d) => add(parent, d)).filter((h) => want(h) && !taken.has(key(h)));
    if (!free.length) return;
    const best = free.sort((x, y) => angleGap(dirAngle({ q: x.q - parent.q, r: x.r - parent.r }), a) - angleGap(dirAngle({ q: y.q - parent.q, r: y.r - parent.r }), a))[0];
    out.set(id, best); taken.add(key(best));
  };
  const ring1 = [...(adj.get(here) ?? [])];
  // the places already on the first ring keep their hexes first, so nothing jumps around
  ring1.sort((a, b) => Number(!keep.has(a)) - Number(!keep.has(b)));
  for (const id of ring1) put(id, centre, me, (h) => dist(h, centre) === 1);
  for (const id of ring1) {
    const at = out.get(id); const from = nodes.get(id);
    if (!at || !from) continue;
    for (const id2 of adj.get(id) ?? []) if (id2 !== here && !ring1.includes(id2)) put(id2, at, from, (h) => dist(h, centre) === 2 && dist(h, at) === 1);
  }
  return out;
}

export function gameModel(a: {
  view: RunView; here: string; place: Placement; rings: 1 | 2; species: string; player: SpriteId;
  foodsHere: FoodSpriteId[]; mates: number; young: number; travelTo: Set<string>; lifeKey: string; turn: number;
  last?: 'eat' | 'rest'; ended: boolean;
}): BoardModel {
  const { view, place } = a;
  const nodes = new Map(view.map.nodes.map((n) => [n.id, n]));
  const nb = new Map<string, Neighbour>(view.neighbours.map((n) => [n.id, n]));
  const centre = place.get(a.here)!;
  const hexes: BoardHex[] = [];
  for (const [id, h] of place) {
    const n = nodes.get(id);
    if (!n) continue;
    const d = dist(h, centre);
    if (d > a.rings) continue;
    const here = d === 0;
    const known = n.known || here || n.adjacent;
    const seen = !known ? 'fog' : d <= 1 ? 'clear' : 'guess';
    const prey = n.foodKind === 'prey';
    const sprite: FoodSpriteId = here && a.foodsHere.length ? a.foodsHere[0] : prey ? (PREY[a.species] ?? 'grubs') : PLANT[n.biome] ?? 'grass';
    const food = n.food;
    hexes.push({
      h, id, terrain: TERRAIN[n.biome] ?? 'meadow', seen,
      crop: seen === 'fog' || food === undefined ? undefined : { sprite, left: food, max: Math.max(food, here ? 3 : food) },
      band: seen === 'fog' ? null : bandOfDanger(n.danger ?? nb.get(id)?.danger),
      step: d === 1 && a.travelTo.has(id), goal: n.goal && seen !== 'fog',
      label: d === 1 && seen !== 'fog' ? n.name : undefined,
    });
  }
  return {
    key: a.lifeKey, turn: a.turn, season: view.map.season, at: centre, hexes, fogTo: a.rings + 3,
    seed: [...a.lifeKey].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7),
    herd: { player: a.player, mates: Math.min(2, a.mates), young: Math.min(1, a.young) }, last: a.last, ended: a.ended,
  };
}
