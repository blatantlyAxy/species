// Free roam slice: drawing. The region is painted once at art size (1 art pixel per game pixel); each frame copies the
// part around you into a small canvas, adds the animals, then lays the time of day over it as one gentle colour, in the
// way Pokemon Emerald does day and night: nothing ever goes near-black, and night is a clear blue in any season.
// Everything uses the game's own palette and sprites, so a later art pass only has to swap what is drawn here.
import { FOOD_SPRITES, PAL, SPRITES, type SpriteId } from '../pixel/art';
import { LOCATIONS } from '../../engine/data';
import { AMBUSHER, COLS, DRINKERS, REGION, RIVER_W, ROWS, TILE, foodOn, foodSprite, groundAt, hindsWon, isGrown, riverLeft, seasonNow, timeOf, type Pos, type RoamState } from './roamWorld';

type RGB = [number, number, number];
const hx = (c: string): RGB => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

function rnd(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// The ground through the year, from the game's own scene colours: 0 spring, 1 summer, 2 autumn, 3 winter
interface Palette { g1: string; g2: string; water: string; waterD: string; tg: [string, string, string]; leaf: string; leafD: string; bush: [string, string] }
const PALETTES: Palette[] = [
  { g1: '#6fbf5c', g2: '#4e9a48', water: '#55a8e0', waterD: '#3f86b8', tg: ['#2f6038', '#3f7e3a', '#6fbf5c'], leaf: '#4e9a48', leafD: '#2f6038', bush: ['#4e9a48', '#2f6038'] },
  { g1: '#5faa4f', g2: '#3f7e3a', water: '#4f9ad0', waterD: '#3a7cae', tg: ['#2f6038', '#3f7e3a', '#8ab84a'], leaf: '#3f8a40', leafD: '#285230', bush: ['#3f8a40', '#285230'] },
  { g1: '#c9a04a', g2: '#9a7434', water: '#4f8eb0', waterD: '#3d7394', tg: ['#5a6a22', '#7a8a2e', '#a8b04a'], leaf: '#e8823a', leafD: '#b85a20', bush: ['#8a8a34', '#5e6624'] },
  { g1: '#e8eef6', g2: '#bcc8da', water: '#8fb4d0', waterD: '#6f96b4', tg: ['#8a9480', '#a4ac98', '#c8ceba'], leaf: '#dfe6ee', leafD: '#aebccc', bush: ['#c3ccdc', '#8a96aa'] },
];
let G1 = hx('#c9a04a'), G2 = hx('#9a7434'), GL = mix(G1, hx('#f4e2b4'), 0.35);
let CLEAR = mix(G1, hx('#f4e2b4'), 0.45);
let WATER = hx('#4f8eb0'), WATER_D = hx('#3d7394');
const FOAM = hx('#d2eef0');
let BANK = mix(G1, hx('#e8d8a8'), 0.55);
let TG = [hx('#5a6a22'), hx('#7a8a2e'), hx('#a8b04a')];
let LEAF = hx('#e8823a'), LEAF_D = hx('#b85a20');
const TRUNK = hx('#6f4426');
const BIRCH = hx('#e8e4d8'), BIRCH_D = hx('#5a5048');
let ROCK = hx('#9a9a9e'), ROCK_D = hx('#6a6a72'), ROCK_L = hx('#c4c4c8');
let PINE = hx('#2f5a3a'), PINE_D = hx('#1f3e2a');
/** Each kind of place's own ground, from the season's: the woods darker, the high ground grey, paths of bare earth. */
let BASE: Record<string, RGB> = {};
let PATH = hx('#c8a870');
let BUSH_PAL = { v: '#8a8a34', V: '#5e6624', B: '#6f4426' };
function usePalette(season: number) {
  const p = PALETTES[season] ?? PALETTES[2];
  G1 = hx(p.g1); G2 = hx(p.g2); GL = mix(G1, hx('#f4e2b4'), 0.35); CLEAR = mix(G1, hx('#f4e2b4'), 0.45);
  WATER = hx(p.water); WATER_D = hx(p.waterD); BANK = mix(G1, hx('#e8d8a8'), 0.55);
  TG = p.tg.map(hx); LEAF = hx(p.leaf); LEAF_D = hx(p.leafD); BUSH_PAL = { v: p.bush[0], V: p.bush[1], B: '#6f4426' };
  const snow = season === 3;
  BASE = {
    meadow: G1,
    forest: mix(G1, LEAF_D, snow ? 0.12 : 0.28),
    river: mix(G1, hx('#d8c890'), snow ? 0.05 : 0.12),
    highlands: mix(G1, hx('#9a958a'), snow ? 0.2 : 0.5),
    glen: mix(G1, LEAF_D, snow ? 0.06 : 0.14),
  };
  PATH = mix(G1, hx(snow ? '#c8c0b4' : '#c8a870'), 0.6);
  PINE = snow ? hx('#3f6a4a') : hx('#2f5a3a'); PINE_D = snow ? hx('#dfe6ee') : hx('#1f3e2a');
  ROCK = snow ? hx('#a8acb4') : hx('#9a9a9e'); ROCK_L = snow ? hx('#f0f4f8') : hx('#c4c4c8'); ROCK_D = hx('#6a6a72');
}
const baseOf = (zone: string): RGB => (zone === 'sheltered_glen' ? BASE.glen : BASE[LOCATIONS[zone].biome] ?? G1);

type Px = (x: number, y: number, c: RGB) => void;

function sprite(put: Px, rows: string[], x: number, y: number, flip = false, skipRows = 0, pal: Record<string, string> = PAL, onlyBelow?: number) {
  rows.forEach((row, ry) => {
    if (ry < skipRows || (onlyBelow !== undefined && ry < onlyBelow)) return;
    [...row].forEach((ch, rx) => {
      const col = pal[ch];
      if (ch === '.' || !col) return;
      put(x + (flip ? row.length - 1 - rx : rx), y + ry, hx(col));
    });
  });
}

const tuft = (put: Px, x: number, y: number, sway: number) => {
  [6, 8, 5, 9, 7, 6].forEach((h, i) => { for (let j = 0; j < h; j++) put(x + i + (j > h - 3 ? sway : 0), y - j, TG[i % 3]); });
};

/** The region painted once, without anything that moves or can be eaten. */
/** The region painted once for a season, without anything that moves or can be eaten. */
export function paintRegion(season = 2): HTMLCanvasElement {
  usePalette(season);
  const W = COLS * TILE, H = ROWS * TILE;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const put: Px = (x, y, col) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
  };
  const r = rnd(7);
  // each place's own ground; the border between two places is dithered so it never reads as a ruled line
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const j = ((x * 7 + y * 13) % 9) - 4;
    const tx = Math.max(0, Math.min(COLS - 1, Math.floor((x + j) / TILE))), ty = Math.max(0, Math.min(ROWS - 1, Math.floor((y - j) / TILE)));
    put(x, y, REGION.ground[ty][tx] === 'path' && REGION.ground[Math.floor(y / TILE)][Math.floor(x / TILE)] === 'path' ? PATH : baseOf(REGION.zone[ty][tx]));
  }
  for (let i = 0; i < W * H / 40; i++) {
    const x = Math.floor(r() * W), y = Math.floor(r() * H);
    const onPath = REGION.ground[Math.floor(y / TILE)][Math.floor(x / TILE)] === 'path';
    put(x, y, onPath ? mix(PATH, G2, 0.35) : r() < 0.6 ? mix(baseOf(REGION.zone[Math.floor(y / TILE)][Math.floor(x / TILE)]), G2, 0.55) : GL);
  }
  // the hinds' clearing: an oval of pale ground
  {
    const c0 = REGION.clearing, ccx = (c0.x + c0.w / 2) * TILE, ccy = (c0.y + c0.h / 2) * TILE, rx = (c0.w / 2 + 0.6) * TILE, ry = (c0.h / 2 + 0.6) * TILE;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x - ccx) / rx, dy = (y - ccy) / ry; if (dx * dx + dy * dy < 1 && (x + y) % 5) put(x, y, CLEAR); }
  }
  // the river: one smooth curve, a strip of pale bank on each side, foam lines drifting on it
  for (let y = 0; y < H; y++) {
    if (Number.isNaN(riverLeft(y))) continue;
    const lx = Math.round(riverLeft(y)), rx = lx + RIVER_W;
    for (let x = lx - 5; x < lx; x++) put(x, y, (x * 7 + y * 3) % 11 ? BANK : mix(BANK, G2, 0.3));
    for (let x = rx; x < rx + 5; x++) put(x, y, (x * 7 + y * 3) % 11 ? BANK : mix(BANK, G2, 0.3));
    for (let x = lx; x < rx; x++) put(x, y, (x + Math.floor(y / 2)) % 9 ? WATER : WATER_D);
    if (y % 7 === 0) { const sx = lx + 4 + (y * 5) % 36; for (let i = 0; i < 4; i++) put(sx + i, y, FOAM); }
  }
  // the Glen's spring pool
  {
    const pl = REGION.pool, pcx = pl.x * TILE, pcy = pl.y * TILE;
    for (let y = Math.floor(pcy - 3 * TILE); y < pcy + 3 * TILE; y++) for (let x = Math.floor(pcx - 4 * TILE); x < pcx + 4 * TILE; x++) {
      const d = ((x - pcx) / (pl.rx * TILE)) ** 2 + ((y - pcy) / (pl.ry * TILE)) ** 2;
      if (d < 1) put(x, y, (x + Math.floor(y / 2)) % 9 ? WATER : WATER_D);
      else if (d < 1.35) put(x, y, (x * 7 + y * 3) % 11 ? BANK : mix(BANK, G2, 0.3));
    }
  }
  // the ford's stepping stones
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) if (REGION.ground[ty][tx] === 'ford') {
    for (const [dx, dy] of [[2, 3], [9, 6], [4, 11]]) {
      for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) put(tx * TILE + dx + i, ty * TILE + dy + j, j === 2 ? hx('#7d8aa0') : hx('#b8c2d0'));
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** The tall grass, trees and bushes: drawn each frame so animals can stand in front of and behind them. */
function scenery(put: Px, view: { x: number; y: number; w: number; h: number }, wind: number) {
  const t0x = Math.max(0, Math.floor(view.x / TILE) - 1), t1x = Math.min(COLS, Math.ceil((view.x + view.w) / TILE) + 1);
  const t0y = Math.max(0, Math.floor(view.y / TILE) - 1), t1y = Math.min(ROWS, Math.ceil((view.y + view.h) / TILE) + 2);
  const items: { y: number; draw: () => void }[] = [];
  for (let ty = t0y; ty < t1y; ty++) for (let tx = t0x; tx < t1x; tx++) {
    const g = REGION.ground[ty][tx]; const x0 = tx * TILE - view.x, y0 = ty * TILE - view.y;
    if (g === 'grass') {
      const sway = Math.sin(wind + tx * 0.8 + ty * 0.5) > 0.6 ? 1 : 0;
      items.push({ y: ty * TILE + 8, draw: () => { tuft(put, x0, y0 + 8, sway); tuft(put, x0 + 6, y0 + 9, sway); tuft(put, x0 + 3, y0 + 15, sway); tuft(put, x0 + 9, y0 + 16, sway); } });
    }
    const zone = REGION.zone[ty][tx];
    if (g === 'tree' && (zone === 'deep_pines' || LOCATIONS[zone].biome === 'highlands')) items.push({ y: ty * TILE + 15, draw: () => {
      // a pine: a dark cone in tiers
      for (let j = 0; j < 18; j++) {
        const half = Math.floor(1 + (j % 6) * 0.9 + j * 0.25);
        for (let i = -half; i <= half; i++) put(x0 + 8 + i, y0 - 8 + j, i < 0 || (i + j) % 5 === 0 ? PINE_D : PINE);
      }
      for (let j = 0; j < 4; j++) { put(x0 + 7, y0 + 10 + j, TRUNK); put(x0 + 8, y0 + 10 + j, TRUNK); }
    } });
    else if (g === 'tree' && zone === 'birch_edge') items.push({ y: ty * TILE + 15, draw: () => {
      // a birch: a pale trunk with dark marks, a light round crown
      for (let j = 0; j < 11; j++) for (let i = 0; i < 14; i++) {
        const dx = (i - 6.5) / 7, dy = (j - 5) / 5.5;
        if (dx * dx + dy * dy < 1) put(x0 + 1 + i, y0 - 6 + j, dy > 0.35 || (i * 3 + j) % 5 === 0 ? LEAF_D : LEAF);
      }
      for (let j = 0; j < 9; j++) { const c = j % 3 === 1 ? BIRCH_D : BIRCH; put(x0 + 7, y0 + 4 + j, c); put(x0 + 8, y0 + 4 + j, BIRCH); }
    } });
    else if (g === 'tree') items.push({ y: ty * TILE + 15, draw: () => {
      for (let j = 0; j < 13; j++) for (let i = 0; i < 16; i++) {
        const dx = (i - 7.5) / 8, dy = (j - 6) / 6.5;
        if (dx * dx + dy * dy < 1) put(x0 + i, y0 - 6 + j, dy > 0.3 || (i + j) % 4 === 0 ? LEAF_D : LEAF);
      }
      for (let j = 0; j < 6; j++) { put(x0 + 7, y0 + 7 + j, TRUNK); put(x0 + 8, y0 + 7 + j, TRUNK); }
    } });
    if (g === 'rock') items.push({ y: ty * TILE + 14, draw: () => {
      // a boulder: lit from the top left
      for (let j = 0; j < 11; j++) for (let i = 0; i < 15; i++) {
        const dx = (i - 7) / 7.5, dy = (j - 6) / 5.5;
        if (dx * dx + dy * dy < 1) put(x0 + i, y0 + 3 + j, dy < -0.35 && dx < 0.3 ? ROCK_L : dy > 0.4 || dx > 0.55 ? ROCK_D : ROCK);
      }
    } });
    if (g === 'bush') items.push({ y: ty * TILE + 12, draw: () => sprite(put, ['...vvvv...', '.vvVvvVvv.', 'vVvvVvvVvv', 'vvVvvVvvVv', '.VvVVvVVv.', '..BB..BB..'],
      x0 + 3, y0 + 6, false, 0, BUSH_PAL) });
  }
  return items;
}

const HEART = ['.r.r.', 'rrrrr', 'rrrrr', '.rrr.', '..r..'];
const ARROW = ['kkkkkkk', 'kyyyyyk', '.kyyyk.', '..kyk..', '...k...'];

export interface Look { mul: RGB; lift: RGB; night: number }
/** The light for a point in the day: morning cool, midday plain, dusk warm orange, night clear blue. Blends between them. */
export function lightAt(t: number): Look {
  const keys: [number, Look][] = [
    [0.0, { mul: [0.97, 1.0, 1.04], lift: [6, 6, 6], night: 0 }],
    [0.12, { mul: [1, 1, 1], lift: [0, 0, 0], night: 0 }],
    [0.5, { mul: [1, 0.97, 0.9], lift: [0, 0, 0], night: 0 }],
    [0.62, { mul: [1, 0.86, 0.75], lift: [4, 4, 4], night: 0 }],
    [0.72, { mul: [0.78, 0.86, 1], lift: [7, 12, 35], night: 1 }],
    [0.95, { mul: [0.78, 0.86, 1], lift: [7, 12, 35], night: 1 }],
    [1.0, { mul: [0.97, 1.0, 1.04], lift: [6, 6, 6], night: 0 }],
  ];
  for (let i = 0; i < keys.length - 1; i++) {
    const [a, la] = keys[i], [b, lb] = keys[i + 1];
    if (t >= a && t <= b) {
      const k = (t - a) / (b - a);
      return { mul: mix(la.mul, lb.mul, k), lift: mix(la.lift, lb.lift, k), night: la.night + (lb.night - la.night) * k };
    }
  }
  return keys[1][1];
}

/** A choice played right on the map (his note, Dec 27: no flip): the hunter, the camera easing in, the rest dimmed. */
export interface Scene {
  foe: SpriteId;
  /** where the hunter is drawn, in tiles */
  foeAt: { x: number; y: number };
  /** what the camera centres on, in tiles */
  focus: { x: number; y: number };
  /** 1 for none; a little more to ease in */
  zoom: number;
  /** 0 to 1: how much the map round the two of you is dimmed */
  dim: number;
  /** the hit: you flash red */
  flash: boolean;
  /** hiding: you crouch low */
  crouch: boolean;
  /** caught: you fade, 0 to 1 */
  fade: number;
  /** a small shake on a hit, in art pixels */
  shake: number;
}

export interface Frame {
  /** what glows softly while no arrow shows: food, water, cover */
  glows?: { at: Pos; kind: 'food' | 'water' | 'cover' }[];
  scene?: Scene | null;
  /** the goal's place, so an arrow at the screen's edge can point to it when it is off screen */
  target?: Pos | null;
  /** where you are drawn, in tiles, with the step's progress already in it */
  at: { x: number; y: number };
  flip: boolean;
  wolfAt: { x: number; y: number } | null;
  ms: number;
}

/** Draw one frame of the map into `ctx` (art size). */
export function drawFrame(ctx: CanvasRenderingContext2D, region: HTMLCanvasElement, s: RoamState, f: Frame) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  // the camera keeps you in the middle, and stops at the region's edge
  const centre = f.scene ? f.scene.focus : f.at;
  const cx = Math.round(centre.x * TILE + 8 - W / 2), cy = Math.round(centre.y * TILE + 8 - H / 2);
  const view = { x: Math.max(0, Math.min(COLS * TILE - W, cx)), y: Math.max(0, Math.min(ROWS * TILE - H, cy)), w: W, h: H };
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(region, view.x, view.y, W, H, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const put: Px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; };
  const shade = (x: number, y: number, w: number) => { for (let i = 0; i < w; i++) { const px = x + i; if (px < 0 || y < 0 || px >= W || y >= H) continue; const o = (y * W + px) * 4; d[o] *= 0.7; d[o + 1] *= 0.7; d[o + 2] *= 0.72; } };
  const sx = (tx: number) => Math.round(tx * TILE - view.x), sy = (ty: number) => Math.round(ty * TILE - view.y);
  // foods still on the ground
  // what the engine says this stag can eat here today, drawn as that food's own sprite
  for (const food of REGION.foods) {
    const o = foodOn(s, food.at);
    if (!o) continue;
    const id = foodSprite(o) as keyof typeof FOOD_SPRITES;
    if (FOOD_SPRITES[id]) sprite(put, FOOD_SPRITES[id], sx(food.at.x) + 4, sy(food.at.y) + 6);
  }
  usePalette(seasonNow(s));
  // everything that stands up, drawn back to front
  const bob = Math.floor(f.ms / 450) % 2;
  const items = scenery(put, view, f.ms / 700);
  const won = hindsWon(s);
  for (const h of s.hinds) items.push({ y: h.at.y * TILE + 15, draw: () => {
    shade(sx(h.at.x) + 2, sy(h.at.y) + 16, 12);
    // your own kind: hinds without antlers for a stag, otherwise the animal's own sprite
    sprite(put, SPRITES[s.species], sx(h.at.x), sy(h.at.y) + bob, h.face < 0, s.species === 'deer' ? 3 : 0);
    if (h.id < won) sprite(put, HEART, sx(h.at.x) + 6, sy(h.at.y) - 2 - bob, false, 0, { r: '#f2a2b0' });
  } });
  // others at the water: everyone comes to the river
  for (const dk of DRINKERS) {
    if (Math.abs(dk.at.x * TILE - view.x - W / 2) > W || Math.abs(dk.at.y * TILE - view.y - H / 2) > H) continue;
    items.push({ y: dk.at.y * TILE + 15, draw: () => { shade(sx(dk.at.x) + 3, sy(dk.at.y) + 16, 10); sprite(put, SPRITES[dk.sp], sx(dk.at.x), sy(dk.at.y) + (dk.sp === 'hare' ? 0 : bob), dk.face < 0); } });
  }
  if (f.wolfAt) items.push({ y: f.wolfAt.y * TILE + 15, draw: () => {
    shade(sx(f.wolfAt!.x) + 2, sy(f.wolfAt!.y) + 16, 12);
    sprite(put, SPRITES[AMBUSHER[s.species] === 'fox' ? 'fox' : 'wolf'], sx(f.wolfAt!.x), sy(f.wolfAt!.y), (s.pos.x * TILE) < f.wolfAt!.x * TILE);
    if (s.wolf?.seen) sprite(put, ['.r.', '.r.', '.r.', '...', '.r.'], sx(f.wolfAt!.x) + 6, sy(f.wolfAt!.y) - 7, false, 0, { r: '#d9534f' });
  } });
  const sc = f.scene;
  if (sc) items.push({ y: sc.foeAt.y * TILE + 15, draw: () => {
    shade(sx(sc.foeAt.x) + 2, sy(sc.foeAt.y) + 16, 12);
    sprite(put, SPRITES[sc.foe], sx(sc.foeAt.x), sy(sc.foeAt.y), sc.foeAt.x > f.at.x);
  } });
  const meY = f.at.y * TILE + 15;
  items.push({ y: meY, draw: () => {
    shade(sx(f.at.x) + 2, sy(f.at.y) + 16, 12);
    // a young stag's antlers are only nubs; a grown one's are dark and full
    const low = sc?.crouch ? 3 : 0;
    const me: Px = sc && (sc.flash || sc.fade > 0)
      ? (x, y, c) => put(x, y, sc.flash ? mix(c, [217, 83, 79], 0.65) : mix(c, [40, 40, 52], sc.fade))
      : put;
    if (s.species === 'deer') sprite(me, SPRITES.deer.map((r, i) => (i < 3 ? r.replace(/t/g, 'B') : r)), sx(f.at.x), sy(f.at.y) + low, f.flip, isGrown(s) ? 0 : 2);
    else sprite(me, SPRITES[s.species], sx(f.at.x), sy(f.at.y) + low, f.flip);
  } });
  items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
  // standing in tall grass or a thicket: the blades cover your legs, as in the old games
  const under = groundAt({ x: Math.round(f.at.x), y: Math.round(f.at.y) });
  if (under === 'grass') { const x0 = sx(f.at.x), y0 = sy(f.at.y); tuft(put, x0 + 1, y0 + 16, 0); tuft(put, x0 + 7, y0 + 16, 0); tuft(put, x0 + 11, y0 + 17, 0); }
  // the time of day: one colour over everything on the map
  const L = lightAt(s.t);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (L.night > 0) {
      const gr = 0.3 * r + 0.59 * g + 0.11 * b;
      const k = 0.55 * L.night;
      r = r + (gr - r) * k; g = g + (gr - g) * k; b = b + (gr - b) * k;
      r *= 1 - 0.38 * L.night; g *= 1 - 0.26 * L.night; b = b + 38 * L.night;
    }
    d[i] = Math.min(255, L.lift[0] + r * L.mul[0] * (255 - L.lift[0]) / 255);
    d[i + 1] = Math.min(255, L.lift[1] + g * L.mul[1] * (255 - L.lift[1]) / 255);
    d[i + 2] = Math.min(255, L.lift[2] + b * L.mul[2] * (255 - L.lift[2]) / 255);
  }
  // the rest of the map dims a little round a choice, so the two of you stand out
  if (sc && sc.dim > 0) {
    const fx = sx(sc.focus.x) + 8, fy = sy(sc.focus.y) + 8;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dd = Math.hypot(x - fx, (y - fy) * 0.9);
      if (dd < 30) continue;
      const k = 1 - 0.45 * sc.dim * Math.min(1, (dd - 30) / 18);
      const o = (y * W + x) * 4; d[o] *= k; d[o + 1] *= k; d[o + 2] *= k;
    }
  }
  // what glows while no arrow shows: a soft pulse round food, the nearest drink, cover at dusk (his call, Dec 27)
  if (f.glows?.length && !sc) {
    const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(f.ms / 320));
    const tone: Record<string, RGB> = { food: [255, 211, 78], water: [159, 224, 255], cover: [200, 240, 160] };
    for (const gl of f.glows) {
      const x0 = sx(gl.at.x), y0 = sy(gl.at.y);
      if (x0 < -16 || y0 < -16 || x0 > W || y0 > H) continue;
      const col = tone[gl.kind];
      const blend: Px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] += (c[0] - d[o]) * pulse; d[o + 1] += (c[1] - d[o + 1]) * pulse; d[o + 2] += (c[2] - d[o + 2]) * pulse; };
      // four little corners round the tile
      for (const [cx2, cy2, dx, dy] of [[0, 2, 1, -1], [15, 2, -1, -1], [0, 17, 1, 1], [15, 17, -1, 1]]) {
        for (let i = 0; i < 3; i++) { blend(x0 + cx2 + dx * i, y0 + cy2, col); blend(x0 + cx2, y0 + cy2 - dy * i, col); }
      }
    }
  }
  // the marker over you sits above the light, like the buttons
  if (s.steps < 20 || timeOf(s.t) === 'night') sprite(put, ARROW, sx(f.at.x) + 5, sy(f.at.y) - 9 - (Math.floor(f.ms / 300) % 2), false, 0, { k: '#1a1c2c', y: '#f4f4f4' }); // white, so it never reads as the gold goal arrow
  // the goal arrow (his note, Dec 27): small, blinking toward the target, one sprite for each of eight directions
  // plus one for "here" over a target on screen; it only swaps sprite while it is off, so turns blend
  if (f.target && !sc) drawGoalArrow(put, f, view, W, H);
  ctx.putImageData(img, 0, 0);
  // the camera eases in on a choice, and shakes a little on a hit
  if (sc && (sc.zoom > 1.01 || sc.shake)) {
    const tmp = zoomCanvas(W, H);
    const tctx = tmp.getContext('2d')!;
    tctx.drawImage(ctx.canvas, 0, 0);
    const fx = sx(sc.focus.x) + 8, fy = sy(sc.focus.y) + 8;
    const zw = W / sc.zoom, zh = H / sc.zoom;
    const ox = Math.max(0, Math.min(W - zw, fx - zw / 2)) + (sc.shake ? Math.round(Math.sin(f.ms / 30) * sc.shake) : 0);
    const oy = Math.max(0, Math.min(H - zh, fy - zh / 2));
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(tmp, ox, oy, zw, zh, 0, 0, W, H);
  }
}

// Arrow sprites, 7 by 7: 'k' outline, 'y' gold. The other directions are these turned and mirrored.
const ARROW_N = ['...k...', '..kyk..', '.kyyyk.', 'kyyyyyk', 'kkkykkk', '..kyk..', '..kkk..'];
const ARROW_NE = ['..kkkkk', '..kyyyk', '...kyyk', '..kyyyk', '.kyykyk', 'kyyk.kk', 'kkk....'];
const ARROW_HERE = ['kkkkkkk', 'kyyyyyk', '.kyyyk.', '..kyk..', '...k...'];
const turn = (rows: string[]) => rows[0].split('').map((_, x) => rows.map((r) => r[x]).reverse().join(''));
/** The eight compass sprites, clockwise from north, then "here". */
export const ARROWS: string[][] = (() => {
  const n = ARROW_N, ne = ARROW_NE;
  const e = turn(n), se = turn(ne), s2 = turn(e), sw = turn(se), w = turn(s2), nw = turn(sw);
  return [n, ne, e, se, s2, sw, w, nw, ARROW_HERE];
})();
export const BLINK_MS = 700;
const blink = { cycle: -1, dir: 0 };

function drawGoalArrow(put: Px, f: Frame, view: { x: number; y: number }, W: number, H: number) {
  const t = f.target!;
  const tx = t.x * TILE + 8 - view.x, ty = t.y * TILE + 8 - view.y;
  const onScreen = tx >= 4 && ty >= 4 && tx <= W - 4 && ty <= H - 4;
  const ang = Math.atan2(ty - H / 2, tx - W / 2);
  const want = onScreen ? 8 : (Math.round((ang + Math.PI / 2) / (Math.PI / 4)) + 8) % 8;
  const cycle = Math.floor(f.ms / BLINK_MS);
  if (cycle !== blink.cycle) { blink.cycle = cycle; blink.dir = want; }
  const phase = (f.ms % BLINK_MS) / BLINK_MS;
  if (phase > 0.62) return; // off: the sprite may change before it shows again
  const dir = blink.dir;
  const nudge = Math.round(2 * Math.sin(phase / 0.62 * Math.PI)); // a small push toward the target, then back
  let ax: number, ay: number;
  if (dir === 8) { ax = tx - 3; ay = ty - 16 + nudge; }
  else {
    const a = -Math.PI / 2 + dir * (Math.PI / 4);
    const k = Math.min((W / 2 - 8) / Math.max(1e-3, Math.abs(Math.cos(a))), (H / 2 - 22) / Math.max(1e-3, Math.abs(Math.sin(a))));
    ax = Math.round(W / 2 + Math.cos(a) * k - 3 + Math.cos(a) * nudge);
    ay = Math.round(H / 2 + Math.sin(a) * k - 3 + Math.sin(a) * nudge);
  }
  sprite(put, ARROWS[dir], ax, ay, false, 0, { k: '#1a1c2c', y: '#ffd34e' });
}

let zoomTmp: HTMLCanvasElement | null = null;
function zoomCanvas(w: number, h: number) {
  if (!zoomTmp) zoomTmp = document.createElement('canvas');
  if (zoomTmp.width !== w || zoomTmp.height !== h) { zoomTmp.width = w; zoomTmp.height = h; }
  return zoomTmp;
}

export type { Pos };
