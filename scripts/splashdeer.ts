// Writes src/ui/pixel/splashDeer.ts from the splash stag's two SpriteCook sheets beside the title art:
// src/ui/art/splash-stag-trot.png and splash-stag-bow.png (8 frames of 64 x 64 each, made Jan 2 2027 from SpriteCook
// asset d5a5cbaf-a97c-4472-b417-070f489e33b0: trot 2a64c12f-2059-47fd-af6f-1f04ef8e68bb, bow 1f3cdb5d-2d6e-4684-bca6-39c105292100).
// Run after changing either sheet: npx tsx scripts/splashdeer.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { readPng } from './pngread';

const CHARS = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';
const sheets = { trot: 'src/ui/art/splash-stag-trot.png', bow: 'src/ui/art/splash-stag-bow.png' } as const;
const FW = 64; const FH = 64;
const read = Object.fromEntries(Object.entries(sheets).map(([k, f]) => [k, readPng(readFileSync(f))])) as Record<keyof typeof sheets, ReturnType<typeof readPng>>;
// one crop for every frame, so the stag never shifts between frames
let x0 = FW; let x1 = 0; let y0 = FH;
for (const s of Object.values(read)) {
  for (let f = 0; f < s.w / FW; f++) for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    if (s.px[y * s.w + f * FW + x] >>> 24 < 128) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y);
  }
}
const w = x1 - x0 + 1; const h = FH - y0;
const pal: string[] = []; const index = new Map<number, string>();
const hex = (v: number) => `#${[v & 255, (v >>> 8) & 255, (v >>> 16) & 255].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
const frames: Record<string, string[][]> = {};
for (const [k, s] of Object.entries(read)) {
  frames[k] = [];
  for (let f = 0; f < s.w / FW; f++) {
    const rows: string[] = [];
    for (let y = y0; y < FH; y++) {
      let r = '';
      for (let x = x0; x <= x1; x++) {
        const v = s.px[y * s.w + f * FW + x];
        if (v >>> 24 < 128) { r += '.'; continue; }
        const c = v & 0xffffff;
        if (!index.has(c)) { if (pal.length >= CHARS.length) throw new Error('too many colours'); index.set(c, CHARS[pal.length]); pal.push(hex(v)); }
        r += index.get(c);
      }
      rows.push(r);
    }
    frames[k].push(rows);
  }
}
const out = `// Made by scripts/splashdeer.ts from src/ui/art/splash-stag-trot.png and splash-stag-bow.png (SpriteCook). Do not edit.
// The splash's stag, drawn at the valley picture's own pixel size: ${w} x ${h}, feet on the bottom row.
// Each row is one character a pixel: '.' is clear, any other is its place in SPLASH_DEER_PAL (0-9, then a-z, A-Z).
export const SPLASH_DEER_W = ${w};
export const SPLASH_DEER_H = ${h};
export const SPLASH_DEER_PAL: string[] = ${JSON.stringify(pal)};
export const SPLASH_DEER_TROT: string[][] = ${JSON.stringify(frames.trot)};
export const SPLASH_DEER_BOW: string[][] = ${JSON.stringify(frames.bow)};
`;
writeFileSync('src/ui/pixel/splashDeer.ts', out);
console.log(`src/ui/pixel/splashDeer.ts ${w}x${h}, ${pal.length} colours, ${frames.trot.length}+${frames.bow.length} frames`);
