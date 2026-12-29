// The season clock (his note, Dec 29: "make the weather clock more of a clock... a marker through the current season
// with a clear visibility of the next n seasons to come"). A round pixel dial under the minimap: the year's four
// seasons as four coloured quarters, each with its own small picture, spring starting at the top and going round like
// a clock. A hand points at today and creeps forward through the day. The season you are in is bright with a tick
// for each of its days; the seasons still to come sit paler ahead of the hand, so you can see what is coming next.
import { useEffect, useRef } from 'react';

const K = '#1a1c2c';
const PAPER = '#fbf6e8';
// spring green, summer gold, autumn orange, winter ice: the colours the old season pips used
const COL = ['#6abe30', '#fbf236', '#df7126', '#9bd8f5'];
const N = 39; // the dial is drawn on a 39 x 39 pixel grid and scaled up, so it stays as crisp as the map's art

// small pictures, one per season: a flower, a sun, a leaf, a snowflake
const GLYPH: { rows: string[]; pal: Record<string, string> }[] = [
  { rows: ['.p.p.', 'ppypp', '.p.p.', '..g..', '.gg..'], pal: { p: '#ff6fae', y: '#fbf236', g: '#2f6b2a' } },
  { rows: ['o.o.o', '.ooo.', 'ooooo', '.ooo.', 'o.o.o'], pal: { o: '#df7126' } },
  { rows: ['..r..', '.rrr.', 'rrrrr', '.rbr.', '..b..'], pal: { r: '#ac3232', b: '#663931' } },
  { rows: ['w.w.w', '.www.', 'wwwww', '.www.', 'w.w.w'], pal: { w: '#3f6fd8' } },
];

function mix(a: string, b: string, t: number) {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const c = [0, 1, 2].map((i) => Math.round(p(a, i) * (1 - t) + p(b, i) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

/** season 0-3, day 1..len in it, t 0..1 through today, len days a season */
export function SeasonClock({ season, day, t, len, label }: { season: number; day: number; t: number; len: number; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  // where in the year we are, 0..1, from the top going clockwise
  const year = (season + Math.min(0.999, (day - 1 + Math.max(0, Math.min(1, t))) / len)) / 4;
  const step = Math.round(year * 4 * len * 8); // redraw only when the hand moves a visible amount
  useEffect(() => {
    const c = ref.current?.getContext('2d');
    if (!c) return;
    const cx = (N - 1) / 2, cy = (N - 1) / 2, R = 18.6;
    c.clearRect(0, 0, N, N);
    const ang = (x: number, y: number) => { let a = Math.atan2(x - cx, cy - y) / (2 * Math.PI); if (a < 0) a += 1; return a; };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - cx, y - cy);
      if (d > R + 0.5) continue;
      const a = ang(x, y);
      const q = Math.floor(a * 4) % 4;
      let col: string;
      if (d > R - 1.2) col = K; // rim
      else {
        // the season you are in is full colour; the ones ahead fade a little with each step further away
        const ahead = (q - season + 4) % 4;
        col = ahead === 0 ? COL[q] : mix(COL[q], PAPER, 0.25 + ahead * 0.1);
        // a dark line between seasons
        const edge = Math.abs(a * 4 - Math.round(a * 4)) * 2 * Math.PI * d / 4;
        if (edge < 0.6 && d > 2) col = K;
        // the current season's days: a small tick at the rim for each day's start
        if (ahead === 0 && d > R - 3.4) {
          const f = (a * 4 - q) * len;
          if (Math.abs(f - Math.round(f)) * (2 * Math.PI * d / 4 / len) < 0.5) col = K;
        }
      }
      c.fillStyle = col; c.fillRect(x, y, 1, 1);
    }
    // each season's picture, in the middle of its quarter
    GLYPH.forEach((g, q) => {
      const a = ((q + 0.5) / 4) * 2 * Math.PI, r = 10.5;
      const gx = Math.round(cx + Math.sin(a) * r - 2), gy = Math.round(cy - Math.cos(a) * r - 2);
      g.rows.forEach((row, yy) => [...row].forEach((ch, xx) => { if (g.pal[ch]) { c.fillStyle = g.pal[ch]; c.fillRect(gx + xx, gy + yy, 1, 1); } }));
    });
    // the hand: dark, two pixels thick, from the middle out to the rim, with a white tip and a hub
    const ha = year * 2 * Math.PI;
    for (let i = 0; i <= 15; i += 0.5) {
      const x = cx + Math.sin(ha) * i, y = cy - Math.cos(ha) * i;
      c.fillStyle = K; c.fillRect(Math.round(x - 0.5), Math.round(y - 0.5), 2, 2);
    }
    const tx = cx + Math.sin(ha) * 15.5, ty = cy - Math.cos(ha) * 15.5;
    c.fillStyle = K; c.fillRect(Math.round(tx) - 2, Math.round(ty) - 2, 4, 4);
    c.fillStyle = '#ffffff'; c.fillRect(Math.round(tx) - 1, Math.round(ty) - 1, 2, 2);
    c.fillStyle = K; c.fillRect(Math.round(cx) - 2, Math.round(cy) - 2, 5, 5);
    c.fillStyle = PAPER; c.fillRect(Math.round(cx) - 1, Math.round(cy) - 1, 3, 3);
  }, [season, step, len]);
  return <canvas ref={ref} width={N} height={N} className="roamclock" role="img" aria-label={label} />;
}
