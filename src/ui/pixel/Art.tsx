import { ICON_SHEET as iconSheet } from '../art/assets';
import { ICON_SLOTS } from '../art/icons';
import type { ReactElement } from 'react';
import { PAL, SPRITES, type SpriteId } from './art';
import type { FoodState } from '../../engine';

/*
 * Small pixel pictures for the screens around the game: the title banner, the ending pictures, meter icons, and
 * species sprites that can be shown as a dark shadow while locked. All drawn as crisp SVG squares in the game's palette.
 */

type Cell = { x: number; y: number; w: number; c: string };

/** A sprite's pixels as runs, optionally recoloured, mirrored and moved. */
function spriteRuns(id: SpriteId, ox: number, oy: number, recolor?: (c: string) => string, flip = false): Cell[] {
  const rows = SPRITES[id];
  const out: Cell[] = [];
  rows.forEach((row0, y) => {
    const row = flip ? row0.split('').reverse().join('') : row0;
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (!PAL[ch]) { x++; continue; }
      let e = x + 1;
      while (e < row.length && row[e] === ch) e++;
      out.push({ x: ox + x, y: oy + y, w: e - x, c: recolor ? recolor(PAL[ch]) : PAL[ch] });
      x = e;
    }
  });
  return out;
}
const rects = (cells: Cell[], key: string) => cells.map((r, i) => <rect key={`${key}${i}`} x={r.x} y={r.y} width={r.w} height={1} fill={r.c} />);

const grey = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const v = Math.round((r * 0.3 + g * 0.55 + b * 0.15) * 0.85 + 20);
  return `rgb(${v},${v},${Math.min(255, v + 14)})`;
};
const SHADOW = '#2a2f45';

/** A species sprite at a given pixel size. Locked species show as a dark shadow with only their outline. */
export function SpeciesSprite(p: { id: SpriteId; px?: number; locked?: boolean; className?: string; label?: string }) {
  const px = p.px ?? 3;
  const cells = spriteRuns(p.id, 0, 0, p.locked ? (c) => (c === PAL.k ? '#11131c' : SHADOW) : undefined);
  return (
    <svg className={`speciessprite${p.locked ? ' locked' : ''} ${p.className ?? ''}`} width={16 * px} height={16 * px} viewBox="0 0 16 16"
      shapeRendering="crispEdges" role={p.label ? 'img' : undefined} aria-label={p.label} aria-hidden={p.label ? undefined : true}>
      {rects(cells, 's')}
    </svg>
  );
}

// ---- meter icons, 7 by 7 ----
// The acorn is the Food meter: whole when fed, its kernel half gone when hungry, an empty shell when starving.
const ICONS: Record<'hp' | 'food' | 'food_half' | 'food_empty' | 'en', string[]> = {
  hp: ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...', '.......'],
  food: ['...B...', '.BBBBB.', '.BBBBB.', '.ttttt.', '.ttttt.', '..ttt..', '...t...'],
  food_half: ['...B...', '.BBBBB.', '.BBBBB.', '.o...o.', '.ottto.', '..ttt..', '...t...'],
  food_empty: ['...B...', '.BBBBB.', '.BBBBB.', '.o...o.', '.o...o.', '..o.o..', '...o...'],
  en: ['....yy.', '...yy..', '..yy...', '.yyyyy.', '...yy..', '..yy...', '.yy....'],
};
const ICON_COL: Record<string, string> = { r: '#ff6b74', B: '#8a5a30', t: '#e0b070', o: '#9a7a52', y: '#ffd34e' };

/** A tiny pixel icon for Health (a heart), Food (an acorn that empties as the animal starves) or Energy (a bolt). Decorative. */
export function MeterIcon(p: { kind: 'hp' | 'food' | 'en'; food?: FoodState }) {
  // 3.0 screens (Dec 27): the meters use the SpriteCook icon set (heart, acorn, lightning); a hungry acorn fades and a
  // starving one goes grey, as the drawn acorn did. data-icon keeps naming the state.
  const key = p.kind === 'food' && p.food === 'starving' ? 'food_empty' : p.kind === 'food' && p.food === 'hungry' ? 'food_half' : p.kind;
  const id = p.kind === 'hp' ? 'heart' : p.kind === 'food' ? 'acorn' : 'bolt';
  const n = Object.keys(ICON_SLOTS).length;
  return (
    <span className={`metericon pxicon ${key}`} aria-hidden="true" data-icon={key} style={{
      width: 16, height: 16, backgroundImage: `url(${iconSheet})`, backgroundSize: `${n * 16}px 16px`,
      backgroundPosition: `-${ICON_SLOTS[id] * 16}px 0`,
    }} />
  );
}

// ---- the title banner ----
const W = 80;
const H = 30;
const SKY = ['#8fd0f4', '#9dd6ee', '#acdce6', '#bde3d8', '#cbe9c9', '#d4efc0'];

function sky(top: string[], h: number, key: string): ReactElement[] {
  const band = h / top.length;
  return top.map((c, i) => <rect key={`${key}${i}`} x={0} y={Math.floor(i * band)} width={W} height={Math.ceil(band) + 1} fill={c} />);
}

function hills(y0: number, color: string, seed: number): ReactElement[] {
  const out: ReactElement[] = [];
  for (let x = 0; x < W; x += 2) {
    const h = Math.round(3 + 2.2 * Math.sin((x + seed) / 9) + 1.4 * Math.sin((x + seed * 3) / 4));
    out.push(<rect key={`h${seed}${x}`} x={x} y={y0 - h} width={2} height={h + 1} fill={color} />);
  }
  return out;
}

function ground(y0: number, light: string, dark: string, flowers: string[]): ReactElement[] {
  const out: ReactElement[] = [<rect key="g" x={0} y={y0} width={W} height={H - y0} fill={light} />,
    <rect key="g2" x={0} y={y0} width={W} height={1} fill={dark} />];
  for (let x = 1; x < W; x += 5) {
    const y = y0 + 2 + ((x * 7) % 4);
    out.push(<rect key={`t${x}`} x={x} y={y} width={1} height={1} fill={dark} />, <rect key={`u${x}`} x={x + 1} y={y - 1} width={1} height={1} fill={dark} />);
    if (flowers.length && x % 3 === 1) out.push(<rect key={`f${x}`} x={x + 2} y={y + 1} width={1} height={1} fill={flowers[x % flowers.length]} />);
  }
  return out;
}

/** The title screen's banner: a spring meadow with a mouse, a deer and a wolf. */
export function TitleArt() {
  return (
    <svg className="titleart" viewBox={`0 0 ${W} ${H}`} shapeRendering="crispEdges" role="img" aria-label="A mouse, a deer and a wolf in a meadow">
      {sky(SKY, 24, 's')}
      <rect x={8} y={3} width={4} height={6} fill="#fff0a0" /><rect x={7} y={4} width={6} height={4} fill="#fff0a0" />
      <rect x={30} y={5} width={8} height={2} fill="#ffffff" /><rect x={32} y={4} width={4} height={1} fill="#ffffff" />
      <rect x={58} y={3} width={10} height={2} fill="#ffffff" /><rect x={61} y={2} width={4} height={1} fill="#ffffff" />
      {hills(21, '#7fc27a', 0)}
      {ground(22, '#6fbf5c', '#4e9a48', ['#f6e36b', '#f2a2b0', '#ffffff'])}
      <g className="tbob a">{rects(spriteRuns('mouse', 8, 12), 'm')}</g>
      <g className="tbob b">{rects(spriteRuns('deer', 31, 7), 'd')}</g>
      <g className="tbob c">{rects(spriteRuns('wolf', 56, 8, undefined, true), 'w')}</g>
    </svg>
  );
}

// ---- the picture at the top of the ending screen ----
const ENDINGS = {
  death: { sky: ['#232640', '#2e3150', '#3b3a5e', '#4b4368', '#5a4c70'], hill: '#2f3a4a', light: '#3e4f48', dark: '#2c3a34', flowers: ['#c9c4e8', '#f2a2b0'] },
  old_age: { sky: ['#f0a060', '#f2b070', '#f4c080', '#f4d090', '#f2dca0'], hill: '#b88a58', light: '#c9a04a', dark: '#9a7434', flowers: ['#d9534f', '#f6e36b'] },
  win: { sky: ['#ffe9a0', '#f4ecb0', '#e2efc4', '#cfeccf', '#bfe6dd'], hill: '#6cb05f', light: '#5faa4f', dark: '#3f7e3a', flowers: ['#ffd34e', '#ffffff', '#f2a2b0'] },
};

/** How the life ended, as a little picture: a moonlit field for a death, a sunset for old age, a golden morning for a win. */
export function EndingArt(p: { kind: 'death' | 'old_age' | 'win'; species: SpriteId }) {
  const e = ENDINGS[p.kind];
  const sprite = spriteRuns(p.species, 32, 8, p.kind === 'death' ? grey : undefined);
  const label = p.kind === 'death' ? 'A quiet field under the moon' : p.kind === 'old_age' ? 'The sun setting on a long life' : 'A golden morning';
  return (
    <svg className={`endingart ${p.kind}`} viewBox={`0 0 ${W} 28`} shapeRendering="crispEdges" role="img" aria-label={label}>
      {sky(e.sky, 22, 's')}
      {p.kind === 'death' && <>
        <rect x={64} y={3} width={4} height={5} fill="#e8e6f4" /><rect x={63} y={4} width={6} height={3} fill="#e8e6f4" />
        <rect x={63} y={4} width={2} height={2} fill="#5a4c70" />
        {[[8, 3], [17, 7], [26, 2], [47, 5], [55, 9], [74, 8]].map(([x, y]) => <rect key={`st${x}`} x={x} y={y} width={1} height={1} fill="#ffffff" />)}
      </>}
      {p.kind === 'old_age' && <>
        <rect x={10} y={13} width={10} height={8} fill="#ffe0a0" /><rect x={8} y={15} width={14} height={6} fill="#ffe0a0" />
        <rect x={12} y={12} width={6} height={1} fill="#ffe0a0" />
      </>}
      {p.kind === 'win' && <>
        {[[24, 4], [56, 6], [28, 12], [52, 13], [40, 2]].map(([x, y]) => (
          <g key={`sp${x}`} fill="#ffd34e"><rect x={x} y={y - 1} width={1} height={3} /><rect x={x - 1} y={y} width={3} height={1} /></g>
        ))}
      </>}
      {hills(20, e.hill, 5)}
      {ground(21, e.light, e.dark, e.flowers)}
      <g opacity={p.kind === 'death' ? 0.85 : 1}>{rects(sprite, 'p')}</g>
      {p.kind === 'death' && <>
        <rect x={50} y={19} width={5} height={5} fill="#8a8e98" /><rect x={51} y={18} width={3} height={1} fill="#8a8e98" />
        <rect x={50} y={23} width={1} height={1} fill="#c9c4e8" /><rect x={54} y={23} width={1} height={1} fill="#f2a2b0" />
      </>}
    </svg>
  );
}
