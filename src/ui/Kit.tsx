/**
 * 3.0 screens (Dec 2026): small shared pieces for the screens outside the map. Pixel icons drawn in the game's own
 * 16 colours (PAL) with the same dark outline as the animals, and the heading bar every screen opens with.
 */
import type { ReactNode } from 'react';
import { ICON_SHEET as iconSheet } from './art/assets';
import { ICON_SLOTS } from './art/icons';
import { PixelHeading } from './pixel/PixelText';
import { SpeciesSprite } from './pixel/Art';
import type { SpriteId } from './pixel/art';
import { ROAM_ANIMALS } from './roam/roamArt';
import type { Pic, RoamAnimal } from './roam/roamArt';
import type { SpeciesId } from '../engine/types';

/**
 * The game's icons: one 16 px sheet made with SpriteCook (Dec 27), in the game's 16 colours with the dark outline.
 * Drawn at whole multiples of 16 so every pixel stays square.
 */
const ICON_INDEX: Record<string, number> = ICON_SLOTS;
const ICON_COUNT = Object.keys(ICON_INDEX).length;
export type IconId = 'book' | 'lens' | 'star' | 'gear' | 'soundOn' | 'chat' | 'back' | 'play' | 'soundOff' | 'lock' | 'paw'
  | 'heart' | 'acorn' | 'bolt' | 'drop' | 'leaf' | 'moon' | 'love' | 'shield' | 'grass' | 'trophy';

/** A pixel icon. Decorative: the button or line beside it carries the words. */
export function Icon(p: { id: IconId; size?: number; className?: string }) {
  const size = Math.max(16, Math.round((p.size ?? 32) / 16) * 16);
  const i = ICON_INDEX[p.id] ?? 0;
  return (
    <span className={`pxicon ${p.className ?? ''}`} aria-hidden="true" style={{
      width: size, height: size, backgroundImage: `url(${iconSheet})`, backgroundSize: `${ICON_COUNT * size}px ${size}px`,
      backgroundPosition: `-${i * size}px 0`,
    }} />
  );
}

/** The bar a screen opens with: its title in pixel letters on the green ribbon, and a Back button at its left. */
export function ScreenHead(p: { title: string; onBack?: () => void; backLabel?: string; children?: ReactNode }) {
  return (
    <div className="screenhead">
      {p.onBack && (
        <button type="button" className="backchip" onClick={p.onBack}>
          <Icon id="back" size={16} /><span>{p.backLabel ?? 'Back'}</span>
        </button>
      )}
      <PixelHeading text={p.title}>{p.children}</PixelHeading>
    </div>
  );
}

/** One of the free-roam pictures (SpriteCook, fitted to the game's colours) as crisp SVG pixels. */
export function PicSprite(p: { pic: Pic; className?: string; flip?: boolean }) {
  const { pic } = p;
  const rects: ReactNode[] = [];
  pic.rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const c = row[x];
      if (c === '.') { x++; continue; }
      let l = 1;
      while (row[x + l] === c) l++;
      const i = parseInt(c, 36);
      rects.push(<rect key={`${x}.${y}`} x={p.flip ? pic.w - x - l : x} y={y} width={l} height={1} fill={pic.pal[i]} />);
      x += l;
    }
  });
  return (
    <svg className={`speciessprite ${p.className ?? ''}`} viewBox={`0 0 ${pic.w} ${pic.h}`} shapeRendering="crispEdges" aria-hidden="true">{rects}</svg>
  );
}

/** Which free-roam picture stands for a species on the menus, where there is one. */
const MENU_PIC: Partial<Record<SpeciesId | 'fox' | 'hawk', RoamAnimal>> = { deer: 'stag', wolf: 'wolf', hare: 'hare', moose: 'moose', dormouse: 'dormouse' };

/** A species on the menus: the new free-roam art where it exists, else the game's own sprite. Size by CSS (px * 16). */
export function MenuSprite(p: { id: SpriteId; px?: number; locked?: boolean; className?: string }) {
  const a = MENU_PIC[p.id as SpeciesId];
  const size = 16 * (p.px ?? 3);
  if (!a || p.locked) return <SpeciesSprite id={p.id} px={p.px} locked={p.locked} className={p.className} />;
  return <span className={`menusprite ${p.className ?? ''}`} style={{ width: size, height: size }}><PicSprite pic={ROAM_ANIMALS[a][0]} /></span>;
}
