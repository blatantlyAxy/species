// Writes the meadow tiles (one picture per season) and the deer as PNGs for the Godot test, using the same drawing
// code as the Phaser and PixiJS tests (proto/phaser/src/textures.ts), so all three show identical art.
// Run from proto/phaser:  npx tsx ../godot/tools/export-art.ts
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { paintDeer, paintTileset } from '../../phaser/src/textures';

class FakeCanvas {
  width = 0; height = 0; px = new Uint8ClampedArray(0);
  getContext() { return new FakeCtx(this); }
}
class FakeCtx {
  fillStyle = '#000';
  constructor(private c: FakeCanvas) {}
  private rgba(): [number, number, number, number] {
    const f = this.fillStyle.trim();
    if (f.startsWith('#')) {
      const h = f.length === 4 ? f.slice(1).split('').map((d) => d + d).join('') : f.slice(1);
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16), 255];
    }
    const m = f.match(/rgba?\(([^)]+)\)/)!;
    const [r, g, b, a = '1'] = m[1].split(',').map((v) => v.trim());
    return [+r, +g, +b, Math.round(+a * 255)];
  }
  private need() { if (this.c.px.length !== this.c.width * this.c.height * 4) this.c.px = new Uint8ClampedArray(this.c.width * this.c.height * 4); }
  clearRect() { this.need(); this.c.px.fill(0); }
  fillRect(x: number, y: number, w: number, h: number) {
    this.need();
    const [r, g, b, a] = this.rgba();
    for (let yy = Math.max(0, y); yy < Math.min(this.c.height, y + h); yy++) for (let xx = Math.max(0, x); xx < Math.min(this.c.width, x + w); xx++) {
      const i = (yy * this.c.width + xx) * 4, al = a / 255, ia = 1 - al, da = this.c.px[i + 3] / 255;
      this.c.px[i] = r * al + this.c.px[i] * ia; this.c.px[i + 1] = g * al + this.c.px[i + 1] * ia; this.c.px[i + 2] = b * al + this.c.px[i + 2] * ia;
      this.c.px[i + 3] = Math.round((al + da * ia) * 255);
    }
  }
}

function crc32(buf: Buffer) {
  let c = ~0;
  for (const b of buf) { c ^= b; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); }
  return ~c >>> 0;
}
function png(c: FakeCanvas): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
    return Buffer.concat([len, td, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(c.width, 0); ihdr.writeUInt32BE(c.height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const rows = Buffer.alloc((c.width * 4 + 1) * c.height);
  for (let y = 0; y < c.height; y++) Buffer.from(c.px.buffer, y * c.width * 4, c.width * 4).copy(rows, y * (c.width * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

const out = new URL('../art/', import.meta.url);
for (let season = 0; season < 4; season++) {
  const c = new FakeCanvas();
  paintTileset(c as unknown as HTMLCanvasElement, season);
  writeFileSync(new URL(`tiles_${season}.png`, out), png(c));
}
const d = new FakeCanvas();
paintDeer(d as unknown as HTMLCanvasElement);
writeFileSync(new URL('deer.png', out), png(d));
console.log('wrote art/tiles_0..3.png and art/deer.png');
