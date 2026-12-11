import { PAL, SPRITES, type SpriteId } from './art';

/** One sprite as crisp SVG squares, for screens outside the scene. Decorative unless given a label. */
export function PixelSprite(p: { id: SpriteId; px?: number; className?: string; label?: string }) {
  const rows = SPRITES[p.id];
  const size = rows.length;
  const px = p.px ?? 8;
  const cells: { x: number; y: number; c: string }[] = [];
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = PAL[row[x]];
      if (c) cells.push({ x, y, c });
    }
  });
  return (
    <svg className={p.className} width={size * px} height={size * px} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges"
      role={p.label ? 'img' : undefined} aria-label={p.label} aria-hidden={p.label ? undefined : true}>
      {cells.map((cell) => <rect key={`${cell.x},${cell.y}`} x={cell.x} y={cell.y} width={1} height={1} fill={cell.c} />)}
    </svg>
  );
}
