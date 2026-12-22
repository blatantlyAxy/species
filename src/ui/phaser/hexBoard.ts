// 2.8.0 groundwork: what the hex board shows, as plain data. HexScene.ts draws a BoardModel; the demo (hexWorld.ts)
// and the real game (gameBoard.ts) each build one. Nothing here draws.
import type { FoodSpriteId, SpriteId } from '../pixel/art';
import type { DangerBand, Hex, Seen, Terrain } from './hexWorld';

export type BoardHex = {
  h: Hex;
  terrain: Terrain;
  /** what you can tell from where you stand */
  seen: Seen;
  /** what grows or lives here: one picture per bite left, bites taken drawn faint */
  crop?: { sprite: FoodSpriteId; left: number; max: number };
  band: DangerBand | null;
  /** you can step (travel) here this turn */
  step?: boolean;
  /** the place your goal points at */
  goal?: boolean;
  /** a place of the game's map (the real game); filler hexes have none */
  id?: string;
  /** a short name drawn under the hex (places next door in the real game) */
  label?: string;
  /** a trail between two places: drawn as a worn path across the hex, along this direction */
  trail?: Hex;
  /** his pick (Dec 22): how much cover, 0 to 3, drawn as leaves shading the hex, denser with more */
  cover?: number;
  /** a mate is here: drawn standing on the hex, with a heart */
  mate?: boolean;
};

export type BoardModel = {
  /** a new key redraws from scratch (a new life, a new world) */
  key: string;
  turn: number;
  season: number;
  at: Hex;
  hexes: BoardHex[];
  /** hexes not listed out to this many steps are drawn as fog */
  fogTo: number;
  /** a seed for the fog's ground, so it does not flicker */
  seed: number;
  herd: { player: SpriteId; mates: number; young: number };
  /** the last thing you did on your hex, played once per turn */
  last?: 'eat' | 'rest';
  ended?: boolean;
  /** how many hex sizes (centre to corner) the box must hold across and down; without it the rings decide */
  fit?: { w: number; h: number };
  /** where the camera looks, when not at you (the zoomed-out world looks at its middle) */
  look?: Hex;
  /** his pick (Dec 22): food drawn as clumps you can count, scattered over the hex, not a row of bites */
  clumps?: boolean;
};
