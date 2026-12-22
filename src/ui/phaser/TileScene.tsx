// 2.8.0 groundwork: the first tile scene (FieldScene.ts), in place of the side view, for a deer only. Tap a food once
// to see where it grows and the way there; tap it again and your deer hops there tile by tile and eats, then the Eat
// is played as before. Eating from the menu below walks there too, after the turn. The other actions are on the
// scene the same way: tap a thing once to see what it does (its button lights up), and again to do it.
import { useEffect, useRef } from 'react';
import * as Phaser from 'phaser';
import type { Biome, FoodSpriteId, SpriteId } from '../pixel/art';
import type { MealShow } from '../pixel/meal';
import { reducedMotion } from '../motion';
import { FieldScene, type FieldState, type SceneWay } from './FieldScene';
import type { TileAct } from './sceneActs';


type Props = {
  biome: Biome; season: number; place: string; player: SpriteId; foe?: SpriteId; foes: number; companions: number;
  foods: { id: string; label: string; sprite: FoodSpriteId; disabled?: string }[];
  chosenFood?: string | null; onFood?: (id: string) => void;
  acts: TileAct[]; ways: SceneWay[]; picked: string | null;
  onPick: (key: string | null) => void; onAct: (key: string) => void;
  meal?: MealShow; still?: boolean;
};

export default function TileScene(p: Props) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<FieldScene | null>(null);
  // the food you walked to before eating: when the meal comes in, your deer just eats where it stands
  const walked = useRef<{ sprite: FoodSpriteId; tile: number } | null>(null);
  const lastMeal = useRef(p.meal?.key);
  const lastPlace = useRef(p.place);
  const props = useRef(p);
  props.current = p;

  const still = !!p.still || reducedMotion();
  const state: FieldState = {
    biome: p.biome, season: p.season, place: p.place, player: p.player, foe: p.foe, foes: p.foes, mates: p.companions,
    foods: p.foods.map((f) => ({ id: f.id, sprite: f.sprite, disabled: !!f.disabled })), chosen: p.chosenFood ?? null,
    acts: p.acts.map((a) => ({ key: a.key, on: a.on, place: a.place, disabled: a.disabled, direct: a.direct })), ways: p.ways, picked: p.picked, still,
  };
  const stateRef = useRef(state);
  stateRef.current = state;

  /** Second tap on a food: walk there, then play the Eat. */
  const tapFood = (id: string) => {
    const s = scene.current; const q = props.current;
    if (!s || s.isBusy()) return;
    if (q.chosenFood !== id) { q.onFood?.(id); return; }
    const sprite = q.foods.find((f) => f.id === id)?.sprite;
    void s.walkToFood(id).then((tile) => {
      if (tile !== null && sprite) walked.current = { sprite, tile };
      props.current.onFood?.(id);
    });
  };

  /** A tap on anything else: the first picks its action, the second plays it on the scene and then for real. */
  const tapAct = (key: string) => {
    const s = scene.current; const q = props.current;
    const a = q.acts.find((x) => x.key === key);
    if (!s || !a || s.isBusy()) return;
    if (a.direct) { q.onPick(null); q.onAct(key); return; }
    if (q.picked !== key) { q.onPick(key); return; }
    if (a.disabled) return;
    void s.perform(key).then(() => props.current.onAct(key));
  };

  useEffect(() => {
    const s = new FieldScene({
      food: (id) => tapFood(id),
      act: (key) => tapAct(key),
      clear: () => { if (props.current.picked) props.current.onPick(null); },
    });
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current!,
      backgroundColor: '#1a1c2c',
      pixelArt: true,
      banner: false,
      audio: { noAudio: true },
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      scene: s,
    });
    s.ready.then((r) => {
      scene.current = r; r.sync(stateRef.current);
      // for the browser checks on the preview copy
      (window as unknown as { __fieldScene?: FieldScene }).__fieldScene = r;
    });
    return () => { scene.current = null; game.destroy(true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const key = JSON.stringify(state);
  useEffect(() => {
    if (lastPlace.current !== p.place) { walked.current = null; lastPlace.current = p.place; }
    scene.current?.sync(stateRef.current);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  // a meal eaten this turn: eat where you walked to, or walk to that food first (eaten from the menu below)
  useEffect(() => {
    const m = p.meal;
    if (!m || m.key === lastMeal.current) return;
    lastMeal.current = m.key;
    const s = scene.current;
    if (!s || m.kind !== 'plant') { walked.current = null; return; }
    const w = walked.current;
    walked.current = null;
    if (w && w.sprite === m.sprite) { void s.munch(w.tile); return; }
    const food = props.current.foods.find((f) => f.sprite === m.sprite);
    if (!food) return;
    void s.walkToFood(food.id).then((tile) => { if (tile !== null) void s.munch(tile); });
  }, [p.meal?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The action a way out stands for: travel there, or follow or lead the herd that way. */
  const wayAct = (id: string) => p.acts.find((a) => a.on === 'exit' && a.place === id) ?? p.acts.find((a) => a.on === 'herd' && a.place === id);

  return (
    <div className="tilescene" data-scene="tiles">
      <div className="tilehost" ref={host} />
      {/* the ways out sit on the edge of the scene, on the side of the place they lead to, so they stay in sight */}
      <div className="tileways">
        {p.ways.map((w) => {
          const a = wayAct(w.id);
          if (!a) return null;
          const ang = Math.atan2(w.dy, w.dx);
          const m = Math.max(Math.abs(Math.cos(ang)), Math.abs(Math.sin(ang))) || 1;
          const ux = Math.cos(ang) / m, uy = Math.sin(ang) / m;
          // keep clear of the corner map at the top left
          const minTop = ux < -0.99 ? 84 : 22, minLeft = uy < -0.99 ? 112 : 22;
          const style = {
            left: `clamp(${minLeft}px, ${50 + ux * 50}%, calc(100% - 22px))`,
            top: `clamp(${minTop}px, ${50 + uy * 50}%, calc(100% - 22px))`,
          };
          const cls = `tileway ${w.tone}${a.disabled ? ' off' : ''}${p.picked === a.key ? ' on' : ''}`;
          return (
            <button key={w.id} type="button" className={cls} style={style} data-way={w.id}
              aria-label={p.picked === a.key ? `Do it: ${a.label}` : a.label} onClick={() => tapAct(a.key)}>
              <svg viewBox="0 0 10 10" width="14" height="14" style={{ transform: `rotate(${ang}rad)` }} aria-hidden="true">
                <path d="M2 1 L9 5 L2 9 L4 5 Z" fill="currentColor" />
              </svg>
            </button>
          );
        })}
      </div>
      {/* the same taps for a keyboard or a screen reader */}
      <div className="vhide">
        {p.foods.map((f) => (
          <button key={f.id} type="button" onClick={() => tapFood(f.id)} aria-pressed={p.chosenFood === f.id}>
            {p.chosenFood === f.id ? `Walk to the ${f.label} and eat it` : `${f.label}`}
          </button>
        ))}
        {p.acts.filter((a) => a.on !== 'exit').map((a) => (
          <button key={a.key} type="button" data-act={a.key} onClick={() => tapAct(a.key)} aria-pressed={p.picked === a.key}>
            {p.picked === a.key ? `Do it: ${a.label}` : a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
