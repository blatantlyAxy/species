// Free roam's heads-up pieces, shared by a life and the practice clearing: the meter and button icons, the stick's
// drawn disc, and the eight ways from a push of the stick.
import { Icon as KitIcon } from '../Kit';
import type { IconId } from '../Kit';
import type { Act, Meter, Move } from './roamWorld';

export const ICONS: Record<Meter | Act['icon'] | 'lock', { rows: string[]; color: string }> = {
  health: { rows: ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], color: '#d9534f' },
  food: { rows: ['..x..', '.xxx.', 'xxxxx', '.xxx.', '..x..'], color: '#4e9a48' },
  water: { rows: ['..x..', '.xxx.', 'xxxxx', 'xxxxx', '.xxx.'], color: '#55a8e0' },
  energy: { rows: ['..xx.', '.xx..', 'xxxx.', '..xx.', '.xx..'], color: '#ffd34e' },
  drop: { rows: ['..x..', '.xxx.', 'xxxxx', 'xxxxx', '.xxx.'], color: '#f4f4f4' },
  leaf: { rows: ['..x..', '.xxx.', 'xxxxx', '.xxx.', '..x..'], color: '#f4f4f4' },
  heart: { rows: ['.x.x.', 'xxxxx', 'xxxxx', '.xxx.', '..x..'], color: '#f4f4f4' },
  moon: { rows: ['.xxx.', 'xx...', 'xx...', 'xx...', '.xxx.'], color: '#f4f4f4' },
  zz: { rows: ['xxxx.', '..x..', '.x...', 'xxxx.', '.....'], color: '#f4f4f4' },
  lock: { rows: ['.xxx.', '.x.x.', 'xxxxx', 'xx.xx', 'xxxxx'], color: '#ffd34e' },
};
/** 3.0 screens (Dec 27): the HUD uses the game's SpriteCook icon set; the drawn ICONS above stay as the key list. */
const KIT_ICON: Record<keyof typeof ICONS, IconId> = {
  health: 'heart', food: 'acorn', water: 'drop', energy: 'bolt', drop: 'drop', leaf: 'leaf', heart: 'love', moon: 'moon', zz: 'moon', lock: 'lock',
};
export function Icon(p: { kind: keyof typeof ICONS; size?: number }) {
  return <KitIcon id={KIT_ICON[p.kind]} size={(p.size ?? 12) >= 24 ? 32 : 16} className="roamicon" />;
}
export const METER_NAME: Record<Meter, string> = { health: 'Health', food: 'Food', water: 'Water', energy: 'Energy' };
export const ACT_CLASS: Record<Act['id'], string> = { drink: 'water', eat: 'food', roar: 'love', spar: 'love', sleep: 'night', rest: 'night' };

/** A round disc drawn in pixels with a dark outline, for the stick: it matches the game's 16-colour art. */
export function PixelDisc(p: { className: string; size: number; fill: string; ring: string; hi: string }) {
  const n = p.size, r = n / 2, cells: JSX.Element[] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const d = Math.hypot(x + 0.5 - r, y + 0.5 - r);
    if (d > r) continue;
    const c = d > r - 1.2 ? p.ring : (x + y < n * 0.7 && d > r - 2.6 ? p.hi : p.fill);
    cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={c} />);
  }
  return <svg className={p.className} viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" aria-hidden="true">{cells}</svg>;
}

/** The eight ways, from an angle. */
export function moveOfAngle(a: number): Move {
  const ways: Move[] = ['right', 'downright', 'down', 'downleft', 'left', 'upleft', 'up', 'upright'];
  return ways[(Math.round(a / (Math.PI / 4)) + 8) % 8];
}

/**
 * The map canvas at a whole number of screen pixels to each art pixel, so every art pixel is the same size on screen
 * (his pixel-art rules, Dec 30: one pixel grid, nearest neighbour). The canvas takes as many art pixels as fit at that
 * scale, and is a hair larger than its box at most, centred, so nothing shows round it.
 */
export function fitPixels(c: HTMLCanvasElement, w: number, h: number, base: number) {
  const dpr = Math.max(1, window.devicePixelRatio || 1);
  const k = Math.max(1, Math.round((w * dpr) / base));
  const cw = Math.ceil((w * dpr) / k), ch = Math.max(96, Math.ceil((h * dpr) / k));
  if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
  const sw = (cw * k) / dpr, sh = (ch * k) / dpr;
  c.style.width = `${sw}px`; c.style.height = `${sh}px`;
  c.style.marginLeft = `${-(sw - w) / 2}px`; c.style.marginTop = `${-(sh - h) / 2}px`;
}

/**
 * A small copy of a picture for a little map, made the pixel-art way (his pixel-art rules, Dec 30: limited palette,
 * nearest neighbour): each small pixel takes the colour most of its block has, so no blended in-between colours.
 */
export function shrinkPixels(src: HTMLCanvasElement, block: number): HTMLCanvasElement {
  const w = Math.floor(src.width / block), h = Math.floor(src.height / block);
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const sd = src.getContext('2d')!.getImageData(0, 0, src.width, src.height).data;
  const oc = out.getContext('2d')!, img = oc.createImageData(w, h), od = img.data;
  const step = block >= 8 ? 2 : 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const count = new Map<number, number>();
    let best = 0, bn = 0;
    for (let by = 0; by < block; by += step) for (let bx = 0; bx < block; bx += step) {
      const o = ((y * block + by) * src.width + x * block + bx) * 4;
      if (sd[o + 3] < 128) continue;
      const key = (sd[o] << 16) | (sd[o + 1] << 8) | sd[o + 2], n = (count.get(key) ?? 0) + 1;
      count.set(key, n); if (n > bn) { bn = n; best = key; }
    }
    const o = (y * w + x) * 4; od[o] = best >> 16; od[o + 1] = (best >> 8) & 255; od[o + 2] = best & 255; od[o + 3] = 255;
  }
  oc.putImageData(img, 0, 0);
  return out;
}

/** The back chevron on the map's top bar, drawn on whole pixels so it sits in the middle of its button (his note,
 *  Dec 30: the "‹" letter sat low and to one side in the iPhone app's font). */
export function BackChevron() {
  const px = [[3, 0], [4, 0], [2, 1], [3, 1], [1, 2], [2, 2], [0, 3], [1, 3], [0, 4], [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 7], [4, 7]];
  return (
    <svg className="backchev" width="10" height="16" viewBox="0 0 5 8" shapeRendering="crispEdges" aria-hidden="true">
      {px.map(([x, y]) => <rect key={`${x},${y}`} x={x} y={y} width="1" height="1" fill="currentColor" />)}
    </svg>
  );
}

// ---- the stick's sensitivity (his brother's note, Dec 30: "the joystick is too sensitive") ----
// Kept on this device, like the speaker button: it is about this phone's screen and thumb, not the account.
export type StickSense = 'low' | 'normal' | 'high';
const SENSE_KEY = 'mayfly_stick_v1';
/** low: the most thumb travel before you move or trot; normal (the default from 2.10.9): calmer than before;
 *  high: how the stick felt up to 2.10.8. dead: how far (of the full throw) before you move; throw: the full throw
 *  as a share of the stick's radius; trot: how far before a walk starts to speed up into a trot; turn: how far
 *  past the edge between two ways the thumb must go, in eighths of a turn, before the way changes. */
export const STICK_FEEL: Record<StickSense, { dead: number; throw: number; trot: number; turn: number }> = {
  low: { dead: 0.5, throw: 0.9, trot: 0.8, turn: 0.35 },
  normal: { dead: 0.4, throw: 0.8, trot: 0.65, turn: 0.25 },
  high: { dead: 0.25, throw: 0.62, trot: 0.25, turn: 0 },
};
export function stickSense(): StickSense {
  try { const v = localStorage.getItem(SENSE_KEY); if (v === 'low' || v === 'normal' || v === 'high') return v; } catch { /* ignore */ }
  return 'normal';
}
export function setStickSense(v: StickSense): void {
  try { localStorage.setItem(SENSE_KEY, v); } catch { /* ignore */ }
}
/** The way the stick points, keeping the way it already had until the thumb is clearly into the next one. */
export function moveWithHold(a: number, was: Move | null, turn: number): Move {
  const next = moveOfAngle(a);
  if (!was || next === was || turn <= 0) return next;
  const ways: Move[] = ['right', 'downright', 'down', 'downleft', 'left', 'upleft', 'up', 'upright'];
  const centre = ways.indexOf(was) * (Math.PI / 4);
  let off = Math.abs(a - centre) % (Math.PI * 2);
  if (off > Math.PI) off = Math.PI * 2 - off;
  // inside half an eighth plus the hold, it stays the way it was
  return off < (Math.PI / 8) * (1 + turn) ? was : next;
}
