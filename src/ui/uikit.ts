/**
 * 3.0 screens (Dec 2026): the look of every screen outside the map, drawn from the same 16 colours as the map and the
 * animals (PAL in pixel/art.ts), with the same dark outline. Panels, buttons, tags and the grass behind the menus are
 * tiny pixel grids turned into images once at start-up and handed to theme.css as CSS variables, so the frames stay
 * crisp pixel art at any size (9-slice border images, scaled up with image-rendering: pixelated).
 */
import { PAL } from './pixel/art';

type Grid = string[];
/** Extra shades the frames use beside PAL: the map's own summer grass (roamDraw) and a few button shades. */
const EXTRA: Record<string, string> = {
  '.': 'transparent',
  L: '#6fbf5c', // light grass (map, summer)
  M: '#5faa4f', // grass (map, summer)
  N: '#3f7e3a', // dark grass (map, summer)
  R: '#9a3430', // dark red, a danger button's shade
  Y: '#c99a2a', // dark yellow, a gold button's shade
  P: '#fbf6e8', // paper, a touch warmer than white, inside panels
  Q: '#efe4c6', // paper shade, for rows inside a panel
  U: '#3f86b8', // dark water, a water button's lower rim (map)
  S: '#c8607a', // dark pink, a mating button's lower rim
};
const colour = (c: string) => EXTRA[c] ?? PAL[c] ?? 'transparent';

function gridURL(g: Grid): string {
  const h = g.length, w = g[0].length;
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  if (!ctx) return 'none';
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = colour(g[y][x]);
    if (c === 'transparent') continue;
    ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1);
  }
  return `url("${cv.toDataURL('image/png')}")`;
}

/** A button frame: outline k, rounded corners, a light top row, the face, a two-row shade at the bottom.
 * 2.10.17 (his word, Jan 2: "lets add a rounded button feel"): the corners step in three art pixels, not one, so a
 * button reads round while staying pixel art; the corner still fits the 3-pixel slice the 9-slice border uses. */
const button = (hi: string, face: string, shade: string): Grid => [
  '...kk...',
  `.kk${hi.repeat(2)}kk.`,
  `.k${face.repeat(4)}k.`,
  `k${face.repeat(6)}k`,
  `k${face.repeat(6)}k`,
  `.k${shade.repeat(4)}k.`,
  `.kk${shade.repeat(2)}kk.`,
  '...kk...',
];
/** The same button pressed down: the shade gone, the face sits where the shade was. */
const pressed = (face: string): Grid => [
  '...kk...',
  `.kk${face.repeat(2)}kk.`,
  `.k${face.repeat(4)}k.`,
  `k${face.repeat(6)}k`,
  `k${face.repeat(6)}k`,
  `.k${face.repeat(4)}k.`,
  `.kk${face.repeat(2)}kk.`,
  '...kk...',
];

const FRAMES: Record<string, Grid> = {
  // panels: dark outline, a one-pixel tan band like the edge of a page in a field guide, paper inside
  panel: [
    '.kkkkkk.',
    'kttttttk',
    'ktPPPPtk',
    'ktPPPPtk',
    'ktPPPPtk',
    'ktPPPPtk',
    'kttttttk',
    '.kkkkkk.',
  ],
  // a panel row (a card inside a panel): outline, warm shade face
  row: [
    '.kkkkkk.',
    'kQQQQQQk',
    'kQQQQQQk',
    'kQQQQQQk',
    'kQQQQQQk',
    'kQQQQQQk',
    'kQQQQQQk',
    '.kkkkkk.',
  ],
  // 2.10.17: a row that is a button (the animal picker's rows), with the buttons' rounder corners
  rowRound: [
    '...kk...',
    '.kkQQkk.',
    '.kQQQQk.',
    'kQQQQQQk',
    'kQQQQQQk',
    '.kQQQQk.',
    '.kkQQkk.',
    '...kk...',
  ],
  rowOn: [
    '.kkkkkk.',
    'kyyyyyyk',
    'kyPPPPyk',
    'kyPPPPyk',
    'kyPPPPyk',
    'kyPPPPyk',
    'kyyyyyyk',
    '.kkkkkk.',
  ],
  btn: button('w', 'w', 'g'),
  btnDown: pressed('w'),
  btnGo: button('L', 'v', 'V'),
  btnGoDown: pressed('v'),
  btnGold: button('w', 'y', 'Y'),
  btnGoldDown: pressed('y'),
  btnBad: button('p', 'r', 'R'),
  btnBadDown: pressed('r'),
  btnOff: [
    '...kk...',
    '.kkggkk.',
    '.kgPPgk.',
    'kgPPPPgk',
    'kgPPPPgk',
    '.kgPPgk.',
    '.kkggkk.',
    '...kk...',
  ],
  // text boxes: outline, a shade row at the top as if the box were sunk into the page
  field: [
    'kkkkkkkk',
    'kggggggk',
    'kwwwwwwk',
    'kwwwwwwk',
    'kwwwwwwk',
    'kwwwwwwk',
    'kwwwwwwk',
    'kkkkkkkk',
  ],
  // the heading ribbon at the top of a screen: deep leaf green with a lighter top edge
  ribbon: [
    '.kkkkkk.',
    'kvvvvvvk',
    'kVVVVVVk',
    'kVVVVVVk',
    'kVVVVVVk',
    'kVVVVVVk',
    'kkkkkkkk',
    '.kkkkkk.',
  ],
  // small tags (gene points, lucky, on/off)
  tag: ['.kkkk.', 'kwwwwk', 'kwwwwk', 'kwwwwk', 'kwwwwk', '.kkkk.'],
  tagGo: ['.kkkk.', 'kLLLLk', 'kLLLLk', 'kLLLLk', 'kLLLLk', '.kkkk.'],
  tagDim: ['.kkkk.', 'kggggk', 'kggggk', 'kggggk', 'kggggk', '.kkkk.'],
  tagGold: ['.kkkk.', 'kyyyyk', 'kyyyyk', 'kyyyyk', 'kyyyyk', '.kkkk.'],
  tagBad: ['.kkkk.', 'krrrrk', 'krrrrk', 'krrrrk', 'krrrrk', '.kkkk.'],
  // a meter's empty track
  track: ['.kkkk.', 'kDDDDk', 'kDDDDk', 'kDDDDk', 'kDDDDk', '.kkkk.'],
};

/** The grass behind the menus: the map's summer meadow, dithered, with a few darker tufts and the odd flower. */
function grass(): Grid {
  const W = 32, H = 32;
  let s = 7;
  const r = () => { s = (s * 1103515245 + 12345) >>> 0; return (s >>> 8) / 16777216; };
  const g: string[][] = [];
  for (let y = 0; y < H; y++) {
    const row: string[] = [];
    for (let x = 0; x < W; x++) row.push(r() < 0.07 ? 'N' : r() < 0.06 ? 'L' : 'M');
    g.push(row);
  }
  const tuft = (x: number, y: number) => {
    for (const [dx, dy] of [[0, 0], [2, 0], [1, -1], [0, -1], [2, -1]] as const) g[(y + dy + H) % H][(x + dx) % W] = 'N';
  };
  for (let i = 0; i < 4; i++) tuft(Math.floor(r() * W), Math.floor(r() * H));
  for (let i = 0; i < 3; i++) g[Math.floor(r() * H)][Math.floor(r() * W)] = r() < 0.5 ? 'y' : 'w';
  return g.map((row) => row.join(''));
}

/** The free-roam A button as a round pixel disc, like the stick: dark outline, a coloured rim with a darker lower
 * edge, a paper face with a white spot. 24 by 24 grid, scaled to the button. */
function ball(rim: string, rimLo: string): Grid {
  const n = 24, r = n / 2, g: string[] = [];
  for (let y = 0; y < n; y++) {
    let row = '';
    for (let x = 0; x < n; x++) {
      const d = Math.hypot(x + 0.5 - r, y + 0.5 - r);
      const dt = Math.hypot(x + 0.5 - r, y + 0.5 - r * 0.85);
      if (d > r) row += '.';
      else if (d > r - 1.3) row += 'k';
      else if (d > r - 3.4) row += y > r + 2 ? rimLo : rim;
      else if (d > r - 4.4) row += 'k';
      else row += dt < r * 0.32 ? 'w' : 'P';
    }
    g.push(row);
  }
  return g;
}

let installed = false;
export function installUiKit(): void {
  if (installed || typeof document === 'undefined') return;
  installed = true;
  const root = document.documentElement.style;
  for (const [name, g] of Object.entries(FRAMES)) root.setProperty(`--f-${name}`, gridURL(g));
  root.setProperty('--f-grass', gridURL(grass()));
  root.setProperty('--f-ballWater', gridURL(ball('u', 'U')));
  root.setProperty('--f-ballFood', gridURL(ball('v', 'V')));
  root.setProperty('--f-ballLove', gridURL(ball('p', 'S')));
  root.setProperty('--f-ballNight', gridURL(ball('G', 'D')));
}
