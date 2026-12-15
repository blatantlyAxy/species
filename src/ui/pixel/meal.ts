import { FOOD_SPRITES, GROUND_Y, PLAYER_X, SCENE_W, foodTop } from './art';
import type { FoodSpriteId } from './art';

/**
 * 2.3.0: the meal set piece. When you eat, the food shows by your mouth and goes in a few bites; a hunt's prey runs
 * in and is caught, or runs off. Pure: it says what to draw at a time, and PixelScene draws it on a layer over the
 * scene. A big kill leaves a few dark red pixels on the ground until the next turn.
 */
export type MealKind = 'plant' | 'catch' | 'miss';
export interface MealShow { key: string; sprite: FoodSpriteId; kind: MealKind; big: boolean }

/** The whole set piece, start to end. A tap skips to the end. */
export const MEAL_MS = 1200;
/** Where the food sits: just in front of your snout (sprites face right and are 32 scene pixels wide). */
export const MOUTH_X = PLAYER_X + 30;
const BITES: Record<MealKind, number[]> = { plant: [450, 700, 950], catch: [650, 850, 1050], miss: [] };
/** The first column still shown after each bite, of the food's 8. */
const LEFT_AFTER = [3, 5, 8];
const BITE_CRUMB_MS = 250;
export const SPECK = '#7a1f1f';

export interface MealDraw {
  /** The food, or null once it is eaten or gone. x and y are scene pixels of its top left; drawn at scale 2. */
  item: { x: number; y: number; flip: boolean; firstCol: number; flash: boolean } | null;
  crumbs: { x: number; y: number; ch: string }[];
  specks: { x: number; y: number }[];
}

const ease = (u: number) => 1 - (1 - Math.min(1, Math.max(0, u))) ** 2;

/** A colour letter from the food's grid at a column, for its crumbs. */
function crumbChar(sprite: FoodSpriteId, col: number): string {
  const g = FOOD_SPRITES[sprite];
  for (let r = g.length - 1; r >= 0; r--) { const ch = g[r][Math.min(7, col)]; if (ch && ch !== '.') return ch; }
  return 'b';
}

export function mealAt(m: MealShow, t: number): MealDraw {
  const top = foodTop();
  const specks = m.kind === 'catch' && m.big && t >= BITES.catch[0]
    ? [{ x: MOUTH_X + 2, y: GROUND_Y + 2 }, { x: MOUTH_X + 7, y: GROUND_Y + 3 }, { x: MOUTH_X + 12, y: GROUND_Y + 2 }]
    : [];
  if (m.kind === 'miss') {
    if (t >= MEAL_MS) return { item: null, crumbs: [], specks };
    const near = MOUTH_X + 22;
    const x = t < 450 ? SCENE_W - (SCENE_W - near) * ease(t / 450)
      : t < 550 ? near
      : near + (SCENE_W - near + 4) * ease((t - 550) / 550);
    return { item: { x, y: top, flip: t < 550, firstCol: 0, flash: false }, crumbs: [], specks };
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
    crumbs.push({ x: MOUTH_X + col * 2 + 1, y: top + 10 + fall, ch }, { x: MOUTH_X + col * 2 + 4, y: top + 8 + fall, ch });
  });
  if (firstCol >= 8 || t >= MEAL_MS) return { item: null, crumbs, specks };
  if (m.kind === 'plant') {
    // it drops into place by your mouth, then goes in three bites
    const y = top - Math.round(6 * (1 - ease(t / 150)));
    return { item: { x: MOUTH_X, y, flip: false, firstCol, flash: false }, crumbs, specks };
  }
  // a catch: the prey runs in from the right, a flash as you take it, then it goes in bites
  const x = t < 500 ? SCENE_W - (SCENE_W - MOUTH_X) * ease(t / 500) : MOUTH_X;
  return { item: { x, y: top, flip: t < 500, firstCol, flash: t >= 500 && t < 580 }, crumbs, specks };
}
