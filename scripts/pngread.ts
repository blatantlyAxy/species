// A small PNG reader for the scripts and tests (8-bit RGB or RGBA, not interlaced): the pixels packed as the canvas
// keeps them (one Uint32 per pixel, red in the low byte). The valley picture is read with it for the splash.
import { inflateSync } from 'node:zlib';

export function readPng(buf: Buffer): { w: number; h: number; px: Uint32Array } {
  if (!buf.subarray(1, 4).equals(Buffer.from('PNG'))) throw new Error('not a PNG');
  let o = 8; let w = 0; let h = 0; let type = 0; const idat: Buffer[] = [];
  while (o < buf.length) {
    const len = buf.readUInt32BE(o); const kind = buf.toString('latin1', o + 4, o + 8); const data = buf.subarray(o + 8, o + 8 + len);
    if (kind === 'IHDR') {
      w = data.readUInt32BE(0); h = data.readUInt32BE(4); type = data[9];
      if (data[8] !== 8 || (type !== 2 && type !== 6) || data[12] !== 0) throw new Error('only 8-bit RGB or RGBA PNGs');
    } else if (kind === 'IDAT') idat.push(data);
    else if (kind === 'IEND') break;
    o += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3; const stride = w * bpp;
  const raw = inflateSync(Buffer.concat(idat)); const out = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)]; const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0; const b = y > 0 ? out[(y - 1) * stride + x] : 0;
      const c = x >= bpp && y > 0 ? out[(y - 1) * stride + x - bpp] : 0;
      const p = a + b - c; const pa = Math.abs(p - a); const pb = Math.abs(p - b); const pc = Math.abs(p - c);
      const pred = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
      out[y * stride + x] = (line[x] + pred) & 255;
    }
  }
  const px = new Uint32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const r = out[i * bpp]; const g = out[i * bpp + 1]; const bl = out[i * bpp + 2]; const al = bpp === 4 ? out[i * bpp + 3] : 255;
    px[i] = ((al << 24) | (bl << 16) | (g << 8) | r) >>> 0;
  }
  return { w, h, px };
}

/** the valley picture (src/ui/art/valley.png) as pixels */
export async function valleyPixels(): Promise<Uint32Array> {
  const { readFileSync } = await import('node:fs');
  return readPng(readFileSync(new URL('../src/ui/art/valley.png', import.meta.url))).px;
}
