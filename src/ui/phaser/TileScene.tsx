// 2.8.0 groundwork: the first tile scene (FieldScene.ts), in place of the side view, for a deer only. Tap a food once
// to see where it grows and the way there; tap it again and your deer hops there tile by tile and eats, then the Eat
// is played as before. Eating from the menu below walks there too, after the turn. Tap your deer to rest.
import { useEffect, useRef } from 'react';
import * as Phaser from 'phaser';
import type { Biome, FoodSpriteId, SpriteId } from '../pixel/art';
import type { MealShow } from '../pixel/meal';
import { reducedMotion } from '../motion';
import { FieldScene, type FieldState } from './FieldScene';

type Props = {
  biome: Biome; season: number; place: string; player: SpriteId; foe?: SpriteId; companions: number;
  foods: { id: string; label: string; sprite: FoodSpriteId; disabled?: string }[];
  chosenFood?: string | null; onFood?: (id: string) => void; onPlayer?: () => void; onFoe?: () => void;
  meal?: MealShow; still?: boolean; playerLabel: string; foeTag?: string;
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
    biome: p.biome, season: p.season, place: p.place, player: p.player, foe: p.foe, mates: p.companions,
    foods: p.foods.map((f) => ({ id: f.id, sprite: f.sprite, disabled: !!f.disabled })), chosen: p.chosenFood ?? null, still,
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

  useEffect(() => {
    const s = new FieldScene({
      food: (id) => tapFood(id),
      player: () => props.current.onPlayer?.(),
      foe: () => props.current.onFoe?.(),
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

  return (
    <div className="tilescene" data-scene="tiles">
      <div className="tilehost" ref={host} />
      {/* the same taps for a keyboard or a screen reader */}
      <div className="vhide">
        {p.foods.map((f) => (
          <button key={f.id} type="button" onClick={() => tapFood(f.id)} aria-pressed={p.chosenFood === f.id}>
            {p.chosenFood === f.id ? `Walk to the ${f.label} and eat it` : `${f.label}`}
          </button>
        ))}
        <button type="button" onClick={() => props.current.onPlayer?.()}>{p.playerLabel}</button>
        {p.foe && p.foeTag && <button type="button" onClick={() => props.current.onFoe?.()}>{p.foeTag}</button>}
      </div>
    </div>
  );
}
