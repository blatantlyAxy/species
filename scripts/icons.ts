// Draws the app icons from the game's own pixel art and writes them to public/. Run with: npm run icons
// A 32 by 32 picture (a deer in a spring meadow under a big sun) is scaled up with hard pixel edges.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { PAL, SPRITES } from '../src/ui/pixel/art';

const N = 32;
type RGBA = [number, number, number, number];
const hex = (h: string): RGBA => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16), 255];

/** The picture. `safe` keeps everything that matters inside the middle 80%, for maskable icons that get cropped to a circle. */
function picture(safe: boolean): RGBA[] {
  const px: RGBA[] = new Array(N * N).fill(hex('#8fd0f4'));
  const set = (x: number, y: number, c: string) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = hex(c); };
  const sky = ['#7cc4f2', '#8fd0f4', '#9dd6ee', '#acdce6', '#bde3d8', '#cbe9c9'];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) set(x, y, sky[Math.min(sky.length - 1, Math.floor(y / 4))]);
  // big sun behind the deer
  const [sx, sy, sr] = safe ? [16, 13, 8] : [16, 12, 9.5];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const d = Math.hypot(x + 0.5 - sx, y + 0.5 - sy);
    if (d < sr) set(x, y, d < sr - 2 ? '#fff0a0' : '#ffe27a');
  }
  // hills and ground
  const g0 = safe ? 24 : 25;
  for (let x = 0; x < N; x++) {
    const h = Math.round(2 + 1.5 * Math.sin(x / 5) + Math.sin(x / 2.3));
    for (let y = g0 - h; y < g0; y++) set(x, y, '#7fc27a');
    for (let y = g0; y < N; y++) set(x, y, y === g0 ? '#4e9a48' : '#6fbf5c');
    if (x % 4 === 1) { set(x, g0 + 3, '#4e9a48'); set(x + 1, g0 + 2, '#4e9a48'); }
    if (x % 7 === 3) set(x, g0 + 4, '#f6e36b');
    if (x % 9 === 5) set(x, g0 + 2, '#f2a2b0');
  }
  // the deer, standing on the grass
  const ox = 8; const oy = g0 - 15;
  SPRITES.deer.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) set(ox + x, oy + y, PAL[ch]); }));
  return px;
}

/** Scale up, and for a plain icon round the corners (outside them is transparent). */
function render(size: number, pic: RGBA[], round: boolean): Buffer {
  const out = Buffer.alloc(size * size * 4);
  const r = size * 0.18;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const c = pic[Math.floor((y * N) / size) * N + Math.floor((x * N) / size)];
    let a = c[3];
    if (round) {
      const cx = Math.min(Math.max(x + 0.5, r), size - r); const cy = Math.min(Math.max(y + 0.5, r), size - r);
      if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) > r) a = 0;
    }
    out.set([c[0], c[1], c[2], a], (y * size + x) * 4);
  }
  return out;
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (b: Buffer) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function chunk(type: string, data: Buffer) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size: number, rgba: Buffer): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const plain = picture(false);
const safe = picture(true);
const out = new URL('../public/', import.meta.url);
const files: [string, number, RGBA[], boolean][] = [
  ['favicon.png', 32, plain, true],
  ['icon-192.png', 192, plain, true],
  ['icon-512.png', 512, plain, true],
  ['apple-touch-icon.png', 180, plain, false], // iOS rounds the corners itself
  ['icon-maskable-512.png', 512, safe, false],
];
for (const [name, size, pic, round] of files) {
  writeFileSync(new URL(name, out), png(size, render(size, pic, round)));
  console.log('wrote', name);
}
