// Writes src/ui/pixel/splashDeer.ts from the splash stag's SpriteCook sheets beside the title art (8 frames of 60 x 60
// each, made Jan 2 2027 after his note "We want a front view while coming in and back view while going away"):
// - splash-stag-front-trot.png: trotting toward you (from SpriteCook asset b0b9eed5-6234-40df-ac4c-b181b1b15a4b,
//   animation b5a7dd02-50d1-400c-9f3d-5593d2b24ef6)
// - splash-stag-front-bow.png: the bow to you (same asset, animation e2337dcd-04a3-42e7-a8e5-c21d6319092d)
// - splash-stag-back-walk.png: walking away, seen from behind (asset 1711fa3e-bf97-450a-a8a0-da28bc2b461a,
//   animation 3ef36016-1481-4afe-9d32-6d278df174c1)
// - splash-stag-side.png: side on, for the moment it turns away (asset d5a5cbaf-a97c-4472-b417-070f489e33b0,
//   animation 2a64c12f-2059-47fd-af6f-1f04ef8e68bb; 64 x 64 frames, only the first is used)
// Run after changing a sheet: npx tsx scripts/splashdeer.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { readPng } from './pngread';

const CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const F = 60;
const pal: string[] = []; const index = new Map<number, string>();
const hex = (v: number) => `#${[v & 255, (v >>> 8) & 255, (v >>> 16) & 255].map((c) => c.toString(16).padStart(2, '0')).join('')}`;

/** One pose: its sheets cut to one crop (so it never shifts between frames), feet on the bottom row. */
function pose(files: string[], F = 60) {
  const sheets = files.map((f) => readPng(readFileSync(`src/ui/art/${f}`)));
  let x0 = F; let x1 = 0; let y0 = F; let y1 = 0;
  for (const s of sheets) for (let f = 0; f < s.w / F; f++) for (let y = 0; y < F; y++) for (let x = 0; x < F; x++) {
    if (s.px[y * s.w + f * F + x] >>> 24 < 128) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const frames = sheets.map((s) => {
    const out: string[][] = [];
    for (let f = 0; f < s.w / F; f++) {
      const rows: string[] = [];
      for (let y = y0; y <= y1; y++) {
        let r = '';
        for (let x = x0; x <= x1; x++) {
          const v = s.px[y * s.w + f * F + x];
          if (v >>> 24 < 128) { r += '.'; continue; }
          const c = v & 0xffffff;
          if (!index.has(c)) { if (pal.length >= CHARS.length) throw new Error('too many colours'); index.set(c, CHARS[pal.length]); pal.push(hex(v)); }
          r += index.get(c);
        }
        rows.push(r);
      }
      out.push(rows);
    }
    return out;
  });
  return { w: x1 - x0 + 1, h: y1 - y0 + 1, frames };
}

const front = pose(['splash-stag-front-trot.png', 'splash-stag-front-bow.png']);
const back = pose(['splash-stag-back-walk.png']);
const side = pose(['splash-stag-side.png'], 64);
const out = `// Made by scripts/splashdeer.ts from the splash-stag-*.png sheets in src/ui/art (SpriteCook). Do not edit.
// The splash's stag, drawn at the valley picture's own pixel size, feet on the bottom row. Each row is one character a
// pixel: '.' is clear, any other is its place in SPLASH_DEER_PAL (0-9, then a-z, A-Z).
export interface SplashPose { w: number; h: number; frames: string[][] }
export const SPLASH_DEER_PAL: string[] = ${JSON.stringify(pal)};
/** facing you: the trot toward you (8 frames) */
export const SPLASH_DEER_COMING: SplashPose = ${JSON.stringify({ w: front.w, h: front.h, frames: front.frames[0] })};
/** facing you: the bow (8 frames, the last looking up at you) */
export const SPLASH_DEER_BOWING: SplashPose = ${JSON.stringify({ w: front.w, h: front.h, frames: front.frames[1] })};
/** side on, standing: the moment it turns from you to walk away */
export const SPLASH_DEER_TURNING: SplashPose = ${JSON.stringify({ w: side.w, h: side.h, frames: [side.frames[0][0]] })};
/** from behind: the walk away (8 frames) */
export const SPLASH_DEER_GOING: SplashPose = ${JSON.stringify({ w: back.w, h: back.h, frames: back.frames[0] })};
`;
writeFileSync('src/ui/pixel/splashDeer.ts', out);
console.log(`src/ui/pixel/splashDeer.ts front ${front.w}x${front.h}, back ${back.w}x${back.h}, side ${side.w}x${side.h}, ${pal.length} colours`);
