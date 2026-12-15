import { useId, useMemo, type ReactElement } from 'react';
import type { MapNode, RunView } from '/home/claude/species/src/engine';
import { groundLook } from '/home/claude/species/src/ui/pixel/art';

/*
 * The map is drawn 100 wide by 56 tall. Place positions are 0 to 100 on both axes.
 * Each place owns the land nearest to it (its area), painted in its own terrain: meadow grass, birch and pine
 * woods, a river with a ford and reeds, a bare ridge with peaks, and a green glen in the hills. Areas you have
 * not seen yet are under cloud. Everything here is fixed per season, so it is worked out once and reused.
 */
const W = 100;
const H = 126;
// Portrait positions for a phone, by place id (same layout as mockup A), in 0..100 x 0..126 map units
const POS: Record<string, [number, number]> = {
  windy_ridge: [40, 27], sheltered_glen: [82, 14], deep_pines: [77, 42], birch_edge: [64, 67],
  open_meadow: [28, 54], shallow_ford: [18, 82], clover_field: [67, 93], reed_bank: [34, 110],
};
const POSV = Object.values(POS);
const px = (x: number, y?: number) => { const k = POSV.find(() => false); void k; return x; };
const py = (y: number) => y;
const DANGER: Record<string, string> = { calm: 'var(--good)', wary: 'var(--warn)', dangerous: 'var(--bad)' };

type Pt = [number, number];
type Style = 'grass' | 'clover' | 'birch' | 'pines' | 'ford' | 'reeds' | 'ridge' | 'glen';
const STYLE_BY_ID: Record<string, Style> = {
  open_meadow: 'grass', clover_field: 'clover', birch_edge: 'birch', deep_pines: 'pines',
  shallow_ford: 'ford', reed_bank: 'reeds', windy_ridge: 'ridge', sheltered_glen: 'glen',
};
const STYLE_BY_BIOME: Record<MapNode['biome'], Style> = { meadow: 'grass', forest: 'pines', river: 'reeds', highlands: 'ridge' };
const styleOf = (n: { id: string; biome: MapNode['biome'] }): Style => STYLE_BY_ID[n.id] ?? STYLE_BY_BIOME[n.biome];

// --- small helpers -------------------------------------------------------------------------------------

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
function mix(a: string, b: string, t: number) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
const f1 = (n: number) => Math.round(n * 100) / 100;
const segDist = (p: Pt, a: Pt, b: Pt) => {
  const dx = b[0] - a[0]; const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
};
const lineDist = (p: Pt, pts: Pt[]) => {
  let d = Infinity;
  for (let i = 1; i < pts.length; i++) d = Math.min(d, segDist(p, pts[i - 1], pts[i]));
  return d;
};

// --- areas: each place's share of the land, with gently wavy borders ------------------------------------

/** Cut a polygon down to the side of the line nearer to a than to b. */
function clipHalf(poly: Pt[], a: Pt, b: Pt): Pt[] {
  const nx = b[0] - a[0]; const ny = b[1] - a[1];
  const c = (b[0] * b[0] + b[1] * b[1] - a[0] * a[0] - a[1] * a[1]) / 2;
  const side = (p: Pt) => nx * p[0] + ny * p[1] - c; // negative: nearer a
  const out: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]; const q = poly[(i + 1) % poly.length];
    const sp = side(p); const sq = side(q);
    if (sp <= 0) out.push(p);
    if ((sp < 0 && sq > 0) || (sp > 0 && sq < 0)) {
      const t = sp / (sp - sq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

const onEdge = (p: Pt) => p[0] < 0.01 || p[0] > W - 0.01 || p[1] < 0.01 || p[1] > H - 0.01;

/** A shared border is bent the same way from both sides, so neighbouring areas still meet exactly. */
function wavy(poly: Pt[]): string {
  const pts: Pt[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p: Pt = [f1(poly[i][0]), f1(poly[i][1])];
    const q: Pt = [f1(poly[(i + 1) % poly.length][0]), f1(poly[(i + 1) % poly.length][1])];
    pts.push(p);
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const border = onEdge(p) && onEdge(q) && (Math.abs(p[0] - q[0]) < 0.01 || Math.abs(p[1] - q[1]) < 0.01);
    if (border || len < 4) continue;
    const fwd = p[0] < q[0] || (p[0] === q[0] && p[1] < q[1]);
    const [A, B] = fwd ? [p, q] : [q, p];
    const r = rng(hash(`${A}|${B}`));
    const nx = -(B[1] - A[1]) / len; const ny = (B[0] - A[0]) / len;
    const steps = Math.max(2, Math.round(len / 5));
    const mids: Pt[] = [];
    for (let k = 1; k < steps; k++) {
      const t = k / steps; const off = (r() - 0.5) * 2.4;
      mids.push([f1(A[0] + (B[0] - A[0]) * t + nx * off), f1(A[1] + (B[1] - A[1]) * t + ny * off)]);
    }
    pts.push(...(fwd ? mids : mids.reverse()));
  }
  return 'M' + pts.map((p) => `${p[0]} ${p[1]}`).join('L') + 'Z';
}

// The river runs in from the top-left, through the ford, past the reeds and out at the bottom.
const RIVER: Pt[] = [[4, -2], [8, 27], [12, 57], [18.5, 82], [24, 96], [27.7, 107], [29.3, 117], [31, 128]];
const RIVER_D = 'M4 -2 C7 20 10 50 18.5 82 S26 100 27.7 107 S30 120 31 128';

interface Deco { k: string; x: number; y: number; s: number }
interface Area { id: string; style: Style; d: string; deco: Deco[]; site: Pt }

/** The fixed layout: areas, their borders and the things drawn on them. */
export function layout(nodes: { id: string; biome: MapNode['biome']; x: number; y: number; name: string }[], paths: [string, string][]): Area[] {
  const sites: Pt[] = nodes.map((n) => POS[n.id] ?? [n.x, n.y]);
  const byId = Object.fromEntries(nodes.map((n, i) => [n.id, i]));
  const trails: [Pt, Pt][] = paths.map(([a, b]) => [sites[byId[a]], sites[byId[b]]]);
  return nodes.map((n, i) => {
    let poly: Pt[] = [[0, 0], [W, 0], [W, H], [0, H]];
    sites.forEach((s, j) => { if (j !== i) poly = clipHalf(poly, sites[i], s); });
    const style = styleOf(n);
    const site = sites[i];
    const labelHalf = n.name.length * 1.05 + 1.5;
    const r = rng(hash(n.id));
    const want: Record<Style, [string, number][]> = {
      grass: [['tuft', 26], ['flower', 6]],
      clover: [['tuft', 16], ['clover', 26]],
      birch: [['birch', 16], ['tuft', 6]],
      pines: [['pine', 30]],
      ford: [['tuft', 12], ['rock', 4]],
      reeds: [['reed', 22], ['tuft', 6]],
      ridge: [['peak', 6], ['rock', 8], ['tuft', 4]],
      glen: [['hill', 7], ['pine', 6], ['tuft', 10]],
    };
    const deco: Deco[] = [];
    const nearest = (p: Pt) => {
      let best = Infinity; let second = Infinity;
      for (const s of sites) {
        const d = Math.hypot(p[0] - s[0], p[1] - s[1]);
        if (d < best) { second = best; best = d; } else if (d < second) second = d;
      }
      return { best, second };
    };
    for (const [k, count] of want[style]) {
      const big = k === 'peak' || k === 'hill';
      let placed = 0;
      for (let tries = 0; tries < 900 && placed < count; tries++) {
        const p: Pt = [r() * W, r() * H];
        const { best, second } = nearest(p);
        const dSelf = Math.hypot(p[0] - site[0], p[1] - site[1]);
        if (Math.abs(dSelf - best) > 1e-6 || second - best < (big ? 4.5 : 2.2)) continue; // in this area, off its border
        if (dSelf < (big ? 7.5 : style === 'birch' ? 4.2 : 5.5)) continue; // clear of the marker
        if (Math.abs(p[0] - site[0]) < labelHalf && p[1] > site[1] + 2 && p[1] < site[1] + 11) continue; // clear of the name
        if (trails.some(([a, b]) => segDist(p, a, b) < (big ? 3.5 : 1.7))) continue; // off the trails
        const dr = lineDist(p, RIVER);
        if (k === 'reed' ? dr < 2.2 || dr > 9 : dr < (big ? 5 : 2.6)) continue; // reeds line the river; nothing else stands in it
        if (deco.some((o) => Math.hypot(o.x - p[0], o.y - p[1]) < (big || o.k === 'peak' || o.k === 'hill' ? 5.5 : k === 'birch' ? 1.7 : 1.9))) continue;
        deco.push({ k, x: f1(p[0]), y: f1(p[1]), s: f1(0.85 + r() * 0.35) });
        placed++;
      }
    }
    if (style === 'ford') {
      // stepping stones across the water, just below the crossing
      for (const t of [0, 1, 2]) deco.push({ k: 'stone', x: f1(site[0] + 2.6 + t * 1.5), y: f1(site[1] + 4.2 - t * 1.1), s: 1 });
    }
    deco.sort((a, b) => a.y - b.y); // things lower down are nearer, so they are drawn over things behind them
    return { id: n.id, style, d: wavy(poly), deco, site };
  });
}

// --- colours and drawing --------------------------------------------------------------------------------

function areaFill(style: Style, biome: MapNode['biome'], season: number) {
  const g = groundLook(biome, season);
  const winter = season === 3;
  if (style === 'ridge') return { fill: winter ? '#dfe4ec' : mix(g.light, '#a3a6ad', 0.55), dark: winter ? '#aab3c2' : '#6c707a', accent: g.accent };
  if (style === 'glen') {
    const f = groundLook('forest', season);
    return { fill: winter ? '#e3e9f0' : mix(g.light, f.light, 0.6), dark: winter ? '#9fb0bf' : mix(g.dark, f.dark, 0.6), accent: g.accent };
  }
  if (style === 'clover') return { fill: winter ? g.light : mix(g.light, '#8fd06a', 0.25), dark: g.dark, accent: g.accent };
  if (style === 'pines') return { fill: winter ? g.light : mix(g.light, g.dark, 0.35), dark: g.dark, accent: g.accent };
  return { fill: g.light, dark: g.dark, accent: g.accent };
}

function decoEl(d: Deco, i: number, c: { dark: string; accent: string }, season: number): ReactElement | null {
  const { x, y, s } = d;
  const winter = season === 3;
  const autumn = season === 2;
  switch (d.k) {
    case 'tuft':
      return <path key={i} d={`M${x - 0.8 * s} ${y}L${x - 0.35 * s} ${y - 1.1 * s}L${x} ${y}L${x + 0.4 * s} ${y - 1.3 * s}L${x + 0.85 * s} ${y}`}
        fill="none" stroke={c.dark} strokeWidth={0.35} strokeLinejoin="round" />;
    case 'flower':
      return winter ? null : <circle key={i} cx={x} cy={y} r={0.5 * s} fill={c.accent} />;
    case 'clover':
      return winter ? <circle key={i} cx={x} cy={y} r={0.35} fill="#c3ccdc" />
        : <g key={i}><circle cx={x - 0.4} cy={y} r={0.5} fill={c.dark} /><circle cx={x + 0.4} cy={y} r={0.5} fill={c.dark} />
          <circle cx={x} cy={y - 0.6} r={0.5} fill={c.dark} />{i % 3 === 0 && <circle cx={x} cy={y - 0.2} r={0.42} fill={autumn ? '#f6e0a0' : '#f6c4d4'} />}</g>;
    case 'birch': {
      const leaf = winter ? '#eef2f8' : autumn ? (i % 2 ? '#e0a040' : '#c86a2a') : i % 2 ? '#8acb6a' : '#6fb45a';
      return <g key={i}><rect x={x - 0.22} y={y - 1.6 * s} width={0.44} height={1.7 * s} fill="#f4f1e6" />
        <circle cx={x} cy={y - 2.2 * s} r={1.25 * s} fill={leaf} stroke={winter ? '#aebccc' : 'rgba(20,40,20,0.35)'} strokeWidth={0.25} /></g>;
    }
    case 'pine':
      return <g key={i}><path d={`M${x} ${y - 3.2 * s}L${x + 1.35 * s} ${y - 0.3 * s}L${x - 1.35 * s} ${y - 0.3 * s}Z`}
        fill={autumn ? '#2f5a38' : '#25503a'} stroke="rgba(8,20,12,0.45)" strokeWidth={0.2} />
        {winter && <path d={`M${x} ${y - 3.2 * s}L${x + 0.65 * s} ${y - 1.8 * s}L${x - 0.65 * s} ${y - 1.8 * s}Z`} fill="#f4f6fa" />}
        <rect x={x - 0.2} y={y - 0.35 * s} width={0.4} height={0.6} fill="#5a3e24" /></g>;
    case 'reed':
      return <g key={i}><path d={`M${x} ${y}L${x + 0.25} ${y - 2.3 * s}`} stroke={winter ? '#a89a70' : '#3f7e3a'} strokeWidth={0.3} />
        <ellipse cx={x + 0.27} cy={y - 2.4 * s} rx={0.25} ry={0.6} fill="#7a5230" /></g>;
    case 'rock':
      return <ellipse key={i} cx={x} cy={y} rx={0.95 * s} ry={0.6 * s} fill={winter ? '#c9d0dc' : '#8a8e98'} stroke="rgba(20,22,30,0.4)" strokeWidth={0.2} />;
    case 'stone':
      return <ellipse key={i} cx={x} cy={y} rx={0.7} ry={0.45} fill="#c9c4b4" stroke="rgba(20,22,30,0.5)" strokeWidth={0.2} />;
    case 'peak':
      return <g key={i}><path d={`M${x - 3.4 * s} ${y}L${x} ${y - 4 * s}L${x + 3.4 * s} ${y}Z`} fill={winter ? '#b8c2d2' : '#7b808c'} stroke="rgba(20,22,30,0.5)" strokeWidth={0.25} strokeLinejoin="round" />
        <path d={`M${x} ${y - 4 * s}L${x + 3.4 * s} ${y}L${x + 1 * s} ${y}Z`} fill="rgba(0,0,0,0.16)" />
        <path d={`M${x - 1.15 * s} ${y - 2.65 * s}L${x} ${y - 4 * s}L${x + 1.15 * s} ${y - 2.65 * s}L${x + 0.4 * s} ${y - 2.25 * s}L${x - 0.3 * s} ${y - 2.75 * s}Z`} fill="#f6f8fb" /></g>;
    case 'hill':
      return <path key={i} d={`M${x - 3.2 * s} ${y}Q${x} ${y - 3.6 * s} ${x + 3.2 * s} ${y}Z`} fill={c.dark} opacity={0.75} />;
    default:
      return null;
  }
}

/** Cloud over an area you have not seen yet. */
function fogPuffs(a: Area): ReactElement[] {
  const r = rng(hash(a.id + 'fog'));
  return a.deco.filter((_, i) => i % 3 === 0).slice(0, 7).map((d, i) => (
    <ellipse key={i} cx={d.x} cy={d.y - 1} rx={2.4 + r() * 1.6} ry={1.3 + r() * 0.7} fill="#4a5276" opacity={0.55} />
  ));
}

/** A tiny twig nest with two eggs: a place with cover where a mouse can nest. Drawn, not an emoji, so every phone shows it. */
function NestMark(p: { x: number; y: number }) {
  return (
    <g className="mnest" transform={`translate(${f1(p.x)} ${f1(p.y)})`} aria-hidden="true">
      <ellipse cx={0} cy={0.2} rx={2.2} ry={1.5} fill="rgba(12,14,21,0.55)" />
      <ellipse cx={-0.55} cy={-0.35} rx={0.6} ry={0.75} fill="#f4efe2" />
      <ellipse cx={0.55} cy={-0.3} rx={0.6} ry={0.75} fill="#e9e2cf" />
      <path d="M-1.9 -0.1 Q0 1.9 1.9 -0.1 Q0 1.1 -1.9 -0.1Z" fill="#a5743f" stroke="#5b3b1c" strokeWidth={0.3} />
    </g>
  );
}

/** The world as a little illustrated map. Tap a neighbouring place to travel there. Cloud hides what you cannot see yet. */
export function Minimap(p: { map: RunView['map']; emoji: string; canTravel: boolean; onTravel: (id: string) => void; panel?: string }) {
  const { nodes, paths } = p.map;
  const season = p.map.season ?? 0;
  const winter = season === 3;
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const shape = nodes.map((n) => `${n.id}:${n.x},${n.y}`).join(';');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const areas = useMemo(() => layout(nodes, paths), [shape]);
  const stripes = 'mstripes' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const known = nodes.map((n) => (n.known ? '1' : '0')).join('');
  const land = useMemo(() => (
    <g aria-hidden="true">
      {areas.map((a) => {
        const n = byId[a.id];
        const c = areaFill(a.style, n.biome, season);
        return (
          <g key={a.id} className="marea" data-area={a.id}>
            <path d={a.d} fill={c.fill} stroke="rgba(20,24,16,0.45)" strokeWidth={0.45} strokeLinejoin="round" />
            {a.style === 'glen' && <ellipse cx={a.site[0]} cy={a.site[1] + 0.5} rx={9} ry={5} fill={winter ? '#f4f7fb' : mix(c.fill, '#9ad07a', 0.45)} opacity={0.7} />}
            {a.style === 'ridge' && !winter && <path d={a.d} fill={`url(#${stripes})`} opacity={0.35} />}
            {a.deco.map((d, i) => decoEl(d, i, c, season))}
          </g>
        );
      })}
      <path d={RIVER_D} fill="none" stroke="#24506e" strokeWidth={3.6} strokeLinecap="round" />
      <path d={RIVER_D} fill="none" stroke={winter ? '#b9d8ee' : '#4f9fd8'} strokeWidth={2.7} strokeLinecap="round" />
      <path d={RIVER_D} fill="none" stroke={winter ? '#f2f8fd' : '#9fd6f6'} strokeWidth={0.6} strokeLinecap="round" strokeDasharray="2.2 3.4" />
      {areas.filter((a) => a.style === 'ford').flatMap((a) => a.deco.filter((d) => d.k === 'stone').map((d, i) => decoEl(d, 100 + i, { dark: '', accent: '' }, season)))}
      {winter && areas.map((a) => a.deco.filter((_, i) => i % 2 === 1).map((d, i) => (
        <circle key={`${a.id}s${i}`} cx={d.x + 1.1} cy={d.y - 0.4} r={0.32} fill="#ffffff" opacity={0.9} />
      )))}
      {areas.filter((a) => !byId[a.id].known).map((a) => (
        <g key={`fog-${a.id}`} className="mfog">
          <path d={a.d} fill="#2b3048" stroke="#2b3048" strokeWidth={0.8} strokeLinejoin="round" />
          {fogPuffs(a)}
        </g>
      ))}
    </g>
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ), [areas, season, known, stripes]);

  return (
    <svg className="minimap" viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Map of nearby places" data-panel={p.panel ?? 'minimap'}>
      <defs>
        <pattern id={stripes} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <rect width="1" height="3" fill="#ffffff" />
        </pattern>
      </defs>
      {land}
      {paths.map(([a, b]) => {
        const A = byId[a]; const B = byId[b];
        const lit = (A.here || B.here);
        const faint = !A.known || !B.known;
        const xy = { x1: px(A.x), y1: py(A.y), x2: px(B.x), y2: py(B.y) };
        return (
          <g key={`${a}-${b}`} className={`mpath${lit ? ' lit' : ''}${faint ? ' faint' : ''}`}>
            <line {...xy} className="mtrailbed" />
            <line {...xy} className="mtrail" />
          </g>
        );
      })}
      {nodes.map((n) => {
        const x = px(n.x); const y = py(n.y);
        const go = n.adjacent && p.canTravel;
        const name = n.nest ? `${n.name} (cover, a mouse can nest)` : n.name;
        const label = !n.known ? 'Unknown place' : n.here ? `${name}, you are here` : go ? `Travel to ${name}` : name;
        return (
          <g key={n.id} data-node={n.id} data-known={n.known} className={`mnode${go ? ' go' : ''}${n.here ? ' here' : ''}`}
            role={go ? 'button' : 'img'} tabIndex={go ? 0 : undefined} aria-label={label}
            onClick={go ? () => p.onTravel(n.id) : undefined}
            onKeyDown={go ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); p.onTravel(n.id); } } : undefined}>
            <title>{label}</title>
            {go && <circle cx={x} cy={y} r={8} fill="transparent" />}
            {n.danger && <circle cx={x} cy={y} r={4.8} fill="rgba(12,14,21,0.35)" stroke={DANGER[n.danger]} strokeWidth={1} />}
            {n.here && <circle cx={x} cy={y} r={5.4} fill="none" stroke="var(--accent)" strokeWidth={1.2} className="herering" />}
            {n.here
              ? <circle cx={x} cy={y} r={3.9} fill="#fff6d6" stroke="#0c0e15" strokeWidth={0.7} className="mpin" />
              : n.known
                ? <circle cx={x} cy={y} r={2.1} fill="#fff6d6" stroke="#0c0e15" strokeWidth={0.7} className="mpin" />
                : <circle cx={x} cy={y} r={2.6} fill="#3a4060" stroke="#8b92b3" strokeWidth={0.45} strokeDasharray="0.9 0.7" className="mpin" />}
            {!n.known && <text x={x} y={y + 1.4} className="mq">?</text>}
            {n.here && <text x={x} y={y + 1.7} className="memoji">{p.emoji}</text>}
            {n.goal && !n.here && <text x={x + 4.4} y={y - 2.4} className="mmark gold">★</text>}
            {n.exposed && <text x={x - 4.4} y={y - 2.4} className="mmark cold">❄</text>}
            {n.nest && <NestMark x={x + (n.here ? 5.6 : 4.2)} y={y - (n.here ? 3.6 : 2.6)} />}
            {n.known && <text x={x} y={y + (n.here ? 9.2 : 6.6)} className={`mlabel${n.here ? ' on' : ''}`}>{n.name}</text>}
          </g>
        );
      })}
      <g className="mcompass" aria-hidden="true" transform="translate(94.5 49.5)">
        <circle r={3.2} fill="rgba(12,14,21,0.55)" stroke="#e9ecf5" strokeWidth={0.3} />
        <path d="M0 -2.6L0.9 0L0 0.6L-0.9 0Z" fill="#ff8f8f" />
        <path d="M0 2.6L0.9 0L0 -0.6L-0.9 0Z" fill="#e9ecf5" />
        <text y={-3.8} className="mcompassn">N</text>
      </g>
    </svg>
  );
}

// ---- Mockup B: the illustrated map, reworked for phones ----------------------------------------------
import { SPRITES, PAL } from '/home/claude/species/src/ui/pixel/art';
import { GLYPHS } from '/home/claude/species/src/ui/pixel/PixelText';
const FP = 0.55; // one font pixel in map units
const tw = (s: string) => ([...s.toUpperCase()].reduce((w, ch) => w + (GLYPHS[ch] ? 6 : 4), 0) - 1) * FP;
function PText(p: { s: string; x: number; y: number; fill: string }) {
  const rects: ReactElement[] = []; let cx = 0;
  for (const ch of p.s.toUpperCase()) {
    const g = GLYPHS[ch]; if (!g) { cx += 4; continue; }
    for (let j = 0; j < 7; j++) for (let i = 0; i < 5; i++) if (g[j * 5 + i] === '#') rects.push(<rect key={`${cx}-${i}-${j}`} x={f1(p.x + (cx + i) * FP)} y={f1(p.y + j * FP)} width={FP + 0.02} height={FP + 0.02} fill={p.fill} />);
    cx += 6;
  }
  return <g shapeRendering="crispEdges">{rects}</g>;
}
function Sprite(p: { rows: string[]; x: number; y: number; s: number }) {
  return <g shapeRendering="crispEdges">{p.rows.flatMap((r, j) => [...r].map((ch, i) => ch !== '.' && PAL[ch] ? <rect key={`${i}-${j}`} x={f1(p.x + i * p.s)} y={f1(p.y + j * p.s)} width={p.s + 0.02} height={p.s + 0.02} fill={PAL[ch]} /> : null))}</g>;
}
const Seed = (p: { x: number; y: number }) => <g><ellipse cx={p.x + 1} cy={p.y + 1.4} rx={0.95} ry={1.3} fill={PAL.t} stroke={PAL.B} strokeWidth={0.25} /></g>;
const Nest = (p: { x: number; y: number }) => (
  <g transform={`translate(${f1(p.x + 1.6)} ${f1(p.y + 1.7)}) scale(0.75)`}>
    <ellipse cx={-0.55} cy={-0.45} rx={0.6} ry={0.75} fill="#f4efe2" /><ellipse cx={0.55} cy={-0.4} rx={0.6} ry={0.75} fill="#e9e2cf" />
    <path d="M-1.9 -0.1 Q0 1.9 1.9 -0.1 Q0 1.1 -1.9 -0.1Z" fill="#a5743f" stroke="#5b3b1c" strokeWidth={0.3} />
  </g>
);
const DCOL = { calm: '#4e9a48', wary: '#ffd34e', dangerous: '#d9534f' } as const;
export interface MockNode { id: string; name: string; biome: MapNode['biome']; known: boolean; here: boolean; adjacent: boolean; danger?: 'calm' | 'wary' | 'dangerous'; food: number; cover: boolean }
export function MapB(p: { nodes: MockNode[]; paths: [string, string][]; season: number }) {
  const { nodes, paths, season } = p; const winter = season === 3;
  const areas = layout(nodes.map((n) => ({ ...n, x: 0, y: 0 })), paths);
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));
  const LH = 16;
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${W} ${H + LH}`} width={368} height={Math.round(368 * (H + LH) / W)}>
      <defs><pattern id="st" width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><rect width="1" height="3" fill="#ffffff" /></pattern></defs>
      <rect width={W} height={H} fill="#2b3048" />
      {areas.map((a) => { const n = byId[a.id]; const c = areaFill(a.style, n.biome, season); return (
        <g key={a.id}>
          <path d={a.d} fill={c.fill} stroke="rgba(20,24,16,0.45)" strokeWidth={0.45} strokeLinejoin="round" />
          {a.style === 'glen' && <ellipse cx={a.site[0]} cy={a.site[1] + 0.5} rx={9} ry={5} fill={winter ? '#f4f7fb' : mix(c.fill, '#9ad07a', 0.45)} opacity={0.7} />}
          {a.style === 'ridge' && !winter && <path d={a.d} fill="url(#st)" opacity={0.35} />}
          {a.deco.map((d, i) => decoEl(d, i, c, season))}
        </g>); })}
      <path d={RIVER_D} fill="none" stroke="#24506e" strokeWidth={3.6} strokeLinecap="round" />
      <path d={RIVER_D} fill="none" stroke={winter ? '#b9d8ee' : '#4f9fd8'} strokeWidth={2.7} strokeLinecap="round" />
      <path d={RIVER_D} fill="none" stroke={winter ? '#f2f8fd' : '#9fd6f6'} strokeWidth={0.6} strokeLinecap="round" strokeDasharray="2.2 3.4" />
      {winter && areas.map((a) => a.deco.filter((_, i) => i % 2 === 1).map((d, i) => <circle key={`${a.id}s${i}`} cx={d.x + 1.1} cy={d.y - 0.4} r={0.32} fill="#ffffff" opacity={0.9} />))}
      {/* fog: soft violet cloud with lighter puffs, so it reads as unexplored, not as rock */}
      {areas.filter((a) => !byId[a.id].known).map((a) => (
        <g key={`fog-${a.id}`}>
          <path d={a.d} fill="#4a5278" stroke="#4a5278" strokeWidth={1.2} strokeLinejoin="round" />
          {fogPuffs(a).map((e, i) => <g key={i} opacity={0.9}>{{ ...e, props: { ...e.props, fill: '#6a73a0', opacity: 1 } }}</g>)}
        </g>))}
      {paths.map(([a, b]) => { const A = byId[a]; const B = byId[b]; const sa = POS[a]; const sb = POS[b];
        const lit = A.here || B.here; const faint = !A.known || !B.known;
        return (<g key={a + b} opacity={faint && !lit ? 0.55 : 1}>
          <line x1={sa[0]} y1={sa[1]} x2={sb[0]} y2={sb[1]} stroke={lit ? 'rgba(12,14,21,0.75)' : 'rgba(40,28,16,0.55)'} strokeWidth={lit ? 2.2 : 1.7} strokeLinecap="round" />
          <line x1={sa[0]} y1={sa[1]} x2={sb[0]} y2={sb[1]} stroke={lit ? '#ffd34e' : faint ? '#9aa0b8' : '#e6cf96'} strokeWidth={lit ? 1.1 : 0.9} strokeLinecap="round" strokeDasharray={lit ? undefined : '1.6 1.1'} />
        </g>); })}
      {nodes.map((n) => { const [x, y] = POS[n.id];
        const icons = n.food * 2.4 + (n.cover ? 3.4 : 0);
        const w = tw(n.name) + 2 + (n.known ? icons + 0.8 : 0);
        const lx = Math.max(0.8, Math.min(W - w - 0.8, x - w / 2)); const ly = y + 4.6;
        return (<g key={n.id}>
          {n.adjacent && <circle cx={x} cy={y} r={5.4} fill="none" stroke="#ffd34e" strokeWidth={0.8} strokeDasharray="1.4 1" />}
          {n.known
            ? <circle cx={x} cy={y} r={3.2} fill={DCOL[n.danger ?? 'calm']} stroke="#0c0e15" strokeWidth={0.8} />
            : <circle cx={x} cy={y} r={3} fill="#3a4060" stroke="#c9cee6" strokeWidth={0.5} strokeDasharray="0.9 0.7" />}
          {!n.known && <PText s="?" x={x - 1.4} y={y - 1.9} fill="#e9ecf5" />}
          {n.known && n.danger && n.danger !== 'calm' && <PText s="!" x={x - 1.4} y={y - 1.9} fill="#1a1c2c" />}
          {n.known && <g>
            <rect x={lx} y={ly} width={w} height={5.6} rx={1} fill="#12141d" stroke="#0c0e15" strokeWidth={0.4} />
            <PText s={n.name} x={lx + 1} y={ly + 0.9} fill={n.here ? '#ffd34e' : '#f4f4f4'} />
            {Array.from({ length: n.food }, (_, k) => <Seed key={k} x={lx + 1 + tw(n.name) + 0.9 + k * 2.4} y={ly + 1.4} />)}
            {n.cover && <Nest x={lx + 1 + tw(n.name) + 0.9 + n.food * 2.4} y={ly + 1.4} />}
          </g>}
          {n.here && <Sprite rows={SPRITES.mouse.slice(5)} x={x - 5.3} y={y - 10.2} s={0.66} />}
        </g>); })}
      {/* legend */}
      <rect x={0} y={H} width={W} height={LH} fill="#0f111a" /><rect x={0} y={H} width={W} height={0.3} fill="#3a4060" />
      {([['Safe', DCOL.calm], ['Wary', DCOL.wary], ['Danger', DCOL.dangerous]] as const).reduce<{ x: number; els: ReactElement[] }>((acc, [t, c]) => {
        acc.els.push(<circle key={t} cx={acc.x + 1.6} cy={H + 4.4} r={1.6} fill={c} stroke="#0c0e15" strokeWidth={0.4} />, <PText key={t + 't'} s={t} x={acc.x + 4.2} y={H + 2.5} fill="#b8c2d0" />);
        acc.x += 4.2 + tw(t) + 4; return acc; }, { x: 2, els: [] }).els}
      <Seed x={2} y={H + 9.6} /><PText s="Food" x={5} y={H + 9.6} fill="#b8c2d0" />
      <Nest x={5 + tw('Food') + 3} y={H + 9.8} /><PText s="Cover" x={5 + tw('Food') + 7} y={H + 9.6} fill="#b8c2d0" />
      <circle cx={5 + tw('Food') + 7 + tw('Cover') + 5} cy={H + 11.5} r={1.8} fill="none" stroke="#ffd34e" strokeWidth={0.5} strokeDasharray="1 0.6" />
      <PText s="Can go" x={5 + tw('Food') + 7 + tw('Cover') + 8} y={H + 9.6} fill="#b8c2d0" />
    </svg>
  );
}
