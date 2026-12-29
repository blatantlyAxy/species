// The practice clearing (his note, Dec 29, on the first tour: "There are too many elements to focus on the tutorial.
// A sample of all elements would be nice. A controlled environment for the walkthrough."). A small, quiet clearing
// before the first real life, one of each thing: a pond, a patch of tall grass, one food spot, one curious find, a
// bush, and a slow fox that only plays. Pure data and rules, no DOM; drawn by roamDraw's drawPractice.
import type { Ground, Pos } from './roamMap';

export const PW = 8;
export const PH = 11;
/**
 * The layout: the top four rows are woods, under the step's card; everything you use sits in the six rows below it,
 * all on screen at once, as the mockups had it (his pick, Dec 29: "Build it").
 */
export const P_POND = { x: 6.05, y: 5.75, rx: 1.75, ry: 1.05 };
export const P_FOOD: Pos = { x: 4, y: 7 };
export const P_FIND: Pos = { x: 1, y: 5 };
export const P_START: Pos = { x: 2, y: 6 };
/** Where the pond glows on the drink step: the bank closest to the start. */
export const P_DRINK: Pos = { x: 3, y: 5 };
export const P_FOX_FROM: Pos = { x: 7, y: 8 };
const GRASS: Pos[] = [{ x: 0, y: 7 }, { x: 0, y: 8 }, { x: 1, y: 8 }, { x: 2, y: 8 }, { x: 0, y: 9 }, { x: 1, y: 9 }, { x: 2, y: 9 }];
const BUSH: Pos[] = [{ x: 5, y: 9 }];
const TREES: Pos[] = [
  ...[0, 1, 2, 3].flatMap((y) => Array.from({ length: PW }, (_, x) => ({ x, y }))),
  { x: 7, y: 9 },
  ...Array.from({ length: PW }, (_, x) => ({ x, y: 10 })),
];

export const PRACTICE_GROUND: Ground[][] = (() => {
  const g: Ground[][] = Array.from({ length: PH }, () => Array.from({ length: PW }, () => 'ground' as Ground));
  for (let y = 0; y < PH; y++) for (let x = 0; x < PW; x++) {
    const d = ((x + 0.5 - P_POND.x) / P_POND.rx) ** 2 + ((y + 0.5 - P_POND.y) / P_POND.ry) ** 2;
    if (d < 1) g[y][x] = 'water';
  }
  for (const p of GRASS) g[p.y][p.x] = 'grass';
  for (const p of BUSH) g[p.y][p.x] = 'bush';
  for (const p of TREES) g[p.y][p.x] = 'tree';
  return g;
})();

export const pGround = (p: Pos): Ground | 'edge' => (p.x < 0 || p.y < 0 || p.x >= PW || p.y >= PH ? 'edge' : PRACTICE_GROUND[p.y][p.x]);
export const pWalkable = (p: Pos) => { const t = pGround(p); return t === 'ground' || t === 'grass' || t === 'bush'; };
/** By the water: on a tile next to the pond, so you can drink. */
export const pByWater = (p: Pos) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => pGround({ x: p.x + dx, y: p.y + dy }) === 'water');
/** In cover: in the tall grass, or in or beside the bush. */
export const pInCover = (p: Pos) => pGround(p) === 'grass' || pGround(p) === 'bush' || [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => pGround({ x: p.x + dx, y: p.y + dy }) === 'bush');
