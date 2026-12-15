// 2.3.0: the tile map. A pixel-art overworld in the game's own palette, drawn by code (no image files), portrait so
// it fills a phone. Plain data and pure functions (no canvas, no DOM), so it runs in tests. Colours here are 0xRRGGBB;
// toRGBA turns a picture into canvas bytes.
import { GLYPHS } from './PixelText';
import { PAL, SPRITES, groundLook } from './art';
import type { Biome, SpriteId } from './art';

export const MAP_W = 184;
export const MAP_H = 232;
/** The small map in the corner of the scene shows this much of the big one, centred on you. */
export const CORNER_W = 120;
export const CORNER_H = 67;
/** Marker radius, and the room kept clear around it (taps, trails, plates). */
export const MARK_R = 5;
export const RING_R = 9;

/** What the map needs to know about one place. A subset of the engine's MapNode. */
export interface TileNode {
  id: string; name: string; biome: Biome; x: number; y: number;
  here: boolean; adjacent: boolean; known: boolean; goal: boolean;
  danger?: 'calm' | 'wary' | 'dangerous'; exposed: boolean; nest?: boolean;
  food?: number; foodKind?: 'plants' | 'prey';
}
/** 2.3.2 (his design): a place with scant food (as far as you can see) is drawn dimmed. Your own place never is. */
export const scant = (n: TileNode): boolean => !n.here && n.known && n.food === 0;
export interface Rect { x: number; y: number; w: number; h: number }

/** Where each place sits, laid out for a phone held upright (the engine's x and y are for a wide map). */
const POS: Record<string, [number, number]> = {
  windy_ridge: [60, 58], sheltered_glen: [150, 26], deep_pines: [142, 78], birch_edge: [118, 124],
  open_meadow: [52, 100], shallow_ford: [34, 150], clover_field: [124, 172], reed_bank: [62, 202],
};
/** How each place is dressed. A place the table lacks is dressed by its biome. */
const STYLE: Record<string, string> = {
  open_meadow: 'grass', clover_field: 'clover', birch_edge: 'birch', deep_pines: 'pines',
  shallow_ford: 'ford', reed_bank: 'reeds', windy_ridge: 'ridge', sheltered_glen: 'glen',
};
const BIOME_STYLE: Record<Biome, string> = { meadow: 'grass', forest: 'birch', river: 'reeds', highlands: 'ridge' };

export function mapSite(n: { id: string; x: number; y: number }): [number, number] {
  return POS[n.id] ?? [Math.round(10 + (n.x / 100) * (MAP_W - 20)), Math.round(16 + (n.y / 100) * (MAP_H - 44))];
}
const styleOf = (n: { id: string; biome: Biome }) => STYLE[n.id] ?? BIOME_STYLE[n.biome];

// ---------- small helpers ----------
const hex = (s: string) => parseInt(s.slice(1), 16);
const mix = (a: string, b: string, t: number) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const shade = (c: number, t: number) => {
  const r = Math.min(255, Math.round(((c >> 16) & 255) * t));
  const g = Math.min(255, Math.round(((c >> 8) & 255) * t));
  const b = Math.min(255, Math.round((c & 255) * t));
  return (r << 16) | (g << 8) | b;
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
function segD(px: number, py: number, a: readonly number[], b: readonly number[]) {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - a[0] - t * dx, py - a[1] - t * dy);
}
/** The river runs past the Ford and the Reed Bank. */
const RIVER: [number, number][] = [[8, -4], [14, 50], [22, 105], [34, 150], [44, 176], [51, 197], [54, 215], [57, 236]];
const riverD = (x: number, y: number) => {
  let d = 1e9;
  for (let i = 1; i < RIVER.length; i++) d = Math.min(d, segD(x, y, RIVER[i - 1], RIVER[i]));
  return d;
};
/** Width in map pixels of a line of the pixel font, in capitals. */
export const textW = (s: string) => [...s.toUpperCase()].reduce((w, ch) => w + (GLYPHS[ch] ? 6 : 4), 0) - 1;

const K = hex(PAL.k);
export const DANGER_RGB = { calm: 0x6fdc7a, wary: hex(PAL.y), dangerous: hex(PAL.r) };
const PLATE = 0x12141d;
/** 2.3.2 (his design): the trails to places you can go are a gold path with arrows pointing the way. */
const GO = hex(PAL.y);

/** The marks that sit on a place's name plate, in order, with their widths. Food has none: scant places are dimmed. */
function plateIcons(n: TileNode): { k: 'goal' | 'cold' | 'nest'; w: number }[] {
  const out: { k: 'goal' | 'cold' | 'nest'; w: number }[] = [];
  if (n.goal) out.push({ k: 'goal', w: 5 });
  if (n.exposed) out.push({ k: 'cold', w: 5 });
  if (n.nest) out.push({ k: 'nest', w: 5 });
  return out;
}
/** Where a place's name plate goes: under its marker, kept inside the map. Unknown places have none. */
export function plateRect(n: TileNode): Rect | null {
  if (!n.known) return null;
  const [x, y] = mapSite(n);
  const w = 4 + textW(n.name) + plateIcons(n).reduce((s, i) => s + i.w + 3, 0);
  const lx = Math.max(1, Math.min(MAP_W - w - 1, Math.round(x - w / 2)));
  return { x: lx - 1, y: y + RING_R - 1, w: w + 2, h: 11 };
}

// ---------- the land: worked out once per season, then reused ----------
interface Land { px: Uint32Array; own: Int8Array; ids: string[] }
const landCache = new Map<string, Land>();

function paintLand(nodes: TileNode[], paths: readonly (readonly [string, string])[], season: number): Land {
  const key = `${season}|${nodes.map((n) => `${n.id}:${n.biome}:${n.x},${n.y}`).join(';')}|${paths.map((p) => p.join('-')).join(',')}`;
  const hit = landCache.get(key);
  if (hit) return hit;
  const winter = season === 3; const autumn = season === 2;
  const W = MAP_W; const H = MAP_H;
  const px = new Uint32Array(W * H);
  const set = (x: number, y: number, c: number) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
  const rect = (x: number, y: number, w: number, h: number, c: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
  const sites = nodes.map(mapSite);
  const byId = Object.fromEntries(nodes.map((n, i) => [n.id, i]));
  const hasRiver = nodes.some((n) => n.biome === 'river');

  // 1. which place owns each pixel: the nearest place, with wobbly borders
  const own = new Int8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let best = 0; let bd = 1e9;
    for (let i = 0; i < nodes.length; i++) {
      const d = Math.hypot(x - sites[i][0], y - sites[i][1]) + 9 * vnoise(x / 11, y / 11, i + 3);
      if (d < bd) { bd = d; best = i; }
    }
    own[y * W + x] = best;
  }
  // 2. ground colour per place, by season
  const looks = nodes.map((n) => {
    const st = styleOf(n);
    const g = groundLook(n.biome, season);
    let light = g.light; let dark = g.dark;
    if (st === 'ridge') { light = winter ? '#dfe4ec' : mix(g.light, '#a3a6ad', 0.55); dark = winter ? '#aab3c2' : '#6c707a'; }
    if (st === 'pines' && !winter) light = mix(g.light, g.dark, 0.35);
    if (st === 'clover' && !winter) light = mix(g.light, '#8fd06a', 0.25);
    if (st === 'glen') {
      const f = groundLook('forest', season);
      light = winter ? '#e3e9f0' : mix(g.light, f.light, 0.6); dark = winter ? '#9fb0bf' : mix(g.dark, f.dark, 0.6);
    }
    return { light: hex(light), dark: hex(dark), accent: hex(g.accent) };
  });
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const c = looks[own[y * W + x]];
    let col = c.light;
    if (vnoise(x / 6, y / 6, 11) > 0.68) col = shade(c.light, 0.93);
    if (h2(x, y, 7) < 0.05) col = c.dark;
    px[y * W + x] = col;
  }
  // a darker seam where two places meet
  for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    const a = own[y * W + x];
    if (a !== own[y * W + x + 1] || a !== own[(y + 1) * W + x]) px[y * W + x] = shade(px[y * W + x], 0.72);
  }
  // 3. the river, with stepping stones at the ford
  if (hasRiver) {
    const water = hex(winter ? '#b9d8ee' : '#4f9fd8'); const deep = hex('#24506e'); const glint = hex(winter ? '#f2f8fd' : '#9fd6f6');
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const d = riverD(x, y);
      if (d < 4.6) px[y * W + x] = d > 3.6 ? deep : (h2(x >> 1, y, 5) < 0.08 ? glint : water);
    }
    const ford = nodes.findIndex((n) => styleOf(n) === 'ford');
    if (ford >= 0) {
      const [fx, fy] = sites[ford];
      for (const [dx, dy] of [[-5, 5], [-1, 7], [3, 9]]) { rect(fx + dx, fy + dy, 3, 2, hex('#c9c4b4')); rect(fx + dx, fy + dy + 2, 3, 1, hex(PAL.D)); }
    }
  }
  // 4. plants and rocks on a jittered grid, kept off the river, the trails, the markers and the name plates
  const segs = paths.filter(([a, b]) => a in byId && b in byId).map(([a, b]) => [sites[byId[a]], sites[byId[b]]] as const);
  const longest = Math.max(...nodes.map((n) => textW(n.name))) + 40;
  const free = (x: number, y: number, r: number) => {
    if (hasRiver && riverD(x, y) < 6 + r) return false;
    for (const [a, b] of segs) if (segD(x, y, a, b) < 3 + r) return false;
    for (const [sx, sy] of sites) {
      if (Math.hypot(x - sx, y - sy) < RING_R + 3 + r) return false;
      if (Math.abs(x - sx) < longest / 2 + 2 && y > sy + RING_R - 3 && y < sy + RING_R + 14) return false;
    }
    return true;
  };
  const leaf = (i: number) => hex(winter ? '#eef2f8' : autumn ? (i % 2 ? '#e0a040' : '#c86a2a') : i % 2 ? '#8acb6a' : '#6fb45a');
  const pine = (x: number, y: number, g: number) => {
    for (let j = 0; j < 7; j++) {
      const half = Math.floor(j / 2) + 1;
      rect(x - half + 1, y - 8 + j, half * 2 - 1, 1, g); set(x + half - 1, y - 8 + j, shade(g, 0.7));
      if (winter && j < 3) rect(x - half + 1, y - 8 + j, half, 1, hex('#f4f6fa'));
    }
    rect(x, y - 1, 1, 2, hex(PAL.B));
  };
  const pebble = (x: number, y: number) => { rect(x, y, 3, 2, hex(winter ? '#c9d0dc' : '#8a8e98')); rect(x, y + 2, 3, 1, hex(PAL.D)); };
  for (let gy = 0; gy < H; gy += 7) for (let gx = 0; gx < W; gx += 7) {
    const x = gx + Math.floor(h2(gx, gy, 1) * 6); const y = gy + Math.floor(h2(gx, gy, 2) * 6);
    if (y >= H - 2 || x >= W) continue;
    const i = own[y * W + x]; const c = looks[i]; const r = h2(gx, gy, 3);
    const tuft = () => { set(x, y, c.dark); set(x + 1, y - 1, c.dark); set(x + 2, y, c.dark); };
    switch (styleOf(nodes[i])) {
      case 'grass':
        if (r < 0.55 && free(x, y, 0)) { if (r < 0.12 && !winter) { set(x, y, c.accent); set(x + 1, y, c.accent); } else tuft(); }
        break;
      case 'clover':
        if (r < 0.7 && free(x, y, 0)) {
          if (winter) set(x, y, hex('#c3ccdc'));
          else { set(x, y, c.dark); set(x + 2, y, c.dark); set(x + 1, y - 1, c.dark); set(x + 1, y, hex(r < 0.3 ? (autumn ? '#f6e0a0' : PAL.p) : PAL.w)); }
        }
        break;
      case 'birch':
        if (r < 0.75 && free(x, y, 3)) {
          rect(x, y - 4, 1, 5, hex(PAL.w)); set(x, y - 2, K);
          const l = leaf(gx + gy);
          rect(x - 2, y - 8, 5, 4, l); rect(x - 1, y - 9, 3, 1, l); set(x - 2, y - 5, shade(l, 0.7)); set(x + 2, y - 5, shade(l, 0.7));
        }
        break;
      case 'pines':
        if (r < 0.85 && free(x, y, 3)) pine(x, y, hex(autumn ? '#2f5a38' : '#25503a'));
        break;
      case 'ford': case 'reeds': {
        const rd = hasRiver ? riverD(x, y) : 99;
        if (rd < 12 && rd > 5.5 && r < 0.9 && free(x, y, -5)) {
          const s = hex(winter ? '#a89a70' : '#3f7e3a');
          rect(x, y - 4, 1, 5, s); rect(x, y - 5, 1, 2, hex(PAL.B));
          if (r < 0.5) { rect(x + 2, y - 3, 1, 4, s); set(x + 2, y - 4, hex(PAL.B)); }
        } else if (r < 0.4 && free(x, y, 0)) { if (r < 0.1) pebble(x, y); else tuft(); }
        break;
      }
      case 'ridge':
        if (r < 0.32 && gx % 14 === 0 && free(x, y, 6)) {
          const g = hex(winter ? '#b8c2d2' : '#7b808c');
          for (let j = 0; j < 10; j++) {
            rect(x - j, y - 10 + j, j * 2 + 1, 1, g); rect(x + 1, y - 10 + j, j, 1, shade(g, 0.8));
            if (j < 3) rect(x - j, y - 10 + j, j * 2 + 1, 1, hex('#f6f8fb'));
          }
          rect(x - 9, y, 19, 1, hex(PAL.D));
        } else if (r < 0.6 && free(x, y, 0)) pebble(x, y);
        break;
      case 'glen':
        if (r < 0.3 && free(x, y, 3)) pine(x, y, hex('#25503a'));
        else if (r < 0.65 && free(x, y, 0)) tuft();
        break;
    }
  }
  if (winter) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (h2(x, y, 99) < 0.012 && (!hasRiver || riverD(x, y) > 5)) px[y * W + x] = hex(PAL.w);
  // 5. trails between places: dotted earth
  for (const [a, b] of segs) dotted(px, a, b, hex(winter ? PAL.b : PAL.t));
  const land = { px, own, ids: nodes.map((n) => n.id) };
  landCache.set(key, land);
  return land;
}

function dotted(px: Uint32Array, a: readonly number[], b: readonly number[], c: number) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const shadow = hex(PAL.B);
  for (let t = 0; t <= len; t += 1) {
    const x = Math.floor(a[0] + (b[0] - a[0]) * (t / len)); const y = Math.floor(a[1] + (b[1] - a[1]) * (t / len));
    if (Math.hypot(x - a[0], y - a[1]) < RING_R || Math.hypot(x - b[0], y - b[1]) < RING_R) continue;
    if (Math.floor(t) % 4 >= 2) continue;
    for (const [dx, dy, col] of [[0, 0, c], [1, 0, c], [0, 1, c], [1, 1, c], [0, 2, shadow], [1, 2, shadow]] as const) {
      const X = x + dx; const Y = y + dy;
      if (X >= 0 && Y >= 0 && X < MAP_W && Y < MAP_H) px[Y * MAP_W + X] = col;
    }
  }
}

export interface MapPicture { w: number; h: number; px: Uint32Array }

/**
 * The whole map as it stands: the land for the season, fog over places not yet seen, a marker per place coloured by
 * danger, the gold ring on places you can go, your animal on its place, and name plates with food, goal, frost and
 * nest marks. `labels: false` leaves the name plates off (the corner map).
 */
export function paintMap(
  map: { nodes: TileNode[]; paths: readonly (readonly [string, string])[]; season?: number },
  opts: { labels: boolean; canTravel: boolean; sprite?: SpriteId | null },
): MapPicture {
  const { nodes, paths } = map;
  const season = map.season ?? 0;
  const land = paintLand(nodes, paths, season);
  const W = MAP_W; const H = MAP_H;
  const px = land.px.slice();
  const set = (x: number, y: number, c: number) => { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < W && y < H) px[y * W + x] = c; };
  const rect = (x: number, y: number, w: number, h: number, c: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c); };
  const text = (s: string, x: number, y: number, c: number) => {
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = GLYPHS[ch];
      if (!g) { cx += 4; continue; }
      for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (g[j * 5 + i] === '#') set(cx + i, y + j, c);
      cx += 6;
    }
  };
  const circle = (cx: number, cy: number, r: number, c: number, ring = false) => {
    for (let y = -r - 1; y <= r + 1; y++) for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y);
      if (ring ? d <= r + 0.5 && d > r - 0.5 : d <= r + 0.3) set(cx + x, cy + y, c);
    }
  };
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const here = nodes.find((n) => n.here);

  // fog over places you have not seen: soft clouds, clearly not land, with a dark rim
  const known = new Set(nodes.filter((n) => n.known).map((n) => n.id));
  const isKnown = (i: number) => known.has(land.ids[i]);
  const cloud1 = hex('#6a73a0'); const cloud2 = hex('#4a5278'); const cloud3 = hex('#8a93bd'); const rim = hex('#2b3048');
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (isKnown(land.own[y * W + x])) continue;
    const v = vnoise(x / 9, y / 7, 21) * 0.7 + vnoise(x / 4, y / 4, 22) * 0.3;
    px[y * W + x] = v > 0.62 ? cloud3 : v > 0.42 ? cloud1 : cloud2;
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (!isKnown(land.own[y * W + x])) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [0, 2], [-2, 0], [0, -2]]) {
      const nx = x + dx; const ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      if (!isKnown(land.own[ny * W + nx]) && h2(x, y, 31) < (Math.abs(dx) + Math.abs(dy) === 1 ? 0.7 : 0.35)) { px[y * W + x] = rim; break; }
    }
  }
  // the trails out of your place become a gold path with arrows when you can take them
  if (here && opts.canTravel) {
    for (const [a, b] of paths) {
      const other = a === here.id ? b : b === here.id ? a : null;
      if (other && byId[other]?.adjacent) goldPath(px, mapSite(here), mapSite(byId[other]));
    }
  }
  // markers
  const GREY = hex(PAL.G);
  for (const n of nodes) {
    const [x, y] = mapSite(n);
    circle(x, y, MARK_R, K);
    if (!n.known) { circle(x, y, MARK_R - 1, hex(PAL.D)); text('?', x - 2, y - 3, hex(PAL.w)); continue; }
    if (n.here) { circle(x, y, MARK_R - 1, hex(PAL.w)); circle(x, y, MARK_R - 2, hex(PAL.y)); continue; }
    const c = dim(n, n.danger ? DANGER_RGB[n.danger] : GREY);
    circle(x, y, MARK_R - 1, c);
    if (n.danger === 'wary' || n.danger === 'dangerous') text('!', x - 2, y - 3, K);
    else rect(x - 1, y - 2, 3, 1, shade(c, 1.35));
  }
  // your animal stands on its place
  if (here && opts.sprite && SPRITES[opts.sprite]) {
    const rows = SPRITES[opts.sprite];
    const top = Math.max(0, rows.findIndex((r) => /[^.]/.test(r)));
    let bottom = rows.length - 1;
    while (bottom > top && !/[^.]/.test(rows[bottom])) bottom--;
    const [x, y] = mapSite(here);
    const by = y - MARK_R - 1;
    for (let j = top; j <= bottom; j++) {
      [...rows[j]].forEach((ch, i) => { if (ch !== '.' && PAL[ch]) set(x - 8 + i, by - (bottom - j), hex(PAL[ch])); });
    }
  }
  if (!opts.labels) return { w: W, h: H, px };
  // name plates, with marks for the goal, frost and a nest; dimmed where food is scant
  for (const n of nodes) {
    const r = plateRect(n);
    if (!r) continue;
    rect(r.x, r.y, r.w, r.h, K); rect(r.x + 1, r.y + 1, r.w - 2, r.h - 2, PLATE);
    text(n.name, r.x + 3, r.y + 2, n.here ? hex(PAL.y) : scant(n) ? hex(PAL.D) : hex(PAL.w));
    let ix = r.x + 3 + textW(n.name) + 3;
    for (const ic of plateIcons(n)) {
      const iy = r.y + 3;
      if (ic.k === 'goal') star(set, ix, iy - 1);
      if (ic.k === 'cold') flake(set, ix, iy - 1);
      if (ic.k === 'nest') nestMark(set, rect, ix, iy);
      ix += ic.w + 3;
    }
  }
  return { w: W, h: H, px };
}

type SetFn = (x: number, y: number, c: number) => void;
type RectFn = (x: number, y: number, w: number, h: number, c: number) => void;
/** A marker colour, dimmed where food is scant. */
function dim(n: TileNode, c: number): number { return scant(n) ? shade(c, 0.45) : c; }
/**
 * A trail you can take: a solid gold path with a dark edge, and arrows along it pointing away from you, one about
 * every 16 pixels, kept clear of both places' markers.
 */
function goldPath(px: Uint32Array, a: readonly number[], b: readonly number[]) {
  const put = (x: number, y: number, c: number) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < MAP_W && y < MAP_H) px[y * MAP_W + x] = c; };
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const ux = (b[0] - a[0]) / len; const uy = (b[1] - a[1]) / len; const nx = -uy; const ny = ux;
  const from = RING_R; const to = len - RING_R;
  // the path: dark edge first, then gold down the middle
  for (const [w, c] of [[2, K], [1, GO]] as const) {
    for (let t = from; t <= to; t += 0.5) for (let s = -w; s <= w; s += 0.5) put(a[0] + ux * t + nx * s, a[1] + uy * t + ny * s, c);
  }
  // arrows: a gold chevron with a dark rim, tip toward the place you would go
  const count = Math.max(1, Math.floor((to - from - 6) / 16));
  for (let i = 0; i < count; i++) {
    const t = from + ((to - from) * (i + 1)) / (count + 1) + 3;
    for (let back = 0; back <= 6; back += 0.5) for (let s = -6; s <= 6; s += 0.5) {
      const half = 0.5 + back * 0.8; // a point at the tip, wide at the back
      if (Math.abs(s) > half + 1) continue;
      const edge = Math.abs(s) > half - 0.5 || back > 5;
      put(a[0] + ux * (t - back) + nx * s, a[1] + uy * (t - back) + ny * s, edge ? K : GO);
    }
  }
}
function star(set: SetFn, x: number, y: number) {
  const c = hex(PAL.y);
  ['..#..', '.###.', '#####', '.###.', '.#.#.'].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') set(x + i, y + j + 1, c); }));
}
function flake(set: SetFn, x: number, y: number) {
  const c = 0xbfe6ff;
  ['#.#.#', '.###.', '##.##', '.###.', '#.#.#'].forEach((r, j) => [...r].forEach((ch, i) => { if (ch === '#') set(x + i, y + j + 1, c); }));
}
function nestMark(set: SetFn, rect: RectFn, x: number, y: number) {
  set(x + 1, y, hex(PAL.w)); set(x + 3, y, hex(PAL.w));
  rect(x, y + 1, 5, 1, hex(PAL.b)); rect(x + 1, y + 2, 3, 1, hex(PAL.B)); set(x, y + 2, hex(PAL.B)); set(x + 4, y + 2, hex(PAL.B));
}

/**
 * The corner map's window onto the big map: centred between you and the places one move away, so their danger
 * colours show too, but always with all of you (marker and animal) inside, and kept inside the map.
 */
export function cornerWindow(nodes: TileNode[]): Rect {
  const here = nodes.find((n) => n.here);
  const [hx, hy] = here ? mapSite(here) : [MAP_W / 2, MAP_H / 2];
  const near = [[hx, hy], ...nodes.filter((n) => n.adjacent && !n.here).map(mapSite)];
  const mx = near.reduce((s, p) => s + p[0], 0) / near.length;
  const my = near.reduce((s, p) => s + p[1], 0) / near.length;
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  let x = clamp(Math.round(mx - CORNER_W / 2), hx + MARK_R + 9 - CORNER_W, hx - MARK_R - 9);
  let y = clamp(Math.round(my - CORNER_H / 2), hy + MARK_R + 2 - CORNER_H, hy - MARK_R - 20);
  x = clamp(x, 0, MAP_W - CORNER_W); y = clamp(y, 0, MAP_H - CORNER_H);
  return { x, y, w: CORNER_W, h: CORNER_H };
}

/** Canvas bytes (RGBA) for a part of a picture. */
export function toRGBA(pic: MapPicture, r: Rect = { x: 0, y: 0, w: pic.w, h: pic.h }): Uint8ClampedArray {
  const out = new Uint8ClampedArray(r.w * r.h * 4);
  for (let j = 0; j < r.h; j++) for (let i = 0; i < r.w; i++) {
    const c = pic.px[(r.y + j) * pic.w + r.x + i];
    const o = (j * r.w + i) * 4;
    out[o] = (c >> 16) & 255; out[o + 1] = (c >> 8) & 255; out[o + 2] = c & 255; out[o + 3] = 255;
  }
  return out;
}
