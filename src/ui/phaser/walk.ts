// 2.8.0 groundwork: how your animal walks the map, tile by tile. Plain data and pure functions (no Phaser, no DOM),
// so the numbers are easy to find and change, and the path can be tested.
import { MAP_H, MAP_W } from '../pixel/mapArt';

/** Every number the walk uses, in one place. Lengths are map pixels (the map is 184 x 232). */
export const MOVE = {
  /** The size of one tile. The animal hops from tile to tile along the trail. */
  tile: 8,
  /** Step diagonally where the trail runs at an angle; false keeps to up, down, left and right. */
  diagonal: true,
  /** How long one hop takes, in milliseconds. */
  stepMs: 115,
  /** How high each hop lifts the animal. */
  hopPx: 2,
  /** How much the animal squashes when it lands (0 is none). */
  squash: 0.14,
  /** A short pause on the last tile before the turn is played, in milliseconds. */
  arriveMs: 160,
  /** Show the tiles of the way ahead, fading as the animal passes them. */
  showPath: true,
  /** The internal picture is this many times the map's size, so a hop can move by less than a whole map pixel. */
  detail: 4,
} as const;

export type Pt = { x: number; y: number };

/** The centre of the tile a point is in. */
export function tileCentre(p: Pt, t: number = MOVE.tile): Pt {
  return { x: Math.floor(p.x / t) * t + t / 2, y: Math.floor(p.y / t) * t + t / 2 };
}

/**
 * The hops from one place to the next: the centres of the tiles the trail crosses (a grid line, as Bresenham draws
 * one), ending exactly on the new place. The first tile, the one you stand on, is left out.
 */
export function tilePath(a: Pt, b: Pt, t: number = MOVE.tile, diagonal: boolean = MOVE.diagonal): Pt[] {
  let x = Math.floor(a.x / t); let y = Math.floor(a.y / t);
  const x1 = Math.floor(b.x / t); const y1 = Math.floor(b.y / t);
  const dx = Math.abs(x1 - x); const dy = -Math.abs(y1 - y);
  const sx = x < x1 ? 1 : -1; const sy = y < y1 ? 1 : -1;
  let err = dx + dy;
  const out: Pt[] = [];
  const maxX = Math.ceil(MAP_W / t) - 1; const maxY = Math.ceil(MAP_H / t) - 1;
  while (!(x === x1 && y === y1)) {
    const e2 = 2 * err;
    if (diagonal) {
      if (e2 >= dy) { err += dy; x += sx; }
      if (e2 <= dx) { err += dx; y += sy; }
    } else if (e2 - dy > dx - e2) { err += dy; x += sx; } else { err += dx; y += sy; }
    out.push({ x: Math.min(maxX, Math.max(0, x)) * t + t / 2, y: Math.min(maxY, Math.max(0, y)) * t + t / 2 });
  }
  if (out.length) out[out.length - 1] = { x: b.x, y: b.y };
  else out.push({ x: b.x, y: b.y });
  return out;
}
