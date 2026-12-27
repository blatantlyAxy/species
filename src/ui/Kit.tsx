/**
 * 3.0 screens (Dec 2026): small shared pieces for the screens outside the map. Pixel icons drawn in the game's own
 * 16 colours (PAL) with the same dark outline as the animals, and the heading bar every screen opens with.
 */
import type { ReactNode } from 'react';
import { PAL } from './pixel/art';
import { PixelHeading } from './pixel/PixelText';

/** 9 by 9 icons. Letters are PAL keys; '.' is empty. */
const ICONS = {
  back: [
    '...kk....',
    '..kwk....',
    '.kwwkkkk.',
    'kwwwwwwwk',
    'kwwwwwwwk',
    '.kwwkkkk.',
    '..kwk....',
    '...kk....',
    '.........',
  ],
  play: [
    'kk.......',
    'kwkk.....',
    'kwwwkk...',
    'kwwwwwkk.',
    'kwwwwwwwk',
    'kwwwwwkk.',
    'kwwwkk...',
    'kwkk.....',
    'kk.......',
  ],
  book: [
    '.kkk.kkk.',
    'kwwwkwwwk',
    'kwkwkwkwk',
    'kwwwkwwwk',
    'kwkwkwkwk',
    'kwwwkwwwk',
    'kwwwkwwwk',
    '.kkkkkkk.',
    '....k....',
  ],
  lens: [
    '.kkkk....',
    'kwwuuk...',
    'kwuuuuk..',
    'kuuuuuk..',
    'kuuuuuk..',
    '.kkkkkBk.',
    '.....kBBk',
    '......kBk',
    '.......k.',
  ],
  star: [
    '....k....',
    '...kyk...',
    '...kyk...',
    'kkkkyykkk',
    'kyyyyyyyk',
    '.kyyyyyk.',
    '.kyykyyk.',
    'kyyk.kyyk',
    'kkk...kkk',
  ],
  gear: [
    '...kkk...',
    '.kkkgkkk.',
    '.kggggk..',
    'kkgkkkgkk',
    'kggk.kggk',
    'kkgkkkgkk',
    '.kggggk..',
    '.kkkgkkk.',
    '...kkk...',
  ],
  soundOn: [
    '...k.....',
    '..kk..k..',
    'kkwk.k.k.',
    'kwwk..k.k',
    'kwwk..k.k',
    'kkwk.k.k.',
    '..kk..k..',
    '...k.....',
    '.........',
  ],
  soundOff: [
    '...k.....',
    '..kk.....',
    'kkwk.r..r',
    'kwwk..rr.',
    'kwwk..rr.',
    'kkwk.r..r',
    '..kk.....',
    '...k.....',
    '.........',
  ],
  chat: [
    '.kkkkkkk.',
    'kwwwwwwwk',
    'kwkkwkkwk',
    'kwwwwwwwk',
    'kwkkkkwwk',
    '.kkwkkkk.',
    '..kk.....',
    '..k......',
    '.........',
  ],
  heart: [
    '.kk...kk.',
    'krrk.kprk',
    'krrrkrrrk',
    'krrrrrrrk',
    '.krrrrrk.',
    '..krrrk..',
    '...krk...',
    '....k....',
    '.........',
  ],
  lock: [
    '..kkkkk..',
    '.kk...kk.',
    '.k.....k.',
    'kkkkkkkkk',
    'kyyyyyyyk',
    'kyyykyyyk',
    'kyyykyyyk',
    'kyyyyyyyk',
    'kkkkkkkkk',
  ],
} as const;
export type IconId = keyof typeof ICONS;

/** A pixel icon. Decorative: the button or line beside it carries the words. */
export function Icon(p: { id: IconId; size?: number; className?: string }) {
  const g = ICONS[p.id];
  const size = p.size ?? 27;
  return (
    <svg className={`pxicon ${p.className ?? ''}`} width={size} height={size} viewBox="0 0 9 9" shapeRendering="crispEdges" aria-hidden="true">
      {g.flatMap((row, y) => [...row].map((c, x) => (c === '.' ? null : <rect key={`${x}.${y}`} x={x} y={y} width={1} height={1} fill={PAL[c]} />)))}
    </svg>
  );
}

/** The bar a screen opens with: its title in pixel letters on the green ribbon, and a Back button at its left. */
export function ScreenHead(p: { title: string; onBack?: () => void; backLabel?: string; children?: ReactNode }) {
  return (
    <div className="screenhead">
      {p.onBack && (
        <button type="button" className="backchip" onClick={p.onBack}>
          <Icon id="back" size={18} /><span>{p.backLabel ?? 'Back'}</span>
        </button>
      )}
      <PixelHeading text={p.title}>{p.children}</PixelHeading>
    </div>
  );
}
