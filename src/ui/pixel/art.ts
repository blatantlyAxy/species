// Pixel scene art. Everything here is plain data and pure functions (no canvas, no DOM), so it runs in tests.
// Sprites are 16 by 16 character grids using one shared palette. These are placeholders: to replace one,
// redraw its grid here (or, later, load a PNG through a manifest and fall back to these).

export const SCENE_W = 160;
export const SCENE_H = 64;
export const SPRITE = 16;
/** Height of an animal on screen: a 16 px sprite drawn at scale 2. */
export const SPRITE_PX = SPRITE * 2;

/** One shared palette. '.' is transparent. */
export const PAL: Record<string, string> = {
  k: '#1a1c2c', // outline
  w: '#f4f4f4', // white
  g: '#b8c2d0', // light grey
  G: '#7d8aa0', // grey
  D: '#566178', // dark grey
  b: '#b0703f', // brown
  B: '#6f4426', // dark brown
  t: '#e0b070', // tan
  o: '#e8823a', // orange
  O: '#b85a20', // dark orange
  p: '#f2a2b0', // pink
  y: '#ffd34e', // yellow
  r: '#d9534f', // red
  v: '#4e9a48', // leaf green (2.1.0 foods)
  V: '#2f6038', // dark leaf green
  u: '#55a8e0', // water blue
};

export type SpriteId = 'mouse' | 'deer' | 'wolf' | 'hawk' | 'fox' | 'nest' | 'mayfly' | 'dormouse'
  | 'hare' | 'moose' | 'tiger' | 'swallow' | 'trout' | 'crow'
  // 2.4.0: poses for the set pieces: a hawk with its wings folded for the dive, a wolf crouched to spring, a deer running
  | 'hawk_dive' | 'wolf_crouch' | 'deer_run';

/** All sprites face right. Foes are mirrored when drawn. */
export const SPRITES: Record<SpriteId, string[]> = {
  hawk_dive: [
    '................',
    '................',
    '....kk..........',
    '...kBBk.........',
    '....kBBk........',
    '.....kBBkk......',
    '......kBBBkk....',
    '......kBbbBBk...',
    '.......kbbbBBk..',
    '........kbbbwk..',
    '.........kbwwk..',
    '..........kwky..',
    '...........kyy..',
    '............y...',
    '................',
    '................',
  ],
  wolf_crouch: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '...........k..k.',
    '..........kGkkGk',
    'k.........kGGGGG',
    'Gk.kkkkkkkGGkGGw',
    'kGkGGGGGGGGGGGkk',
    '.kGGGGGGGGGGGGk.',
    '..kGGgggggggGk..',
    '.kGkkkkkkkkkGk..',
    'kGk.......kGGk..',
    'kkk.......kkkk..',
  ],
  deer_run: [
    '................',
    '.........t...t..',
    '.........tt.tt..',
    '..........ttt...',
    '..........kbbk..',
    '.........kbbkbk.',
    '.........kbbbbbk',
    '..........kbbkk.',
    '.wkkkkkkkkbbk...',
    'wkbbbbbbbbbbk...',
    '.kbbbbbbbbbbk...',
    '.kbbtttttttbk...',
    'kbkkkkkkkkkkbk..',
    'kbk........kbk..',
    'Bk..........kBk.',
    'k............kk.',
  ],

  mouse: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '..........kk....',
    '.........kppk...',
    '.....kkkkkpGkk..',
    '...kkGGGGGGGGGk.',
    '..kGGGGGGGGGkGGk',
    '..kGGGGGGGGGGGGp',
    '.pkGGGGGGGGGGGk.',
    'p.kGGgggggggGk..',
    'p..kkgggggggk...',
    '.pp.kkkkkkkkk...',
    '....pk....pk....',
  ],
  deer: [
    '.........t...t..',
    '.........tt.tt..',
    '..........ttt...',
    '..........kbbk..',
    '.........kbbkbk.',
    '.........kbbbbbk',
    '..........kbbkk.',
    '.wkkkkkkkkbbk...',
    'wkbbbbbbbbbbk...',
    '.kbbbbbbbbbbk...',
    '.kbbtttttttbk...',
    '.kbkkkkkkkbbk...',
    '.kbk.....kbk....',
    '.kbk.....kbk....',
    '.kBk.....kBk....',
    '.kkk.....kkk....',
  ],
  wolf: [
    '................',
    '................',
    '..........k..k..',
    '.........kGkkGk.',
    '.........kGGGGGk',
    '.........kGGkGGw',
    'k........kGGGGkk',
    'Gk.kkkkkkGGGGk..',
    'kGkGGGGGGGGGGk..',
    '.kGGGGGGGGGGGk..',
    '..kGGgggggGGGk..',
    '..kGkkkkkkkGGk..',
    '..kGk.....kGk...',
    '..kGk.....kGk...',
    '..kDk.....kDk...',
    '..kkk.....kkk...',
  ],
  hawk: [
    '................',
    'kk..........kk..',
    'kBk........kBk..',
    'kBBk......kBBk..',
    '.kBBBk..kBBBk...',
    '..kBBBBkBBBBk...',
    '...kBBBBBBBkkk..',
    '....kBbbbBkwwky.',
    '....kBbbbbkwkky.',
    '.....kbbbbbkk...',
    '......kbbbk.....',
    '......ky.yk.....',
    '......y...y.....',
    '................',
    '................',
    '................',
  ],
  fox: [
    '................',
    '................',
    '................',
    '..........k..k..',
    '.........kokkok.',
    '.........kooooo.',
    '.........kookoow',
    'ww.......koooowk',
    'wok.kkkkkooook..',
    'kookooooooook...',
    '.koooooooooook..',
    '..kooowwwwwook..',
    '..kokkkkkkkook..',
    '..kOk.....kOk...',
    '..kOk.....kOk...',
    '..kkk.....kkk...',
  ],
  // the glutton's hidden species (1.11): round, sleepy, with a bushy tail curled behind
  dormouse: [
    '................',
    '................',
    '................',
    '................',
    '.........kk.kk..',
    '........ktbkktk.',
    '.....kkkkbbbbbk.',
    '...kkbbbbbbbbkbk',
    '..kbbbbbbbbbbbbp',
    '.kBkbbbbbbbbbbk.',
    'kBBkbbbttttbbbk.',
    'kBBBkbttttttbbk.',
    'kBBBkbtttttttk..',
    '.kBBkktttttttk..',
    '..kk..kkkkkkk...',
    '......pk...pk...',
  ],
  mayfly: [
    '................',
    '................',
    '.......kk.......',
    '......kwgk......',
    '......kwgk......',
    '.....kwwgk......',
    '.....kwggk......',
    'k....kwggk......',
    '.k...kwwgk......',
    '..k...kwgk...kk.',
    '...k..kwgk..ktyk',
    '....kkkkkkkkkttk',
    '.....kbtbtbtbtk.',
    '......kkkkkkkk..',
    '.......k..k.k...',
    '......k..k.k....',
  ],
  // 1.12: the new species, and the mayfly's hunters
  hare: [
    '..........kk.kk.',
    '.........ktkktk.',
    '.........ktkktk.',
    '.........ktkktk.',
    '..........kbbk..',
    '.........kbbbbk.',
    '.........kbkbbbp',
    '.........kbbbbk.',
    '.....kkkkbbbbk..',
    '...kkbbbbbbbbk..',
    '.wkbbbbbbbbbbk..',
    'wwkbbbbbbbbbbk..',
    '.kbbtttttbbbk...',
    '.kbbkkkkkkbbk...',
    'kbbk......kbk...',
    'kkkk.....kkk....',
  ],
  moose: [
    '.....tt.t..t.tt.',
    '.....tttt..tttt.',
    '......ttkkkktt..',
    '.........kBBk...',
    '..kkkkk.kBBBBk..',
    '.kBBBBBkBBBkBBk.',
    'kBBBBBBBBBBBBBBk',
    'kBBBBBBBBBBkBBBk',
    'kBBBBBBBBBk.kBk.',
    'kBBBBBBBBBk..k..',
    '.kBBBBBBBBk.....',
    '.kBkkkkkkBk.....',
    '.kBk....kBk.....',
    '.kBk....kBk.....',
    '.kgk....kgk.....',
    '.kkk....kkk.....',
  ],
  tiger: [
    '................',
    '................',
    '................',
    '..........k..k..',
    '.........kokkok.',
    '.........kooooo.',
    '.........kokooow',
    '.k.......koooowk',
    'kok.kkkkkoowwk..',
    '.kokokokoooook..',
    '..kokokokokook..',
    '..koowwwwwwook..',
    '..kokkkkkkkook..',
    '..kOk.....kOk...',
    '..kOk.....kOk...',
    '..kkk.....kkk...',
  ],
  crow: [
    '................',
    '................',
    '................',
    '..kk.......kk...',
    '..kDk.....kDk...',
    '...kDk...kDk....',
    '....kDkkkDkkkk..',
    '....kDDDDDkwkkk.',
    '...kDDDDDDDkkD..',
    '..kDDkkDDDk.....',
    '.kkk...kDk......',
    '.......k.k......',
    '................',
    '................',
    '................',
    '................',
  ],
  swallow: [
    '................',
    '................',
    'k.............k.',
    'Dk...........kD.',
    '.Dk.........kD..',
    '..DDk.....kDD...',
    '...DDDkkkDDDkk..',
    '....kDDDDDkrwkk.',
    '...kDwwwwDkkk...',
    '..kD.kwwk.......',
    '.kD...kk........',
    'kD..............',
    '................',
    '................',
    '................',
    '................',
  ],
  trout: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.k....kkkkkk....',
    '.kk.kkGGGGGGkk..',
    '.kGkGGkGGkGGGwk.',
    '.kGGppppppppGGk.',
    '.kGkGgggggggGk..',
    '.kk.kkggggggk...',
    '.k....kkkkkk....',
    '................',
    '................',
  ],
  nest: [
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '................',
    '.....pp..pp.....',
    '....kppkkppk....',
    '..tktttttttkt...',
    '.tBtBtBtBtBtBt..',
    '..tBtBtBtBtBt...',
    '...tttttttttt...',
    '................',
  ],
};

export type Biome = 'meadow' | 'forest' | 'river' | 'highlands';

export interface SceneSpec {
  biome: Biome;
  /** 0 spring, 1 summer, 2 autumn, 3 winter. */
  season: number;
  /** Seeds the scenery so each place always looks the same. */
  place: string;
  player: SpriteId;
  foe?: SpriteId;
  /** Other animals of your kind standing with you (herd or pack), drawn small. Capped when drawn. */
  companions?: number;
  /** 2.6.2: your mate, standing beside you (a wolf once paired). */
  mate?: boolean;
  /** 2.6.2: your pups or cubs, small at your feet (drawn up to three). */
  young?: number;
  /** 2.6.2: your mate and young are running with you on a hunt, so the scene leaves them out. */
  hideFamily?: boolean;
  nest?: boolean;
  /** 2.1.0: the foods on the eat menu, in menu order; the first four are drawn at FOOD_SPOTS. */
  foods?: FoodSpriteId[];
  /** The idle tick: frame % 2 is the two steps of the bob; since 2.4.0 it counts to 7 for a circling hawk. */
  frame: number;
  /** 2.4.0: which hunter the foe is, for how it waits: a wolf pack crouches three strong, a hawk circles. */
  pred?: string;
  /** 2.4.0: a set piece is drawing the foe, you, or one of your herd on its own layer, so the scene leaves them out. */
  hideFoe?: boolean;
  hidePlayer?: boolean;
  hideMates?: number;
  /** 2.3.2: leave you (and your shadow) out, while the meal layer draws you away on a hunt. */
  away?: boolean;
}

export interface Frame { w: number; h: number; px: Uint32Array }

/** Where things stand, in scene pixels. The UI places name tags from the same numbers. */
export const PLAYER_X = 40;
export const FOE_X = 108;
/** 2.6.2: where your mate stands (a step behind you), and your young at your feet. */
export const MATE_X = PLAYER_X - 32;
export const YOUNG_X = [PLAYER_X - 14, PLAYER_X - 27, PLAYER_X - 40] as const;
export const GROUND_Y = 54;

const rgb = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  // canvas ImageData is RGBA bytes; on little-endian machines that is 0xAABBGGRR as a 32-bit number
  return (0xff << 24) | ((n & 0xff) << 16) | (((n >> 8) & 0xff) << 8) | ((n >> 16) & 0xff);
};
const PAL32: Record<string, number> = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, rgb(v)]));

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h;
}
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// sky (top, bottom), far hills, ground (light, dark), accent, for each biome and season
type Look = { sky: [string, string]; far: string; ground: [string, string]; accent: string };
const LOOKS: Record<Biome, Look[]> = {
  meadow: [
    { sky: ['#8fd0f4', '#d4efc0'], far: '#7fc27a', ground: ['#6fbf5c', '#4e9a48'], accent: '#f6e36b' },
    { sky: ['#7cc4f2', '#cfe8b0'], far: '#6cb05f', ground: ['#5faa4f', '#3f7e3a'], accent: '#f2a2b0' },
    { sky: ['#f0c890', '#f4e2b4'], far: '#c79a52', ground: ['#c9a04a', '#9a7434'], accent: '#d9534f' },
    { sky: ['#b9c6d8', '#e4eaf2'], far: '#c5cede', ground: ['#eef2f8', '#c3ccdc'], accent: '#9fb0c8' },
  ],
  forest: [
    { sky: ['#8fc8b8', '#c4e4c0'], far: '#4f8f62', ground: ['#4a8a54', '#2f6038'], accent: '#3a7446' },
    { sky: ['#7ab89a', '#b0d8a8'], far: '#3f7a50', ground: ['#3e7a48', '#285230'], accent: '#2f6038' },
    { sky: ['#e0b078', '#eed0a0'], far: '#a8703a', ground: ['#8a6a34', '#5e4622'], accent: '#c0602a' },
    { sky: ['#a8b6c8', '#d8e0ea'], far: '#7f93a4', ground: ['#dfe6ee', '#aebccc'], accent: '#4a6a5a' },
  ],
  river: [
    { sky: ['#9bd4ee', '#d2eef0'], far: '#7cbf8a', ground: ['#74b868', '#4f9050'], accent: '#55a8e0' },
    { sky: ['#86c8ec', '#c4e6ec'], far: '#68ac74', ground: ['#62a658', '#407c42'], accent: '#3f86b8' },
    { sky: ['#ecc48e', '#f2dcb2'], far: '#b8904e', ground: ['#b89848', '#866c30'], accent: '#4f8eb0' },
    { sky: ['#b4c2d6', '#e0e8f0'], far: '#bcc8d8', ground: ['#e8eef6', '#bcc8da'], accent: '#8fb4d0' },
  ],
  highlands: [
    { sky: ['#b0c4e4', '#dce6f2'], far: '#8a94ac', ground: ['#8fa07c', '#6a7860'], accent: '#f4f4f4' },
    { sky: ['#a4bce0', '#d4e0f0'], far: '#7e88a0', ground: ['#869670', '#5e6c54'], accent: '#f4f4f4' },
    { sky: ['#d8b89c', '#ecd8c0'], far: '#8c8494', ground: ['#9a8a64', '#6e6248'], accent: '#f4f4f4' },
    { sky: ['#aab4c8', '#d8dee8'], far: '#9aa3b8', ground: ['#e6eaf2', '#b4bccc'], accent: '#f4f4f4' },
  ],
};

/** A flying foe is drawn high in the sky instead of standing on the ground. */
export const isFlying = (foe: SpriteId): boolean => foe === 'hawk' || foe === 'swallow' || foe === 'crow';
/** How high a flying player animal hangs above its shadow (1.18: the hawk). */
export const PLAYER_LIFT = 12;
/** Top edge of the foe sprite, before the idle bob. Sprites are 32 px tall at scale 2. */
export const foeTop = (foe: SpriteId): number => (isFlying(foe) ? GROUND_Y - 50 : GROUND_Y - SPRITE_PX);

/** 2.4.0: a wolf pack waits as three crouched wolves: the lead one at FOE_X, two behind it. */
export const PACK_X = [FOE_X, FOE_X + 18, FOE_X + 32];
/** 2.4.0: a waiting hawk circles over its spot: eight points round an ellipse, one a tick. */
const CIRCLE = [[0, 0], [-7, 2], [-13, 3], [-18, 2], [-20, 0], [-16, -2], [-10, -3], [-4, -2]];
/** True for a wolf pack lying in wait (not a single rival wolf). */
export const isPack = (pred?: string): boolean => pred === 'wolf';
/** True for a hawk circling over you while it chooses. */
export const isCircling = (pred?: string): boolean => pred === 'hawk' || pred === 'rival_hawk';
/**
 * 2.4.0: where the waiting foe is drawn this tick (its left edge and top, scene pixels) and which way it faces.
 * The tap box over it follows the same spot. Foes face left (towards you) except a circling hawk heading right.
 */
export function foeSpot(foe: SpriteId, pred: string | undefined, frame: number): { x: number; y: number; flip: boolean; sprite: SpriteId } {
  if (isCircling(pred) && foe === 'hawk') {
    const i = ((frame % 8) + 8) % 8;
    const [dx, dy] = CIRCLE[i];
    return { x: FOE_X + dx, y: foeTop(foe) + dy, flip: i < 4, sprite: 'hawk' };
  }
  if (isPack(pred) && foe === 'wolf') return { x: FOE_X, y: GROUND_Y - SPRITE_PX, flip: true, sprite: 'wolf_crouch' };
  return { x: FOE_X, y: foeTop(foe) + (frame % 2), flip: true, sprite: foe };
}

/** The ground colours (light, dark) and accent for a biome and season, so the map matches the scene. */
export function groundLook(biome: Biome, season: number): { light: string; dark: string; accent: string } {
  const l = LOOKS[biome][((season % 4) + 4) % 4];
  return { light: l.ground[0], dark: l.ground[1], accent: l.accent };
}

/** The colour at the top of the sky, so the space above a scene can continue it. */
export function skyTop(biome: Biome, season: number): string {
  return LOOKS[biome][((season % 4) + 4) % 4].sky[0];
}

class Canvas {
  px: Uint32Array;
  constructor(public w: number, public h: number) { this.px = new Uint32Array(w * h); }
  set(x: number, y: number, c: number) {
    x |= 0; y |= 0;
    if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.px[y * this.w + x] = c;
  }
  rect(x: number, y: number, w: number, h: number, c: number) {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c);
  }
  grid(rows: string[], x: number, y: number, scale: number) {
    for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
      const ch = rows[j][i];
      if (ch !== '.' && PAL32[ch] !== undefined) this.rect(x + i * scale, y + j * scale, scale, scale, PAL32[ch]);
    }
  }
  sprite(id: SpriteId, x: number, y: number, scale: number, flip = false, shade?: Record<string, string>) {
    const rows = SPRITES[id];
    for (let j = 0; j < SPRITE; j++) for (let i = 0; i < SPRITE; i++) {
      let ch = rows[j][flip ? SPRITE - 1 - i : i];
      if (ch === '.') continue;
      if (shade && shade[ch]) ch = shade[ch];
      this.rect(x + i * scale, y + j * scale, scale, scale, PAL32[ch]);
    }
  }
}

function backdrop(c: Canvas, spec: SceneSpec) {
  const look = LOOKS[spec.biome][((spec.season % 4) + 4) % 4];
  const r = rng(hash(spec.place));
  const horizon = 38;
  const [skyTop, skyLow] = look.sky.map(rgb);
  const far = rgb(look.far);
  const [gLight, gDark] = look.ground.map(rgb);
  const accent = rgb(look.accent);
  const winter = spec.season === 3;

  // sky in two bands with a dithered seam
  for (let y = 0; y < horizon; y++) for (let x = 0; x < c.w; x++) {
    const low = y > 20 || (y > 16 && (x + y) % 2 === 0);
    c.set(x, y, low ? skyLow : skyTop);
  }
  // sun, or a pale winter sun
  const sunX = 118 + Math.floor(r() * 24);
  c.rect(sunX, 5, 6, 6, rgb(winter ? '#f4f4f4' : '#fff0a0'));
  c.rect(sunX + 1, 4, 4, 8, rgb(winter ? '#f4f4f4' : '#fff0a0'));
  // clouds
  for (let i = 0; i < 2; i++) {
    const cx = Math.floor(r() * 110) + 6; const cy = 4 + Math.floor(r() * 8);
    c.rect(cx, cy + 1, 14, 2, rgb('#ffffff')); c.rect(cx + 3, cy, 8, 1, rgb('#ffffff'));
  }
  // far line: rolling hills, or peaks in the highlands
  const phase = r() * 6;
  for (let x = 0; x < c.w; x++) {
    let top: number;
    if (spec.biome === 'highlands') {
      const tri = Math.abs(((x + phase * 9) % 46) - 23);
      top = 12 + Math.floor(tri * 0.9);
      for (let y = top; y < horizon; y++) c.set(x, y, y < top + 4 ? accent : far);
    } else {
      top = 30 + Math.round(Math.sin(x / 13 + phase) * 3 + Math.sin(x / 5 + phase) * 1);
      for (let y = top; y < horizon; y++) c.set(x, y, far);
    }
  }
  // ground with a dithered top edge
  for (let y = horizon; y < c.h; y++) for (let x = 0; x < c.w; x++) {
    const dark = y > 50 || (y > 44 && (x + y) % 2 === 0);
    c.set(x, y, dark ? gDark : gLight);
  }

  if (spec.biome === 'forest') {
    // a row of pines behind, leaving the middle clear for the animals
    for (let i = 0; i < 9; i++) {
      const tx = Math.floor(r() * 150) + 4; const th = 14 + Math.floor(r() * 10);
      const base = horizon + 2;
      c.rect(tx, base - 3, 2, 5, rgb('#5e4622'));
      for (let j = 0; j < th; j++) {
        const half = Math.floor((j % 6) / 1.5) + 1 + Math.floor(j / 6);
        c.rect(tx + 1 - half, base - 3 - th + j, half * 2, 1, j % 6 === 0 && winter ? rgb('#f4f4f4') : accent);
      }
    }
  }
  if (spec.biome === 'river') {
    // water along the bottom, with ripples that move on the second frame
    const water = accent; const lite = rgb('#bfe6ff');
    for (let y = 56; y < c.h; y++) for (let x = 0; x < c.w; x++) c.set(x, y, water);
    for (let i = 0; i < 14; i++) {
      const rx = (Math.floor(r() * 150) + (spec.frame % 2) * 2) % 156; const ry = 57 + Math.floor(r() * 6);
      c.rect(rx, ry, 4, 1, winter ? rgb('#f4f4f4') : lite);
    }
    // reeds
    for (let i = 0; i < 10; i++) {
      const rx = Math.floor(r() * 156) + 2; const rh = 5 + Math.floor(r() * 5);
      c.rect(rx, 56 - rh, 1, rh, rgb(winter ? '#a89a70' : '#3f7e3a'));
      c.rect(rx, 56 - rh - 2, 1, 2, rgb('#6f4426'));
    }
  }
  if (spec.biome === 'highlands') {
    for (let i = 0; i < 7; i++) {
      const rx = Math.floor(r() * 150) + 2; const ry = 42 + Math.floor(r() * 18); const rw = 4 + Math.floor(r() * 6);
      c.rect(rx, ry, rw, 3, rgb('#7d8aa0')); c.rect(rx + 1, ry - 1, rw - 2, 1, rgb('#b8c2d0'));
    }
  }
  if (spec.biome === 'meadow' || spec.biome === 'river') {
    // grass tufts and, outside winter, flowers
    for (let i = 0; i < 26; i++) {
      const gx = Math.floor(r() * 158); const gy = 40 + Math.floor(r() * (spec.biome === 'river' ? 14 : 22));
      c.set(gx, gy, gDark); c.set(gx + 1, gy - 1, gDark); c.set(gx + 2, gy, gDark);
      if (!winter && spec.biome === 'meadow' && i % 3 === 0) c.set(gx + 1, gy - 2, accent);
    }
  }
  if (winter) {
    // falling snow, shifted on the second frame
    for (let i = 0; i < 40; i++) {
      const sx = Math.floor(r() * c.w); const sy = (Math.floor(r() * c.h) + (spec.frame % 2) * 2) % c.h;
      c.set(sx, sy, rgb('#ffffff'));
    }
  }
}


/**
 * 2.1.0: the foods on the eat menu, drawn small on the ground at set spots so you can see what there is before
 * you open the menu. 8 by 8 grids, drawn at scale 2 (16 scene pixels), on the same palette as the animals.
 */
export type FoodSpriteId = 'seeds' | 'seedheads' | 'grubs' | 'berries' | 'roots' | 'grass' | 'clover' | 'acorns' | 'twigs'
  | 'reeds' | 'flowers' | 'nuts' | 'vole' | 'hare' | 'deer' | 'calf' | 'kill' | 'worms' | 'nest' | 'pellet'
  | 'beetle' | 'heather' | 'bilberries' | 'buds' | 'cache' | 'stalks' | 'cone' | 'herbs' | 'straw' | 'hips' | 'leaves'
  | 'ivy' | 'lily' | 'bramble' | 'fish' | 'carcass' | 'bark';
export const FOOD_PX = 16;
export const FOOD_SPRITES: Record<FoodSpriteId, string[]> = {
  seeds: ['........', '........', '........', '........', '..t...t.', '.tb.t.bt', '...tb...', '.t....t.'],
  seedheads: ['.t...t..', 'tyt.tyt.', '.t...t..', '.v..tv..', '.v.tyt..', '.v..v...', '.v..v...', 'vv.vv...'],
  grubs: ['........', '........', '........', '........', '..wwg...', '.wwgww..', 'BBBBBBBB', 'BbBBbBBB'],
  berries: ['..vvvv..', '.vrvvrv.', 'vvvrvvvv', 'vrvvvrvv', 'vvvvrvvv', '.vrvvvv.', '..vVVv..', '...BB...'],
  roots: ['........', '........', '........', '...BB...', '..BbbB..', '.Bb..bB.', 'Bb....bB', 'b......b'],
  grass: ['........', '........', 'v...v...', 'v.v.v.v.', 'vvv.vvv.', 'VvvvvVvv', 'vVvVvvVv', 'VVVVVVVV'],
  clover: ['........', '..p..p..', '.ppp.pp.', '..v..v..', '.vvv.vv.', 'vvVvvvVv', '.v.v.v..', 'VVVVVVVV'],
  acorns: ['........', '........', '.BB..BB.', 'BbbB.BbB', '.tt...t.', '.tt..tt.', '..t...t.', '........'],
  // 2.10.11 (his iPhone play, Dec 31): a willow sprig in leaf, so the moose's food reads as something to eat, not a cross
  twigs: ['..v..V..', '.vVv.vV.', '..b.vb..', '.vVbb.v.', '.Vvb.vV.', '...b....', '...b....', '..bb....'],
  reeds: ['.V...V..', '.v.V.v..', '.v.v.v.V', '.v.v.v.v', 'uv.v.vuv', 'uvuvuvuv', 'uuuuuuuu', 'uGuuGuuu'],
  flowers: ['........', '.y...p..', 'yoy.ppp.', '.y...p..', '.v...v..', '.vv.vv..', '..v.v...', 'VVVVVVVV'],
  nuts: ['........', '...vv...', '..vvvv..', '.tbbbbt.', '.bttttb.', '.btttbb.', '..bbbb..', '........'],
  vole: ['........', '........', '........', '..bbbb..', '.bbbbbkb', 'bbbbbbbb', '.p....p.', '........'],
  hare: ['.....kk.', '.....gg.', '....gGG.', '.gggGGGk', 'gGGGGGG.', '.GGGGGG.', '..g..g..', '........'],
  deer: ['.B....B.', '..B..B..', '...tt...', 'tttttt..', 'tbtttt..', '.tttt...', '.t..t...', '.t..t...'],
  calf: ['........', '...tt...', '..ttk...', 'tttttt..', 'twtwtt..', '.tttt...', '.t..t...', '.t..t...'],
  kill: ['........', '........', '........', '........', '...r....', '.ttttrt.', 'tttrtttt', '.r..r.r.'],
  worms: ['........', '........', '........', '........', '.pp..pp.', 'p..pp..p', 'BBBBBBBB', 'BbBBBbBB'],
  nest: ['........', '........', '........', '..wgw...', '.wgwgw..', 'bBbBbBb.', '.bBbBb..', '........'],
  pellet: ['........', '........', '........', '........', '...bb...', '..bBBb.b', '.bBb.bBb', '........'],
  // 2.3.0: every named food has its own look
  beetle: ['........', '........', '........', '..k..k..', '...kk...', '..kDDk..', '.kDkkDk.', '..kDDk..'],
  heather: ['........', '.p..p.p.', 'ppp.ppp.', '.p.p.p..', '.V.V.V..', '.VvVvV..', 'VvVVVvV.', 'VVVVVVVV'],
  bilberries: ['........', '...v....', '..vVv...', '.D.v.D..', 'DDD.DDD.', 'DuD.DDD.', '.D.D..D.', '..DDD...'],
  buds: ['........', '..y...y.', '.vvv.vvv', '..y...y.', '..b...b.', '...b.b..', '....b...', '....b...'],
  cache: ['........', '........', '..t.y...', '.tyt.t..', 'BtytytB.', 'BBtttBB.', '.BBBBB..', '........'],
  stalks: ['.t...t..', '.y.t.y..', '.t.y.t..', '.t.t.t..', '.t.t.t..', '.t.t.t..', 'tt.t.tt.', 't.ttt.t.'],
  cone: ['...V....', '..BbB...', '.BbBbB..', '.bBbBb..', '.BbBbB..', '.bBbBb..', '..BbB...', '...B....'],
  herbs: ['........', '.v...v..', 'vvv.vvv.', '.vyv.v..', '.v.vvv..', '.v..v...', '.vv.v...', 'VVVVVVVV'],
  straw: ['........', '........', 't.....t.', '.t.t.t..', 'tttytttt', 'ytttytty', 'tytttytt', 'bbbbbbbb'],
  hips: ['........', '..B.....', '.B..B...', '..rB.B..', '.rOr.rr.', '.rrr.rOr', '..r..rrr', '......r.'],
  leaves: ['........', '..vv....', '.vVvv.v.', '.vvVv.vv', '..vv.vVv', '...b.vv.', '...b..b.', '....bb..'],
  ivy: ['........', '.V..V...', 'VVV.VVV.', '.VbVVb..', '..b.b...', '..VbV.V.', '.VVVbVVV', '...b..V.'],
  lily: ['........', '........', '...p....', '..pwp...', '.vvpvv..', 'vvvvvvvu', 'uuvvvuuu', 'uuuuuuuu'],
  bramble: ['........', '.k.k....', 'kVkVk.k.', '.V.kVk..', '..k.Vk..', '.kV.k.k.', 'k..Vk...', '..k..V..'],
  fish: ['........', '........', '..gg....', '.gGGg..g', 'gGwGGggG', '.gGGg..g', '..gg....', 'uuuuuuuu'],
  carcass: ['........', '........', '........', '..w.w.w.', '.wgwgwg.', 'rwrwrwrr', '.r.r..r.', '........'],
  bark: ['........', '........', '........', '.BbBbB..', 'BbBBbBbB', 'bBbBBbBb', '.BBbBB..', '........'],
};
/** Where the foods sit on the ground, in the order of the menu (at most four), clear of you and of a hunter. */
export const FOOD_SPOTS = [88, 144, 20, 2] as const;
export const foodTop = (): number => GROUND_Y - FOOD_PX + 2;

/** The most sky rows drawn above the picture, so a very tall screen doesn't make an endless canvas. */
export const SKY_MAX = 240;

/** Mix two packed colours: t = 0 gives a, t = 1 gives b. */
function mix(a: number, b: number, t: number): number {
  const ch = (c: number, s: number) => (c >>> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return ((0xff << 24) | m(16) | m(8) | m(0)) >>> 0;
}

/**
 * Sky above the picture, for screens taller than the picture's own shape. It deepens in dithered bands toward
 * the top and carries a few clouds and birds, so a tall screen shows more sky instead of a flat colour.
 */
function upperSky(c: Canvas, spec: SceneSpec, rows: number) {
  const look = LOOKS[spec.biome][((spec.season % 4) + 4) % 4];
  const r = rng(hash(`${spec.place}/sky`));
  const top = rgb(look.sky[0]);
  const deep = mix(top, rgb('#3a4a78'), 0.22);
  const bands = 4;
  // the band just above the picture is the picture's own top colour; each band higher is a little deeper,
  // with a checker seam between bands like the picture's own sky
  for (let y = 0; y < rows; y++) {
    const f = ((rows - y) / rows) * bands;
    const band = Math.min(bands - 1, Math.floor(f));
    const seam = f - Math.floor(f) > 0.85 ? Math.min(bands - 1, band + 1) : band;
    const plain = mix(top, deep, band / (bands - 1));
    const dith = mix(top, deep, seam / (bands - 1));
    for (let x = 0; x < c.w; x++) c.set(x, y, (x + y) % 2 === 0 ? dith : plain);
  }
  const winter = spec.season === 3;
  const white = rgb('#ffffff');
  const shade = mix(top, white, 0.55);
  // clouds: one for about every 26 rows, each a soft stack of white bars
  for (let i = 0; i < Math.max(1, Math.floor(rows / 26)); i++) {
    const cx = Math.floor(r() * 130) - 4; const cy = 4 + Math.floor(r() * Math.max(1, rows - 14));
    const w = 14 + Math.floor(r() * 16);
    c.rect(cx + 4, cy, w - 10, 1, white);
    c.rect(cx + 1, cy + 1, w - 3, 2, white);
    c.rect(cx, cy + 3, w, 2, white);
    c.rect(cx + 2, cy + 5, w - 4, 1, shade);
  }
  // birds: little Vs that flap between the two frames
  if (!winter) {
    const ink = mix(top, rgb('#1a1c2c'), 0.7);
    for (let i = 0; i < Math.min(3, Math.floor(rows / 40)); i++) {
      const bx = 10 + Math.floor(r() * 136); const by = 6 + Math.floor(r() * Math.max(1, rows - 12));
      const up = spec.frame % 2 === i % 2;
      c.set(bx, by + (up ? 0 : 1), ink); c.set(bx + 1, by + 1, ink); c.set(bx + 2, by + 2, ink);
      c.set(bx + 3, by + 1, ink); c.set(bx + 4, by + (up ? 0 : 1), ink);
    }
  }
  if (winter) {
    for (let i = 0; i < Math.floor(rows * 0.6); i++) {
      const sx = Math.floor(r() * c.w); const sy = (Math.floor(r() * rows) + (spec.frame % 2) * 2) % rows;
      c.set(sx, sy, white);
    }
  }
}

/**
 * Draw the whole scene for one frame. `sky` adds that many rows of sky above the 160 by 64 picture (up to
 * SKY_MAX), so the scene can fill a tall screen; the picture itself is the same at any height.
 */
export function drawScene(spec: SceneSpec, sky = 0): Frame {
  const extra = Math.max(0, Math.min(SKY_MAX, Math.floor(sky)));
  const pic = drawPicture(spec);
  if (!extra) return pic;
  const c = new Canvas(SCENE_W, SCENE_H + extra);
  upperSky(c, spec, extra);
  c.px.set(pic.px, extra * SCENE_W);
  distantLand(c, spec, extra);
  return { w: c.w, h: c.h, px: c.px };
}

/**
 * 2.8.0 polish: on a tall screen the extra sky used to fill most of the scene. Two paler ridges of far land now
 * rise behind the picture's own hills, growing with the extra rows, so the scene reads as a view into the
 * distance. They paint only over sky: the picture's hills, trees, animals and weather stay in front. The sun
 * moves up above the ridges.
 */
function distantLand(c: Canvas, spec: SceneSpec, extra: number) {
  const look = LOOKS[spec.biome][((spec.season % 4) + 4) % 4];
  const r = rng(hash(`${spec.place}/far`));
  const winter = spec.season === 3;
  // packed colours as the canvas stores them (unsigned), so they compare equal
  const u = (hex: string) => rgb(hex) >>> 0;
  const [skyHi, skyLow] = look.sky.map(u);
  const far = u(look.far);
  const snow = u('#f4f4f4');
  const sunCol = u(winter ? '#f4f4f4' : '#fff0a0');
  // lift the picture's sun out of the way of the ridges and redraw it higher up
  for (let y = extra + 3; y < extra + 12; y++) for (let x = 110; x < SCENE_W; x++) {
    const i = y * SCENE_W + x;
    if (c.px[i] === sunCol) c.px[i] = (y - extra) > 20 ? skyLow : skyHi;
  }
  const base = extra + 34; // just under the picture's own far hills
  const tall2 = Math.round(14 + extra * 0.5); // the farther, paler ridge
  const tall1 = Math.round(8 + extra * 0.26); // the nearer ridge
  const sunY = Math.max(3, Math.round(extra * 0.22));
  const sunX = 112 + Math.floor(r() * 30);
  const isSky = (i: number, y: number) => y < extra ? c.px[i] !== 0 : (c.px[i] === skyHi || c.px[i] === skyLow);
  const land = new Uint8Array(c.w * c.h); // pixels the ridges painted, so the far pines can go on top of them
  const paint = (x: number, y: number, col: number, onLand = false) => {
    if (y < 0 || y >= c.h || x < 0 || x >= SCENE_W) return;
    const i = y * SCENE_W + x;
    if ((onLand && land[i]) || isSky(i, y)) { c.px[i] = col; land[i] = 1; }
  };
  // sun first, so the ridges never sit behind it
  for (let j = 0; j < 8; j++) for (let i = 0; i < 6; i++) {
    if ((j === 0 || j === 7) && (i === 0 || i === 5)) continue;
    const y = sunY + j;
    if (y < extra) c.px[y * SCENE_W + sunX + i] = sunCol;
  }
  const ridge = (height: number, haze: number, jag: boolean, phase: number) => {
    // in winter the far colour is nearly the sky's, so the land is shaded darker to stay visible
    const body = winter ? mix(far, u('#4a5878'), 0.5) : far;
    const col = mix(body, skyHi, haze);
    const lite = mix(col, winter ? snow : skyHi, winter ? 0.75 : 0.35);
    for (let x = 0; x < SCENE_W; x++) {
      let h: number;
      if (jag) {
        const tri = Math.abs(((x + phase * 37) % 52) - 26) / 26; // 0 at a peak, 1 in a dip
        const tri2 = Math.abs(((x + phase * 53) % 23) - 11.5) / 11.5;
        h = height * (1 - tri * 0.55 - tri2 * 0.12);
      } else {
        h = height * (0.62 + Math.sin(x / 19 + phase) * 0.22 + Math.sin(x / 7 + phase * 2) * 0.06);
      }
      const top = base - Math.max(2, Math.round(h));
      // keep clear of the sun
      const yTop = (x >= sunX - 2 && x < sunX + 8) ? Math.max(top, sunY + 10) : top;
      for (let y = yTop; y < base; y++) {
        // snow or a pale edge only near the peaks, not down every slope
        const cap = jag ? (h > height * 0.72 && y - top < Math.max(2, Math.round((h - height * 0.72) * 0.9))) : (y - top < 1);
        paint(x, y, cap ? lite : col);
      }
    }
  };
  const peaks = spec.biome === 'highlands';
  ridge(tall2, 0.64, true, r() * 9);
  ridge(tall1, 0.4, peaks, r() * 9);
  if (spec.biome === 'forest') {
    // a dark band of far pines on the nearer ridge
    const pine = mix(mix(far, u('#1a1c2c'), 0.12), skyHi, 0.22);
    for (let x = 0; x < SCENE_W; x += 3) {
      const h = 4 + Math.floor(r() * 5);
      const y0 = base - Math.round(tall1 * 0.35) - h;
      for (let j = 0; j < h; j++) { const half = Math.floor(j / 3); for (let i = -half; i <= half; i++) paint(x + i, y0 + j, pine, true); }
      for (let y = y0 + h; y < base; y++) for (let i = -1; i <= 1; i++) paint(x + i, y, pine, true);
    }
  }
}

function drawPicture(spec: SceneSpec): Frame {
  const c = new Canvas(SCENE_W, SCENE_H);
  backdrop(c, spec);
  const shadow = rgb('#1a1c2c');
  const bob = spec.frame % 2;
  // the foods on the menu, on the ground at their spots, behind the animals
  (spec.foods ?? []).slice(0, FOOD_SPOTS.length).forEach((f, i) => {
    const g = FOOD_SPRITES[f];
    if (g) c.grid(g, FOOD_SPOTS[i], foodTop(), 2);
  });
  // companions stand behind, small
  const mates = Math.min(4, Math.max(0, spec.companions ?? 0));
  for (let i = 0; i < mates; i++) {
    if (i < (spec.hideMates ?? 0)) continue;
    const mx = 1 + i * 8; const my = GROUND_Y - 22 - (i % 2) * 4;
    c.sprite(spec.player, mx, my + ((i + bob) % 2), 1, i % 2 === 1);
  }
  if (spec.nest) c.sprite('nest', PLAYER_X + 30, GROUND_Y - 16, 1);
  // 2.6.2: your mate stands just behind you, full size, a step back and a beat off your bob
  const family = !spec.hideFamily;
  if (family && spec.mate) {
    c.rect(MATE_X + 4, GROUND_Y - 5, 24, 2, shadow);
    c.sprite(spec.player, MATE_X, GROUND_Y - SPRITE_PX - 4 - ((bob + 1) % 2), 2);
  }
  // the player, two scene pixels per sprite pixel; a flyer hangs in the air over its shadow
  if (!spec.away && !spec.hidePlayer) {
    c.rect(PLAYER_X + 4, GROUND_Y - 1, 24, 2, shadow);
    c.sprite(spec.player, PLAYER_X, GROUND_Y - SPRITE_PX - bob - (isFlying(spec.player) ? PLAYER_LIFT : 0), 2);
  }
  // 2.6.2: the pups or cubs, small, at your feet in front
  if (family) {
    const young = Math.min(YOUNG_X.length, Math.max(0, spec.young ?? 0));
    for (let i = 0; i < young; i++) {
      const x = YOUNG_X[i];
      c.rect(x + 2, GROUND_Y, 12, 1, shadow);
      c.sprite(spec.player, x, GROUND_Y - 15 - ((i + bob) % 2), 1, i === 1);
    }
  }
  if (spec.foe && !spec.hideFoe) {
    const flying = isFlying(spec.foe);
    const rival = spec.foe === spec.player;
    const shade = rival ? { G: 'D', g: 'G' } : undefined;
    // 2.4.0: a pack waits as three crouched wolves, the two behind drawn first and a little higher
    if (isPack(spec.pred) && spec.foe === 'wolf') {
      for (let i = PACK_X.length - 1; i >= 0; i--) {
        const x = PACK_X[i] + ((bob + i) % 2);
        c.rect(x + 4, GROUND_Y - 1 - (i ? 2 : 0), 24, 2, shadow);
        c.sprite('wolf_crouch', x, GROUND_Y - SPRITE_PX - (i ? 2 : 0), 2, true, i ? { G: 'D', g: 'G' } : shade);
      }
    } else {
      const at = foeSpot(spec.foe, spec.pred, spec.frame);
      if (!flying) c.rect(FOE_X + 4, GROUND_Y - 1, 24, 2, shadow);
      else if (isCircling(spec.pred)) c.rect(at.x + 8, GROUND_Y - 1, 14, 1, shadow); // its shadow slides over the ground
      c.sprite(at.sprite, at.x, at.y, 2, at.flip, shade);
    }
  }
  return { w: c.w, h: c.h, px: c.px };
}
