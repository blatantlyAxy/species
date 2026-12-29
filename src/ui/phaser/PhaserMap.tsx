// 2.8.0 groundwork: the tile map, drawn by Phaser (MapScene.ts). Same props, same tap targets and same words for
// screen readers as TileMap.tsx; only the picture changes. Tap a place you can go and your animal walks the trail
// tile by tile, then the Travel is played as before. The corner map walks you to your new place after any Travel.
import { useEffect, useMemo, useRef } from 'react';
import * as Phaser from 'phaser';
import type { RunView } from '../../engine';
import type { SpriteId } from '../pixel/art';
import { MAP_H, MAP_W, RING_R, cornerWindow, mapSite, paintMap, plateRect } from '../pixel/mapArt';
import type { Rect } from '../pixel/mapArt';
import { reducedMotion } from '../motion';
import { placeLabel } from '../TileMap';
import { MapScene } from './MapScene';
import { MOVE, tilePath, type Pt } from './walk';

type Props = {
  map: RunView['map']; sprite?: SpriteId | null; canTravel: boolean; onTravel: (id: string) => void; panel?: string;
};

const site = (n: { id: string; x: number; y: number }): Pt => { const [x, y] = mapSite(n); return { x, y }; };

export default function PhaserMap(p: Props) {
  const corner = p.panel === 'cornermap';
  const { nodes, paths } = p.map;
  const view: Rect = corner ? cornerWindow(nodes) : { x: 0, y: 0, w: MAP_W, h: MAP_H };
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<MapScene | null>(null);
  const walking = useRef(false);
  const lastHere = useRef<string | null>(null);
  const here = nodes.find((n) => n.here) ?? null;

  // the land, without the animal (Phaser draws that)
  const key = JSON.stringify([p.map, p.canTravel, corner]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const pic = useMemo(() => paintMap(p.map, { labels: !corner, canTravel: p.canTravel, sprite: null }), [key]);

  // one Phaser game per map, made once; its size never changes (the corner window is always the same size)
  useEffect(() => {
    const s = new MapScene(view);
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current!,
      width: view.w * MOVE.detail,
      height: view.h * MOVE.detail,
      backgroundColor: '#2b3048',
      pixelArt: true,
      banner: false,
      audio: { noAudio: true },
      input: corner ? false : undefined,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.NO_CENTER },
      scene: s,
    });
    s.ready.then((r) => { scene.current = r; syncRef.current(); });
    return () => { scene.current = null; game.destroy(true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Tell the scene what the game says now. When you have just moved one trail along, walk there first. */
  function sync() {
    const s = scene.current;
    if (!s) return;
    const prev = lastHere.current ? nodes.find((n) => n.id === lastHere.current) : null;
    const moved = !!(prev && here && prev.id !== here.id && !walking.current
      && paths.some(([a, b]) => (a === prev.id && b === here.id) || (b === prev.id && a === here.id)));
    lastHere.current = here?.id ?? null;
    if (moved && prev && here && !reducedMotion()) {
      s.sync(pic, view, p.sprite, site(prev));
      walking.current = true;
      void s.walk(site(prev), tilePath(site(prev), site(here)), corner ? view : undefined).then(() => { walking.current = false; });
      return;
    }
    s.sync(pic, view, p.sprite, here ? site(here) : null);
  }
  const syncRef = useRef(sync);
  syncRef.current = sync;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(sync, [pic, p.sprite, view.x, view.y, here?.id]);

  /** Tap a place you can go: walk the trail, then play the Travel. */
  const go = (id: string) => {
    if (walking.current) return;
    const s = scene.current;
    const to = nodes.find((n) => n.id === id);
    if (!s || !here || !to || reducedMotion()) { p.onTravel(id); return; }
    walking.current = true;
    s.sync(paintMap(p.map, { labels: !corner, canTravel: false, sprite: null }), view, p.sprite, site(here));
    void s.walk(site(here), tilePath(site(here), site(to))).then(() => p.onTravel(id));
  };

  return (
    <div className="tilemap phasermap" data-panel={p.panel ?? 'minimap'} data-map="phaser" role="group" aria-label="Map of nearby places"
      style={{ aspectRatio: `${view.w} / ${view.h}` }}>
      <div ref={host} className="phaserhost" aria-hidden="true" />
      <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} className="tilehits">
        {nodes.map((n) => {
          const [x, y] = mapSite(n);
          const can = n.adjacent && p.canTravel;
          const label = placeLabel(n, can);
          const plate = corner ? null : plateRect(n);
          return (
            <g key={n.id} data-node={n.id} data-known={n.known} className={`mnode${can ? ' go' : ''}${n.here ? ' here' : ''}`}
              role={can ? 'button' : 'img'} tabIndex={can ? 0 : undefined} aria-label={label}
              onClick={can ? () => go(n.id) : undefined}
              onKeyDown={can ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); go(n.id); } } : undefined}>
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
