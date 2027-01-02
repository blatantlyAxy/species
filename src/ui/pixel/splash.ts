// 2.10.16 (his idea, Jan 2: "A deer trots from far left of the Taiga and greets the user once it's very close to the
// screen. And then quietly walks away to the far right."): the opening splash. The title's own valley (SpriteCook) is
// the Taiga. A stag (SpriteCook) trots in small from the far meadow on the left, facing you, splashes across the river
// and grows as it nears; close up it bows to you and looks up, and the Mayfly wordmark rises in the sky. Then it turns
// and walks away from you, seen from behind, into the distance on the right, and the splash fades into the title.
// (His note on the first version: "We want a front view while coming in and back view while going away".)
// About 5.5 seconds; a tap or a key skips it. With reduced motion it shows the stag close up for a moment.
//
// Everything is drawn on the valley's own pixel grid (one picture pixel to one splash pixel), the stag included, so it
// never looks finer or coarser than the ground it walks on. The first frame (the valley, no stag yet) is also a file,
// public/splash-0.png (npm run splash writes it), so the page shows it before the game's code has loaded.
import { SPLASH_DEER_BOWING, SPLASH_DEER_COMING, SPLASH_DEER_GOING, SPLASH_DEER_PAL, SPLASH_DEER_TURNING, type SplashPose } from './splashDeer';

/** the valley picture (src/ui/art/valley.png) */
export const VALLEY_W = 126;
export const VALLEY_H = 70;
/** The splash is as tall as a phone: the valley at the bottom, sky above it for the wordmark. */
export const SPLASH_H = 150;
/** the width on an iPhone (and the width of public/splash-0.png) */
export const SPLASH_W = 69;
const SKY_ROWS = SPLASH_H - VALLEY_H;
const SKY = '#8ac7da';

/** The splash's width for a screen: the phone's own shape, from a narrow phone up to the whole valley. */
export function splashWidth(vw: number, vh: number): number {
  if (!(vw > 0) || !(vh > 0)) return SPLASH_W;
  return Math.max(SPLASH_W, Math.min(VALLEY_W, Math.round((SPLASH_H * vw) / vh)));
}

// ---- the timeline (ms) ----
const T_IN = 250; // the empty valley first, as the still picture shows it
const T_NEAR = 2500; // the trot ends, close to you (his note: "maybe slow it a little as it comes in")
const T_LEAVE = 3650; // the walk away starts
const T_GONE = 5450;
const T_TURN = 200; // side on, turning away
export const SPLASH_MS = T_GONE;
/** when the wordmark rises (the greeting) */
export const SPLASH_LOGO_MS = T_NEAR;
/** a moment of the greeting, for the reduced-motion still and the tests */
export const SPLASH_GREET_MS = T_NEAR + 10;

// ---- the stag (SpriteCook, drawn at the valley's pixel size when it is closest: splashDeer.ts) ----
// facing you as it comes in and bows, seen from behind as it walks away (his note, Jan 2: "We want a front view while
// coming in and back view while going away")
const CH = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

const rgb = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return ((0xff << 24) | ((n & 0xff) << 16) | (((n >> 8) & 0xff) << 8) | ((n >> 16) & 0xff)) >>> 0;
};
const mix = (a: number, b: number, t: number): number => {
  const ch = (c: number, s: number) => (c >>> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return ((0xff << 24) | m(16) | m(8) | m(0)) >>> 0;
};
const INK = SPLASH_DEER_PAL.map(rgb);
const INK_AT = new Map([...CH].map((c, i) => [c, i]));
const SHADE = rgb('#1a1c2c');

// ---- where the stag is ----
// Perspective: a stag standing lower on the picture is nearer, so bigger. Its size (splash pixels per stag pixel)
// follows the valley row its feet stand on, from about 0.2 on the far meadow to exactly 1 close to you, where it is
// drawn pixel for pixel on the valley's grid.
const NEAR: Pt = [64, 66.9];
const HORIZON = 16.6;
const sizeAt = (feetY: number) => Math.max(0.18, Math.min(1, (feetY - HORIZON) / (NEAR[1] - HORIZON)));
type Pt = [number, number];
const bez = (p: Pt[], t: number): Pt => {
  const u = 1 - t;
  const a = u * u * u; const b = 3 * u * u * t; const c = 3 * u * t * t; const d = t * t * t;
  return [a * p[0][0] + b * p[1][0] + c * p[2][0] + d * p[3][0], a * p[0][1] + b * p[1][1] + c * p[2][1] + d * p[3][1]];
};
// In valley pixels (x of the stag's middle, y of its feet). The trot comes down the river's left bank, splashes across
// the water where it bends toward you, and stops on the near grass; the walk away fords back and goes off into the
// distance on the right, by the pines.
const trotPath = (cropX: number): Pt[] => [[cropX - 8, 27], [48, 30], [48, 54], NEAR];
const leavePath = (cropX: number, w: number): Pt[] => [NEAR, [70, 50], [88, 33], [cropX + w + 6, 29]];
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);
const easeIn = (t: number) => t * t * (3 - 2 * t) * 0.5 + t * t * 0.5;

const BOW_MS = [150, 150, 170, 230, 170, 150, 180]; // the bow's frames 1 to 7 (0 is the stag standing)
interface Pose { x: number; y: number; set: SplashPose; frame: number }
function pose(t: number, cropX: number, w: number): Pose | null {
  if (t < T_IN || t >= T_GONE) return null;
  if (t < T_NEAR) {
    const k = (t - T_IN) / (T_NEAR - T_IN);
    const [x, y] = bez(trotPath(cropX), easeOut(k) * 0.4 + k * 0.6);
    return { x, y, set: SPLASH_DEER_COMING, frame: Math.floor((t - T_IN) / 95) % SPLASH_DEER_COMING.frames.length };
  }
  if (t < T_LEAVE) {
    // the greeting: a slow bow, then it looks up at you and holds
    let g = t - T_NEAR - 120; let frame = 0;
    if (g >= 0) for (let i = 0; i < BOW_MS.length; i++) { frame = 1 + i; if (g < BOW_MS[i]) break; g -= BOW_MS[i]; }
    return { x: NEAR[0], y: NEAR[1], set: SPLASH_DEER_BOWING, frame };
  }
  // it turns side on for a moment, then walks away from you
  if (t < T_LEAVE + T_TURN) return { x: NEAR[0], y: NEAR[1], set: SPLASH_DEER_TURNING, frame: 0 };
  const k = (t - T_LEAVE - T_TURN) / (T_GONE - T_LEAVE - T_TURN);
  const [x, y] = bez(leavePath(cropX, w), easeIn(k));
  return { x, y, set: SPLASH_DEER_GOING, frame: Math.floor((t - T_LEAVE - T_TURN) / 140) % SPLASH_DEER_GOING.frames.length };
}

/**
 * The stag's frame at a size, on the splash grid: each splash pixel shows the colour most of its block of stag pixels
 * has, and is clear when most of the block is. At size 1 that is the frame itself.
 */
function shrink(set: SplashPose, frame: number, ow: number, oh: number): (number | -1)[] {
  const rows = set.frames[frame]; const DW = set.w; const DH = set.h;
  const out: (number | -1)[] = new Array(ow * oh).fill(-1);
  for (let Y = 0; Y < oh; Y++) for (let X = 0; X < ow; X++) {
    const ya = Math.floor((Y * DH) / oh); const yb = Math.max(ya + 1, Math.floor(((Y + 1) * DH) / oh));
    const xa = Math.floor((X * DW) / ow); const xb = Math.max(xa + 1, Math.floor(((X + 1) * DW) / ow));
    const count = new Map<number, number>(); let clear = 0; let all = 0;
    for (let y = ya; y < yb; y++) for (let x = xa; x < xb; x++) {
      all++;
      const c = rows[y][x];
      if (c === '.') { clear++; continue; }
      const i = INK_AT.get(c) ?? 0;
      count.set(i, (count.get(i) ?? 0) + 1);
    }
    if (clear * 2 > all) continue;
    let best = -1; let n = 0;
    for (const [i, k] of count) if (k > n) { best = i; n = k; }
    out[Y * ow + X] = best;
  }
  return out;
}

/**
 * One moment of the splash, as packed pixels (the canvas's byte order), `w` wide and SPLASH_H tall. `valley` is the
 * valley picture's pixels (VALLEY_W x VALLEY_H, same order). `t` is the time since the splash started, in ms.
 */
export function splashFrame(valley: Uint32Array, w: number, t: number): Uint32Array {
  const px = new Uint32Array(w * SPLASH_H);
  const cropX = Math.round((VALLEY_W - w) / 2);
  px.fill(rgb(SKY), 0, w * SKY_ROWS);
  for (let y = 0; y < VALLEY_H; y++) for (let x = 0; x < w; x++) px[(SKY_ROWS + y) * w + x] = valley[y * VALLEY_W + cropX + x];
  const p = pose(t, cropX, w);
  if (!p) return px;
  const s = sizeAt(p.y);
  const ow = Math.max(4, Math.round(p.set.w * s)); const oh = Math.max(4, Math.round(p.set.h * s));
  const feet = Math.round(SKY_ROWS + p.y);
  const mid = p.x - cropX;
  const left = Math.round(mid - ow / 2); const top = feet - oh;
  // a soft shadow under the feet
  const sw = Math.round(ow * 0.78); const sh = Math.max(1, Math.round(4 * s));
  const sx0 = Math.round(mid - sw / 2);
  for (let j = 0; j < sh; j++) for (let i = 0; i < sw; i++) {
    const X = sx0 + i; const Y = feet - Math.ceil(sh / 2) + j;
    const e = ((i + 0.5) / sw - 0.5) ** 2 * 4 + ((j + 0.5) / sh - 0.5) ** 2 * 4;
    if (e > 1 || X < 0 || X >= w || Y < 0 || Y >= SPLASH_H) continue;
    px[Y * w + X] = mix(px[Y * w + X], SHADE, 0.3);
  }
  const ink = shrink(p.set, p.frame, ow, oh);
  for (let Y = 0; Y < oh; Y++) {
    const yy = top + Y;
    if (yy < 0 || yy >= SPLASH_H) continue;
    for (let X = 0; X < ow; X++) {
      const i = ink[Y * ow + X]; const xx = left + X;
      if (i >= 0 && xx >= 0 && xx < w) px[yy * w + xx] = INK[i];
    }
  }
  // splashing through the river: hooves in the water sink under it, with foam and drops round them
  if (s >= 0.4) {
    const hoofW = Math.max(2, Math.round(5 * s)); const sink = Math.max(1, Math.round(2 * s));
    const FOAM = rgb('#f4f4f4'); const SPRAY = rgb('#c4e8f4');
    (p.set === SPLASH_DEER_GOING ? HOOVES_BACK : HOOVES_FRONT).forEach((f, n) => {
      const hx = Math.round(mid + f * ow);
      const vx = cropX + hx; const vy = Math.round(p.y) - 1;
      if (vx < 0 || vx >= VALLEY_W || vy < 0 || vy >= VALLEY_H || !isWater(valley[vy * VALLEY_W + vx])) return;
      for (let j = 0; j < sink; j++) for (let i = -hoofW; i <= hoofW; i++) {
        const X = hx + i; const Y = feet - 1 - j; const sy = p.y - 1 - j;
        if (X < 0 || X >= w || Y < 0) continue;
        const v = valley[Math.max(0, Math.round(sy)) * VALLEY_W + Math.min(VALLEY_W - 1, Math.max(0, cropX + X))];
        if (isWater(v)) px[Y * w + X] = v;
      }
      for (let i = -hoofW; i <= hoofW; i++) if ((i + n + Math.floor(t / 90)) % 3 !== 0) {
        const X = hx + i; const Y = feet - 1 - sink;
        if (X >= 0 && X < w && Y >= 0) px[Y * w + X] = FOAM;
      }
      const ph = (Math.floor(t / 70) + n * 2) % 5;
      for (const [dx, dy] of [[-hoofW - 1, ph % 3 + 1], [hoofW + 1, (ph + 1) % 3 + 1], [-1, ph + 2], [2, ((ph + 2) % 4) + 2]]) {
        const X = hx + Math.round(dx * Math.max(1, s)); const Y = feet - 1 - sink - Math.round(dy * Math.max(1, s));
        if (X >= 0 && X < w && Y >= 0) px[Y * w + X] = dy > 2 ? SPRAY : FOAM;
      }
    });
  }
  return px;
}

/** where the stag's four hooves are, across its width from its middle */
const HOOVES_FRONT = [-0.34, -0.16, 0.06, 0.2];
const HOOVES_BACK = [-0.2, -0.07, 0.07, 0.2];
const isWater = (v: number) => { const r = v & 255; const g = (v >>> 8) & 255; const b = (v >>> 16) & 255; return b > g + 10 && b > 150 && r < 200; };

/** The valley picture's pixels, read from its image (in the browser). */
function loadValley(url: string): Promise<Uint32Array> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const cv = document.createElement('canvas');
        cv.width = VALLEY_W; cv.height = VALLEY_H;
        const ctx = cv.getContext('2d');
        if (!ctx) { reject(new Error('no canvas')); return; }
        ctx.drawImage(img, 0, 0);
        resolve(new Uint32Array(ctx.getImageData(0, 0, VALLEY_W, VALLEY_H).data.buffer.slice(0)));
      } catch (e) { reject(e); }
    };
    img.onerror = () => reject(new Error('valley'));
    img.src = url;
  });
}

/**
 * Play the splash over the page, then fade it out and remove it. `host` is the #splash element from index.html.
 * Resolves when it is gone. Any error just removes it, so the splash can never keep the game from opening.
 */
export function playSplash(host: HTMLElement, reduced: boolean, valleyUrl: string, logoUrl?: string): Promise<void> {
  return new Promise((resolve) => {
    let done = false; let timer = 0; let raf = 0;
    let logo: HTMLImageElement | null = null;
    const finish = () => {
      if (done) return; done = true; window.clearTimeout(timer); cancelAnimationFrame(raf);
      host.classList.add('gone');
      for (const ev of ['pointerdown', 'keydown'] as const) window.removeEventListener(ev, finish, true);
      window.setTimeout(() => { host.remove(); resolve(); }, 450);
    };
    for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, finish, true);
    if (logoUrl) {
      logo = document.createElement('img');
      logo.src = logoUrl; logo.alt = ''; logo.className = `splashlogo${reduced ? ' still' : ''}`;
      host.appendChild(logo);
    }
    // never longer than this, whatever happens
    timer = window.setTimeout(finish, SPLASH_MS + 2500);
    loadValley(valleyUrl).then((valley) => {
      if (done) return;
      const w = splashWidth(window.innerWidth, window.innerHeight);
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = SPLASH_H; cv.className = 'splashcanvas';
      const ctx = cv.getContext('2d');
      if (!ctx) { finish(); return; }
      const img = ctx.createImageData(w, SPLASH_H);
      const show = (t: number) => { img.data.set(new Uint8ClampedArray(splashFrame(valley, w, t).buffer)); ctx.putImageData(img, 0, 0); };
      if (reduced) {
        show(SPLASH_GREET_MS);
        host.insertBefore(cv, logo);
        window.clearTimeout(timer); timer = window.setTimeout(finish, 1400);
        return;
      }
      show(0);
      host.insertBefore(cv, logo);
      const start = performance.now();
      const tick = (now: number) => {
        if (done) return;
        const t = now - start;
        if (t >= SPLASH_MS) { finish(); return; }
        if (logo && t >= SPLASH_LOGO_MS) logo.classList.add('up');
        try { show(t); } catch { finish(); return; }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    }).catch(() => finish());
  });
}
