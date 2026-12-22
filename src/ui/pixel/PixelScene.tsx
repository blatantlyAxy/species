import { reducedMotion } from '../motion';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FOE_X, FOOD_PX, FOOD_SPOTS, FOOD_SPRITES, GROUND_Y, PAL, PLAYER_LIFT, SPRITES, PLAYER_X, SCENE_H, SCENE_W, SKY_MAX, SPRITE_PX, drawScene, foeSpot, foeTop, foodTop, groundLook, isFlying } from './art';
import { hasMoves, pieceAt, pieceMs, pieceSounds } from './piece';
import type { PieceDraw, PieceSpec } from './piece';
import { playSfx, thunder } from '../sound/audio';
import { MOVING, makeBolt, nextBoltIn, paintWeather } from './weather';
import type { Bolt, WeatherLook } from './weather';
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

/** 2.4.0: how far the last painted meal moment shakes the scene (a stoop landing), read right after paintMeal. */
let lastMealShake = 0;
export const mealShake = () => lastMealShake;

/** 2.3.0: draw one moment of the meal set piece on its own layer (cleared first). Says whether you are away on a hunt. */
export function paintMeal(cv: HTMLCanvasElement, m: MealShow | undefined, t: number, sky: number, player: SpriteId): boolean {
  const ctx = cv.getContext('2d');
  if (!ctx || typeof ctx.clearRect !== 'function') return false;
  ctx.clearRect(0, 0, cv.width, cv.height);
  lastMealShake = 0;
  if (!m) return false;
  const flyer = isFlying(player);
  const d = mealAt(m, t, flyer);
  lastMealShake = d.shake;
  // 2.4.0: your pack-mates running with you, a little darker, and the dust of a stoop
  for (const w of d.pack) {
    ctx.fillStyle = PAL.k;
    if (w.small) {
      ctx.fillRect(w.x + 2, sky + GROUND_Y, 12, 1);
      paintSprite(ctx, player, w.x, sky + GROUND_Y - 15, 1, w.flip, false, false);
    } else {
      ctx.fillRect(w.x + 4, sky + GROUND_Y - 1, 24, 2);
      paintSprite(ctx, player, w.x, sky + GROUND_Y - SPRITE_PX, 2, w.flip, false, true);
    }
  }
  ctx.fillStyle = '#d8d0bc';
  d.puffs.forEach((pf) => ctx.fillRect(pf.x, sky + pf.y, 1, 1));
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

/** 2.4.0: one sprite drawn on a 2D canvas layer, at a scale, mirrored, white for a flash, darker for a rival. */
function paintSprite(ctx: CanvasRenderingContext2D, id: SpriteId, x: number, y: number, scale: number, flip: boolean, flash = false, dark = false) {
  const rows = SPRITES[id];
  const hx = Math.round(x); const hy = Math.round(y);
  for (let r = 0; r < rows.length; r++) {
    for (let col = 0; col < rows[r].length; col++) {
      let ch = rows[r][flip ? rows[r].length - 1 - col : col];
      if (!ch || ch === '.') continue;
      if (dark) ch = ch === 'G' ? 'D' : ch === 'g' ? 'G' : ch;
      if (!PAL[ch]) continue;
      ctx.fillStyle = flash ? '#ffffff' : PAL[ch];
      // 2.8.0: a size between the steps (an animal growing up) still lands on whole pixels, so it stays crisp
      const x0 = Math.round(col * scale); const y0 = Math.round(r * scale);
      ctx.fillRect(hx + x0, hy + y0, Math.round((col + 1) * scale) - x0, Math.round((r + 1) * scale) - y0);
    }
  }
}

/** 2.4.0: a grass tuft in front of you (Hide), in the ground's own colours. */
const TUFT = ['..a...a...', '.a.a.a..a.', '.a.aaa.a..', 'aa.aaa.aa.', 'aaaaaaaaaa', 'dadaaadada'];

/** 2.4.0: draw one moment of a set piece on its own layer (cleared first). */
export function paintPiece(cv: HTMLCanvasElement, d: PieceDraw | null, sky: number, ground: { light: string; dark: string }) {
  const ctx = cv.getContext('2d');
  if (!ctx || typeof ctx.clearRect !== 'function') return;
  ctx.clearRect(0, 0, cv.width, cv.height);
  if (!d) return;
  ctx.fillStyle = SPECK;
  d.specks.forEach((s) => ctx.fillRect(s.x, sky + s.y, 1, 1));
  ctx.fillStyle = PAL.k;
  for (const a of d.actors) {
    if (!a.shadow) continue;
    const sc = a.scale ?? 2;
    ctx.fillRect(Math.round(a.x + 2 * sc), sky + GROUND_Y - 1, Math.round(12 * sc), 2);
  }
  for (const a of d.actors) paintSprite(ctx, a.sprite, a.x, sky + a.y, a.scale ?? 2, a.flip, a.flash, a.dark);
  ctx.fillStyle = 'rgba(236, 240, 246, 0.7)';
  for (const st of d.streaks) {
    const n = Math.max(Math.abs(st.dx), Math.abs(st.dy));
    for (let i = 0; i < n; i += 2) ctx.fillRect(Math.round(st.x + (st.dx * i) / n), sky + Math.round(st.y + (st.dy * i) / n), 1, 1);
  }
  ctx.fillStyle = '#d8d0bc';
  d.puffs.forEach((pf) => ctx.fillRect(pf.x, sky + pf.y, 1, 1));
  d.splash.forEach((sp, i) => { ctx.fillStyle = i % 3 ? PAL.u : PAL.w; ctx.fillRect(sp.x, sky + sp.y, 1, 1); });
  // 2.8.0 groundwork: a small pixel heart, five wide
  ctx.fillStyle = '#e8728f';
  for (const h of d.hearts) {
    for (const [dx, dy, w] of [[0, 0, 2], [3, 0, 2], [0, 1, 5], [1, 2, 3], [2, 3, 1]] as const) ctx.fillRect(h.x + dx, sky + h.y + dy, w, 1);
  }
  if (d.tail) {
    ctx.fillStyle = PAL.o; ctx.fillRect(d.tail.x, sky + d.tail.y, 3, 2); ctx.fillRect(d.tail.x + 1, sky + d.tail.y - 2, 2, 2);
    ctx.fillStyle = PAL.w; ctx.fillRect(d.tail.x + 1, sky + d.tail.y - 3, 1, 1);
  }
  for (const x of d.tufts) {
    TUFT.forEach((row, r) => [...row].forEach((ch, c) => {
      if (ch === '.') return;
      ctx.fillStyle = ch === 'd' ? ground.dark : ground.light;
      ctx.fillRect(x + c, sky + GROUND_Y - TUFT.length + 1 + r, 1, 1);
    }));
  }
}

/** Some test browsers (jsdom) have no animation frames. */
const stopRaf = (id: number) => { if (id > 0 && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(id); };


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
  /** 2.4.0: a hunter arriving, how its attack ended, or your Hide or Bolt, played once on its own layer. */
  piece?: PieceSpec;
  /** 2.4.0: wait this long before the piece starts (a meal plays first). */
  pieceDelay?: number;
  /** 2.8.0 groundwork: wait this long before a meal starts (the hex board turning over to this scene). */
  mealDelay?: number;
  /** 2.8.0 groundwork (his note): you are asleep through a long rest (z's drift up from your head), or nursing
   * your young through a long nurse (small hearts drift up). */
  zzz?: 'sleep' | 'nurse';
  /** 2.6.6: a new number skips whatever is playing to its end (Continue pressed while a result waits for the moves). */
  skip?: number;
  /** 2.6.6: a tap on the scene skipped the moves, so a result waiting for them can show now. */
  onSkip?: () => void;
  /** 2.4.0: the hunter on the scene, so it can wait in its own way (a pack crouches, a hawk circles). */
  pred?: string;
  /** 2.4.0: the weather to draw over the scene (a storm, rain, mist, frost, warm light...). */
  weather?: WeatherLook;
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
  // 2.4.0: the set piece on show, like the meal's; `hide` is what it is drawing itself, so the scene leaves it out
  const pieceRef = useRef<HTMLCanvasElement>(null);
  const pieceAnim = useRef<{ key?: string; start: number | null; raf: number; timers: ReturnType<typeof setTimeout>[] }>({ start: null, raf: 0, timers: [] });
  const [hide, setHide] = useState<{ foe: boolean; player: boolean; mates: number; young: boolean }>({ foe: false, player: false, mates: 0, young: false });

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
  const { biome, season, place, player, foe, companions, mate, young, nest } = p.spec;
  const shown = (p.foods ?? []).slice(0, FOOD_SPOTS.length);
  const foodKey = shown.map((f) => f.sprite).join(',');
  const sceneKey = `${biome}|${season}|${place}|${player}|${foe ?? ''}|${companions ?? 0}|${mate ? 1 : 0}|${young ?? 0}|${nest ? 1 : 0}`;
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
    const start = () => { if (id === null) id = setInterval(() => setFrame((f) => (f + 1) % 8), 480); };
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
    const f = drawScene({ biome, season, place, player, foe, companions, mate, young: hide.young ? 0 : young, nest, foods, frame, away, pred: p.pred,
      hideFoe: hide.foe, hidePlayer: hide.player, hideMates: Math.max(hide.mates, away && p.meal?.style === 'pack' ? 2 : 0),
      hideFamily: away && p.meal?.style === 'pack' }, sky);
    const img = ctx.createImageData(f.w, f.h);
    img.data.set(new Uint8ClampedArray(f.px.buffer));
    ctx.putImageData(img, 0, 0);
  }, [biome, season, place, player, foe, companions, mate, young, nest, foodKey, frame, sky, away, p.pred, hide, p.meal?.style]);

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
  // 2.4.0: a hard landing shakes the whole scene sideways a pixel or two (scene pixels, so it scales with the screen)
  const shakeTo = (px: number) => {
    const el = wrapRef.current;
    if (!el) return;
    const v = px && !reducedMotion() ? `translateX(${(px / SCENE_W) * 100}%)` : '';
    if (el.style.transform !== v) el.style.transform = v;
  };
  const paintNow = (t: number) => {
    const cv = mealRef.current;
    if (!cv) return;
    setAway(paintMeal(cv, mealNow.current, t, skyNow.current, player));
    shakeTo(mealShake());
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
    a.start = performance.now() + Math.max(0, p.mealDelay ?? 0);
    paintNow(0);
    const step = (now: number) => {
      if (a.start === null) return;
      const t = now - a.start;
      paintNow(Math.max(0, Math.min(t, end)));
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
  // 2.4.0: the set piece plays once for its key, like the meal: a resize or a new sky only redraws where it is.
  // During the shortcut, with reduced motion, or when it was already there as the scene opened, only its end shows.
  const pieceNow = useRef(p.piece);
  pieceNow.current = p.piece;
  const pieceKey = p.piece && hasMoves(p.piece) ? p.piece.key : p.piece ? `still:${p.piece.key}` : undefined;
  const look = groundLook(biome, season);
  const lookNow = useRef(look);
  lookNow.current = look;
  const paintPieceAt = (t: number) => {
    const cv = pieceRef.current;
    const spec = pieceNow.current;
    const d = spec ? pieceAt(spec, t) : null;
    if (cv) paintPiece(cv, d, skyNow.current, lookNow.current);
    shakeTo(d?.shake ?? 0);
    const next = { foe: !!d?.hideFoe, player: !!d?.hidePlayer, mates: d?.hideMates ?? 0, young: !!d?.hideYoung };
    setHide((h) => (h.foe === next.foe && h.player === next.player && h.mates === next.mates && h.young === next.young ? h : next));
  };
  const pieceEnd = () => (pieceNow.current ? pieceMs(pieceNow.current) + 10 : 0);
  const clearTimers = (a: typeof pieceAnim.current) => { a.timers.forEach((x) => clearTimeout(x)); a.timers = []; };
  useLayoutEffect(() => {
    const a = pieceAnim.current;
    const first = a.key === undefined;
    const fresh = (pieceKey ?? '') !== a.key;
    a.key = pieceKey ?? '';
    if (!fresh) return;
    stopRaf(a.raf); a.raf = 0; a.start = null; clearTimers(a);
    const spec = pieceNow.current;
    if (!spec || !hasMoves(spec) || first || still || reducedMotion() || typeof requestAnimationFrame !== 'function') {
      paintPieceAt(pieceEnd());
      return;
    }
    const delay = Math.max(0, p.pieceDelay ?? 0);
    const end = pieceEnd();
    paintPieceAt(-delay);
    a.start = performance.now() + delay;
    a.timers = pieceSounds(spec).map((s) => setTimeout(() => playSfx(s.id), delay + s.at));
    const step = (now: number) => {
      if (a.start === null) return;
      const t = now - a.start;
      paintPieceAt(Math.min(t, end));
      if (t < end) a.raf = requestAnimationFrame(step); else { a.start = null; a.raf = 0; }
    };
    a.raf = requestAnimationFrame(step);
  }, [pieceKey]);
  useEffect(() => {
    const a = pieceAnim.current;
    if (a.start !== null && !still) return;
    if (a.start !== null) { a.start = null; stopRaf(a.raf); a.raf = 0; clearTimers(a); }
    paintPieceAt(pieceEnd());
  }, [still, sky, player, biome, season]);
  useEffect(() => () => { const a = pieceAnim.current; a.start = null; stopRaf(a.raf); a.raf = 0; clearTimers(a); a.key = undefined; }, []);

  // 2.4.0: the weather layer. It runs its own slow clock only while the weather moves, and stops when the page is
  // hidden. A summer storm strikes lightning every 4 to 9 s, with thunder after it; when weather clears it fades out.
  const wxRef = useRef<HTMLCanvasElement>(null);
  const wx = useRef<{ look: WeatherLook; start: number; bolt: Bolt | null; nextBolt: number; fadeFrom?: WeatherLook; fadeStart: number }>(
    { look: 'none', start: 0, bolt: null, nextBolt: 0, fadeStart: 0 });
  const wxLook: WeatherLook = p.weather ?? 'none';
  useEffect(() => {
    const cv = wxRef.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx || typeof ctx.fillRect !== 'function') return;
    const s = wx.current;
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (wxLook !== s.look) {
      if (wxLook === 'none' && s.look !== 'none' && s.look !== 'drizzle') { s.fadeFrom = s.look; s.fadeStart = t0; } else s.fadeFrom = undefined;
      s.look = wxLook; s.start = t0; s.bolt = null; s.nextBolt = t0 + 500;
    }
    if (reducedMotion()) { s.fadeFrom = undefined; paintWeather(ctx, wxLook, 2000, cv.width, cv.height, sky); return; }
    let alive = true;
    let id: ReturnType<typeof setTimeout> | undefined;
    const draw = (now: number): boolean => {
      if (s.fadeFrom) {
        const f = 1 - (now - s.fadeStart) / 1500;
        if (f > 0) { paintWeather(ctx, s.fadeFrom, now - s.fadeStart + 2000, cv.width, cv.height, sky, { fade: f }); return true; }
        s.fadeFrom = undefined;
      }
      if (wxLook === 'storm' && !p.still && now >= s.nextBolt) {
        s.bolt = makeBolt(now, sky);
        s.nextBolt = now + nextBoltIn();
        thunder(0.3 + Math.random() * 1.2);
      }
      paintWeather(ctx, wxLook, now - s.start, cv.width, cv.height, sky, { bolt: s.bolt, flash: true, now });
      return MOVING.has(wxLook);
    };
    const tick = () => {
      if (!alive) return;
      if (typeof document !== 'undefined' && document.hidden) { id = setTimeout(tick, 500); return; }
      if (draw(typeof performance !== 'undefined' ? performance.now() : Date.now())) id = setTimeout(tick, 66);
    };
    tick();
    return () => { alive = false; if (id !== undefined) clearTimeout(id); };
  }, [wxLook, sky, p.still]);

  /** Skip the meal's and 2.4.0's set pieces to their ends. Says whether anything was playing. */
  const skipAll = (): boolean => {
    const a = mealAnim.current;
    const b = pieceAnim.current;
    if ((a.start === null || !mealRef.current) && (b.start === null || !pieceRef.current)) return false;
    if (a.start !== null) { a.start = null; stopRaf(a.raf); a.raf = 0; paintNow(endOf()); }
    if (b.start !== null) { b.start = null; stopRaf(b.raf); b.raf = 0; clearTimers(b); paintPieceAt(pieceEnd()); }
    return true;
  };
  /** A tap during a set piece (the meal's or 2.4.0's) skips it to its end, and does nothing else. */
  const skipMeal = (e: { stopPropagation: () => void; preventDefault: () => void }) => {
    if (!skipAll()) return;
    e.stopPropagation(); e.preventDefault();
    p.onSkip?.();
  };
  // 2.6.6: Continue pressed while the turn's result waits for the moves: they jump to their end
  const skipSeen = useRef(p.skip);
  useEffect(() => {
    if (p.skip === skipSeen.current) return;
    skipSeen.current = p.skip;
    skipAll();
  }, [p.skip]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div ref={wrapRef} onClickCapture={skipMeal} className={`pixelwrap${p.fill ? ' fill' : ''}`} data-scene="pixel" data-sky={sky}>
      <canvas ref={ref} className="pixelscene" width={SCENE_W} height={SCENE_H + sky} role="img"
        aria-label={`${p.playerLabel}${p.foeTag ? `, facing ${p.foeTag}` : ''}`} />
      <canvas ref={oldRef} className="pixelscene pixelold" width={SCENE_W} height={SCENE_H + sky} aria-hidden="true" />
      <canvas ref={wxRef} className="pixelscene pixelmeal pixelweather" data-weather={wxLook} width={SCENE_W} height={SCENE_H + sky} aria-hidden="true" />
      <canvas ref={mealRef} className="pixelscene pixelmeal" data-meal={mealKey ?? ''} width={SCENE_W} height={SCENE_H + sky} aria-hidden="true" />
      <canvas ref={pieceRef} className="pixelscene pixelmeal pixelpiece" data-piece={pieceKey ?? ''} width={SCENE_W} height={SCENE_H + sky} aria-hidden="true" />
      <span className="ptag you" aria-hidden="true" style={{ left: `${((PLAYER_X + 16) / SCENE_W) * 100}%`, ...tagAboveStanding(sky), ...(away ? { visibility: 'hidden' as const } : {}) }}>{p.playerTag}</span>
      {p.zzz && <span className={`pzzz ${p.zzz}`} aria-hidden="true" style={{ left: `${((PLAYER_X + (p.zzz === 'nurse' ? 4 : 30)) / SCENE_W) * 100}%`, ...tagAboveStanding(sky) }}>
        {p.zzz === 'nurse' ? <><i>♥</i><i>♥</i><i>♥</i></> : <><i>z</i><i>z</i><i>Z</i></>}</span>}
      {p.foeTag && foe && !hide.foe && <span key={foe} className="ptag foe" aria-hidden="true" style={{ left: `${((FOE_X + 16) / SCENE_W) * 100}%`, ...foeTagPlace(foe, sky) }}>{p.foeTag}</span>}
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
          style={box(foeSpot(foe, p.pred, frame).x, foeSpot(foe, p.pred, frame).y, SPRITE_PX, SPRITE_PX, sky)} onClick={p.onFoe} />
      )}
    </div>
  );
}
