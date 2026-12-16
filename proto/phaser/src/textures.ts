// Turns Mayfly's own pixel art (character grids and palette in src/ui/pixel/art.ts) into pictures Phaser can draw.
// Nothing is redrawn by hand: the deer and the clover are the game's own sprites, and the ground follows the game's
// meadow colours for each season.

import { FOOD_SPRITES, PAL, SPRITES, groundLook } from '../../../src/ui/pixel/art';
import { TILE_ORDER, type TileKind } from './rules';

export const T = 16; // tile size in art pixels

/** A tiny repeatable random, so each tile kind always looks the same. */
function rand(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

function grid(ctx: CanvasRenderingContext2D, rows: string[], ox: number, oy: number, flip = false) {
  for (let r = 0; r < rows.length; r++) for (let c = 0; c < rows[r].length; c++) {
    const ch = rows[r][flip ? rows[r].length - 1 - c : c];
    if (ch === '.' || !PAL[ch]) continue;
    ctx.fillStyle = PAL[ch];
    ctx.fillRect(ox + c, oy + r, 1, 1);
  }
}

function ground(ctx: CanvasRenderingContext2D, ox: number, season: number, seed: number) {
  const g = groundLook('meadow', season);
  ctx.fillStyle = g.light;
  ctx.fillRect(ox, 0, T, T);
  const r = rand(seed);
  ctx.fillStyle = g.dark;
  for (let i = 0; i < 14; i++) ctx.fillRect(ox + Math.floor(r() * T), Math.floor(r() * T), 1, 1 + (r() < 0.4 ? 1 : 0));
  ctx.fillStyle = g.accent;
  for (let i = 0; i < 2; i++) ctx.fillRect(ox + Math.floor(r() * T), Math.floor(r() * T), 1, 1);
}

function drawTile(ctx: CanvasRenderingContext2D, kind: TileKind, i: number, season: number) {
  const ox = i * T;
  const winter = season === 3;
  ground(ctx, ox, season, 11 + i);
  if (kind === 'clover') {
    if (!winter) { grid(ctx, FOOD_SPRITES.clover, ox, 8); grid(ctx, FOOD_SPRITES.clover, ox + 8, 3); }
  } else if (kind === 'grazed') {
    ctx.fillStyle = PAL.B;
    for (const [x, y] of [[3, 12], [4, 13], [11, 7], [12, 8], [9, 13]]) ctx.fillRect(ox + x, y, 1, 1);
  } else if (kind === 'brush') {
    const g = groundLook('meadow', season);
    grid(ctx, winter ? FOOD_SPRITES.twigs : FOOD_SPRITES.grass, ox, 8);
    grid(ctx, winter ? FOOD_SPRITES.twigs : FOOD_SPRITES.grass, ox + 8, 8);
    grid(ctx, winter ? FOOD_SPRITES.twigs : FOOD_SPRITES.grass, ox + 4, 1);
    ctx.fillStyle = g.dark;
    ctx.fillRect(ox, 15, T, 1);
  } else if (kind === 'water') {
    ctx.fillStyle = winter ? PAL.g : PAL.u;
    ctx.fillRect(ox, 0, T, T);
    ctx.fillStyle = winter ? PAL.w : '#8fd0f4';
    const r = rand(77);
    for (let k = 0; k < 6; k++) { const x = Math.floor(r() * 12), y = Math.floor(r() * 15); ctx.fillRect(ox + x, y, 3, 1); }
  } else if (kind === 'rock') {
    ctx.fillStyle = PAL.k; ctx.fillRect(ox + 2, 4, 12, 11);
    ctx.fillStyle = PAL.G; ctx.fillRect(ox + 3, 5, 10, 9);
    ctx.fillStyle = PAL.g; ctx.fillRect(ox + 4, 5, 6, 3);
    ctx.fillStyle = PAL.D; ctx.fillRect(ox + 3, 12, 10, 2);
    if (winter) { ctx.fillStyle = PAL.w; ctx.fillRect(ox + 3, 4, 10, 2); }
  }
}

/** The meadow's tiles for one season, side by side in TILE_ORDER. */
export function paintTileset(canvas: HTMLCanvasElement, season: number) {
  canvas.width = T * TILE_ORDER.length;
  canvas.height = T;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  TILE_ORDER.forEach((k, i) => drawTile(ctx, k, i, season));
}

/** The deer, from the game's own sprite, with a soft shadow under it. Faces right; Phaser mirrors it. */
export function paintDeer(canvas: HTMLCanvasElement) {
  canvas.width = T;
  canvas.height = T + 2;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(26,28,44,0.35)';
  ctx.fillRect(3, T, 10, 2);
  grid(ctx, SPRITES.deer, 0, 1);
}
