import { useEffect, useMemo, useRef } from 'react';
import type { RunView } from '../engine';
import type { SpriteId } from './pixel/art';
import { MAP_H, MAP_W, RING_R, cornerWindow, mapSite, paintMap, plateRect, scant, toRGBA } from './pixel/mapArt';
import type { Rect } from './pixel/mapArt';

/** Words for a place, read out by screen readers and shown on hover. */
export function placeLabel(n: RunView['map']['nodes'][number], go: boolean): string {
  if (!n.known) return 'Unknown place';
  const bits = [n.name];
  if (n.danger) bits.push(n.danger === 'calm' ? 'safe' : n.danger);
  if (n.food !== undefined) bits.push(`food ${n.food} of 3`);
  if (n.goal) bits.push('your goal');
  if (n.exposed) bits.push('deadly cold in winter');
  if (n.nest) bits.push('cover, a mouse can nest');
  const s = bits.join(', ');
  return n.here ? `${s}, you are here` : go ? `Travel to ${s}` : s;
}

/**
 * 2.3.0: the tile map. A pixel picture on a canvas, with a see-through layer of the same size on top that holds one
 * tap target per place (its marker and its name plate), so taps, keys and screen readers work as before.
 * The corner copy shows a window of the map around you, with no name plates.
 */
export function TileMap(p: {
  map: RunView['map']; sprite?: SpriteId | null; canTravel: boolean; onTravel: (id: string) => void; panel?: string;
}) {
  const corner = p.panel === 'cornermap';
  const { nodes } = p.map;
  const view: Rect = corner ? cornerWindow(nodes) : { x: 0, y: 0, w: MAP_W, h: MAP_H };
  const ref = useRef<HTMLCanvasElement>(null);
  const key = JSON.stringify([p.map, p.sprite, p.canTravel, corner]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pic = useMemo(() => paintMap(p.map, { labels: !corner, canTravel: p.canTravel, sprite: p.sprite }), [key]);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx || typeof ctx.createImageData !== 'function') return;
    const img = ctx.createImageData(view.w, view.h);
    img.data.set(toRGBA(pic, view));
    ctx.putImageData(img, 0, 0);
  }, [pic, view.x, view.y, view.w, view.h]);

  return (
    <div className="tilemap" data-panel={p.panel ?? 'minimap'} data-map="tiles" role="group" aria-label="Map of nearby places"
      style={{ aspectRatio: `${view.w} / ${view.h}` }}>
      <canvas ref={ref} width={view.w} height={view.h} aria-hidden="true" />
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="tilehits">
        {nodes.map((n) => {
          const [x, y] = mapSite(n);
          const go = n.adjacent && p.canTravel;
          const label = placeLabel(n, go);
          const plate = corner ? null : plateRect(n);
          return (
            <g key={n.id} data-node={n.id} data-known={n.known} className={`mnode${go ? ' go' : ''}${n.here ? ' here' : ''}`}
              role={go ? 'button' : 'img'} tabIndex={go ? 0 : undefined} aria-label={label}
              onClick={go ? () => p.onTravel(n.id) : undefined}
              onKeyDown={go ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); p.onTravel(n.id); } } : undefined}>
              <title>{label}</title>
              <circle cx={x} cy={y} r={RING_R + 3} className="mhit" />
              {plate && <rect x={plate.x} y={plate.y} width={plate.w} height={plate.h} className="mhit plate" />}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** The key under the big map: what the colours and marks mean. Only the marks this map can show. */
export function TileMapKey(p: { map: RunView['map']; canTravel: boolean }) {
  const ns = p.map.nodes;
  const items: [string, string][] = [['calm', 'Safe'], ['wary', 'Wary'], ['dangerous', 'Danger']];
  // 2.3.2: no food marks; a dim place is one with scant food (or no prey for a hunter)
  if (ns.some(scant)) items.push(['scant', ns.some((n) => n.foodKind === 'prey') ? 'No prey' : 'Scant food']);
  if (ns.some((n) => n.goal)) items.push(['goal', 'Goal']);
  if (ns.some((n) => n.nest)) items.push(['nest', 'Nest']);
  if (ns.some((n) => n.exposed)) items.push(['cold', 'Deadly cold']);
  if (p.canTravel) items.push(['go', 'Can go']);
  return (
    <ul className="mapkey" aria-label="Map key">
      {items.map(([k, t]) => <li key={k}><span className={`mk mk-${k}`} aria-hidden="true" />{t}</li>)}
    </ul>
  );
}
