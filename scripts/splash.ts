// Writes public/splash-0.png: the splash's first frame (the valley before the stag trots in), the whole valley wide, which
// index.html shows at once, before the game's code has loaded (cropped to the phone's shape just as the splash is).
// Run after changing the splash or the valley picture: npm run splash.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { SPLASH_H, VALLEY_W as SPLASH_W, splashFrame } from '../src/ui/pixel/splash';
import { valleyPixels } from './pngread';

const CRC = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Buffer) => { let c = -1; for (const v of b) c = CRC[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type: string, data: Buffer) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const px = splashFrame(await valleyPixels(), SPLASH_W, 0);
const raw = Buffer.alloc((SPLASH_W * 3 + 1) * SPLASH_H);
for (let y = 0; y < SPLASH_H; y++) {
  raw[y * (SPLASH_W * 3 + 1)] = 0;
  for (let x = 0; x < SPLASH_W; x++) {
    const v = px[y * SPLASH_W + x]; const o = y * (SPLASH_W * 3 + 1) + 1 + x * 3;
    raw[o] = v & 255; raw[o + 1] = (v >>> 8) & 255; raw[o + 2] = (v >>> 16) & 255;
  }
}
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(SPLASH_W, 0); ihdr.writeUInt32BE(SPLASH_H, 4); ihdr[8] = 8; ihdr[9] = 2;
const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
writeFileSync('public/splash-0.png', png);
const top = px[0];
console.log(`public/splash-0.png ${SPLASH_W}x${SPLASH_H}, ${png.length} bytes; top colour #${[top & 255, (top >>> 8) & 255, (top >>> 16) & 255].map((c) => c.toString(16).padStart(2, '0')).join('')}`);
