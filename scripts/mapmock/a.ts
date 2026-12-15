// Mockup A: a tile-style pixel map in Mayfly's own palette (what an overworld pack would give us), portrait for phones.
import { SPRITES, PAL, groundLook } from '/home/claude/species/src/ui/pixel/art';
import { GLYPHS } from '/home/claude/species/src/ui/pixel/PixelText';
import { writePng } from './png';

type Biome = 'meadow' | 'forest' | 'river' | 'highlands';
const W = 184; const MAPH = 232; const H = 266;
const hex = (s: string) => parseInt(s.slice(1), 16);
const mix = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16)); const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const shade = (c: number, t: number) => {
  const r = (c >> 16) & 255; const g = (c >> 8) & 255; const b = c & 255;
  return (Math.round(r * t) << 16) | (Math.round(g * t) << 8) | Math.round(b * t);
};
function h2(x: number, y: number, s: number) {
  let h = (x * 374761393 + y * 668265263 + s * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x: number, y: number, s: number) {
  const xi = Math.floor(x); const yi = Math.floor(y); const xf = x - xi; const yf = y - yi;
  const sm = (t: number) => t * t * (3 - 2 * t);
  const a = h2(xi, yi, s); const b = h2(xi + 1, yi, s); const c = h2(xi, yi + 1, s); const d = h2(xi + 1, yi + 1, s);
  const u = sm(xf); const v = sm(yf);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

interface Place { id: string; name: string; biome: Biome; style: string; x: number; y: number; food: number; cover: boolean }
const P: Place[] = [
  { id: 'open_meadow', name: 'Open Meadow', biome: 'meadow', style: 'grass', x: 34, y: 50, food: 3, cover: false },
  { id: 'clover_field', name: 'Clover Field', biome: 'meadow', style: 'clover', x: 56, y: 74, food: 3, cover: true },
  { id: 'birch_edge', name: 'Birch Edge', biome: 'forest', style: 'birch', x: 58, y: 42, food: 2, cover: true },
  { id: 'deep_pines', name: 'Deep Pines', biome: 'forest', style: 'pines', x: 74, y: 34, food: 1, cover: true },
  { id: 'shallow_ford', name: 'Shallow Ford', biome: 'river', style: 'ford', x: 12, y: 60, food: 2, cover: false },
  { id: 'reed_bank', name: 'Reed Bank', biome: 'river', style: 'reeds', x: 30, y: 88, food: 2, cover: true },
  { id: 'windy_ridge', name: 'Windy Ridge', biome: 'highlands', style: 'ridge', x: 56, y: 10, food: 1, cover: false },
  { id: 'sheltered_glen', name: 'Sheltered Glen', biome: 'highlands', style: 'glen', x: 90, y: 12, food: 2, cover: true },
];
const PATHS: [string, string][] = [
  ['open_meadow', 'clover_field'], ['open_meadow', 'birch_edge'], ['open_meadow', 'shallow_ford'],
  ['clover_field', 'birch_edge'], ['shallow_ford', 'reed_bank'], ['clover_field', 'reed_bank'],
  ['birch_edge', 'deep_pines'], ['deep_pines', 'windy_ridge'], ['windy_ridge', 'sheltered_glen'], ['deep_pines', 'sheltered_glen'],
];
// Portrait positions, laid out for a phone (the engine's x/y are landscape)
const POS: Record<string, [number, number]> = {
  windy_ridge: [74, 50], sheltered_glen: [150, 24], deep_pines: [142, 78], birch_edge: [118, 124],
  open_meadow: [52, 100], shallow_ford: [34, 150], clover_field: [124, 172], reed_bank: [62, 202],
};
const site = (p: Place) => POS[p.id] as readonly [number, number];
const byId = Object.fromEntries(P.map((p) => [p.id, p]));
const RIVER: [number, number][] = [[8, -4], [14, 50], [22, 105], [34, 150], [44, 176], [51, 197], [54, 215], [57, 236]];
function segD(px: number, py: number, a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
const riverD = (x: number, y: number) => { let d = 1e9; for (let i = 1; i < RIVER.length; i++) d = Math.min(d, segD(x, y, RIVER[i - 1], RIVER[i])); return d; };

export function render(out: string, opts: { season: number; here: string; known: string[]; danger: Record<string, 'calm' | 'wary' | 'dangerous'> }) {
  const { season } = opts; const winter = season === 3; const autumn = season === 2;
  const px = new Uint32Array(W * H);
  const set = (x: number, y: number, c: number) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
  const rect = (x: number, y: number, w: number, h: number, c: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
  const K = hex(PAL.k);
  const sprite = (rows: string[], x: number, y: number, flip = false) => rows.forEach((r, j) => [...r].forEach((ch, i) => {
    if (ch !== '.' && PAL[ch]) set(x + (flip ? r.length - 1 - i : i), y + j, hex(PAL[ch]));
  }));
  const text = (s: string, x: number, y: number, c: number) => {
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = GLYPHS[ch];
      if (!g) { cx += 4; continue; }
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (g[j * 5 + i] === '#') set(cx + i, y + j, c);
      cx += 6;
    }
    return cx - x - 1;
  };
  const tw = (s: string) => [...s.toUpperCase()].reduce((w, ch) => w + (GLYPHS[ch] ? 6 : 4), 0) - 1;

  // 1. which place owns each pixel: nearest site, with wobbly borders
  const own = new Int8Array(W * MAPH);
  for (let y = 0; y < MAPH; y++) for (let x = 0; x < W; x++) {
    let best = 0; let bd = 1e9;
    P.forEach((p, i) => {
      const [sx, sy] = site(p);
      const d = Math.hypot(x - sx, y - sy) + 9 * vnoise(x / 11, y / 11, i + 3);
      if (d < bd) { bd = d; best = i; }
    });
    own[y * W + x] = best;
  }
  // 2. ground
  const look = (p: Place) => {
    const g = groundLook(p.biome, season);
    let light = g.light; let dark = g.dark;
    if (p.style === 'ridge') { light = winter ? '#dfe4ec' : mix(g.light, '#a3a6ad', 0.55); dark = winter ? '#aab3c2' : '#6c707a'; }
    if (p.style === 'pines' && !winter) light = mix(g.light, g.dark, 0.35);
    if (p.style === 'clover' && !winter) light = mix(g.light, '#8fd06a', 0.25);
    if (p.style === 'glen') { const f = groundLook('forest', season); light = winter ? '#e3e9f0' : mix(g.light, f.light, 0.6); dark = winter ? '#9fb0bf' : mix(g.dark, f.dark, 0.6); }
    return { light: hex(light), dark: hex(dark), accent: hex(g.accent) };
  };
  const looks = P.map(look);
  for (let y = 0; y < MAPH; y++) for (let x = 0; x < W; x++) {
    const i = own[y * W + x]; const c = looks[i];
    const n = h2(x, y, 7);
    const v = vnoise(x / 6, y / 6, 11);
    let col = c.light;
    if (v > 0.68) col = shade(c.light, 0.93);
    if (n < 0.05) col = c.dark;
    set(x, y, col);
  }
  // borders between places: a darker seam
  for (let y = 0; y < MAPH - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = own[y * W + x];
    if (a !== own[y * W + x + 1] || a !== own[(y + 1) * W + x]) set(x, y, shade(px[y * W + x], 0.72));
  }
  // 3. river
  const water = hex(winter ? '#b9d8ee' : '#4f9fd8'); const deep = hex('#24506e'); const glint = hex(winter ? '#f2f8fd' : '#9fd6f6');
  for (let y = 0; y < MAPH; y++) for (let x = 0; x < W; x++) {
    const d = riverD(x, y);
    if (d < 4.6) set(x, y, d > 3.6 ? deep : (h2(x >> 1, y, 5) < 0.08 ? glint : water));
  }
  // stepping stones at the ford
  { const [fx, fy] = site(byId.shallow_ford); [[-5, 5], [-1, 7], [3, 9]].forEach(([dx, dy]) => { rect(fx + dx, fy + dy, 3, 2, hex('#c9c4b4')); rect(fx + dx, fy + dy + 2, 3, 1, hex('#566178')); }); }

  // 4. decorations, on a jittered grid, kept off markers, labels, paths and water
  const segs = PATHS.map(([a, b]) => [site(byId[a]), site(byId[b])] as const);
  const free = (x: number, y: number, r: number) => {
    if (riverD(x, y) < 6 + r) return false;
    for (const [a, b] of segs) if (segD(x, y, a as [number, number], b as [number, number]) < 3 + r) return false;
    for (const p of P) { const [sx, sy] = site(p); if (Math.abs(x - sx) < 40 && y > sy - 14 && y < sy + 20) { if (Math.hypot(x - sx, y - sy) < 12 + r || (Math.abs(x - sx) < tw(p.name) / 2 + 4 && y > sy + 5 && y < sy + 19)) return false; } }
    return true;
  };
  const leaf = (i: number) => hex(winter ? '#eef2f8' : autumn ? (i % 2 ? '#e0a040' : '#c86a2a') : i % 2 ? '#8acb6a' : '#6fb45a');
  const draw: (() => void)[] = [];
  for (let gy = 0; gy < MAPH; gy += 7) for (let gx = 0; gx < W; gx += 7) {
    const x = gx + Math.floor(h2(gx, gy, 1) * 6); const y = gy + Math.floor(h2(gx, gy, 2) * 6);
    if (y >= MAPH - 2) continue;
    const p = P[own[y * W + x]]; const c = looks[own[y * W + x]]; const r = h2(gx, gy, 3);
    const tuft = () => { set(x, y, c.dark); set(x + 1, y - 1, c.dark); set(x + 2, y, c.dark); };
    switch (p.style) {
      case 'grass': if (r < 0.55 && free(x, y, 0)) draw.push(r < 0.12 && !winter ? () => { set(x, y, c.accent); set(x + 1, y, c.accent); } : tuft); break;
      case 'clover': if (r < 0.7 && free(x, y, 0)) draw.push(() => { if (winter) { set(x, y, hex('#c3ccdc')); return; } set(x, y, c.dark); set(x + 2, y, c.dark); set(x + 1, y - 1, c.dark); set(x + 1, y, hex(r < 0.3 ? (autumn ? '#f6e0a0' : PAL.p) : PAL.w)); }); break;
      case 'birch': if (r < 0.75 && free(x, y, 3)) draw.push(() => { rect(x, y - 4, 1, 5, hex(PAL.w)); set(x, y - 2, K); const l = leaf(gx + gy); rect(x - 2, y - 8, 5, 4, l); rect(x - 1, y - 9, 3, 1, l); set(x - 2, y - 5, shade(l, 0.7)); set(x + 2, y - 5, shade(l, 0.7)); }); break;
      case 'pines': if (r < 0.85 && free(x, y, 3)) draw.push(() => { const g = hex(autumn ? '#2f5a38' : '#25503a'); for (let j = 0; j < 7; j++) { const half = Math.floor(j / 2) + 1; rect(x - half + 1, y - 8 + j, half * 2 - 1, 1, g); set(x + half - 1, y - 8 + j, shade(g, 0.7)); if (winter && j < 3) rect(x - half + 1, y - 8 + j, half, 1, hex('#f4f6fa')); } rect(x, y - 1, 1, 2, hex(PAL.B)); }); break;
      case 'ford': case 'reeds':
        if (riverD(x, y) < 12 && riverD(x, y) > 5.5 && r < 0.9 && free(x, y, -5)) draw.push(() => { const s = hex(winter ? '#a89a70' : '#3f7e3a'); rect(x, y - 4, 1, 5, s); rect(x, y - 5, 1, 2, hex(PAL.B)); if (r < 0.5) { rect(x + 2, y - 3, 1, 4, s); set(x + 2, y - 4, hex(PAL.B)); } });
        else if (r < 0.4 && free(x, y, 0)) draw.push(r < 0.1 ? () => { rect(x, y, 3, 2, hex(winter ? '#c9d0dc' : '#8a8e98')); rect(x, y + 2, 3, 1, hex(PAL.D)); } : tuft);
        break;
      case 'ridge': if (r < 0.32 && free(x, y, 6) && gx % 14 === 0) draw.push(() => { const g = hex(winter ? '#b8c2d2' : '#7b808c'); for (let j = 0; j < 10; j++) { rect(x - j, y - 10 + j, j * 2 + 1, 1, g); rect(x + 1, y - 10 + j, j, 1, shade(g, 0.8)); if (j < 3) rect(x - j, y - 10 + j, j * 2 + 1, 1, hex('#f6f8fb')); } rect(x - 9, y, 19, 1, hex(PAL.D)); });
        else if (r < 0.6 && free(x, y, 0)) draw.push(() => { rect(x, y, 3, 2, hex(winter ? '#c9d0dc' : '#8a8e98')); rect(x, y + 2, 3, 1, hex(PAL.D)); }); break;
      case 'glen': if (r < 0.3 && free(x, y, 3)) draw.push(() => { const g = hex('#25503a'); for (let j = 0; j < 7; j++) { const half = Math.floor(j / 2) + 1; rect(x - half + 1, y - 8 + j, half * 2 - 1, 1, g); if (winter && j < 3) rect(x - half + 1, y - 8 + j, half, 1, hex('#f4f6fa')); } rect(x, y - 1, 1, 2, hex(PAL.B)); });
        else if (r < 0.65 && free(x, y, 0)) draw.push(tuft); break;
    }
  }
  // sort by y so lower things overlap higher ones
  draw.forEach((d) => d());
  if (winter) for (let y = 0; y < MAPH; y++) for (let x = 0; x < W; x++) if (h2(x, y, 99) < 0.012 && riverD(x, y) > 5) set(x, y, hex(PAL.w));

  // 5. paths: dotted earth trail
  for (const [a, b] of segs) {
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (let t = 0; t <= len; t += 1) {
      const x = a[0] + (b[0] - a[0]) * (t / len); const y = a[1] + (b[1] - a[1]) * (t / len);
      if (Math.hypot(x - a[0], y - a[1]) < 7 || Math.hypot(x - b[0], y - b[1]) < 7) continue;
      if (Math.floor(t) % 4 < 2) { rect(x, y, 2, 2, hex(winter ? '#b0703f' : PAL.t)); set(x, y + 2, shade(hex(PAL.B), 1)); set(x + 1, y + 2, hex(PAL.B)); }
    }
  }

  // 6. fog over places you have not seen: soft clouds, clearly not land
  const known = new Set(opts.known);
  const cloud1 = hex('#6a73a0'); const cloud2 = hex('#4a5278'); const cloud3 = hex('#8a93bd');
  for (let y = 0; y < MAPH; y++) for (let x = 0; x < W; x++) {
    const i = own[y * W + x]; if (known.has(P[i].id)) continue;
    // fade a few pixels into known land so the edge is soft
    const v = vnoise(x / 9, y / 7, 21) * 0.7 + vnoise(x / 4, y / 4, 22) * 0.3;
    set(x, y, v > 0.62 ? cloud3 : v > 0.42 ? cloud1 : cloud2);
  }
  for (let y = 0; y < MAPH; y++) for (let x = 0; x < W; x++) {
    const i = own[y * W + x]; if (!known.has(P[i].id)) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
      const nx = x + dx; const ny = y + dy; if (nx < 0 || ny < 0 || nx >= W || ny >= MAPH) continue;
      if (!known.has(P[own[ny * W + nx]].id) && h2(x, y, 31) < (Math.abs(dx) + Math.abs(dy) === 1 ? 0.7 : 0.35)) { set(x, y, hex('#2b3048')); break; }
    }
  }

  // 7. markers and labels
  const hereP = byId[opts.here];
  const adj = new Set(PATHS.filter(([a, b]) => a === hereP.id || b === hereP.id).map(([a, b]) => (a === hereP.id ? b : a)));
  const DC = { calm: hex('#4e9a48'), wary: hex(PAL.y), dangerous: hex(PAL.r) };
  const circle = (cx: number, cy: number, r: number, c: number, ring = false) => {
    for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) {
      const d = Math.hypot(x, y);
      if (ring ? d <= r + 0.5 && d > r - 0.5 : d <= r + 0.3) set(cx + x, cy + y, c);
    }
  };
  const seed = (x: number, y: number) => { rect(x + 1, y, 2, 1, hex(PAL.t)); rect(x, y + 1, 4, 3, hex(PAL.t)); rect(x + 1, y + 4, 2, 1, hex(PAL.t)); set(x + 3, y + 2, hex(PAL.b)); set(x + 2, y + 3, hex(PAL.b)); };
  const nest = (x: number, y: number) => { set(x + 1, y + 1, hex(PAL.w)); set(x + 3, y + 1, hex(PAL.w)); rect(x, y + 2, 5, 1, hex(PAL.b)); rect(x + 1, y + 3, 3, 1, hex(PAL.B)); set(x, y + 3, hex(PAL.B)); set(x + 4, y + 3, hex(PAL.B)); };
  for (const p of P) {
    const [x, y] = site(p);
    const isKnown = known.has(p.id); const isHere = p.id === hereP.id; const go = adj.has(p.id);
    if (go) { circle(x, y, 8, hex(PAL.y), true); circle(x, y, 9, K, true); }
    circle(x, y, 5, K);
    circle(x, y, 4, isKnown ? DC[opts.danger[p.id] ?? 'calm'] : hex(PAL.D));
    if (!isKnown) text('?', x - 2, y - 3, hex(PAL.w));
    else if (opts.danger[p.id] === 'dangerous' || opts.danger[p.id] === 'wary') text('!', x - 2, y - 3, K);
    else { rect(x - 1, y - 2, 3, 1, shade(DC.calm, 1.35)); }
    if (isKnown) {
      // name plate with food and cover icons on it
      const label = p.name;
      const icons = 6 * p.food + (p.cover ? 7 : 0);
      const w = tw(label) + 4 + 3 + icons;
      let lx = Math.round(x - w / 2); lx = Math.max(1, Math.min(W - w - 1, lx));
      const ly = y + 8;
      rect(lx - 1, ly - 1, w + 2, 11, K); rect(lx, ly, w, 9, hex('#12141d'));
      text(label, lx + 2, ly + 1, isHere ? hex(PAL.y) : hex(PAL.w));
      let ix = lx + 2 + tw(label) + 3;
      for (let k = 0; k < p.food; k++) { seed(ix, ly + 2); ix += 6; }
      if (p.cover) nest(ix, ly + 2);
    }
  }
  // the player's animal stands on its place
  { const [x, y] = site(hereP); sprite(SPRITES.mouse.slice(5), x - 8, y - 15); }

  // 8. legend
  rect(0, MAPH, W, H - MAPH, hex('#0f111a')); rect(0, MAPH, W, 1, hex('#3a4060'));
  let lx = 4; const ly1 = MAPH + 5; const ly2 = MAPH + 19;
  const dot = (c: number) => { circle(lx + 3, ly1 + 3, 3, K); circle(lx + 3, ly1 + 3, 2, c); lx += 9; };
  dot(DC.calm); lx += text('Safe', lx, ly1, hex(PAL.g)) + 7;
  dot(DC.wary); lx += text('Wary', lx, ly1, hex(PAL.g)) + 7;
  dot(DC.dangerous); lx += text('Danger', lx, ly1, hex(PAL.g)) + 7;
  lx = 4; seed(lx, ly2 + 1); lx += 7; lx += text('Food', lx, ly2, hex(PAL.g)) + 7;
  nest(lx, ly2 + 1); lx += 7; lx += text('Cover', lx, ly2, hex(PAL.g)) + 7;
  circle(lx + 4, ly2 + 3, 3, hex(PAL.y), true); lx += 10; text('Can go', lx, ly2, hex(PAL.g));

  writePng(out, px, W, H, 2);
}

const base = { here: 'reed_bank', known: ['reed_bank', 'shallow_ford', 'clover_field', 'open_meadow'], danger: { shallow_ford: 'wary' as const, open_meadow: 'calm' as const, clover_field: 'calm' as const, reed_bank: 'calm' as const } };
render('/tmp/mock/a-spring.png', { season: 0, ...base });
render('/tmp/mock/a-winter.png', { season: 3, ...base });
render('/tmp/mock/a-autumn-allknown.png', { season: 2, ...base, known: P.map((p) => p.id), danger: { ...base.danger, deep_pines: 'dangerous', birch_edge: 'wary' } });
console.log('ok');
