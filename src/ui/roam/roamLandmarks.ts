// The Taiga's landmarks (2.10.10, his ask, Dec 31: "add more landmarks like the waterfall for players to find"),
// drawn here in the map's own pixel style: one pixel grid, light from the top left, a dark outline, hue-shifted shades.
// Each is built from simple shapes so it stays easy to change. roamMap.ts places them; roamWorld.ts says what you learn.
import type { Pic } from './roamArt';
import type { LandmarkId } from './roamMap';

const K = '#1a1c2c';

/** Paint a picture from a function of (x, y) that gives a palette index, or -1 for nothing; outline added after. */
function build(w: number, h: number, pal: string[], at: (x: number, y: number) => number): Pic {
  const grid: number[][] = [];
  for (let y = 0; y < h; y++) { grid.push([]); for (let x = 0; x < w; x++) grid[y].push(at(x, y)); }
  // the outline: any empty pixel touching a filled one, palette index 0
  const out = grid.map((row) => row.slice());
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (grid[y][x] >= 0) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => (grid[y + dy]?.[x + dx] ?? -1) > 0)) out[y][x] = 0;
  }
  return { w, h, pal, rows: out.map((row) => row.map((v) => (v < 0 ? '.' : v.toString(36))).join('')) };
}
const hash = (x: number, y: number) => (((x * 73856093) ^ (y * 19349663)) >>> 0) % 100 / 100;

/** The Old Pine: twice as tall as the others, its tiers ragged with age, a thick trunk with a scar. */
const OLD_PINE = build(30, 44, [K, '#12402c', '#1d5a38', '#2e7a44', '#4f9a4e', '#5a3a2a', '#7e5238', '#a06c44'], (x, y) => {
  const cx = 14.5;
  if (y >= 36) { const half = y >= 41 ? 4 : 3; if (Math.abs(x - cx) <= half) return x < cx - 1 ? 7 : x > cx + 1 ? 5 : 6; return -1; }
  // five tiers, each wider at its foot, with a ragged edge
  const tiers = [[0, 9, 4], [6, 16, 7], [13, 23, 10], [20, 30, 12], [27, 37, 14]];
  for (const [t0, t1, wMax] of tiers) {
    if (y < t0 || y > t1) continue;
    const k = (y - t0) / (t1 - t0), half = 1 + k * wMax - (hash(x, y) < 0.18 && k > 0.5 ? 1 : 0);
    const dx = x - cx;
    if (Math.abs(dx) > half) continue;
    // light from the top left: the left side and the top of each tier are lighter, the right and the foot darker
    const lit = -dx / Math.max(1, half) * 0.6 + (1 - k) * 0.6;
    return lit > 0.55 ? 4 : lit > 0.15 ? 3 : lit > -0.25 ? 2 : 1;
  }
  return -1;
});

/** The Great Boulder: a rounded rock far bigger than any other, with a crack and lichen. */
const GREAT_BOULDER = build(28, 20, [K, '#3e4a5c', '#5d6b7c', '#8593a1', '#b5c4c8', '#d8e2e2', '#8a9a4a', '#b0c060'], (x, y) => {
  const cx = 13.5, cy = 12, rx = 13, ry = 9.5;
  const u = (x - cx) / rx, v = (y - cy) / ry;
  if (y > 18 || u * u + v * v > 1) return -1;
  // the crack down its face
  if (Math.abs(x - (15 + Math.round((y - 6) * 0.35))) < 0.6 && y > 5 && y < 16) return 1;
  // lichen on its top left, where the light falls
  if (v < -0.35 && u < 0.1 && hash(x, y) < 0.22) return hash(y, x) < 0.5 ? 6 : 7;
  const lit = -u * 0.5 - v * 0.7;
  return lit > 0.55 ? 5 : lit > 0.2 ? 4 : lit > -0.15 ? 3 : lit > -0.5 ? 2 : 1;
});

/** The beaver lodge: a dome of sticks and mud out in the water, a ripple round its foot. */
const BEAVER_LODGE = build(26, 15, [K, '#3a2418', '#5a3a26', '#7e5238', '#a06c44', '#c8925a', '#e8f6fa'], (x, y) => {
  const cx = 12.5, rx = 12, ry = 11;
  if (y === 14) return Math.abs(x - cx) < 13 && Math.abs(x - cx) > 6 && (x + y) % 3 !== 0 ? 6 : -1; // the ripple
  const u = (x - cx) / rx, v = (y - 13) / ry;
  if (y > 13 || u * u + v * v > 1) return -1;
  // sticks: short dark and light strokes laid every which way
  const stick = (x * 3 + y * 5 + Math.floor(hash(Math.floor(x / 3), y) * 7)) % 6;
  const lit = -u * 0.5 - v * 0.6;
  if (stick === 0) return 1;
  if (stick === 1) return lit > 0.2 ? 5 : 4;
  return lit > 0.5 ? 4 : lit > 0.1 ? 3 : 2;
});

/** The hollow log: a fallen trunk with a dark hollow end facing you and moss on its back. */
const HOLLOW_LOG = build(34, 13, [K, '#2a1c18', '#5a3a26', '#7e5238', '#a06c44', '#c8925a', '#3e7a3a', '#66a84a'], (x, y) => {
  if (y < 1 || y > 11) return -1;
  // the hollow end on the right: rings round a dark middle
  const ex = 27, ecx = 28.5, ecy = 6;
  const d = ((x - ecx) / 5) ** 2 + ((y - ecy) / 5) ** 2;
  if (x >= ex) { if (d > 1) return -1; return d < 0.45 ? 1 : d < 0.7 ? 5 : 4; }
  // the bark: lighter on top, darker below, grain lines, moss along the top
  if (y <= 2 && hash(x, y) < 0.7) return hash(y, x) < 0.5 ? 7 : 6;
  if ((x * 7 + y) % 9 === 0) return 2;
  return y < 4 ? 4 : y < 8 ? 3 : 2;
});

export const LANDMARK_PICS: Record<LandmarkId, Pic> = { old_pine: OLD_PINE, great_boulder: GREAT_BOULDER, beaver_lodge: BEAVER_LODGE, hollow_log: HOLLOW_LOG };
