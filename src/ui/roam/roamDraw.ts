// Free roam slice: drawing. The region is painted once at art size (1 art pixel per game pixel); each frame copies the
// part around you into a small canvas, adds the animals, then lays the time of day over it as one gentle colour, in the
// way Pokemon Emerald does day and night: nothing ever goes near-black, and night is a clear blue in any season.
// Everything uses the game's own palette and sprites, so a later art pass only has to swap what is drawn here.
import { FOOD_SPRITES, PAL, SPRITES, type SpriteId } from '../pixel/art';
import { ROAM_ANIMALS, ROAM_BITS, ROAM_PROPS, ROAM_SHORE, type Pic, type PropName, type RoamAnimal } from './roamArt';
import { YOUNG_PICS } from './roamYoung';
import { LANDMARK_PICS } from './roamLandmarks';
import { flyFrame } from './roamFlyers';
import { LANDMARKS } from './roamMap';
import { PH, PRACTICE_GROUND, PW, P_DRINK, P_FIND, P_FOOD, P_POND, pGround } from './practiceMap';
import { LOCATIONS } from '../../engine/data';
import { AMBUSHER, COLS, isHunterSp, DAY_MS, DRINKERS, preyFace, preyWatching, sightRange, findsLeft, type FindKind, PREY_LOOK, REGION, RIVER_W, ROWS, TILE, foodOn, foodSprite, groundAt, hindsWon, isGrown, isPreyFood, youngOf, packSize, riverLeft, seasonNow, timeOf, type Pos, type RoamState } from './roamWorld';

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
/**
 * 2.10.11 (his iPhone play, Dec 31): the winter trees, bushes and tall grass from the art pass were bare, thin white
 * strokes with black edges, so on snowy ground they broke up into a black-and-white scribble and a noisy checkerboard.
 * Winter now keeps each plant's full autumn shape and dresses it for the season: snow lying on the oak's and the
 * birch's crowns, a bush that is dark evergreen under a cap of snow, and tall grass gone to pale dry straw. The pine
 * and the boulder keep their own snowy art. The pines' few stray grey and loose pixels at the edges are cleaned too.
 */
const lumOf = (c: RGB) => (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
const satOf = (c: RGB) => { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
const toHex = (c: RGB) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`;
/** A copy of `pic` with each leafy colour (bright and strongly coloured) swapped for a colour from `ramp`, darkest first. */
function redress(pic: Pic, ramp: (row: number, lum: number) => string, minSat = 0.4, minLum = 0.22, crown = 1): Pic {
  // a colour used mostly low on the picture is the trunk, not the leaves, and keeps its own colour
  const rowSum = pic.pal.map(() => 0), count = pic.pal.map(() => 0);
  pic.rows.forEach((row, y) => [...row].forEach((ch) => { if (ch !== '.') { const i = parseInt(ch, 36); rowSum[i] += y; count[i]++; } }));
  const isLeaf = pic.pal.map((c, i) => { const v = hx(c); return satOf(v) > minSat && lumOf(v) > minLum && (!count[i] || rowSum[i] / count[i] < pic.h * crown); });
  const pal = pic.pal.slice();
  const key = new Map<string, string>();
  // the leaves' own light and dark, from 0 (darkest) to 1 (lightest), so each plant keeps its shading in the new colours
  const lums = pic.pal.map((c, i) => (isLeaf[i] ? lumOf(hx(c)) : NaN)).filter((v) => !Number.isNaN(v));
  const lo = Math.min(...lums), hi = Math.max(...lums);
  const rel = (l: number) => (hi > lo ? (l - lo) / (hi - lo) : 0.5);
  const rows = pic.rows.map((row, y) => [...row].map((ch) => {
    if (ch === '.') return ch;
    const i = parseInt(ch, 36);
    if (!isLeaf[i]) return ch;
    const c = ramp(y, rel(lumOf(hx(pic.pal[i]))));
    let k = key.get(c);
    if (!k) { pal.push(c); k = (pal.length - 1).toString(36); key.set(c, k); }
    return k;
  }).join(''));
  return { ...pic, pal, rows };
}
const SNOW_RAMP = ['#9fb2c6', '#cddbe7', '#f4f8fb'];
const band = (t: number) => (t < 0.34 ? 0 : t < 0.67 ? 1 : 2);
const snowOn = (_y: number, t: number) => SNOW_RAMP[band(t)];
function fixPines() {
  const sp = ROAM_PROPS.summer.pine, ap = ROAM_PROPS.autumn.pine;
  sp.rows = sp.rows.map((r) => r.replace(/[89]/g, '.'));
  ap.rows = ap.rows.map((r, y) => {
    let o = r.replace(/6/g, '.');
    if (y === 0 || y === 15) o = o.replace(/0/g, '2');
    if (y === 12 || y === 13) o = '.' + o.slice(1);
    return o;
  });
}
fixPines();
export const WINTER_PROPS: Record<PropName, Pic> = {
  ...ROAM_PROPS.winter,
  oak: redress(ROAM_PROPS.autumn.oak, snowOn, 0.3, 0.08, 0.62),
  // the birch's snow a shade bluer, so its white trunk still stands out under it
  birch: redress(ROAM_PROPS.autumn.birch, (_y, l) => ['#6a819e', '#97abc2', '#c2d0e0'][band(l)], 0.3, 0.08, 0.62),
  // dark evergreen leaves under a cap of snow on the top rows
  bush: redress(ROAM_PROPS.autumn.bush, (y, l) => (y < Math.ceil(ROAM_PROPS.autumn.bush.h * 0.45) ? SNOW_RAMP[band(l)] : ['#1f3e2a', '#2f5a3a', '#3f7048'][band(l)]), 0.2, 0.08),
  tallgrass: redress(ROAM_PROPS.autumn.tallgrass, (_y, l) => ['#8a6e3c', '#b8995a', '#dcc58c'][band(l)]),
};
let PROPS: Record<PropName, Pic> = ROAM_PROPS.autumn;
let SEASON = 2;
function usePalette(season: number) {
  const p = PALETTES[season] ?? PALETTES[2];
  G1 = hx(p.g1); G2 = hx(p.g2); GL = mix(G1, hx('#f4e2b4'), 0.35); CLEAR = mix(G1, hx('#f4e2b4'), 0.45);
  WATER = hx(p.water); WATER_D = hx(p.waterD); BANK = mix(G1, hx('#e8d8a8'), 0.55);
  TG = p.tg.map(hx); LEAF = hx(p.leaf); LEAF_D = hx(p.leafD);
  SEASON = season; PROPS = season === 2 ? ROAM_PROPS.autumn : season === 3 ? WINTER_PROPS : ROAM_PROPS.summer;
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

const picCache = new WeakMap<Pic, (RGB | null)[]>();
/** Every palette letter drawn as the outline colour. */
const OUTLINE_PAL: Record<string, string> = Object.fromEntries(Object.keys(PAL).map((k) => [k, '#1a1c2c']));
/** Curious finds, tiny and pale so they read against any ground, with a dark outline drawn round them. */
const FIND_PAL: Record<string, string> = { w: '#ece6cf', b: '#8a5a2b', k: '#3a2a20', y: '#d9b94a', o: '#7a5a2a', g: '#9aa3b2', r: '#c8642a', d: '#4a4e5a', t: '#c9a26a', l: '#e9d7a8', n: '#4f8a34' };
const FIND_OUT: Record<string, string> = Object.fromEntries(Object.keys(FIND_PAL).map((k) => [k, '#1a1c2c']));
/** One picture for each find (his pick, Dec 29: "Different finds"), each kept clear of its neighbours' shapes. */
const FIND_SPRITES: Record<FindKind, string[]> = {
  antler: ['....w....w.', '....w...w..', '...wwwwww..', '..ww.......', '.ww........', 'bb.........'],
  rubtree: ['.nnnnn.', 'nnnnnnn', '.nnnnn.', '...bb..', '...bl..', '...bl..', '...bb..', '..bbbb.'],
  hoof: ['.t..t....', 'tt..tt...', 'tt..tt...', '.........', '.........', '....t..t.', '...tt..tt', '...tt..tt'],
  bed: ['.ttttttt.', 'ttooooott', '.ttttttt.'],
  perch: ['g...g', 'gg.g.', '.gg..', '..g..', '..g..', '.bgb.'],
  wingmarks: ['gg.....gg', '.gg...gg.', '..gg.gg..', '...ggg...'],
  feather: ['....bw', '...bw.', '..bw..', '.bw...', 'bw....', 'w.....'],
  pellet: ['.ggg.', 'gwggg', 'ggwgg', '.ggg.'],
  dig: ['.....t.t', '.bbb...t', 'bkkkb.t.', '.bbb..t.'],
  foxtracks: ['tt.......', 'tt.......', '...tt....', '...tt....', '......tt.', '......tt.'],
  den: ['.bbbbb.', 'bkkkkkb', 'bkkkkkb', '.bbbbb.'],
  stash: ['....w..', '...w...', '..bbb..', '.bbbbb.', 'bbbbbbb'],
  stick: ['bb......', '.bkb....', '...bkb..', '.....bb.'],
  wolffur: ['..g.g', '.ggg.', 'gggw.', '.gw..'],
  wolftracks: ['g.g......', '.........', 'ggg......', 'ggg..g.g.', '.........', '.....ggg.', '.....ggg.'],
  scratch: ['t..t..t.', 't..t..t.', '.t..t..t', '.t..t..t'],
  bone: ['w.....w', 'wwwwwww', 'w.....w'],
  raven: ['....dd', '...dd.', '..dd..', '.dd...', 'dd....', 'k.....'],
  crackbone: ['w....ww....w', 'wwwww..wwwww', 'w..........w'],
  ribs: ['w.w.w.w', 'w.w.w.w', 'wwwwwww'],
  nest: ['.yyy.', 'yyyyy', 'yykyy', '.yyy.'],
  seeds: ['...y...', '..yby..', '.ybyby.', 'ybybyby'],
  mousehole: ['n.....n', '.ooooo.', 'ookkkoo', 'ookkkoo'],
  cone: ['.bkbkb..', 'bkbkbkll', 'bkbkbkll', '.bkbkb..'],
};
const FOOD_TILE = new Set(REGION.foods.map((f) => `${f.at.x},${f.at.y}`));
/** Draw a SpriteCook picture: x, y is its top left; rows above `fromRow` are skipped (for grass over legs). */
function pic(put: Px, p: Pic, x: number, y: number, flip = false, fromRow = 0) {
  let cols = picCache.get(p);
  if (!cols) { cols = p.pal.map(hx); picCache.set(p, cols); }
  for (let ry = fromRow; ry < p.h; ry++) {
    const row = p.rows[ry];
    for (let rx = 0; rx < p.w; rx++) {
      const ch = row[rx];
      if (ch === '.') continue;
      const c = cols[parseInt(ch, 36)];
      if (c) put(x + (flip ? p.w - 1 - rx : rx), y + ry, c);
    }
  }
}
/** A picture standing on a tile: centred across it, its feet on the tile's bottom edge (plus `sink`). */
const stand = (put: Px, p: Pic, x0: number, y0: number, sink = 0, flip = false) => pic(put, p, x0 + Math.floor((16 - p.w) / 2), y0 + 16 - p.h + sink, flip);
const hash = (x: number, y: number) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 1000 / 1000;
/** An animal's picture: standing, or one of four walk frames while it moves. */
function animalPic(id: RoamAnimal, moving: boolean, ms: number): Pic {
  const set = ROAM_ANIMALS[id];
  return moving ? set[1 + (Math.floor(ms / 125) % 4)] : set[0];
}
/**
 * Any animal: its free-roam picture where the art task has made one, otherwise the game's own sprite, so a new
 * animal shows at once and takes its new art the moment that art lands.
 */
function drawAnimal(put: Px, id: string, x: number, y: number, flip: boolean, moving: boolean, ms: number) {
  if (id in ROAM_ANIMALS) pic(put, animalPic(id as RoamAnimal, moving, ms), x, y, flip);
  else sprite(put, SPRITES[id as SpriteId] ?? SPRITES.wolf, x, y, flip);
}


/**
 * Your own kind react to a hunter (his note, Dec 28: "Other hares won't just stand as a predator appears. Scatter and
 * reassemble"): while a choice with a hunter plays, those near you bolt away from it, each to open ground on the far
 * side; once it is over they wait a moment, then walk back to where they stood.
 */
type Flee = { dx: number; dy: number; flip: boolean; moving: boolean };
let scatterMem: { start: number; end: number | null; to: Map<number, { x: number; y: number }> } | null = null;
const FLEE_MS = 1100, WAIT_MS = 700, BACK_MS = 1500;
const easeOut = (k: number) => 1 - (1 - k) * (1 - k);
function kinScatter(s: RoamState, f: Frame): Map<number, Flee> {
  const out = new Map<number, Flee>();
  const sc = f.scene;
  if (sc && !scatterMem) {
    const to = new Map<number, { x: number; y: number }>();
    for (const h of s.hinds) {
      if (Math.hypot(h.at.x - sc.focus.x, h.at.y - sc.focus.y) > 8) continue;
      // the open tile 3 to 4 steps away that is furthest from the hunter
      let best: { x: number; y: number } | null = null, bd = -1;
      for (let a = 0; a < 16; a++) for (const r of [2.2, 1.6]) {
        const ang = (a / 16) * Math.PI * 2, tx = Math.round(h.at.x + Math.cos(ang) * r), ty = Math.round(h.at.y + Math.sin(ang) * r);
        const gd = groundAt({ x: tx, y: ty });
        if (!gd || ['water', 'tree', 'rock', 'cliff', 'edge'].includes(gd)) continue;
        // away from the hunter, but still on screen, so you see them run
        const off = Math.max(0, Math.abs(tx - sc.focus.x) - 3) + Math.max(0, Math.abs(ty - sc.focus.y) - 4);
        const d = Math.hypot(tx - sc.foeAt.x, ty - sc.foeAt.y) - 3 * off + 0.01 * a;
        if (d > bd) { bd = d; best = { x: tx - h.at.x, y: ty - h.at.y }; }
      }
      if (best) to.set(h.id, best);
    }
    scatterMem = { start: f.ms, end: null, to };
  }
  if (!scatterMem) return out;
  if (!sc && scatterMem.end === null) scatterMem.end = f.ms;
  const m = scatterMem;
  for (const [id, d] of m.to) {
    let k: number, moving: boolean, flip: boolean;
    if (m.end === null || f.ms < m.end + WAIT_MS) { const t = Math.min(1, (f.ms - m.start) / FLEE_MS); k = 0.5 * t + 0.5 * easeOut(t); moving = t < 1; flip = d.x < 0; }
    else { const t = Math.min(1, (f.ms - m.end - WAIT_MS) / BACK_MS); k = 1 - t; moving = t < 1; flip = d.x > 0; }
    out.set(id, { dx: d.x * k, dy: d.y * k, flip, moving });
  }
  if (m.end !== null && f.ms > m.end + WAIT_MS + BACK_MS) scatterMem = null;
  return out;
}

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
  // the Falls (his idea, Dec 28; redone on his note): the map's top edge is a rock face, and the river pours straight
  // down it from the very edge into a round pool. Water: bright vertical bands, white where it is thickest, darker in
  // the gaps; the rock: grey strata with dark seams, moss in the cracks and a shadowed foot.
  {
    const F = REGION.falls, T = TILE;
    const STONE = hx('#7d8aa0'), STONE_D = hx('#566178'), STONE_L = hx('#b8c2d0'), LINE = hx('#1a1c2c'), MOSS = hx('#4e7a3a');
    const FALL_W = hx('#e8f4ff'), FALL_B = hx('#9cc8ee'), FALL_D = hx('#5b8fc8');
    const fall0 = F.x0 * T, fall1 = (F.x1 + 1) * T, foot = F.base * T;
    // where the rock face ends at each column: a ragged foot, stepping down to the right
    const footAt = (x: number) => {
      const tx = Math.floor(x / T);
      if (tx > F.cliffRight + 2) return -1;
      const rows = REGION.ground.slice(0, F.base + 1).findIndex((row) => row[tx] !== 'cliff' && row[tx] !== 'water');
      const end = (rows < 0 ? F.base : rows) * T;
      return end - Math.round(2 + 1.5 * Math.sin(x / 4.3) + Math.sin(x / 1.7));
    };
    for (let x = 0; x < (F.cliffRight + 3) * T; x++) {
      if (x >= fall0 - 2 && x < fall1 + 2) continue;
      const t1 = footAt(x);
      if (t1 <= 0) continue;
      for (let y = 0; y < t1; y++) {
        // layered rock: bands of strata that wave a little, each with a pale ledge on top and a shadow underneath,
        // a few vertical cracks, moss on some ledges, and the whole face darker toward its foot
        const yy = y + 4 * Math.sin(x / 13) + 2 * Math.sin(x / 5.3 + y / 9), layer = Math.floor(yy / 11), inL = yy - layer * 11;
        const tone = hash(layer, x >> 3), n2 = hash(x, y);
        const crackX = Math.floor(hash(layer, 77) * 40);
        const crack = Math.abs(((x + crackX) % 31) - 15.5) < 0.6 && inL > 1 && inL < 7 && hash(layer, x >> 4) > 0.7;
        let col = tone < 0.3 ? STONE_D : tone > 0.85 ? STONE_L : STONE;
        if (inL < 1) col = hash(x >> 2, layer) < 0.22 ? MOSS : STONE_L;
        else if (inL > 9.6) col = LINE;
        else if (inL > 8.2) col = STONE_D;
        else if (crack) col = LINE;
        else if (n2 < 0.05) col = STONE_D;
        if (t1 - y <= 2) col = LINE; else if (t1 - y <= 5 && col !== LINE) col = mix(col, LINE, 0.35);
        else if (y > t1 * 0.6 && col !== LINE) col = mix(col, STONE_D, 0.25);
        put(x, y, col);
      }
    }
    // the water's edges against the rock: a dark lip, then white foam
    for (let y = 0; y < foot; y++) for (const ex of [fall0 - 2, fall0 - 1, fall1, fall1 + 1]) put(ex, y, ex === fall0 - 2 || ex === fall1 + 1 ? LINE : STONE_D);
    // the falling sheet itself, all the way from the edge of the map
    for (let x = fall0; x < fall1; x++) {
      // vertical bands of water: thick white ropes, paler blue between, a few deep-blue gaps
      const w = 0.5 + 0.5 * Math.sin((x - fall0) * 0.9) * Math.sin((x - fall0) * 0.31 + 1.3);
      for (let y = 0; y < foot + 3; y++) {
        const edge = x - fall0 < 2 || fall1 - x <= 2;
        const thick = w + (y / (foot + 3)) * 0.25;
        put(x, y, edge || thick > 0.78 ? FALL_W : thick < 0.22 ? FALL_D : FALL_B);
      }
    }
    // the plunge pool: deep in the middle, churned white where the fall lands
    {
      const pcx = ((F.x0 + F.x1 + 1) / 2) * T, pcy = (F.base + 1.1) * T;
      for (let y = foot; y < (F.base + 4) * T; y++) for (let x = 0; x < (F.x1 + 7) * T; x++) {
        const dd = ((x - pcx) / (3.8 * T)) ** 2 + ((y - pcy) / (2.1 * T)) ** 2;
        const ground = REGION.ground[Math.floor(y / T)]?.[Math.floor(x / T)];
        if (dd < 1 && ground !== 'cliff') {
          const mid = (fall0 + fall1) / 2, half = (fall1 - fall0) / 2 + 7, u = (x - mid) / half;
          const churn = Math.abs(u) < 1 && y < foot + 3 + 9 * (1 - u * u) + 2 * Math.sin(x / 2.3) && hash(x, y) < 0.55 + 0.4 * (1 - u * u);
          put(x, y, churn ? FOAM : dd < 0.35 ? WATER_D : (x + Math.floor(y / 2)) % 9 ? WATER : WATER_D);
        } else if (dd < 1.4 && ground !== 'water' && ground !== 'cliff' && ground !== 'rock') put(x, y, (x * 7 + y * 3) % 11 ? BANK : mix(BANK, G2, 0.3));
      }
    }
  }
  // a pale patch of bare earth under each food spot, so the eye finds it among the grass
  for (const fd of REGION.foods) {
    const cx = fd.at.x * TILE + 8, cy = fd.at.y * TILE + 11;
    for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 8; x <= cx + 8; x++) {
      const dd = ((x - cx) / 8) ** 2 + ((y - cy) / 5) ** 2;
      if (dd < 1 && (dd < 0.7 || (x + y) % 2)) put(x, y, mix(G1, hx('#f4e2b4'), 0.5));
    }
  }
  // the ford's stepping stones (SpriteCook), and small marks on the ground for each kind of place and season
  for (let ty = 0; ty < ROWS; ty++) for (let tx = 0; tx < COLS; tx++) {
    const g = REGION.ground[ty][tx], x0 = tx * TILE, y0 = ty * TILE, h = hash(tx, ty);
    // 2.10.17 (his word, Jan 2): "the bridge was correctly drawn earlier, albeit with some gaps. It's the sprite
    // animation that needed to change": the ford's own stones are back, now on every tile so the way across has no
    // gaps, and the animal hops from stone to stone (below) instead of walking through the water
    if (g === 'ford') { pic(put, ROAM_SHORE.stone, x0 + Math.floor(h * 4) - 1, y0 + 1); continue; }
    if (g !== 'ground' && g !== 'clear') continue;
    if (FOOD_TILE.has(`${tx},${ty}`)) continue; // nothing scattered where food grows, so the food reads clearly
    if (h > 0.22) continue;
    const zone = REGION.zone[ty][tx], biome = LOCATIONS[zone].biome;
    const k = Math.floor(hash(ty, tx) * 4);
    let bit: Pic | null = null;
    // winter: little drifts of snow, and pebbles on the high ground; no dark twigs, which read as scribbles on snow
    if (season === 3) { bit = k < 2 ? ROAM_BITS.snow : biome === 'highlands' ? ROAM_BITS.pebble : null; if (!bit) continue; }
    else if (biome === 'highlands') bit = k < 3 ? ROAM_BITS.pebble : ROAM_BITS.tuft;
    else if (biome === 'forest') bit = season === 2 && k < 2 ? ROAM_BITS.leaves : k === 0 ? ROAM_BITS.mushroom : k === 1 ? ROAM_BITS.twig : ROAM_BITS.tuft;
    else if (season === 2) bit = k < 2 ? ROAM_BITS.leaves : ROAM_BITS.tuft;
    else bit = k === 0 ? ROAM_BITS.yellow : k === 1 ? ROAM_BITS.pink : ROAM_BITS.tuft;
    // fallen leaves sit close to the ground's own colour, with no dark edge, so they never read as a food spot
    const ground = baseOf(zone);
    const putBit: Px = bit === ROAM_BITS.leaves ? (x, y, c) => put(x, y, mix(ground, mix(c, LEAF_D, 0.3), 0.35)) : put;
    pic(putBit, bit, x0 + 2 + Math.floor(h * 20), y0 + 4 + Math.floor(hash(tx + 9, ty) * 6));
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
      const tg = PROPS.tallgrass;
      items.push({ y: ty * TILE + 8, draw: () => { pic(put, tg, x0 - 2 + sway, y0 + 9 - tg.h, (tx + ty) % 2 === 0); pic(put, tg, x0 + 5, y0 + 16 - tg.h, (tx + ty) % 2 === 1); } });
    }
    const zone = REGION.zone[ty][tx];
    if (g === 'tree') {
      const kind: PropName = zone === 'deep_pines' || LOCATIONS[zone].biome === 'highlands' ? 'pine' : zone === 'birch_edge' ? 'birch' : 'oak';
      items.push({ y: ty * TILE + 15, draw: () => stand(put, PROPS[kind], x0, y0, 0, hash(tx, ty) < 0.5) });
    }
    if (g === 'rock') {
      const crag = LOCATIONS[zone].biome === 'highlands' && hash(tx, ty) < 0.45;
      items.push({ y: ty * TILE + 14, draw: () => crag ? stand(put, ROAM_SHORE.crag, x0, y0) : stand(put, PROPS.boulder, x0, y0, -1) });
    }
    if (g === 'bush') items.push({ y: ty * TILE + 12, draw: () => stand(put, PROPS.bush, x0, y0, -2) });
    // reeds along the banks, thickest at the Reed Bank; clover in flower on the Clover Field
    if (g === 'bank' && hash(tx, ty) < (zone === 'reed_bank' ? 0.45 : 0.14) && SEASON !== 3) {
      const p = hash(ty, tx) < 0.5 ? ROAM_SHORE.reeds : ROAM_SHORE.cattails;
      items.push({ y: ty * TILE + 13, draw: () => stand(put, p, x0, y0, -2) });
    }
    if (g === 'ground' && zone === 'clover_field' && SEASON < 2 && hash(tx, ty) < 0.18) items.push({ y: ty * TILE + 10, draw: () => stand(put, ROAM_SHORE.clover, x0, y0, -3) });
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
/** How your own kind moves round you (2.10.10): how fast each walks to its tile (per second, before its own pace),
 *  and how far to the side of the line it keeps, in tiles. */
const KIN_FEEL: Record<string, { rate: number; spread: number }> = {
  deer: { rate: 6, spread: 0.35 }, moose: { rate: 4.5, spread: 0.3 }, wolf: { rate: 10, spread: 0.15 }, tiger: { rate: 8, spread: 0.2 },
  hare: { rate: 11, spread: 0.3 }, mouse: { rate: 12, spread: 0.25 }, dormouse: { rate: 10, spread: 0.25 },
};
/** Each animal's own ways, the same every time: how quick it is, which side it keeps and how far it hangs back (0 to 1). */
function personal(id: number): { pace: number; side: number; lag: number } {
  const h = (n: number) => (((id * 2654435761 + n * 40503) >>> 0) % 1000) / 1000;
  return { pace: h(1), side: h(2), lag: h(3) };
}
/** Where each smoothed animal is drawn, by key: it eases toward where it should be, and jumps there only from far off. */
const smoothAt = new Map<string, { x: number; y: number; ms: number; vx: number; vy: number }>();
function smooth(key: string, tx: number, ty: number, ms: number, rate: number): { x: number; y: number; vx: number; vy: number; moving: boolean } {
  let e = smoothAt.get(key);
  if (!e || Math.hypot(e.x - tx, e.y - ty) > 3 || ms < e.ms) { e = { x: tx, y: ty, ms, vx: 0, vy: 0 }; smoothAt.set(key, e); }
  const dt = Math.min(100, ms - e.ms);
  const k = 1 - Math.exp((-dt * rate) / 1000);
  const nx = e.x + (tx - e.x) * k, ny = e.y + (ty - e.y) * k;
  e.vx = nx - e.x; e.vy = ny - e.y; e.x = nx; e.y = ny; e.ms = ms;
  return { x: e.x, y: e.y, vx: e.vx * (1000 / Math.max(1, dt)) / rate, vy: e.vy, moving: Math.hypot(tx - e.x, ty - e.y) > 0.06 };
}

export interface Scene {
  foe: SpriteId;
  /** where the hunter is drawn, in tiles */
  foeAt: { x: number; y: number };
  /** which way the hunter faces */
  foeFlip: boolean;
  /** where you are drawn, in tiles: your own move (a dash away, a lunge) */
  playerAt: { x: number; y: number };
  /** which way you face */
  playerFlip: boolean;
  /** you are running (walk frames play) */
  running: boolean;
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
  /** you are mid-step (walk frames play) */
  moving?: boolean;
  /** the wolf is mid-step */
  wolfMoving?: boolean;
  /** the rest of the hunting pack, drawn round its leader */
  packAt?: { x: number; y: number }[];
  ms: number;
  /** the clock your own walk frames run on: it moves with your steps, two frames to a tile */
  walkMs?: number;
  /** art pixels at the map's top and bottom that the chip, the place sign and the news line cover */
  insetTop?: number;
  insetBottom?: number;
  /** a call, roar or howl going out from you (his note, Dec 28: Call a bull showed only words), k from 0 to 1 */
  actFx?: { id: string; k: number; ok: boolean; at: { x: number; y: number }; species: string } | null;
  /** young just born (his note, Dec 29: a birth should be celebrated on the map): ms since, and where */
  born?: { ms: number; at: { x: number; y: number } } | null;
}
/** How long a birth's picture plays: a ring of light, the young appearing one by one, hearts and sparkles rising. */
export const BORN_MS = 4200;
const SPARK = ['..w..', '..w..', 'wwyww', '..w..', '..w..'];
/** How long a call's picture plays on the map: rings alone, or bulls coming to fight over a cow. */
/** 2.10.17 (his note, Jan 2: "Tiger's courting doesn't have any animation"): courting and clashing play out on the map.
 *  A mate comes in (or the one beside you turns to you) and hearts rise; a rival walks in, you butt heads, it leaves. */
export const COURT_FX = ['court', 'mate', 'breed'];
export const CLASH_FX = ['rut', 'spar', 'vie'];
export const actFxMs = (id: string, ok: boolean, species: string) => (id === 'call' && ok && species === 'moose' ? 4800 : COURT_FX.includes(id) || CLASH_FX.includes(id) ? 2400 : 1400);
/** Steps that call out: they send rings over the map. */
export const CALL_ACTS = ['call', 'roar', 'howl', 'mate', 'rut', 'court', 'spar', 'vie'];

/** While a birth plays, each young appears in turn with a little hop: null before its turn, else how high it is. */
function bornHop(born: Frame['born'], i: number): number | null {
  if (!born || born.ms >= BORN_MS) return 0;
  const k = (born.ms - (500 + i * 380)) / 420;
  if (k < 0) return null;
  return k >= 1 ? 0 : Math.round(Math.sin(k * Math.PI) * 6);
}

/**
 * 2.10.11 (his iPhone play, Dec 31: an animal sat under the season clock): where each animal was drawn in the last
 * frame, in canvas pixels, so the map and season clock in the corner can fade while one is under them.
 */
export const SEEN_ANIMALS: { x: number; y: number }[] = [];
/** When a flyer last took a step, so its wings keep beating between steps. */
let lastFlyMs = -1e9;
/** Draw one frame of the map into `ctx` (art size). */
export function drawFrame(ctx: CanvasRenderingContext2D, region: HTMLCanvasElement, s: RoamState, f: Frame) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  // the camera keeps you in the middle, and stops at the region's edge
  // near the Falls the camera leans toward them, so the water, the rock and the pool fill the screen as you walk up
  const FLC = { x: (REGION.falls.x0 + REGION.falls.x1 + 1) / 2, y: REGION.falls.base - 1 };
  const fd = Math.hypot(f.at.x - FLC.x, f.at.y - FLC.y), lean = f.scene ? 0 : 0.6 * Math.max(0, Math.min(1, (10 - fd) / 5));
  const centre = f.scene ? f.scene.focus : { x: f.at.x + (FLC.x - f.at.x) * lean, y: f.at.y + (FLC.y - f.at.y) * lean };
  const cx = Math.round(centre.x * TILE + 8 - W / 2), cy = Math.round(centre.y * TILE + 8 - H / 2);
  const view = { x: Math.max(0, Math.min(COLS * TILE - W, cx)), y: Math.max(0, Math.min(ROWS * TILE - H, cy)), w: W, h: H };
  SEEN_ANIMALS.length = 0;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(region, view.x, view.y, W, H, 0, 0, W, H);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const put: Px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; };
  const shade = (x: number, y: number, w: number) => { for (let i = 0; i < w; i++) { const px = x + i; if (px < 0 || y < 0 || px >= W || y >= H) continue; const o = (y * W + px) * 4; d[o] = d[o] * 0.6 + 12; d[o + 1] = d[o + 1] * 0.62 + 10; d[o + 2] = d[o + 2] * 0.7 + 30; } }; // a cool shadow, not a grey one (his pixel-art rules, Dec 30: hue shifting)
  const sx = (tx: number) => Math.round(tx * TILE - view.x), sy = (ty: number) => Math.round(ty * TILE - view.y);
  // foods still on the ground
  // what the engine says this stag can eat here today, drawn as that food's own sprite
  // a hunter's prey is the animal itself, grazing, or running off once it has seen you (drawn with the rest below)
  const prey: { x: number; y: number; look: string; flip: boolean; moving: boolean; looking?: boolean }[] = [];
  const now = s.day + s.t;
  for (const food of REGION.foods) {
    const key = `${food.at.x},${food.at.y}`;
    const fl = s.fled?.find((x) => x.key === key);
    if (fl) {
      const age = now - fl.t;
      if (age >= 0 && age < 0.025) { const k = age / 0.025; prey.push({ x: food.at.x + fl.dir.x * k * 5, y: food.at.y + fl.dir.y * k * 3, look: fl.look ?? 'hind', flip: fl.dir.x < 0, moving: true }); }
      continue;
    }
    const o = foodOn(s, food.at);
    if (!o) continue;
    if (isPreyFood(o)) { prey.push({ x: food.at.x, y: food.at.y, look: PREY_LOOK[foodSprite(o)], flip: preyFace(s, food.at) < 0, moving: false, looking: preyWatching(s, food.at) && Math.abs(food.at.x - s.pos.x) + Math.abs(food.at.y - s.pos.y) <= sightRange(s) + 3 }); continue; }
    const id = foodSprite(o) as keyof typeof FOOD_SPRITES;
    if (!FOOD_SPRITES[id]) continue;
    // a dark outline round the food, as the animals have, so it stands off the ground
    const fx = sx(food.at.x) + 4, fy = sy(food.at.y) + 5;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) sprite(put, FOOD_SPRITES[id], fx + dx, fy + dy, false, 0, OUTLINE_PAL);
    sprite(put, FOOD_SPRITES[id], fx, fy);
  }
  // ripe food that comes and goes (his pick, Dec 30: things that happen)
  const mo = s.moment;
  if (mo?.kind === 'ripe' && mo.at) {
    const id = (isHunterSp(s.species) ? 'carcass' : 'berries') as keyof typeof FOOD_SPRITES;
    const fx = sx(mo.at.x) + 4, fy = sy(mo.at.y) + 5;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) sprite(put, FOOD_SPRITES[id], fx + dx, fy + dy, false, 0, OUTLINE_PAL);
    sprite(put, FOOD_SPRITES[id], fx, fy);
  }
  // curious finds (his pick, Dec 28), each with a dark outline and a slow glint
  for (const fd of findsLeft(s)) {
    if (Math.abs(fd.at.x * TILE - view.x - W / 2) > W || Math.abs(fd.at.y * TILE - view.y - H / 2) > H) continue;
    const rows = FIND_SPRITES[fd.kind];
    const fx = sx(fd.at.x) + 8 - Math.ceil(rows[0].length / 2), fy = sy(fd.at.y) + 11 - rows.length;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) sprite(put, rows, fx + dx, fy + dy, false, 0, FIND_OUT);
    sprite(put, rows, fx, fy, false, 0, FIND_PAL);
    if (Math.floor(f.ms / 900 + fd.at.x) % 3 === 0) sprite(put, ['.w.', 'www', '.w.'], fx + rows[0].length, fy - 3, false, 0, { w: '#fff6c4' });
  }
  usePalette(seasonNow(s));
  // everything that stands up, drawn back to front
  const bob = Math.floor(f.ms / 450) % 2;
  const items = scenery(put, view, f.ms / 700);
  const won = hindsWon(s);
  const flee = kinScatter(s, f);
  // the landmarks (2.10.10): each stands on its tile, its foot on the tile's foot, drawn among the trees
  for (const l of LANDMARKS) {
    const lp = LANDMARK_PICS[l.id];
    const cx = l.id === 'hollow_log' ? l.at.x * TILE : l.at.x * TILE + 8;
    if (Math.abs(cx - view.x - W / 2) > W || Math.abs(l.at.y * TILE - view.y - H / 2) > H) continue;
    const footY = l.at.y * TILE + (l.onWater ? 14 : 15);
    items.push({ y: footY, draw: () => {
      if (!l.onWater) shade(Math.round(cx - view.x - lp.w / 2) + 2, footY - view.y + 1, lp.w - 4);
      pic(put, lp, Math.round(cx - view.x - lp.w / 2), footY - view.y - lp.h + 1);
    } });
  }
  // your own kind (2.10.10, his brother's note, Dec 31: herds "teleporting" or doubling): each one walks to its tile at
  // its own pace instead of jumping there with your step, a little to one side of the one ahead, so a herd moves as
  // animals and never as copies of you. Deer amble and spread out; wolves keep tight and quick; see KIN_FEEL.
  const kinFeel = KIN_FEEL[s.species] ?? KIN_FEEL.deer;
  for (const h of s.hinds) {
    const me = personal(h.id + 1);
    const follows = h.id < won;
    const spread = follows ? (me.side - 0.5) * 2 * kinFeel.spread : 0;
    const sp = smooth(`kin${h.id}`, h.at.x + spread, h.at.y + (follows ? (me.lag - 0.5) * kinFeel.spread * 0.6 : 0), f.ms, kinFeel.rate * (0.75 + me.pace * 0.5));
    const walking = sp.moving;
    const o = flee.get(h.id), hx0 = sp.x + (o?.dx ?? 0), hy0 = sp.y + (o?.dy ?? 0);
    // which way it faces: the way it walks, or its own way when it stands
    const faceLeft = o ? o.flip : walking ? sp.vx < -0.02 || (Math.abs(sp.vx) <= 0.02 && h.face < 0) : h.face < 0;
    SEEN_ANIMALS.push({ x: sx(hx0), y: sy(hy0) });
    items.push({ y: hy0 * TILE + 15, draw: () => {
      shade(sx(hx0) + 2, sy(hy0) + 16, 12);
      // your own kind: hinds for a stag, otherwise the animal itself; running from a hunter, or walking back after
      drawAnimal(put, s.species === 'deer' ? 'hind' : s.species, sx(hx0), sy(hy0) + (o?.moving || walking ? 0 : (Math.floor(f.ms / (420 + me.pace * 160)) + h.id) % 2), faceLeft, !!o?.moving || walking, f.ms + h.id * 70 + me.lag * 300);
      if (follows && s.run.sex === 'male' && !o) sprite(put, HEART, Math.round(sx(hx0)) + 6, Math.round(sy(hy0)) - 2 - bob, false, 0, { r: '#f2a2b0' });
    } });
  }
  // your young (his note, Dec 28): in their nest or den, or walking behind you once they are out
  const yv = youngOf(s);
  if (yv) {
    const yp = YOUNG_PICS[yv.look], n = Math.min(4, Math.max(1, yv.count));
    if (!yv.follow && s.nestAt) {
      const nx = s.nestAt.at.x, ny = s.nestAt.at.y, den = yv.look === 'cub' || yv.look === 'wolfpup';
      // the nest: a ring of woven grass; the den: a dark hollow with an earth rim
      items.push({ y: ny * TILE + 2, draw: () => {
        const cx = sx(nx) + 8, cy = sy(ny) + 13, rx = den ? 15 : 12, ry = den ? 6 : 5;
        for (let y = cy - ry - 2; y <= cy + ry + 2; y++) for (let x = cx - rx - 2; x <= cx + rx + 2; x++) {
          const dd = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
          if (den) { if (dd < 0.55) put(x, y, [38, 30, 34]); else if (dd < 1) put(x, y, (x + y) % 3 ? [111, 68, 38] : [90, 56, 34]); else if (dd < 1.3 && (x * 3 + y) % 4 === 0) put(x, y, [140, 96, 56]); }
          else if (dd < 1 && dd > 0.45) put(x, y, (x * 5 + y * 3) % 4 === 0 ? [224, 176, 112] : (x + y) % 2 ? [176, 128, 70] : [140, 100, 52]);
          else if (dd <= 0.45) put(x, y, [120, 86, 48]);
        }
        // the home made better (his pick, Dec 29): each load of grass, moss or sticks shows round the rim
        const lv = Math.min(3, s.home?.level ?? 0);
        const TUFT: [number, number, number][] = [[118, 168, 62], [86, 140, 70], [150, 108, 60]];
        for (let i = 0; i < lv * 4; i++) {
          const a = (i / (lv * 4)) * Math.PI * 2 + 0.3, tx = Math.round(cx + Math.cos(a) * (rx + 1)), ty = Math.round(cy + Math.sin(a) * (ry + 1));
          const c = TUFT[i % 3];
          put(tx, ty, c); put(tx + 1, ty, c); put(tx, ty - 1, c);
        }
      } });
      // while they still need you today, a small heart bobs over them, so the eye finds them
      if (!s.doneToday?.some((id) => id === 'nurse' || id === 'tend')) items.push({ y: ny * TILE + 30, draw: () => sprite(put, HEART, sx(nx) + 6, sy(ny) - 6 - (Math.floor(f.ms / 400) % 2), false, 0, { r: '#ff6fae' }) });
      const spots = [[0, 0], [0.75, 0.2], [-0.7, 0.25], [0.1, -0.45]];
      for (let i = 0; i < n; i++) {
        const [ox, oy] = spots[i];
        const hop = bornHop(f.born, i);
        if (hop === null) continue;
        items.push({ y: (ny + oy) * TILE + 14, draw: () => {
          const breathe = Math.floor(f.ms / 600 + i) % 2;
          pic(put, yp, Math.round(sx(nx + ox) + 8 - yp.w / 2), Math.round(sy(ny + oy) + 15 - yp.h + breathe - hop), i % 2 === 1);
        } });
      }
    } else if (yv.follow) {
      const tr = [f.at, ...s.trail];
      for (let i = 0; i < n; i++) {
        const goal = tr[1 + i * 2] ?? { x: f.at.x - 0.8 * (i + 1), y: f.at.y + 0.3 };
        const me = personal(50 + i);
        // each young one trots after you at its own pace, a little to one side (2.10.10)
        const at = smooth(`young${i}`, goal.x + (me.side - 0.5) * 0.5, goal.y + (me.lag - 0.5) * 0.3, f.ms, 9 * (0.8 + me.pace * 0.5));
        const hop = bornHop(f.born, i);
        if (hop === null) continue;
        items.push({ y: at.y * TILE + 14, draw: () => {
          shade(sx(at.x) + 3, sy(at.y) + 16, 9);
          pic(put, yp, Math.round(sx(at.x) + 8 - yp.w / 2), Math.round(sy(at.y) + 16 - yp.h + (at.moving ? Math.floor(f.ms / 160 + i) % 2 : 0) - hop), at.moving ? at.vx < 0 : f.flip);
        } });
      }
    }
  }
  // your ground's scent posts (his pick, Dec 29): a stump to mark, glowing softly until you have; a dark scent mark after
  if (s.ground && isGrown(s)) {
    const g = s.ground;
    g.posts.forEach((p, k) => {
      if (Math.abs(p.x * TILE - view.x - W / 2) > W || Math.abs(p.y * TILE - view.y - H / 2) > H) return;
      items.push({ y: p.y * TILE + 12, draw: () => {
        const x0 = sx(p.x) + 4, y0 = sy(p.y) + 6;
        if (!g.done[k] && !g.until) {
          const pulse = Math.floor(f.ms / 500) % 2;
          for (let a = 0; a < 28; a++) { const t = (a / 28) * Math.PI * 2; if ((a + pulse) % 2) put(Math.round(x0 + 4 + Math.cos(t) * (8 + pulse)), Math.round(y0 + 9 + Math.sin(t) * (3 + pulse * 0.5)), [255, 236, 140]); }
        }
        // the stump: a short cut trunk with a lighter top
        for (let yy = 0; yy < 8; yy++) for (let xx = 0; xx < 8; xx++) {
          const edge = xx === 0 || xx === 7 || yy === 7;
          if (yy < 2) put(x0 + xx, y0 + yy + 2, edge || yy === 0 ? [26, 28, 44] : [214, 176, 120]);
          else put(x0 + xx, y0 + yy + 2, edge ? [26, 28, 44] : xx % 3 === 1 ? [110, 70, 40] : [138, 92, 52]);
        }
        if (g.done[k] || g.until) for (const [dx, dy] of [[9, 8], [10, 9], [9, 9], [11, 8], [10, 7]]) put(x0 + dx, y0 + dy, [70, 52, 70]);
      } });
    });
  }
  if (s.home?.carrying) {
    const col: [number, number, number] = s.home.carrying === 'grass' ? [118, 168, 62] : s.home.carrying === 'moss' ? [86, 140, 70] : [150, 108, 60];
    items.push({ y: f.at.y * TILE + 17, draw: () => {
      const x0 = sx(f.at.x) + (f.flip ? 0 : 11), y0 = sy(f.at.y) + 7;
      for (const [dx, dy] of [[0, 0], [1, 0], [2, 0], [3, 1], [1, -1], [2, 1], [0, 1]]) put(x0 + dx, y0 + dy, col);
    } });
  }
  // a birth, celebrated (his note, Dec 29): a ring of warm light spreads from the nest, then hearts and sparkles
  // drift up over the young while they appear one by one
  if (f.born && f.born.ms < BORN_MS) {
    // round the nest or den once it is placed; round you when the young walk with you
    const b = f.born, yb = youngOf(s), bat = yb && !yb.follow && s.nestAt ? s.nestAt.at : yb?.follow ? f.at : b.at;
    const cx = sx(bat.x) + 8, cy = sy(bat.y) + 12;
    items.push({ y: 1e9, draw: () => {
      for (const [delay, life, col] of [[0, 1100, [255, 236, 140]], [380, 1100, [255, 180, 210]]] as const) {
        const k = (b.ms - delay) / life;
        if (k <= 0 || k >= 1) continue;
        const rx = 6 + k * 30, ry = rx * 0.45;
        for (let a = 0; a < 64; a++) {
          if ((a + Math.floor(k * 8)) % 2) continue;
          const t = (a / 64) * Math.PI * 2;
          put(Math.round(cx + Math.cos(t) * rx), Math.round(cy + Math.sin(t) * ry), col as unknown as [number, number, number]);
        }
      }
      for (let j = 0; j < 16; j++) {
        const start = 250 + j * 190, life = 1500, k = (b.ms - start) / life;
        if (k <= 0 || k >= 1) continue;
        const h = ((j * 2654435761) >>> 0) / 4294967296;
        const x = Math.round(cx - 20 + h * 40 + Math.sin(k * 6 + j) * 3), y = Math.round(cy - 6 - k * 40);
        if (j % 3 === 0) sprite(put, SPARK, x - 2, y - 2, false, 0, { w: '#ffffff', y: '#fff27a' });
        else sprite(put, HEART, x - 2, y - 2, false, 0, { r: j % 2 ? '#ff6fae' : '#ff8fc2' });
      }
    } });
  }
  // a doe's autumn: the stags rut in the meadow's clearing, where the hinds gather
  if (s.species === 'deer' && s.run.sex === 'female' && seasonNow(s) === 2) {
    const c = REGION.clearing;
    for (const [i, at] of [{ x: c.x + 1, y: c.y + 1 }, { x: c.x + 3, y: c.y + 1 }].entries())
      items.push({ y: at.y * TILE + 15, draw: () => { shade(sx(at.x) + 2, sy(at.y) + 16, 12); drawAnimal(put, 'stag', sx(at.x), sy(at.y) + (i ? bob : 0), i === 1, false, f.ms); } });
  }
  // other animals out and about today, walking where they please
  for (const w of s.wanderers ?? []) {
    if (Math.abs(w.at.x * TILE - view.x - W / 2) > W || Math.abs(w.at.y * TILE - view.y - H / 2) > H) continue;
    const moving = w.moved !== undefined && now - w.moved < 0.003;
    // a step drawn from the tile it left, over the tick it took (his ask, Dec 29: animals should run off visibly)
    const k = w.from && w.moved !== undefined ? Math.min(1, ((now - w.moved) * DAY_MS) / 380) : 1;
    const wx = w.from ? w.from.x + (w.at.x - w.from.x) * k : w.at.x, wy = w.from ? w.from.y + (w.at.y - w.from.y) * k : w.at.y;
    SEEN_ANIMALS.push({ x: sx(wx), y: sy(wy) });
    items.push({ y: wy * TILE + 15, draw: () => { shade(sx(wx) + 2, sy(wy) + 16, 12); drawAnimal(put, w.look, sx(wx), sy(wy), w.face < 0, moving || !!w.flee, f.ms); } });
  }
  // others at the water: everyone comes to the river
  for (const [di, dk] of DRINKERS.entries()) {
    if (Math.abs(dk.at.x * TILE - view.x - W / 2) > W || Math.abs(dk.at.y * TILE - view.y - H / 2) > H) continue;
    // one that has seen you runs off from the water and is gone for the day
    const gone = s.drinkersGone?.find((g) => g.i === di);
    if (gone) {
      const age = now - gone.t;
      if (!gone.caught && age >= 0 && age < 0.025) { const k = age / 0.025; prey.push({ x: dk.at.x + gone.dir.x * k * 6, y: dk.at.y + gone.dir.y * k * 3, look: dk.sp, flip: gone.dir.x < 0, moving: true }); }
      continue;
    }
    SEEN_ANIMALS.push({ x: sx(dk.at.x), y: sy(dk.at.y) });
    items.push({ y: dk.at.y * TILE + 15, draw: () => { shade(sx(dk.at.x) + 3, sy(dk.at.y) + 16, 10); pic(put, animalPic(dk.sp as RoamAnimal, false, f.ms), sx(dk.at.x), sy(dk.at.y) + (dk.sp === 'hare' ? 0 : bob), dk.face < 0); } });
  }
  if (f.wolfAt) items.push({ y: f.wolfAt.y * TILE + 15, draw: () => {
    shade(sx(f.wolfAt!.x) + 2, sy(f.wolfAt!.y) + 16, 12);
    drawAnimal(put, AMBUSHER[s.species] === 'fox' ? 'fox' : AMBUSHER[s.species] === 'rival_tiger' ? 'tiger' : 'wolf', sx(f.wolfAt!.x), sy(f.wolfAt!.y), (s.pos.x * TILE) < f.wolfAt!.x * TILE, !!f.wolfMoving, f.ms);
    if (s.wolf?.seen) sprite(put, ['.r.', '.r.', '.r.', '...', '.r.'], sx(f.wolfAt!.x) + 6, sy(f.wolfAt!.y) - 7, false, 0, { r: '#d9534f' });
  } });
  for (const p of prey) SEEN_ANIMALS.push({ x: sx(p.x), y: sy(p.y) });
  if (f.wolfAt) SEEN_ANIMALS.push({ x: sx(f.wolfAt.x), y: sy(f.wolfAt.y) });
  SEEN_ANIMALS.push({ x: sx(f.at.x), y: sy(f.at.y) });
  for (const p of prey) items.push({ y: p.y * TILE + 15, draw: () => {
    shade(sx(p.x) + 2, sy(p.y) + 16, 12);
    // grazing, it sits a pixel lower with its head down; looking round, it stands up with a white mark over it
    drawAnimal(put, p.look, sx(p.x), sy(p.y) + (p.moving || p.looking ? 0 : 1), p.flip, p.moving, f.ms);
    if (p.looking) sprite(put, ['.w.', '.w.', '.w.', '...', '.w.'], sx(p.x) + 6, sy(p.y) - 8, false, 0, { w: '#fff3a0' });
  } });
  // the rest of the pack, out hunting with the leader
  if (f.wolfAt) for (const [i, m] of (f.packAt ?? []).entries()) items.push({ y: m.y * TILE + 15, draw: () => {
    shade(sx(m.x) + 2, sy(m.y) + 16, 12);
    drawAnimal(put, 'wolf', sx(m.x), sy(m.y), (s.pos.x * TILE) < m.x * TILE, !!f.wolfMoving, f.ms + i * 90);
  } });
  const sc = f.scene;
  if (sc) {
    // in a choice the whole pack is there: the others flank the one that faces you, and move as it moves
    // a pack is two to four (Dec 28), so up to three stand round the one that faces you
    const flank = [{ x: 0.6, y: -1.1 }, { x: 0.9, y: 1.0 }, { x: 1.7, y: 0.1 }];
    const mates = sc.foe === 'wolf' && AMBUSHER[s.species] === 'wolf' ? Math.min(flank.length, packSize(s) - 1) : 0;
    for (let i = 0; i < mates; i++) {
      const side = sc.foeFlip ? -1 : 1;
      const m = { x: sc.foeAt.x + flank[i].x * side, y: sc.foeAt.y + flank[i].y };
      items.push({ y: m.y * TILE + 15, draw: () => { shade(sx(m.x) + 2, sy(m.y) + 16, 12); drawAnimal(put, 'wolf', sx(m.x), sy(m.y), sc.foeFlip, true, f.ms + (i + 1) * 110); } });
    }
    items.push({ y: sc.foeAt.y * TILE + 15, draw: () => {
      shade(sx(sc.foeAt.x) + 2, sy(sc.foeAt.y) + 16, 12);
      drawAnimal(put, sc.foe, sx(sc.foeAt.x), sy(sc.foeAt.y), sc.foeFlip, true, f.ms);
    } });
  }
  // 2.10.17: courting and clashing (COURT_FX, CLASH_FX): the one who comes, where, and how you lean toward it
  const cfx = f.actFx && !sc && (COURT_FX.includes(f.actFx.id) || CLASH_FX.includes(f.actFx.id)) ? f.actFx : null;
  let nudge = 0;
  if (cfx) {
    const k = cfx.k, o = cfx.at, clash = CLASH_FX.includes(cfx.id);
    const easeIn = (t: number) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 2;
    // a mate of your own kind already beside you turns to you; otherwise one walks in from the side, and leaves after
    const near = clash ? undefined : s.hinds.map((h) => h.at).filter((p) => Math.abs(p.x - o.x) <= 2.5 && Math.abs(p.y - o.y) <= 1.5)
      .sort((p, q) => Math.abs(p.x - o.x) + Math.abs(p.y - o.y) - Math.abs(q.x - o.x) - Math.abs(q.y - o.y))[0];
    const side = near ? (near.x >= o.x ? 1 : -1) : 1;
    const look = s.species === 'deer' ? (cfx.id === 'vie' ? 'hind' : cfx.id === 'spar' || cfx.id === 'rut' ? 'stag' : s.run.sex === 'female' ? 'stag' : 'hind') : s.species;
    const shake = clash && k > 0.38 && k < 0.7 ? Math.abs(Math.sin(k * 60)) : 0;
    nudge = near ? side * 0.3 * Math.sin(Math.PI * Math.min(1, k / 0.8)) : side * (clash ? 0.25 * shake : 0.2 * Math.sin(Math.PI * Math.min(1, Math.max(0, (k - 0.3) / 0.5))));
    let mx = near ? near.x : o.x + side * 1.15, my = near ? near.y : o.y;
    if (!near) {
      if (k < 0.32) mx = o.x + side * (5 - 3.85 * easeIn(k / 0.32));
      else if (k > 0.78) mx = o.x + side * (1.15 + 5 * easeIn((k - 0.78) / 0.22));
      mx -= side * 0.25 * shake;
      const leaving = k > 0.78, moving = k < 0.32 || leaving;
      items.push({ y: my * TILE + 15, draw: () => {
        shade(sx(mx) + 2, sy(my) + 16, 12);
        drawAnimal(put, look, sx(mx), sy(my) + (moving ? 0 : bob), leaving ? side < 0 : side > 0, moving, f.ms + 60);
      } });
    }
    const midX = (o.x + mx) / 2, topY = Math.min(o.y, my);
    items.push({ y: 1e9 + 1, draw: () => {
      if (clash) {
        // the clash: a flash of stars where heads meet
        if (shake > 0.6) sprite(put, ['y.y', '.y.', 'y.y'], sx(midX) + 7, sy(topY) + 2, false, 0, { y: '#fbf236' });
        return;
      }
      // hearts rising between you, one after another
      for (let i = 0; i < 3; i++) {
        const t = (k - 0.25 - i * 0.18) / 0.4;
        if (t <= 0 || t >= 1) continue;
        sprite(put, HEART, Math.round(sx(midX) + 6 + Math.sin(t * 6 + i) * 2), Math.round(sy(topY) - 1 - t * 16), false, 0, { r: t > 0.8 ? '#f7c6cf' : '#e8506a' });
      }
    } });
  }
  // 2.10.12: a hawk or a mayfly flies, drawn over everything with its shadow on the ground below it
  const flyer = s.species === 'hawk' || s.species === 'mayfly';
  const lift = flyer && !sc ? (s.species === 'hawk' ? 7 : 4) + Math.round(Math.sin((f.ms || 0) / (s.species === 'hawk' ? 420 : 180)) * (s.species === 'hawk' ? 1.5 : 1)) : 0;
  const meY = flyer ? 1e9 : f.at.y * TILE + 15;
  items.push({ y: meY, draw: () => {
    shade(sx(f.at.x) + (flyer ? 4 : 2), sy(f.at.y) + 16, flyer ? 8 : 12);
    const low = sc?.crouch ? 3 : 0;
    const me: Px = sc && (sc.flash || sc.fade > 0)
      ? (x, y, c) => put(x, y, sc.flash ? mix(c, [217, 83, 79], 0.65) : mix(c, [40, 40, 52], sc.fade))
      : put;
    // a young stag has small antlers; a grown one's are full and branching
    const id = s.species === 'deer' ? (s.run.sex === 'female' ? 'hind' : isGrown(s) ? 'stag' : 'stag_young') : s.species;
    if (flyer) {
      // the wings keep beating through the short pause between one step and the next while the stick is held
      if (f.moving) lastFlyMs = f.ms || 0;
      const beating = !!f.moving || (f.ms || 0) - lastFlyMs < 320;
      sprite(me, flyFrame(s.species as 'hawk' | 'mayfly', beating, f.ms || 0), sx(f.at.x + nudge), sy(f.at.y) + low - lift, f.flip);
    }
    else {
      // on the ford the animal hops from one stone to the next: a small arc between tiles, legs still, feet down on
      // the stone at each tile (his note, Jan 2)
      const fx0 = Math.floor(f.at.x), fy0 = Math.floor(f.at.y);
      const ux = f.at.x - fx0, uy = f.at.y - fy0, u = Math.max(ux, uy);
      const hopping = !sc && [{ x: fx0, y: fy0 }, { x: Math.ceil(f.at.x), y: Math.ceil(f.at.y) }].some((q) => groundAt(q) === 'ford');
      const hop = hopping && u > 0.01 ? Math.round(Math.sin(Math.PI * u) * 4) : 0;
      drawAnimal(me, id, sx(f.at.x + nudge), sy(f.at.y) + low - lift - hop, cfx ? (nudge !== 0 ? nudge < 0 : f.flip) : f.flip, hopping ? false : !!f.moving, f.walkMs ?? f.ms);
    }
  } });
  // bulls answer a cow's call over the water: two walk in, clash, and the winner stays beside her
  const fxc = f.actFx;
  if (fxc && fxc.id === 'call' && fxc.ok && fxc.species === 'moose') {
    const k = fxc.k, o = fxc.at;
    const ease = (t: number) => 1 - (1 - Math.max(0, Math.min(1, t))) ** 2;
    const shake = k > 0.42 && k < 0.72 ? Math.sin(k * 120) * 0.18 : 0;
    const a = k < 0.42 ? ease(k / 0.42) : 1;
    const b1 = { x: o.x + 7 - 4.2 * a + (k >= 0.72 ? -1.6 * ease((k - 0.72) / 0.28) : 0) + shake, y: o.y - 0.4 };
    const b2 = { x: o.x + 8.5 - 4.2 * a + 0.9 + (k >= 0.72 ? 7 * ease((k - 0.72) / 0.28) : 0) - shake, y: o.y + 0.5 };
    const walking1 = k < 0.42 || (k >= 0.72 && k < 0.98), walking2 = k < 0.42 || k >= 0.72;
    items.push({ y: b1.y * TILE + 15, draw: () => { shade(sx(b1.x) + 2, sy(b1.y) + 16, 12); drawAnimal(put, 'moose', sx(b1.x), sy(b1.y), true, walking1, f.ms); } });
    items.push({ y: b2.y * TILE + 15, draw: () => { shade(sx(b2.x) + 2, sy(b2.y) + 16, 12); drawAnimal(put, 'moose', sx(b2.x), sy(b2.y), k < 0.72, walking2, f.ms + 90); } });
    if (k > 0.45 && k < 0.72 && Math.floor(k * 40) % 2 === 0) sprite(put, ['y.y', '.y.', 'y.y'], sx((b1.x + b2.x) / 2) + 7, sy(o.y) + 2, false, 0, { y: '#fbf236' });
  }
  items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
  // the mayfly's dusk swarm (2.10.12): from dusk, a cloud of mayflies dances over the river's open water in view
  if (s.species === 'mayfly' && s.run.age >= 5 && !sc) {
    const spots: { x: number; y: number }[] = [];
    for (let ty = Math.floor(view.y / TILE); ty <= Math.floor((view.y + H) / TILE) && spots.length < 40; ty++)
      for (let tx = Math.floor(view.x / TILE); tx <= Math.floor((view.x + W) / TILE); tx++)
        if (groundAt({ x: tx, y: ty }) === 'water' && hash(tx, ty) < 0.35) spots.push({ x: tx, y: ty });
    spots.slice(0, 16).forEach((p, i) => {
      const t = (f.ms || 0) / 260 + i * 1.7;
      const x = Math.round(sx(p.x) + 8 + Math.sin(t) * 5 + Math.cos(t * 0.37) * 3), y = Math.round(sy(p.y) + 2 + Math.cos(t * 1.3) * 4);
      sprite(put, Math.floor(t) % 2 ? ['w.w', '.k.'] : ['.w.', 'wkw'], x, y, false, 0, { w: '#f4f0d8', k: '#3a3020' });
    });
  }
  // a hawk's shadow sweeping over the ground toward you, and past (his pick, Dec 30)
  if (mo?.kind === 'hawk') {
    const p0 = mo.phase === 'warn' ? 1 - mo.left / mo.total : 1 + 0.5 * (1 - mo.left / mo.total);
    // it comes in from the left, low across the open middle of the screen, and reaches you as the warning ends
    const bx = sx(f.at.x) + 8 - (1 - p0) * 110, by = sy(f.at.y) + 2 - (1 - p0) * 18 + Math.sin(f.ms / 300) * 2;
    const flap = Math.floor(f.ms / 220) % 2;
    // seen from above: spread wings, a fanned tail and the head toward where it flies
    const HAWK = flap ? ['k.............k', 'kk...........kk', '.kkk...k...kkk.', '..kkkkkkkkkkk..', '...kkkkkkkkk...', '.......kk......', '......kkk......', '.....kk.kk.....']
      : ['...............', 'kkk.........kkk', '.kkkkk.k.kkkkk.', '..kkkkkkkkkkk..', '....kkkkkkk....', '.......kk......', '......kkk......', '.....kk.kk.....'];
    HAWK.forEach((row, ry) => [...row].forEach((ch, rx) => {
      if (ch !== 'k') return;
      for (const [ox, oy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const x = Math.round(bx - 15 + rx * 2 + ox), y = Math.round(by - 8 + ry * 2 + oy);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const o = (y * W + x) * 4; d[o] = d[o] * 0.42 + 8; d[o + 1] = d[o + 1] * 0.45 + 6; d[o + 2] = d[o + 2] * 0.55 + 24;
      }
    }));
  }
  // tonight's owl, sitting low on its patch (its eyes glow after the dark comes over)
  const nf = s.nightFinds?.day === s.day && timeOf(s.t) === 'night' ? s.nightFinds.list.filter((x) => !x.got) : [];
  for (const n of nf) if (n.kind === 'owl') {
    sprite(put, ['.k....k.', '.kbbbbk.', 'kbbbbbbk', 'kbbyybbk', 'kblbblbk', '.kbllbk.', '.kbbbbk.', '..kkkk..', '..y..y..'], sx(n.at.x) + 4, sy(n.at.y) + 6, false, 0, { k: '#1a1c2c', b: '#7a5a3a', l: '#c9a477', y: '#e8c547' });
  }
  // the Falls: water streaming down from the map's edge, churning where it lands, and spray thrown up off the pool
  const FL = REGION.falls;
  const fallX0 = sx(FL.x0), fallX1 = sx(FL.x1 + 1), fallY0 = sy(0), fallY1 = sy(FL.base);
  if (fallX1 > 0 && fallX0 < W && fallY1 > -20 && fallY0 < H + 20) {
    const tick = f.ms / 16;
    for (let x = Math.max(0, fallX0); x < Math.min(W, fallX1); x++) {
      const ph = Math.floor(hash(x + view.x, 9) * 40), sp = 1 + hash(x + view.x, 5) * 0.6;
      for (let y = Math.max(0, fallY0); y < Math.min(H, fallY1 + 2); y++) {
        const m = ((Math.floor(y - tick * sp) + ph) % 15 + 15) % 15;
        if (m < 3) put(x, y, m === 0 ? [255, 255, 255] : [214, 236, 255]);
        else if (m === 8 && hash(x, 1) < 0.5) put(x, y, [70, 120, 185]);
      }
    }
    // churning foam at the foot, boiling across the fall's width
    for (let i = 0; i < 70; i++) {
      const u = hash(i, Math.floor(f.ms / 110)), v = hash(i * 3 + 1, Math.floor(f.ms / 110));
      put(Math.round(fallX0 - 5 + u * (fallX1 - fallX0 + 10)), Math.round(fallY1 - 2 + v * 9), [250, 252, 255]);
    }
    // ripples (his note, Dec 28): rings spreading out over the pool from where the water lands, fading as they go
    const rcx = (fallX0 + fallX1) / 2, rcy = fallY1 + 6;
    for (let i = 0; i < 4; i++) {
      const ph = (f.ms / 2600 + i / 4) % 1, rx = 22 + ph * 52, ry = rx * 0.36, a = 0.85 * (1 - ph) * Math.min(1, ph * 6);
      const n = Math.ceil(rx * 4);
      for (let j = 0; j < n; j++) {
        const ang = (j / n) * Math.PI * 2;
        if (Math.sin(ang) < 0.05) continue; // the far side of a ring hides under the fall and its foam
        const x = Math.round(rcx + Math.cos(ang) * rx), y = Math.round(rcy + Math.sin(ang) * ry);
        for (const [yy, aa] of [[y, a], [y + 1, a * 0.45]] as const) {
          if (x < 0 || yy < 0 || x >= W || yy >= H || groundAt({ x: Math.floor((x + view.x) / TILE), y: Math.floor((yy + view.y) / TILE) }) !== 'water') continue;
          const q = (yy * W + x) * 4;
          put(x, yy, mix([d[q], d[q + 1], d[q + 2]], [235, 246, 255], aa));
        }
      }
    }
    // spray thrown up and drifting off
    for (let i = 0; i < 26; i++) {
      const life = ((f.ms / 900 + i * 0.137) % 1), u = hash(i, 7);
      const x = Math.round(fallX0 + u * (fallX1 - fallX0) + (u - 0.5) * 30 * life), y = Math.round(fallY1 + 2 - 14 * life * (1 - life) * 2.2);
      if (life < 0.85) put(x, y, [236, 246, 255]);
    }
  }
  // the call itself: rings going out from you over the map
  if (fxc && CALL_ACTS.includes(fxc.id) && !COURT_FX.includes(fxc.id) && !CLASH_FX.includes(fxc.id) && fxc.k < 0.5) {
    const cx0 = sx(f.at.x) + 8, cy0 = sy(f.at.y) + 4;
    for (let i = 0; i < 3; i++) {
      const t = fxc.k * 2 - i * 0.18;
      if (t <= 0 || t >= 1) continue;
      const rad = 6 + t * 54, a0 = 0.75 * (1 - t);
      const steps = Math.ceil(rad * 4);
      for (let j = 0; j < steps; j++) {
        if (j % 3 === 2) continue;
        const ang = (j / steps) * Math.PI * 2;
        const x = Math.round(cx0 + Math.cos(ang) * rad), y = Math.round(cy0 + Math.sin(ang) * rad * 0.7);
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const q = (y * W + x) * 4;
        put(x, y, mix([d[q], d[q + 1], d[q + 2]], [250, 246, 220], a0));
      }
    }
  }
  // standing in tall grass or a thicket: the blades cover your legs, as in the old games
  const under = groundAt({ x: Math.round(f.at.x), y: Math.round(f.at.y) });
  if (under === 'grass' && !flyer) { const x0 = sx(f.at.x), y0 = sy(f.at.y), tg = PROPS.tallgrass, from = Math.floor(tg.h * 0.45); pic(put, tg, x0 - 1, y0 + 17 - tg.h, false, from); pic(put, tg, x0 + 5, y0 + 18 - tg.h, true, from); }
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
  // mist off the Falls, drawn over the light so it reads at night too
  if (fallX1 > 0 && fallX0 < W && fallY1 > -20 && fallY0 < H + 20) {
    const mcx = (fallX0 + fallX1) / 2, mcy = fallY1 + 2, drift = Math.sin(f.ms / 1400) * 3;
    for (let y = Math.max(0, Math.floor(mcy - 14)); y < Math.min(H, mcy + 12); y++) for (let x = Math.max(0, Math.floor(mcx - 24)); x < Math.min(W, mcx + 26); x++) {
      const dd = ((x - mcx - drift) / 24) ** 2 + ((y - mcy) / 11) ** 2;
      if (dd >= 1 || (x + y) % 2) continue;
      const o = (y * W + x) * 4, k = 0.28 * (1 - dd);
      d[o] = d[o] + (232 - d[o]) * k; d[o + 1] = d[o + 1] + (240 - d[o + 1]) * k; d[o + 2] = d[o + 2] + (248 - d[o + 2]) * k;
    }
  }
  // tonight's glowing finds, drawn over the dark so they shine (his pick, Dec 30: night finds)
  const glow: Px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; };
  const soft = (x: number, y: number, c: RGB, k: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] += (c[0] - d[o]) * k; d[o + 1] += (c[1] - d[o + 1]) * k; d[o + 2] += (c[2] - d[o + 2]) * k; };
  for (const n of nf) {
    const cx0 = sx(n.at.x) + 8, cy0 = sy(n.at.y) + 8;
    if (cx0 < -20 || cy0 < -20 || cx0 > W + 20 || cy0 > H + 20) continue;
    if (n.kind === 'fireflies') for (let i = 0; i < 6; i++) {
      const a = f.ms / (900 + i * 130) + i * 2.1, x = Math.round(cx0 + Math.cos(a) * (4 + i % 3 * 2)), y = Math.round(cy0 - 2 + Math.sin(a * 1.3) * 4);
      if (Math.sin(f.ms / 260 + i * 1.7) < -0.6) continue;
      glow(x, y, [240, 255, 150]);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) soft(x + dx, y + dy, [210, 245, 120], 0.6);
      for (const [dx, dy] of [[1, 1], [-1, -1], [1, -1], [-1, 1], [2, 0], [-2, 0], [0, 2], [0, -2]]) soft(x + dx, y + dy, [170, 220, 100], 0.25);
    }
    if (n.kind === 'owl' && Math.floor(f.ms / 2400) % 5 !== 0) { glow(cx0 - 2 + 0, sy(n.at.y) + 8, [255, 214, 70]); glow(cx0 + 1, sy(n.at.y) + 8, [255, 214, 70]); }
    if (n.kind === 'moth') {
      const a = f.ms / 520, x = Math.round(cx0 + Math.cos(a) * 5), y = Math.round(cy0 - 3 + Math.sin(a * 2) * 3), up = Math.floor(f.ms / 120) % 2;
      sprite(glow, up ? ['ww.ww', 'wwcww', '..c..'] : ['.....', 'wwcww', '.wcw.'], x - 2, y, false, 0, { w: '#ece2ff', c: '#8f7cb3' });
      soft(x, y + 3, [236, 226, 255], 0.25);
    }
    if (n.kind === 'bat') {
      const a = f.ms / 700, x = Math.round(cx0 + Math.cos(a) * 7), y = Math.round(cy0 - 6 + Math.sin(a * 2) * 3), up = Math.floor(f.ms / 140) % 2;
      sprite(glow, up ? ['v...v', 'vv.vv', '.vvv.', '..p..'] : ['.....', 'vvvvv', '.vvv.', '..p..'], x - 2, y, false, 0, { v: '#3b3557', p: '#d8cfee' });
      for (const [dx, dy] of [[-3, 1], [3, 1]]) soft(x + dx, y + dy, [180, 170, 220], 0.35);
    }
  }
  // rain or snow falling (his pick, Dec 30): a few drops as it comes, then the shower
  if (mo?.kind === 'rain' && (mo.phase === 'on' || mo.left < 2000)) {
    const heavy = mo.phase === 'on' ? 1 : 0.3;
    const n0 = Math.round((W * H) / (mo.snow ? 200 : 120) * heavy);
    for (let i = 0; i < n0; i++) {
      const h = ((i * 2654435761) >>> 0) / 4294967296, h2 = ((i * 40503 + 977) % 1000) / 1000;
      if (mo.snow) {
        const x = Math.round((h * W + Math.sin(f.ms / 900 + i) * 3) % W), y = Math.round((h2 * H + f.ms / 40) % H);
        glow(x, y, [244, 248, 255]);
      } else {
        const x0 = Math.round((h * W - f.ms / 30) % W + W) % W, y0 = Math.round((h2 * H + f.ms / 9) % H);
        for (let k = 0; k < 3; k++) soft(x0 - k, y0 + k * 2, [214, 228, 255], 0.75);
      }
    }
    if (mo.phase === 'on') for (let i = 0; i < d.length; i += 4) { d[i] *= 0.9; d[i + 1] *= 0.92; d[i + 2] = Math.min(255, d[i + 2] * 0.98 + 6); }
  }
  // ripe food's yellow markers and twinkle, the same as any food's
  if (mo?.kind === 'ripe' && mo.at) {
    const x0 = sx(mo.at.x), y0 = sy(mo.at.y), pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(f.ms / 200));
    for (const [cx2, cy2, dx, dy] of [[0, 2, 1, -1], [15, 2, -1, -1], [0, 17, 1, 1], [15, 17, -1, 1]]) for (let i = 0; i < 3; i++) { soft(x0 + cx2 + dx * i, y0 + cy2, [255, 211, 78], pulse); soft(x0 + cx2, y0 + cy2 - dy * i, [255, 211, 78], pulse); }
    if (Math.floor(f.ms / 300) % 2 === 0) sprite(glow, SPARK, x0 + 6, y0 - 4, false, 0, { w: '#ffffff', y: '#fff27a' });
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
    const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(f.ms / 320));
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
      // and a twinkle over food: a small star that grows and shrinks, bright at night too
      if (gl.kind === 'food') {
        const size = 1 + Math.round(1.5 + 1.5 * Math.sin(f.ms / 260 + gl.at.x));
        const tx = x0 + 8, ty = y0 + 1;
        const star: Px = (x, y) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = 255; d[o + 1] = 246; d[o + 2] = 196; };
        star(tx, ty, col);
        for (let i = 1; i <= size; i++) { star(tx + i, ty, col); star(tx - i, ty, col); star(tx, ty + i, col); star(tx, ty - i, col); }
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
  // the arrow keeps to the part of the map nothing covers (his note, Dec 27: it hid behind the words): a target
  // under the chip or the news line counts as off screen, and the edge arrows sit inside that clear band
  const top = Math.max(0, f.insetTop ?? 0), bottom = H - Math.max(0, f.insetBottom ?? 0);
  const midY = (top + bottom) / 2, halfH = Math.max(12, (bottom - top) / 2);
  const onScreen = tx >= 4 && ty >= top + 14 && tx <= W - 4 && ty <= bottom - 4;
  const ang = Math.atan2(ty - midY, tx - W / 2);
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
    const k = Math.min((W / 2 - 8) / Math.max(1e-3, Math.abs(Math.cos(a))), (halfH - 6) / Math.max(1e-3, Math.abs(Math.sin(a))));
    ax = Math.round(W / 2 + Math.cos(a) * k - 3 + Math.cos(a) * nudge);
    ay = Math.round(midY + Math.sin(a) * k - 3 + Math.sin(a) * nudge);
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

// ---- the practice clearing (his note, Dec 29: "A controlled environment for the walkthrough") ----
// One small, still clearing, drawn with the same art and light as the valley, so it looks like the game it teaches.

/** What the practice draws this frame. */
export interface PracticeFrame {
  at: Pos; flip: boolean; moving: boolean; walkMs: number; ms: number; t: number;
  /** the animal, as the valley draws it */
  look: string;
  /** the food on its spot, by its food sprite, while it is still there */
  food: string | null;
  /** the soft corners round the food and the pond */
  glowFood: boolean; glowWater: boolean;
  /** the curious find, while it lies there */
  find: FindKind | null;
  fox: { at: Pos; flip: boolean; moving: boolean } | null;
  marker: boolean;
}

export function paintPractice(): HTMLCanvasElement {
  usePalette(1);
  const W = PW * TILE, H = PH * TILE;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const put: Px = (x, y, col) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const o = (y * W + x) * 4; img.data[o] = col[0]; img.data[o + 1] = col[1]; img.data[o + 2] = col[2]; img.data[o + 3] = 255;
  };
  const r = rnd(11);
  const base = BASE.glen;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, base);
  for (let i = 0; i < W * H / 40; i++) { const x = Math.floor(r() * W), y = Math.floor(r() * H); put(x, y, r() < 0.6 ? mix(base, G2, 0.55) : GL); }
  // the pond, with its pale bank
  const pcx = P_POND.x * TILE, pcy = P_POND.y * TILE;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = ((x - pcx) / (P_POND.rx * TILE)) ** 2 + ((y - pcy) / (P_POND.ry * TILE)) ** 2;
    if (d < 1) put(x, y, (x + Math.floor(y / 2)) % 9 ? WATER : WATER_D);
    else if (d < 1.4) put(x, y, (x * 7 + y * 3) % 11 ? BANK : mix(BANK, G2, 0.3));
  }
  // bare earth under the food spot
  {
    const cx = P_FOOD.x * TILE + 8, cy = P_FOOD.y * TILE + 11;
    for (let y = cy - 5; y <= cy + 5; y++) for (let x = cx - 8; x <= cx + 8; x++) {
      const dd = ((x - cx) / 8) ** 2 + ((y - cy) / 5) ** 2;
      if (dd < 1 && (dd < 0.7 || (x + y) % 2)) put(x, y, mix(G1, hx('#f4e2b4'), 0.5));
    }
  }
  for (let ty = 0; ty < PH; ty++) for (let tx = 0; tx < PW; tx++) {
    if (PRACTICE_GROUND[ty][tx] !== 'ground' || (tx === P_FOOD.x && ty === P_FOOD.y) || (tx === P_FIND.x && ty === P_FIND.y)) continue;
    // just a few tufts: no flowers, so nothing reads as food but the food (the clearing is meant to be calm)
    const h = hash(tx + 3, ty + 5);
    if (h > 0.16) continue;
    pic(put, ROAM_BITS.tuft, tx * TILE + 2 + Math.floor(h * 60), ty * TILE + 4 + Math.floor(hash(tx + 9, ty) * 6));
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export function drawPractice(ctx: CanvasRenderingContext2D, region: HTMLCanvasElement, f: PracticeFrame) {
  usePalette(1);
  const W = ctx.canvas.width, H = ctx.canvas.height, MH = PH * TILE;
  // the camera stays still, on the clearing's lower part: the woods at the top sit under the step's card, and all
  // the rest is on screen at once. A screen taller than the clearing shows it whole, with woods round it
  const oy = MH <= H ? Math.round((MH - H) / 2) : MH - H;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = `rgb(${PINE_D.join(',')})`; ctx.fillRect(0, 0, W, H);
  ctx.drawImage(region, 0, -oy);
  // past the clearing's edge the woods' floor goes on (the top rows hold only grass under their trees)
  for (let y = -oy - 4 * TILE; y > -4 * TILE; y -= 4 * TILE) ctx.drawImage(region, 0, 0, region.width, 4 * TILE, 0, y, region.width, 4 * TILE);
  for (let y = MH - oy; y < H; y += 4 * TILE) ctx.drawImage(region, 0, 0, region.width, 4 * TILE, 0, y, region.width, 4 * TILE);
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const put: Px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; };
  const shade = (x: number, y: number, w: number) => { for (let i = 0; i < w; i++) { const px = x + i; if (px < 0 || y < 0 || px >= W || y >= H) continue; const o = (y * W + px) * 4; d[o] = d[o] * 0.6 + 12; d[o + 1] = d[o + 1] * 0.62 + 10; d[o + 2] = d[o + 2] * 0.7 + 30; } }; // a cool shadow, not a grey one (his pixel-art rules, Dec 30: hue shifting)
  const sx = (tx: number) => Math.round(tx * TILE), sy = (ty: number) => Math.round(ty * TILE - oy);
  if (f.food && f.food in FOOD_SPRITES) {
    const rows = FOOD_SPRITES[f.food as keyof typeof FOOD_SPRITES], fx = sx(P_FOOD.x) + 4, fy = sy(P_FOOD.y) + 5;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) sprite(put, rows, fx + dx, fy + dy, false, 0, OUTLINE_PAL);
    sprite(put, rows, fx, fy);
  }
  if (f.find) {
    const rows = FIND_SPRITES[f.find];
    const fx = sx(P_FIND.x) + 8 - Math.ceil(rows[0].length / 2), fy = sy(P_FIND.y) + 11 - rows.length;
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) sprite(put, rows, fx + dx, fy + dy, false, 0, FIND_OUT);
    sprite(put, rows, fx, fy, false, 0, FIND_PAL);
    if (Math.floor(f.ms / 600) % 2 === 0) sprite(put, ['.w.', 'www', '.w.'], fx + rows[0].length, fy - 3, false, 0, { w: '#fff6c4' });
  }
  // everything that stands up, back to front
  const items: { y: number; draw: () => void }[] = [];
  const wind = f.ms / 700;
  // a screen taller than the clearing shows more of the woods round it, not a flat strip (seen on a tall phone)
  for (let ty = Math.floor(oy / TILE) - 2; ty < Math.ceil((oy + H) / TILE) + 2; ty++) for (let tx = 0; tx < PW; tx++) {
    const g = ty < 0 || ty >= PH ? 'tree' : PRACTICE_GROUND[ty][tx], x0 = sx(tx), y0 = sy(ty);
    if (y0 < -40 || y0 > H + 16) continue;
    if (g === 'grass') {
      const sway = Math.sin(wind + tx * 0.8 + ty * 0.5) > 0.6 ? 1 : 0, tg = PROPS.tallgrass;
      items.push({ y: ty * TILE + 8, draw: () => { pic(put, tg, x0 - 2 + sway, y0 + 9 - tg.h, (tx + ty) % 2 === 0); pic(put, tg, x0 + 5, y0 + 16 - tg.h, (tx + ty) % 2 === 1); } });
    } else if (g === 'tree') items.push({ y: ty * TILE + 15, draw: () => stand(put, PROPS[hash(tx, ty) < 0.35 ? 'pine' : 'oak'], x0, y0, 0, hash(tx, ty) < 0.5) });
    else if (g === 'bush') items.push({ y: ty * TILE + 12, draw: () => stand(put, PROPS.bush, x0, y0, -2) });
  }
  const bob = Math.floor(f.ms / 450) % 2;
  if (f.fox) { const fx = f.fox; items.push({ y: fx.at.y * TILE + 15, draw: () => { shade(sx(fx.at.x) + 2, sy(fx.at.y) + 16, 12); drawAnimal(put, 'fox', sx(fx.at.x), sy(fx.at.y), fx.flip, fx.moving, f.ms); } }); }
  items.push({ y: f.at.y * TILE + 15.5, draw: () => { shade(sx(f.at.x) + 2, sy(f.at.y) + 16, 12); drawAnimal(put, f.look, sx(f.at.x), sy(f.at.y) + (f.moving ? 0 : bob), f.flip, f.moving, f.walkMs); } });
  items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
  // tall grass over your legs, as in the valley
  if (pGround({ x: Math.round(f.at.x), y: Math.round(f.at.y) }) === 'grass') {
    const x0 = sx(f.at.x), y0 = sy(f.at.y), tg = PROPS.tallgrass, from = Math.floor(tg.h * 0.45);
    pic(put, tg, x0 - 1, y0 + 17 - tg.h, false, from); pic(put, tg, x0 + 5, y0 + 18 - tg.h, true, from);
  }
  // the time of day, as one colour over everything
  const L = lightAt(f.t);
  for (let i = 0; i < d.length; i += 4) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (L.night > 0) {
      const gr = 0.3 * r + 0.59 * g + 0.11 * b, k = 0.55 * L.night;
      r = r + (gr - r) * k; g = g + (gr - g) * k; b = b + (gr - b) * k;
      r *= 1 - 0.38 * L.night; g *= 1 - 0.26 * L.night; b = b + 38 * L.night;
    }
    d[i] = Math.min(255, L.lift[0] + r * L.mul[0] * (255 - L.lift[0]) / 255);
    d[i + 1] = Math.min(255, L.lift[1] + g * L.mul[1] * (255 - L.lift[1]) / 255);
    d[i + 2] = Math.min(255, L.lift[2] + b * L.mul[2] * (255 - L.lift[2]) / 255);
  }
  // the soft corners round what you can use
  const pulse = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(f.ms / 320));
  const corners = (at: Pos, col: RGB, star: boolean, box = true) => {
    const x0 = sx(at.x), y0 = sy(at.y);
    const blend: Px = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] += (c[0] - d[o]) * pulse; d[o + 1] += (c[1] - d[o + 1]) * pulse; d[o + 2] += (c[2] - d[o + 2]) * pulse; };
    if (box) for (const [cx2, cy2, dx, dy] of [[0, 2, 1, -1], [15, 2, -1, -1], [0, 17, 1, 1], [15, 17, -1, 1]]) for (let i = 0; i < 3; i++) { blend(x0 + cx2 + dx * i, y0 + cy2, col); blend(x0 + cx2, y0 + cy2 - dy * i, col); }
    if (star) {
      const size = 1 + Math.round(1.5 + 1.5 * Math.sin(f.ms / 260 + at.x)), tx = x0 + 8, ty = y0 + 1;
      const dot = (x: number, y: number) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 4; d[o] = 255; d[o + 1] = 246; d[o + 2] = 196; };
      dot(tx, ty); for (let i = 1; i <= size; i++) { dot(tx + i, ty); dot(tx - i, ty); dot(tx, ty + i); dot(tx, ty - i); }
    }
  };
  // 2.10.19 (his pick, Jan 2: "Drop the box"): the practice's food has no yellow box, only its little twinkle
  if (f.glowFood && f.food) corners(P_FOOD, [255, 211, 78], true, false);
  if (f.glowWater) corners(P_DRINK, [159, 224, 255], false);
  if (f.marker) sprite(put, ARROW, sx(f.at.x) + 5, sy(f.at.y) - 9 - (Math.floor(f.ms / 300) % 2), false, 0, { k: '#1a1c2c', y: '#f4f4f4' });
  ctx.putImageData(img, 0, 0);
}
