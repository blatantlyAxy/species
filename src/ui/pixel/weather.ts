import { GROUND_Y, PLAYER_X } from './art';
import type { WeatherMood } from '../sound/audio';

/**
 * 2.4.0: the weather layer. A summer Rain Storm is a thunderstorm you can see (dark sky, clouds, rain, lightning) and
 * hear (thunder after each bolt, sooner when it is close). Spring and autumn storms are rain only. Mist drifts across the
 * lower half, a Cold Snap frosts the edges and shows your breath, Warm Light tints the scene and shimmers at the horizon,
 * Rising Air lifts pale columns for a hawk, and the day's weather (rain, snow, mist) shows lightly on every turn.
 * Nothing here changes the game: it only draws what the turn already says. Drawn on its own layer over the picture;
 * the food and animal taps sit above it, so nothing you can tap is covered.
 */
export type WeatherLook = 'none' | 'storm' | 'rain' | 'drizzle' | 'mist' | 'cold' | 'snow' | 'warm' | 'thermal';

/** What the scene shows for a turn: an event first, then the day's weather. Season 1 is summer. */
export function weatherLook(eventId: string | undefined, weather: string | undefined, season: number): WeatherLook {
  if (eventId === 'rain_storm') return season === 1 ? 'storm' : 'rain';
  if (eventId === 'mist') return 'mist';
  if (eventId === 'cold_snap') return 'cold';
  if (eventId === 'sunny') return 'warm';
  if (eventId === 'thermals') return 'thermal';
  if (weather === 'rain') return 'drizzle';
  if (weather === 'snow') return 'snow';
  if (weather === 'mist') return 'mist';
  if (weather === 'frost' || weather === 'cold') return 'cold';
  return 'none';
}

/** The place's background sound for the weather (rain hiss, muffled mist, no birds in still air...). */
export function weatherMood(look: WeatherLook, eventId?: string): WeatherMood | undefined {
  if (look === 'storm') return 'storm';
  if (look === 'rain' || look === 'drizzle') return 'rain';
  if (look === 'mist') return 'mist';
  if (look === 'cold') return 'cold';
  if (look === 'snow') return 'snow';
  if (look === 'warm') return 'warm';
  if (look === 'thermal') return 'thermal';
  if (eventId === 'still_air') return 'still';
  return undefined;
}

/** Looks that move, so the layer needs its clock running. */
export const MOVING: ReadonlySet<WeatherLook> = new Set(['storm', 'rain', 'drizzle', 'mist', 'cold', 'snow', 'warm', 'thermal']);

/** A lightning bolt: its jagged line, and when it struck. */
export interface Bolt { pts: { x: number; y: number }[]; at: number }

/** Lightning comes every 4 to 9 seconds, never more than one flash in 4 s. */
export const nextBoltIn = (r = Math.random()): number => 4000 + r * 5000;
/** The bolt shows for this long, and the scene brightens for the first part of it. */
export const BOLT_MS = 220;
export const FLASH_MS = 80;

/** A jagged bolt from the clouds down to the horizon, away from your animal. */
export function makeBolt(at: number, sky: number, r: () => number = Math.random): Bolt {
  const x0 = PLAYER_X + 48 + Math.floor(r() * 70);
  const top = 24;
  const bottom = sky + 34;
  const pts = [{ x: x0, y: top }];
  let x = x0;
  const steps = Math.max(6, Math.round((sky + 34 - 24) / 10));
  for (let i = 1; i <= steps; i++) {
    x += Math.round((r() - 0.5) * 9);
    pts.push({ x, y: Math.round(top + ((bottom - top) * i) / steps) });
  }
  return { pts, at };
}

// a fixed scatter, so particles need no state: the n-th number for particle i
const hash = (i: number, n: number) => {
  const s = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Draw the weather at time t (ms since it began). `fade` runs 1 to 0 as it clears (the clouds part, the rain thins).
 * `bolt` is the latest strike, if any; `flash` lets it brighten the whole scene (off with reduced motion).
 */
export function paintWeather(ctx: CanvasRenderingContext2D, look: WeatherLook, t: number, w: number, h: number, sky: number,
  opts: { bolt?: Bolt | null; flash?: boolean; fade?: number; now?: number } = {}) {
  ctx.clearRect(0, 0, w, h);
  if (look === 'none') return;
  const fade = opts.fade ?? 1;
  const ground = sky + GROUND_Y;
  const horizon = sky + 34;
  const fill = (x: number, y: number, ww: number, hh: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), ww, hh); };

  if (look === 'storm') {
    // the sky darkens to slate over 0.6 s; the ground dims a little
    const dark = Math.min(1, t / 600) * fade;
    ctx.fillStyle = `rgba(38,46,62,${0.55 * dark})`;
    ctx.fillRect(0, 0, w, horizon);
    ctx.fillStyle = `rgba(30,36,50,${0.25 * dark})`;
    ctx.fillRect(0, horizon, w, h - horizon);
    // clouds roll in along the top
    for (let i = 0; i < 12; i++) {
      const cw = 22 + hash(i, 1) * 26;
      const x = ((hash(i, 2) * (w + cw) + t * (0.004 + hash(i, 3) * 0.004)) % (w + cw)) - cw;
      const y = 16 + hash(i, 4) * 14 - (1 - dark) * 24;
      ctx.fillStyle = `rgba(${52 + i * 3},${58 + i * 3},${74 + i * 3},${0.9 * dark})`;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(cw), 5);
      ctx.fillRect(Math.round(x + 4), Math.round(y - 3), Math.round(cw - 8), 3);
    }
  }
  if (look === 'storm' || look === 'rain' || look === 'drizzle') {
    const n = Math.round((look === 'storm' ? 70 : look === 'rain' ? 42 : 16) * fade);
    const len = look === 'storm' ? 6 : 4;
    const span = h + 10;
    for (let i = 0; i < n; i++) {
      const v = 0.11 + hash(i, 5) * 0.05;
      const landAt = ground + 1 + Math.floor(hash(i, 6) * Math.max(1, h - ground - 2));
      const y = (hash(i, 7) * span + t * v) % span - 10;
      const x = hash(i, 8) * (w + 20) - y * 0.35;
      if (y < landAt) {
        ctx.fillStyle = 'rgba(200,220,255,0.55)';
        for (let k = 0; k < len; k++) ctx.fillRect(Math.round(x + k * 0.35), Math.round(y - k), 1, 1);
      } else if (y < landAt + 6) {
        // a small splash where it lands
        const sx = Math.round(hash(i, 8) * (w + 20) - landAt * 0.35);
        fill(sx - 1, landAt - 1, 1, 1, 'rgba(220,235,255,0.7)');
        fill(sx + 1, landAt - 1, 1, 1, 'rgba(220,235,255,0.7)');
      }
    }
  }
  if (look === 'snow') {
    for (let i = 0; i < 40; i++) {
      const v = 0.012 + hash(i, 9) * 0.012;
      const y = (hash(i, 10) * h + t * v) % h;
      const x = (hash(i, 11) * w + Math.sin(t / 900 + i) * 3 + w) % w;
      fill(x, y, 1, 1, 'rgba(255,255,255,0.85)');
    }
  }
  if (look === 'mist') {
    // a fog band drifts across the lower half
    for (let b = 0; b < 3; b++) {
      const y0 = horizon + 2 + b * 7;
      for (let x = 0; x < w; x += 2) {
        const a = 0.18 + 0.12 * Math.sin((x + t * (0.006 + b * 0.003)) / (14 + b * 6));
        ctx.fillStyle = `rgba(235,240,245,${Math.max(0, a) * fade})`;
        ctx.fillRect(x, y0, 2, 6);
      }
    }
  }
  if (look === 'cold') {
    // frost creeps in from the edges over 2 s; your breath puffs now and then
    const grow = Math.min(1, t / 2000) * fade;
    for (let y = 0; y < h; y += 1) {
      const reach = Math.round(grow * (3 + hash(y, 12) * 7));
      for (let k = 0; k < reach; k++) {
        if (hash(y * 31 + k, 13) < 0.55) { fill(k, y, 1, 1, 'rgba(225,240,255,0.55)'); fill(w - 1 - k, y, 1, 1, 'rgba(225,240,255,0.55)'); }
      }
    }
    const cycle = t % 2600;
    if (cycle < 900) {
      const p = cycle / 900;
      ctx.fillStyle = `rgba(255,255,255,${0.6 * (1 - p)})`;
      ctx.fillRect(Math.round(PLAYER_X + 31 + p * 6), Math.round(ground - 13 - p * 4), 2 + Math.round(p * 2), 2);
    }
  }
  if (look === 'warm') {
    ctx.fillStyle = `rgba(255,190,90,${0.10 * fade})`;
    ctx.fillRect(0, 0, w, h);
    // heat shimmer along the horizon
    for (let x = 0; x < w; x += 1) {
      const dy = Math.round(Math.sin((x + t / 60) / 5) * 1.2);
      fill(x, horizon + 3 + dy, 1, 1, 'rgba(255,240,200,0.25)');
    }
  }
  if (look === 'thermal') {
    // pale columns of rising air
    for (let c = 0; c < 3; c++) {
      const cx = 30 + c * 50 + Math.sin(t / 1400 + c) * 3;
      for (let i = 0; i < 10; i++) {
        const y = horizon - ((hash(c * 10 + i, 14) * (horizon + 10) + t * 0.02) % (horizon + 10));
        fill(cx + Math.sin(y / 6 + c) * 2, y, 1, 1, 'rgba(255,250,230,0.45)');
      }
    }
  }
  // lightning: the bolt, and a short brightening of the whole scene
  const bolt = opts.bolt;
  const now = opts.now ?? t;
  if (bolt && now - bolt.at < BOLT_MS) {
    if (opts.flash && now - bolt.at < FLASH_MS) { ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 0, w, h); }
    ctx.fillStyle = '#fffbe0';
    for (let i = 1; i < bolt.pts.length; i++) {
      const a = bolt.pts[i - 1]; const b = bolt.pts[i];
      const steps = Math.max(1, Math.abs(b.y - a.y));
      for (let s = 0; s <= steps; s++) ctx.fillRect(Math.round(a.x + ((b.x - a.x) * s) / steps), Math.round(a.y + ((b.y - a.y) * s) / steps), 1, 1);
    }
  }
}
