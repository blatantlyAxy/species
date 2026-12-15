import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FOE_X, FOOD_PX, FOOD_SPOTS, FOOD_SPRITES, GROUND_Y, PAL, PLAYER_LIFT, SPRITES, PLAYER_X, SCENE_H, SCENE_W, SKY_MAX, SPRITE_PX, drawScene, foeTop, foodTop, isFlying } from './art';
import { SPECK, mealAt, mealMs } from './meal';
import type { MealShow } from './meal';
import type { FoodSpriteId, SceneSpec, SpriteId } from './art';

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

/** How long the old picture takes to fade away when the scene changes (1.16). */
export const SCENE_FADE_MS = 380;

/** 2.3.0: draw one moment of the meal set piece on its own layer (cleared first). Says whether you are away on a hunt. */
export function paintMeal(cv: HTMLCanvasElement, m: MealShow | undefined, t: number, sky: number, player: SpriteId): boolean {
  const ctx = cv.getContext('2d');
  if (!ctx || typeof ctx.clearRect !== 'function') return false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!m) return false;
  const flyer = isFlying(player);
  const d = mealAt(m, t, flyer);
  // 2.3.2: you, away from your spot on a hunt, over your shadow, two scene pixels per sprite pixel
  if (d.hunter) {
    const { x, rise, flip } = d.hunter;
    const hx = Math.round(x);
    ctx.fillStyle = PAL.k;
    ctx.fillRect(hx + 4, sky + GROUND_Y - 1, 24, 2);
    const top = GROUND_Y - SPRITE_PX - (flyer ? PLAYER_LIFT : 0) - rise;
    const rows = SPRITES[player];
    for (let r = 0; r < rows.length; r++) {
      for (let col = 0; col < rows[r].length; col++) {
        const ch = rows[r][flip ? rows[r].length - 1 - col : col];
        if (!ch || ch === '.' || !PAL[ch]) continue;
        ctx.fillStyle = PAL[ch];
        ctx.fillRect(hx + col * 2, sky + top + r * 2, 2, 2);
      }
    }
  }
  ctx.fillStyle = SPECK;
  d.specks.forEach((s) => ctx.fillRect(s.x, sky + s.y, 1, 1));
  d.crumbs.forEach((c) => { ctx.fillStyle = PAL[c.ch] ?? PAL.b; ctx.fillRect(Math.round(c.x), sky + c.y, 1, 1); });
  if (!d.item) return !!d.hunter;
  const g = FOOD_SPRITES[m.sprite];
  const { x, y, flip, firstCol, flash } = d.item;
  for (let r = 0; r < 8; r++) {
    for (let col = firstCol; col < 8; col++) {
      const ch = g[r][flip ? 7 - col : col];
      if (!ch || ch === '.') continue;
      ctx.fillStyle = flash ? '#ffffff' : PAL[ch];
      ctx.fillRect(Math.round(x) + col * 2, sky + y + r * 2, 2, 2);
    }
  }
  return !!d.hunter;
}

/** Some test browsers (jsdom) have no animation frames. */
const stopRaf = (id: number) => { if (id > 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };

const reducedMotion = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Name tags sit just above a standing sprite. A flying foe's tag hangs just below it instead, because there is
 * no room above. Positions are fractions of the canvas, which is always shown at its own shape; `sky` is the
 * number of extra sky rows drawn above the picture.
 */
const pct = (n: number, sky: number) => `${(n / (SCENE_H + sky)) * 100}%`;
const tagAboveStanding = (sky: number) => ({ bottom: pct(SCENE_H - GROUND_Y + SPRITE_PX, sky) });
const foeTagPlace = (foe: SpriteId, sky: number) =>
  (isFlying(foe) ? { top: pct(sky + foeTop(foe) + SPRITE_PX, sky) } : tagAboveStanding(sky));

/** A box over part of the picture, in scene pixels, as percentages of the canvas (which has `sky` extra rows on top). */
const box = (x: number, y: number, w: number, h: number, sky: number) => ({
  left: `${(x / SCENE_W) * 100}%`, width: `${(w / SCENE_W) * 100}%`,
  top: pct(sky + y, sky), height: pct(h, sky),
});

/**
 * How many sky rows to draw above the picture so the canvas, shown at the box's width, is at least as tall as the
 * box. Rounds up: the canvas sits on the box's floor and any part past its top is clipped.
 */
export function skyRowsFor(boxW: number, boxH: number): number {
  if (!(boxW > 0) || !(boxH > 0)) return 0;
  return Math.max(0, Math.min(SKY_MAX, Math.ceil((SCENE_W * boxH) / boxW) - SCENE_H));
}

/**
 * The pixel scene: a small canvas scaled up with hard edges. It redraws when the scene changes and on a slow
 * two-step idle tick. The tick stops when the tab is hidden or the player prefers reduced motion.
 */
export function PixelScene(p: {
  spec: Omit<SceneSpec, 'frame'>; playerTag: string; playerLabel: string; foeTag?: string;
  /** Fill the parent box: the picture stays on the floor and more sky is drawn above it to reach the top. */
  fill?: boolean;
  /** 2.1.0: the foods on the eat menu, drawn on the ground; each has an invisible button over it. */
  foods?: { id: string; label: string; sprite: FoodSpriteId; disabled?: string }[];
  /** The food tapped once, outlined until it is tapped again or another is chosen. */
  chosenFood?: string | null;
  onFood?: (id: string) => void;
  /** Tapping your animal (opens Rest) and the hunter (says what it is and your odds). */
  onPlayer?: () => void;
  onFoe?: () => void;
  /** 2.3.0: the meal just eaten, for its set piece. A new key plays it once; tap to skip; reduced motion shows the end. */
  meal?: MealShow;
  /** 2.3.3 (his test note): while the shortcut plays its turns, meals show only their end; one playing stops at once. */
  still?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // 1.16: the picture before a change (a new place, a predator arriving, a new season) is copied here and fades
  // away over the new one, so the scene changes smoothly instead of jumping
  const oldRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState(0);
  const [sky, setSky] = useState(0);
  // 2.3.2: true while you are away from your spot on a hunt, so the scene leaves you out and the meal layer draws you
  const [away, setAway] = useState(false);
  const mealRef = useRef<HTMLCanvasElement>(null);
  // the meal on show and when it started; null start means it is over (or was there before this scene opened)
  const mealAnim = useRef<{ key?: string; start: number | null; raf: number }>({ start: null, raf: 0 });

  // measure the box this scene fills, and again whenever it changes size (a rotation, the dock growing or shrinking)
  useLayoutEffect(() => {
    const box = p.fill ? wrapRef.current?.parentElement : null;
    if (!box) { setSky(0); return; }
    const measure = () => setSky(skyRowsFor(box.clientWidth, box.clientHeight));
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [p.fill]);
  const { biome, season, place, player, foe, companions, nest } = p.spec;
  const shown = (p.foods ?? []).slice(0, FOOD_SPOTS.length);
  const foodKey = shown.map((f) => f.sprite).join(',');
  const sceneKey = `${biome}|${season}|${place}|${player}|${foe ?? ''}|${companions ?? 0}|${nest ? 1 : 0}`;
  const lastKey = useRef(sceneKey);
  const lastPlace = useRef(place);

  // runs before the new picture is drawn (layout effects run before plain ones), so the canvas still holds the old one
  useLayoutEffect(() => {
    if (lastKey.current === sceneKey) return;
    const moved = lastPlace.current !== place;
    lastKey.current = sceneKey;
    lastPlace.current = place;
    const from = ref.current;
    const to = oldRef.current;
    if (!from || !to || reducedMotion() || typeof to.animate !== 'function') return;
    const ctx = to.getContext('2d');
    if (!ctx) return;
    to.width = from.width;
    to.height = from.height;
    ctx.drawImage(from, 0, 0);
    to.getAnimations?.().forEach((a) => a.cancel());
    to.animate(
      moved
        ? [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: 'translateX(-6%)' }]
        : [{ opacity: 1 }, { opacity: 0 }],
      { duration: moved ? SCENE_FADE_MS + 120 : SCENE_FADE_MS, easing: 'ease-out', fill: 'forwards' },
    );
  }, [sceneKey, place]);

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
    const foods = foodKey ? (foodKey.split(',') as FoodSpriteId[]) : undefined;
    const f = drawScene({ biome, season, place, player, foe, companions, nest, foods, frame, away }, sky);
    const img = ctx.createImageData(f.w, f.h);
    img.data.set(new Uint8ClampedArray(f.px.buffer));
    ctx.putImageData(img, 0, 0);
  }, [biome, season, place, player, foe, companions, nest, foodKey, frame, sky, away]);

  // 2.3.0: play the meal set piece when a new meal comes in. A meal already there when the scene opens (a saved
  // life coming back) shows only its end state.
  // 2.3.3 (his test note: the tiger's hunt "kept playing long after the turns were done" and over other turns): a meal
  // plays once, for its own key only. A resize, a new sky height or the shortcut never starts it again; they only
  // redraw the moment it is at. During the shortcut every meal shows only its end, and one already playing stops.
  const mealKey = p.meal?.key;
  const mealNow = useRef(p.meal);
  mealNow.current = p.meal;
  const skyNow = useRef(sky);
  skyNow.current = sky;
  const still = !!p.still;
  const paintNow = (t: number) => {
    const cv = mealRef.current;
    if (!cv) return;
    setAway(paintMeal(cv, mealNow.current, t, skyNow.current, player));
  };
  const endOf = () => (mealNow.current ? mealMs(mealNow.current.kind) : 0);
  useEffect(() => {
    const a = mealAnim.current;
    const first = a.key === undefined;
    const fresh = (mealKey ?? '') !== a.key;
    a.key = mealKey ?? '';
    if (!fresh) return;
    stopRaf(a.raf);
    a.raf = 0;
    a.start = null;
    if (!mealKey || first || still || reducedMotion() || typeof requestAnimationFrame !== 'function') {
      paintNow(endOf());
      return;
    }
    const end = endOf();
    a.start = performance.now();
    const step = (now: number) => {
      if (a.start === null) return;
      const t = now - a.start;
      paintNow(Math.min(t, end));
      if (t < end) a.raf = requestAnimationFrame(step); else { a.start = null; a.raf = 0; }
    };
    a.raf = requestAnimationFrame(step);
  }, [mealKey]);
  // the shortcut starting cuts a meal short; a new sky height or animal redraws where it is, without starting it again
  useEffect(() => {
    const a = mealAnim.current;
    if (a.start !== null && !still) return; // playing: its next frame uses the new sky
    if (a.start !== null) { a.start = null; stopRaf(a.raf); a.raf = 0; }
    paintNow(endOf());
  }, [still, sky, player]);
  // leaving the scene stops the set piece
  useEffect(() => () => { const a = mealAnim.current; a.start = null; stopRaf(a.raf); a.raf = 0; a.key = undefined; }, []);
  /** A tap during the set piece skips to its end, and does nothing else. */
  const skipMeal = (e: { stopPropagation: () => void; preventDefault: () => void }) => {
    const a = mealAnim.current;
    if (a.start === null || !mealRef.current) return;
    a.start = null;
    stopRaf(a.raf);
    a.raf = 0;
    paintNow(endOf());
    e.stopPropagation(); e.preventDefault();
  };

  return (
    <div ref={wrapRef} onClickCapture={skipMeal} className={`pixelwrap${p.fill ? ' fill' : ''}`} data-scene="pixel" data-sky={sky}>
      <canvas ref={ref} className="pixelscene" width={SCENE_W} height={SCENE_H + sky} role="img"
        aria-label={`${p.playerLabel}${p.foeTag ? `, facing ${p.foeTag}` : ''}`} />
      <canvas ref={oldRef} className="pixelscene pixelold" width={SCENE_W} height={SCENE_H + sky} aria-hidden="true" />
      <canvas ref={mealRef} className="pixelscene pixelmeal" data-meal={mealKey ?? ''} width={SCENE_W} height={SCENE_H + sky} aria-hidden="true" />
      <span className="ptag you" aria-hidden="true" style={{ left: `${((PLAYER_X + 16) / SCENE_W) * 100}%`, ...tagAboveStanding(sky), ...(away ? { visibility: 'hidden' as const } : {}) }}>{p.playerTag}</span>
      {p.foeTag && foe && <span key={foe} className="ptag foe" aria-hidden="true" style={{ left: `${((FOE_X + 16) / SCENE_W) * 100}%`, ...foeTagPlace(foe, sky) }}>{p.foeTag}</span>}
      {/* 2.1.0: taps on the scene. The numbered buttons and keys do the same, so these stay out of the tab order */}
      {p.onFood && shown.map((f, i) => (
        <button key={f.id} type="button" tabIndex={-1} className={`scenetap food${p.chosenFood === f.id ? ' chosen' : ''}${f.disabled ? ' off' : ''}`}
          data-food={f.id} aria-label={f.disabled ? `${f.label}, ${f.disabled}` : f.label} title={f.label}
          style={box(FOOD_SPOTS[i], foodTop(), FOOD_PX, FOOD_PX, sky)} onClick={() => p.onFood?.(f.id)} />
      ))}
      {p.onPlayer && (
        <button type="button" tabIndex={-1} className="scenetap you" aria-label={`${p.playerLabel}: rest`}
          style={box(PLAYER_X, GROUND_Y - SPRITE_PX - (isFlying(player) ? PLAYER_LIFT : 0), SPRITE_PX, SPRITE_PX, sky)} onClick={p.onPlayer} />
      )}
      {p.onFoe && foe && (
        <button type="button" tabIndex={-1} className="scenetap foe" aria-label={`${p.foeTag ?? 'The hunter'}: your odds`}
          style={box(FOE_X, foeTop(foe), SPRITE_PX, SPRITE_PX, sky)} onClick={p.onFoe} />
      )}
    </div>
  );
}
