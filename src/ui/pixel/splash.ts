// 2.8.0 polish (his ask, Dec 26: "a more fullscreen appearance... a deer and a wolf face off. And then open the app"):
// the opening splash. A deer walks in from the left and a wolf from the right on the spring meadow, MAYFLY fades
// in above them, the wolf crouches, both lunge with a white flash, and the splash fades into the title screen.
// About 3.4 seconds; a tap or a key skips it. With reduced motion it shows the face-off still for a moment.
//
// The first frame (the meadow, no animals yet) is also a file, public/splash-0.png (npm run splash writes it), so
// the page shows it before the game's code has loaded instead of a blank screen.
import { GROUND_Y, PAL, SCENE_H, SCENE_W, SKY_MAX, SPRITES, SPRITE_PX, drawScene } from './art';
import type { SceneSpec, SpriteId } from './art';
import { pixelRuns, pixelTextWidth } from './PixelText';

/** The splash picture is the middle of the scene, cut tall like a phone, so the two animals are big. */
export const SPLASH_W = 104;
export const SPLASH_H = 224;
const CROP_X = 28;
export const SPLASH_FRAMES = 34;
export const SPLASH_FRAME_MS = 100;

const sky = Math.min(SKY_MAX, SPLASH_H - SCENE_H + 8);
const base: Omit<SceneSpec, 'frame'> = { biome: 'meadow', season: 0, place: 'Clover Field', player: 'deer', hidePlayer: true } as Omit<SceneSpec, 'frame'>;
const backs: Uint32Array[] = [];

function back(frame: number): Uint32Array {
  const k = frame % 2;
  if (!backs[k]) {
    const full = drawScene({ ...base, frame: k } as SceneSpec, sky);
    const out = new Uint32Array(SPLASH_W * SPLASH_H);
    const top = full.h - SPLASH_H;
    for (let y = 0; y < SPLASH_H; y++) for (let x = 0; x < SPLASH_W; x++) out[y * SPLASH_W + x] = full.px[(top + y) * full.w + CROP_X + x];
    backs[k] = out;
  }
  return backs[k];
}

const rgb = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return ((0xff << 24) | ((n & 0xff) << 16) | (((n >> 8) & 0xff) << 8) | ((n >> 16) & 0xff)) >>> 0;
};
const mix = (a: number, b: number, t: number): number => {
  const ch = (c: number, s: number) => (c >>> s) & 0xff;
  const m = (s: number) => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t) << s;
  return ((0xff << 24) | m(16) | m(8) | m(0)) >>> 0;
};

function sprite(px: Uint32Array, id: SpriteId, x0: number, y0: number, flip: boolean) {
  const rows = SPRITES[id];
  for (let j = 0; j < rows.length; j++) for (let i = 0; i < rows[j].length; i++) {
    const ch = rows[j][flip ? rows[j].length - 1 - i : i];
    if (ch === '.') continue;
    const c = rgb(PAL[ch]);
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      const X = Math.round(x0) + i * 2 + dx; const Y = Math.round(y0) + j * 2 + dy;
      if (X >= 0 && X < SPLASH_W && Y >= 0 && Y < SPLASH_H) px[Y * SPLASH_W + X] = c;
    }
  }
}

function shadow(px: Uint32Array, x0: number, y: number) {
  const c = rgb('#1a1c2c');
  for (let i = 4; i < 28; i++) for (let j = 0; j < 2; j++) {
    const X = Math.round(x0) + i;
    if (X >= 0 && X < SPLASH_W) px[(y + j) * SPLASH_W + X] = c;
  }
}

function wordmark(px: Uint32Array, alpha: number) {
  if (alpha <= 0) return;
  const runs = pixelRuns('Mayfly');
  const s = 2; const w = (pixelTextWidth('Mayfly') + 1) * s;
  const x0 = Math.round((SPLASH_W - w) / 2); const y0 = 34;
  const ink = rgb('#ffd34e'); const dark = rgb('#0c0e15');
  const put = (x: number, y: number, c: number) => {
    if (x < 0 || x >= SPLASH_W || y < 0 || y >= SPLASH_H) return;
    const i = y * SPLASH_W + x; px[i] = alpha >= 1 ? c : mix(px[i], c, alpha);
  };
  for (const [ox, oy, c] of [[1, 1, dark], [0, 0, ink]] as const) {
    for (const [rx, ry, l] of runs) for (let k = 0; k < l * s; k++) for (let d = 0; d < s; d++) put(x0 + (rx + ox) * s + k, y0 + (ry + oy) * s + d, c);
  }
}

/** 3.0 screens (his ask, Dec 27): the SpriteCook Mayfly wordmark shows over the splash in place of the drawn one. */
let splashLogo = false;

/**
 * One frame of the splash, as packed pixels (the canvas's byte order). Frames 0 to 9: both walk in; 10 to 21: the
 * stare (the wolf crouches from 16); 22 to 24: the lunge, with a flash on 23; 25 on: they settle back.
 */
export function splashFrame(f: number): Uint32Array {
  const px = back(f).slice();
  const t = Math.min(1, f / 9); const ease = 1 - (1 - t) * (1 - t);
  let dx = -SPRITE_PX + (34 - CROP_X + SPRITE_PX) * ease;
  let wx = SPLASH_W + (94 - CROP_X - SPLASH_W) * ease;
  if (f >= 22 && f <= 24) { dx += (f - 21) * 3; wx -= (f - 21) * 3; }
  if (f > 24) { const back = 9 - Math.min(9, (f - 24) * 3); dx += back; wx -= back; }
  const groundY = SPLASH_H - (SCENE_H - GROUND_Y);
  const bob = f % 2;
  if (f > 0) {
    shadow(px, dx, groundY - 1); shadow(px, wx, groundY - 1);
    sprite(px, f < 10 && f % 2 ? 'deer_run' : 'deer', dx, groundY - SPRITE_PX - bob, false);
    sprite(px, f >= 16 && f <= 24 ? 'wolf_crouch' : 'wolf', wx, groundY - SPRITE_PX - (f < 16 ? bob : 0), true);
  }
  if (!splashLogo) wordmark(px, Math.max(0, Math.min(1, (f - 4) / 5)));
  if (f === 23) { const w = rgb('#ffffff'); for (let i = 0; i < px.length; i++) px[i] = mix(px[i], w, 0.55); }
  return px;
}

/**
 * Play the splash over the page, then fade it out and remove it. `host` is the #splash element from index.html.
 * Resolves when it is gone. Any error just removes it, so the splash can never keep the game from opening.
 */
export function playSplash(host: HTMLElement, reduced: boolean, logoUrl?: string): Promise<void> {
  return new Promise((resolve) => {
    if (logoUrl) {
      splashLogo = true;
      const logo = document.createElement('img');
      logo.src = logoUrl; logo.alt = ''; logo.className = `splashlogo${reduced ? ' still' : ''}`;
      host.appendChild(logo);
    }
    let done = false; let timer = 0;
    const finish = () => {
      if (done) return; done = true; window.clearTimeout(timer);
      host.classList.add('gone');
      for (const ev of ['pointerdown', 'keydown'] as const) window.removeEventListener(ev, finish, true);
      window.setTimeout(() => { host.remove(); resolve(); }, 450);
    };
    try {
      const cv = document.createElement('canvas');
      cv.width = SPLASH_W; cv.height = SPLASH_H; cv.className = 'splashcanvas';
      const ctx = cv.getContext('2d');
      if (!ctx) { finish(); return; }
      const img = ctx.createImageData(SPLASH_W, SPLASH_H);
      const show = (f: number) => { img.data.set(new Uint8ClampedArray(splashFrame(f).buffer)); ctx.putImageData(img, 0, 0); };
      show(reduced ? 20 : 0);
      host.insertBefore(cv, host.querySelector('.splashlogo'));
      for (const ev of ['pointerdown', 'keydown'] as const) window.addEventListener(ev, finish, true);
      if (reduced) { timer = window.setTimeout(finish, 1200); return; }
      let f = 0;
      const step = () => {
        f += 1;
        if (f >= SPLASH_FRAMES) { finish(); return; }
        try { show(f); } catch { finish(); return; }
        timer = window.setTimeout(step, SPLASH_FRAME_MS);
      };
      timer = window.setTimeout(step, SPLASH_FRAME_MS);
    } catch {
      finish();
    }
  });
}
