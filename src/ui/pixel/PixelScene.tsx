import { useEffect, useRef, useState } from 'react';
import { FOE_X, GROUND_Y, PLAYER_X, SCENE_H, SCENE_W, SPRITE_PX, drawScene, foeTop, isFlying } from './art';
import type { SceneSpec, SpriteId } from './art';

/** True when this browser can draw the pixel scene. Checked once. */
let canvasOk: boolean | null = null;
export function canDrawPixels(): boolean {
  if (canvasOk === null) {
    try { canvasOk = !!document.createElement('canvas').getContext('2d'); } catch { canvasOk = false; }
  }
  return canvasOk;
}
/** For tests: forget the cached answer. */
export function resetCanvasCheck(): void { canvasOk = null; }

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Name tags sit just above a standing sprite. A flying foe's tag hangs just below it instead, because there is
 * no room above. Positions are fractions of the canvas, which is always shown at its own shape.
 */
const pct = (n: number) => `${(n / SCENE_H) * 100}%`;
const TAG_ABOVE_STANDING = { bottom: pct(SCENE_H - GROUND_Y + SPRITE_PX) };
const foeTagPlace = (foe: SpriteId) => (isFlying(foe) ? { top: pct(foeTop(foe) + SPRITE_PX) } : TAG_ABOVE_STANDING);

/**
 * The pixel scene: a small canvas scaled up with hard edges. It redraws when the scene changes and on a slow
 * two-step idle tick. The tick stops when the tab is hidden or the player prefers reduced motion.
 */
export function PixelScene(p: { spec: Omit<SceneSpec, 'frame'>; playerTag: string; playerLabel: string; foeTag?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [frame, setFrame] = useState(0);
  const { biome, season, place, player, foe, companions, nest } = p.spec;

  useEffect(() => {
    if (reducedMotion()) return;
    let id: ReturnType<typeof setInterval> | null = null;
    const start = () => { if (id === null) id = setInterval(() => setFrame((f) => 1 - f), 480); };
    const stop = () => { if (id !== null) { clearInterval(id); id = null; } };
    const onVis = () => (document.hidden ? stop() : start());
    onVis();
    document.addEventListener('visibilitychange', onVis);
    return () => { stop(); document.removeEventListener('visibilitychange', onVis); };
  }, []);

  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const f = drawScene({ biome, season, place, player, foe, companions, nest, frame });
    const img = ctx.createImageData(f.w, f.h);
    img.data.set(new Uint8ClampedArray(f.px.buffer));
    ctx.putImageData(img, 0, 0);
  }, [biome, season, place, player, foe, companions, nest, frame]);

  return (
    <div className="pixelwrap" data-scene="pixel">
      <canvas ref={ref} className="pixelscene" width={SCENE_W} height={SCENE_H} role="img"
        aria-label={`${p.playerLabel}${p.foeTag ? `, facing ${p.foeTag}` : ''}`} />
      <span className="ptag you" aria-hidden="true" style={{ left: `${((PLAYER_X + 16) / SCENE_W) * 100}%`, ...TAG_ABOVE_STANDING }}>{p.playerTag}</span>
      {p.foeTag && foe && <span className="ptag foe" aria-hidden="true" style={{ left: `${((FOE_X + 16) / SCENE_W) * 100}%`, ...foeTagPlace(foe) }}>{p.foeTag}</span>}
    </div>
  );
}
