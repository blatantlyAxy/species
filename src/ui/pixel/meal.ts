import { FOOD_SPRITES, GROUND_Y, PLAYER_LIFT, PLAYER_X, SCENE_W, foodTop } from './art';
import type { FoodSpriteId } from './art';

/**
 * 2.3.0: the meal set piece. When you eat, the food shows by your mouth and goes in a few bites. Pure: it says what
 * to draw at a time, and PixelScene draws it on a layer over the scene. A big kill leaves a few dark red pixels on
 * the ground until the next turn.
 * 2.3.2: a hunt goes the other way round. The prey stands at the edge of the scene, you go to it and eat it there
 * (or it gets away), then you come back to your spot. While you are away, the scene leaves you out and this layer
 * draws you, so `hunter` says where you are; null means you are at home.
 */
export type MealKind = 'plant' | 'catch' | 'miss';
export interface MealShow {
  key: string; sprite: FoodSpriteId; kind: MealKind; big: boolean;
  /**
   * 2.4.0: how you hunt it. pack: your pack-mates fan out beside you; leap: a tiger crouches in the grass, then one
   * long leap; stoop: a hawk drops from high in the sky and hits the ground hard (dust, the scene shakes).
   */
  style?: 'pack' | 'leap' | 'stoop';
  /** 2.6.2: on a pack hunt, who runs with you: full-size wolves (pack-mates or your mate), and small pups. */
  runners?: { full: number; small: number };
}

/** How long each set piece runs, start to end. A tap skips to the end. */
const LENGTH: Record<MealKind, number> = { plant: 1200, catch: 1600, miss: 1400 };
export const mealMs = (kind: MealKind): number => LENGTH[kind];
/** The longest set piece. */
export const MEAL_MS = Math.max(...Object.values(LENGTH));
/** Where a plant sits: just in front of your snout (sprites face right and are 32 scene pixels wide). */
export const MOUTH_X = PLAYER_X + 30;
/** 2.3.2: where the prey stands, at the right edge (food is 16 scene pixels wide). */
export const PREY_X = SCENE_W - 18;
/** Where you stand to eat it: your snout at the prey. */
export const AT_PREY_X = PREY_X - 30;
const BITES: Record<MealKind, number[]> = { plant: [450, 700, 950], catch: [700, 900, 1100], miss: [] };
/** The first column still shown after each bite, of the food's 8. */
const LEFT_AFTER = [3, 5, 8];
const BITE_CRUMB_MS = 250;
export const SPECK = '#7a1f1f';
/** The hunt's beats: you wait a moment, go, and (after eating) come back. */
const GO_AT = 200;
const ARRIVE = 550;
/** 2.4.0: a tiger leaves the crouch here; a stoop climbs this far before it drops. */
const LEAP_AT = 380;
const STOOP_UP = 26;
const BACK: Record<'catch' | 'miss', [number, number]> = { catch: [1150, 1550], miss: [850, 1300] };
/** A miss stops a little short, because the prey is already off. */
const MISS_REACH = AT_PREY_X - 14;

export interface MealDraw {
  /** The food, or null once it is eaten or gone. x and y are scene pixels of its top left; drawn at scale 2. */
  item: { x: number; y: number; flip: boolean; firstCol: number; flash: boolean } | null;
  crumbs: { x: number; y: number; ch: string }[];
  specks: { x: number; y: number }[];
  /**
   * 2.3.2: you, while you are away from your spot on a hunt: x is your left edge in scene pixels, rise how far you
   * are off your usual height (a hop, or a dive for a flyer, as a negative lift), flip true when you face left.
   */
  hunter: { x: number; rise: number; flip: boolean } | null;
  /** 2.4.0: your pack-mates running with you (left edges in scene pixels), and dust kicked up. */
  pack: { x: number; flip: boolean; small?: boolean }[];
  puffs: { x: number; y: number }[];
  /** The scene shakes sideways this many pixels (a stoop landing). */
  shake: number;
}

const clamp = (u: number) => Math.min(1, Math.max(0, u));
const ease = (u: number) => 1 - (1 - clamp(u)) ** 2;
const easeInOut = (u: number) => { const v = clamp(u); return v < 0.5 ? 2 * v * v : 1 - (-2 * v + 2) ** 2 / 2; };

/** A colour letter from the food's grid at a column, for its crumbs. */
function crumbChar(sprite: FoodSpriteId, col: number): string {
  const g = FOOD_SPRITES[sprite];
  for (let r = g.length - 1; r >= 0; r--) { const ch = g[r][Math.min(7, col)]; if (ch && ch !== '.') return ch; }
  return 'b';
}

/** Where you are on a hunt at time t, or null when you are at your spot. `flyer` dives instead of hopping. */
function hunterAt(kind: 'catch' | 'miss', t: number, flyer: boolean, style?: MealShow['style']): MealDraw['hunter'] {
  const [backFrom, backTo] = BACK[kind];
  if (t < GO_AT || t >= backTo) return null;
  const reach = kind === 'catch' ? AT_PREY_X : MISS_REACH;
  // two quick steps a beat while you run, so it reads as running and not sliding
  const step = (ms: number) => (Math.floor(ms / 70) % 2);
  if (t < ARRIVE && style === 'leap') {
    // a long crouch, low in the grass, then one leap
    if (t < LEAP_AT) return { x: PLAYER_X + Math.round(4 * ease((t - GO_AT) / (LEAP_AT - GO_AT))), rise: -2, flip: false };
    const u = (t - LEAP_AT) / (ARRIVE - LEAP_AT);
    return { x: PLAYER_X + 4 + (reach - PLAYER_X - 4) * ease(u), rise: Math.round(Math.sin(Math.PI * clamp(u)) * 12), flip: false };
  }
  if (t < ARRIVE && style === 'stoop') {
    // up high first, then the fall takes most of the way
    const u = (t - GO_AT) / (ARRIVE - GO_AT);
    if (u < 0.35) return { x: PLAYER_X + (reach - PLAYER_X) * 0.2 * (u / 0.35), rise: Math.round(STOOP_UP * ease(u / 0.35)), flip: false };
    const v = (u - 0.35) / 0.65;
    return { x: PLAYER_X + (reach - PLAYER_X) * (0.2 + 0.8 * v), rise: Math.round(STOOP_UP - (STOOP_UP + PLAYER_LIFT) * v * v), flip: false };
  }
  if (t < ARRIVE) {
    const u = (t - GO_AT) / (ARRIVE - GO_AT);
    const x = PLAYER_X + (reach - PLAYER_X) * ease(u);
    // a pounce: a hop on the ground, a dive down to the prey for a flyer
    const rise = flyer ? -Math.round(PLAYER_LIFT * ease(u)) : Math.round(Math.sin(Math.PI * clamp(u)) * 6);
    return { x, rise, flip: false };
  }
  if (t < backFrom) return { x: reach, rise: flyer ? -PLAYER_LIFT : 0, flip: false };
  const u = (t - backFrom) / (backTo - backFrom);
  const x = reach - (reach - PLAYER_X) * easeInOut(u);
  const rise = flyer ? -Math.round(PLAYER_LIFT * (1 - easeInOut(u))) : step(t - backFrom);
  // you turn round to go back, and face the right way again for the last few pixels
  return { x, rise, flip: u < 0.9 };
}

/** 2.4.0: the pack running with you, and the dust and shake of a stoop landing. */
function styleExtras(m: MealShow, t: number, hunter: MealDraw['hunter']): Pick<MealDraw, 'pack' | 'puffs' | 'shake'> {
  const out: Pick<MealDraw, 'pack' | 'puffs' | 'shake'> = { pack: [], puffs: [], shake: 0 };
  if (m.style === 'pack' && hunter) {
    // pack-mates (or your mate) fan out behind you and a little apart, and come back with you; 2.6.2: pups trail them
    const run = m.runners ?? { full: 2, small: 0 };
    const hx = Math.round(hunter.x);
    for (let i = 0; i < Math.min(2, run.full); i++) out.pack.push({ x: hx - 22 - 18 * i, flip: hunter.flip });
    const back = hx - 22 - 18 * Math.min(2, run.full);
    for (let i = 0; i < Math.min(2, run.small); i++) out.pack.push({ x: back - 2 - 12 * i, flip: hunter.flip, small: true });
  }
  if (m.style === 'stoop' && t >= ARRIVE && t < ARRIVE + 300) {
    const u = (t - ARRIVE) / 300;
    const cx = (m.kind === 'catch' ? AT_PREY_X : MISS_REACH) + 16;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI;
      out.puffs.push({ x: Math.round(cx + Math.cos(a) * (4 + u * 10)), y: Math.round(GROUND_Y - 1 - Math.sin(a) * (2 + u * 4)) });
    }
    if (t < ARRIVE + 160) out.shake = (Math.floor((t - ARRIVE) / 40) % 2 ? -2 : 2);
  }
  return out;
}

/** `flyer` says whether you fly (a hawk dives at its prey rather than hopping). */
export function mealAt(m: MealShow, t: number, flyer = false): MealDraw {
  const top = foodTop();
  const end = mealMs(m.kind);
  const spot = m.kind === 'plant' ? MOUTH_X : PREY_X;
  const specks = m.kind === 'catch' && m.big && t >= BITES.catch[0]
    ? [{ x: PREY_X + 2, y: GROUND_Y + 2 }, { x: PREY_X + 7, y: GROUND_Y + 3 }, { x: PREY_X + 12, y: GROUND_Y + 2 }]
    : [];
  const hunter = m.kind === 'plant' ? null : hunterAt(m.kind, t, flyer, m.style);
  const extra = styleExtras(m, t, hunter);
  if (m.kind === 'miss') {
    // it stands at the edge facing you, sees you coming, and runs off the edge
    const flee = 400;
    if (t >= 800 || t >= end) return { item: null, crumbs: [], specks, hunter, ...extra };
    const x = t < flee ? PREY_X : PREY_X + (SCENE_W - PREY_X + 4) * ease((t - flee) / 400);
    return { item: { x, y: top, flip: t < flee, firstCol: 0, flash: false }, crumbs: [], specks, hunter, ...extra };
  }
  const bites = BITES[m.kind];
  const done = bites.filter((b) => t >= b).length;
  const firstCol = done ? LEFT_AFTER[done - 1] : 0;
  const crumbs: MealDraw['crumbs'] = [];
  bites.forEach((b, i) => {
    if (t < b || t >= b + BITE_CRUMB_MS) return;
    const fall = Math.round(((t - b) / BITE_CRUMB_MS) * 6);
    const col = i ? LEFT_AFTER[i - 1] : 0;
    const ch = crumbChar(m.sprite, col + 1);
    crumbs.push({ x: spot + col * 2 + 1, y: top + 10 + fall, ch }, { x: spot + col * 2 + 4, y: top + 8 + fall, ch });
  });
  if (firstCol >= 8 || t >= end) return { item: null, crumbs, specks, hunter, ...extra };
  if (m.kind === 'plant') {
    // it drops into place by your mouth, then goes in three bites
    const y = top - Math.round(6 * (1 - ease(t / 150)));
    return { item: { x: MOUTH_X, y, flip: false, firstCol, flash: false }, crumbs, specks, hunter, ...extra };
  }
  // a catch: the prey stands at the edge facing you, a flash as you take it, then it goes in bites
  return { item: { x: PREY_X, y: top, flip: true, firstCol, flash: t >= ARRIVE && t < ARRIVE + 80 }, crumbs, specks, hunter, ...extra };
}
