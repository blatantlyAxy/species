// 2.8.0 groundwork: the real game on the hex board (Phaser preview only). His call (Dec 22): the whole board is one
// place. Every hex on it is part of where you are, with its own ground, food and danger, and you walk it hex by hex.
// Walk toward an edge and you see the place that lies that way; stand on that edge and you can cross into it. The
// direction you head picks where you go. The engine owns the layout (engine/area.ts), so the board and the rules agree.
import type { FoodSpriteId, SpriteId } from '../pixel/art';
import { area, type RunView, type Neighbour } from '../../engine';
import { type DangerBand, type Hex, type Terrain } from './hexWorld';
import type { BoardHex, BoardModel } from './hexBoard';

const PLANT: Record<string, FoodSpriteId> = { meadow: 'grass', forest: 'acorns', river: 'reeds', highlands: 'heather' };
/** What a hunter's food looks like on a patch. */
const PREY: Partial<Record<string, FoodSpriteId>> = { wolf: 'deer', tiger: 'deer', hawk: 'vole', fox: 'vole' };

export const bandOfDanger = (d?: string): DangerBand | null => (d === 'dangerous' ? 'danger' : d === 'wary' ? 'wary' : d === 'calm' ? 'calm' : null);
const BANDS: DangerBand[] = ['calm', 'wary', 'danger'];
const shift = (b: DangerBand | null, by: number): DangerBand | null => (b ? BANDS[Math.max(0, Math.min(2, BANDS.indexOf(b) + by))] : b);

/** A hex's ground: the place's own, with the odd clearing, bare patch or pool so the area reads as a place. Cover is
 * not the ground any more: it is drawn as leaves over it (his pick, Dec 22). */
function groundOf(biome: string, shelter: area.Shelter, food: area.Patch): Terrain {
  if (biome === 'forest') return shelter === 'open' ? 'meadow' : 'forest';
  if (biome === 'river') return shelter === 'open' && food !== 'rich' ? 'water' : 'meadow';
  if (biome === 'highlands') return food === 'bare' ? 'rock' : 'scrub';
  return food === 'bare' && shelter === 'open' ? 'scrub' : 'meadow';
}
const COVER: Record<area.Shelter, number> = { open: 0, part: 1, cover: 3 };
const TERRAIN: Record<string, Terrain> = { meadow: 'meadow', forest: 'forest', river: 'water', highlands: 'rock' };

export function gameModel(a: {
  view: RunView; here: string; pos: Hex; seed: number; species: string; player: SpriteId; flyer: boolean;
  foodsHere: FoodSpriteId[]; mates: number; young: number; walkTo: Set<string>; crossTo: Set<string>; visited: string[];
  /** a mate is somewhere in this place (a call, a scent, a dance): shown standing on one spot of it */
  mateNear?: boolean;
  lifeKey: string; turn: number; last?: 'eat' | 'rest'; ended: boolean;
}): BoardModel {
  const { view } = a;
  const nodes = new Map(view.map.nodes.map((n) => [n.id, n]));
  const nb = new Map<string, Neighbour>(view.neighbours.map((n) => [n.id, n]));
  const me = nodes.get(a.here);
  const biome = me?.biome ?? 'meadow';
  const placeBand = bandOfDanger(me?.danger);
  const placeFood = me?.food ?? 2;
  const hunter = me?.foodKind === 'prey';
  // a mate stands two steps from you, on a spot that stays put for the turn
  const ring2 = area.areaHexes().filter((h) => area.hexDist(h, a.pos) === 2);
  const mateAt = a.mateNear && ring2.length ? area.hexKey(ring2[Math.abs(a.turn * 7 + a.seed) % ring2.length]) : null;
  const sprite: FoodSpriteId = a.foodsHere[0] ?? (hunter ? (PREY[a.species] ?? 'grubs') : PLANT[biome] ?? 'grass');
  const hexes: BoardHex[] = [];

  // the place itself: every hex of it
  for (const h of area.areaHexes()) {
    const p = area.areaHex(a.here, h, a.seed);
    // his pick (Dec 22, painted in): food is clumps you can count, three on a rich patch, one where there is some;
    // a hunter sees prey only on the richest ground. How much shows also follows what the place has left.
    const want = p.food === 'rich' ? 3 : p.food === 'some' && !hunter ? 1 : 0;
    const left = Math.min(placeFood, want);
    const crop = left > 0 ? { sprite, left, max: left } : undefined;
    hexes.push({
      h, id: area.hexKey(h), terrain: groundOf(biome, p.shelter, p.food), seen: 'clear', crop, cover: COVER[p.shelter],
      mate: area.hexKey(h) === mateAt,
      band: shift(placeBand, p.shelter === 'cover' ? -1 : p.shelter === 'open' ? 1 : 0),
      step: a.walkTo.has(area.hexKey(h)),
    });
  }

  // just past each edge: the place that lies that way, once you have walked close enough to see it (or been there)
  const sides = area.sidesOf(a.here);
  const bySide = new Map<number, string>([...sides].map(([id, s]) => [s, id]));
  const R = area.AREA_R + 1;
  for (let q = -R; q <= R; q++) for (let r = -R; r <= R; r++) {
    const h = { q, r };
    if (area.ringOf(h) !== R) continue;
    let side = 0, bd = 99;
    area.DIRS.forEach((_, i) => { const d = area.hexDist(h, area.scaleDir(i, R)); if (d < bd) { bd = d; side = i; } });
    const id = bySide.get(side);
    if (!id || bd > 1) continue; // no way through here: fog
    const n = nodes.get(id);
    const known = a.flyer || a.visited.includes(id) || area.seesSide(a.pos, side);
    if (!n || !known) continue;
    const corner = bd === 0;
    hexes.push({
      h, id: `to:${id}`, terrain: TERRAIN[n.biome] ?? 'meadow', seen: 'guess',
      band: bandOfDanger(n.danger ?? nb.get(id)?.danger),
      step: a.crossTo.has(id), goal: corner && n.goal, label: corner ? n.name : undefined,
    });
  }

  return {
    key: `${a.lifeKey}|${a.here}`, turn: a.turn, season: view.map.season, at: a.pos, hexes, fogTo: 7, fit: { w: 9.6, h: 9 }, clumps: true,
    seed: [...a.lifeKey, ...a.here].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7),
    herd: { player: a.player, mates: Math.min(2, a.mates), young: Math.min(1, a.young) }, last: a.last, ended: a.ended,
  };
}

/** 2.8.0 groundwork, his idea (Dec 22): zoomed out, the whole world, each place one hex, laid out the way its edges
 * face. Places you have not seen or heard of stay in fog. You stand on the hex of the place you are in. */
export function worldModel(a: { view: RunView; here: string; visited: string[]; player: SpriteId; mates: number; young: number; lifeKey: string; turn: number }): BoardModel {
  const nodes = new Map(a.view.map.nodes.map((n) => [n.id, n]));
  const hexes: BoardHex[] = [];
  const at = area.worldHexes();
  let sq = 0, sr = 0;
  for (const [id, h] of at) {
    sq += h.q; sr += h.r;
    const n = nodes.get(id);
    if (!n) continue;
    const known = id === a.here || a.visited.includes(id) || n.known || n.adjacent;
    hexes.push({
      // a place you have not seen yet still shows as a faint hex, so the world keeps its shape
      h, id: `world:${id}`, terrain: TERRAIN[n.biome] ?? 'meadow', seen: known ? 'clear' : 'guess',
      band: known ? bandOfDanger(n.danger) : null, goal: known && n.goal, label: known ? n.name : undefined,
    });
  }
  const look = { q: Math.round(sq / at.size), r: Math.round(sr / at.size) };
  return {
    key: `${a.lifeKey}|world|${a.here}`, turn: a.turn, season: a.view.map.season, at: at.get(a.here) ?? look, look, hexes, fogTo: 5,
    fit: { w: 9.6, h: 6 }, seed: [...a.lifeKey].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 11),
    herd: { player: a.player, mates: Math.min(2, a.mates), young: Math.min(1, a.young) }, ended: false,
  };
}
