import { EVENTS, foodDef, getView, meterAlerts, stageOf, weatherOf } from '../../engine';
import type { Biome, FoodSprite, PredatorId, RunState, SpeciesId } from '../../engine';
import type { SfxId } from './recipes';

// Which sounds a turn makes. Pure: it compares the run before and after the action and reads the turn report.
// "now" plays as you act, with the result card. "next" plays when the card goes and the new turn shows,
// so a predator's cry arrives with the predator.
// 2.4.0: a sound for every moment. What you do sounds like your animal doing it (a herd's hooves, a pack's paws, a
// hawk's wings), steps sound like the ground (soft meadow, twigs in the forest, splashes by the river, gravel on the
// highlands, snow in winter), and a group plays once per animal, up to 8, slightly off the beat (`copies`).

/** The plain action sounds, before 2.4.0's species and ground take over. Kept as the fallback. */
const ACTION_SFX: Record<string, SfxId> = {
  eat: 'eat', eat_again: 'eat', forage: 'eat', scavenge: 'eat', risky: 'eat',
  hunt_small: 'hunt', hunt_deer: 'hunt', stoop: 'hunt', soar: 'move_soar',
  rest: 'rest', sleep_on: 'nap_breath', wake: 'wake_stretch', travel: 'step', nurse: 'nurse', breed: 'nest', howl: 'howl', settle: 'nest',
  challenge: 'clash', vie: 'clash', fight: 'clash',
  hide: 'hide', bolt: 'dash', warn: 'call', submit: 'yield',
  hibernate: 'hibernate', mark: 'mark_scratch', rut: 'rut_antlers', swarm: 'swarm_hum', lay: 'egg_drops', swim: 'swim',
  mate: 'matecall', lead: 'move_herd', follow: 'move_herd',
};

/** Each hunter's arrival sound. A Record, so a new predator without a sound fails the typecheck (1.12.3). */
export const THREAT_SFX: Record<PredatorId, SfxId> = {
  hawk: 'threat_hawk', fox: 'threat_fox', wolf: 'threat_wolf', rival: 'threat_rival',
  rival_tiger: 'threat_rival_tiger', tiger: 'threat_rival_tiger', swallow: 'threat_swallow', trout: 'threat_trout',
  // 1.18: the hawk's own threats; 2.4.0: the crows caw instead of growling
  rival_hawk: 'threat_hawk', crows: 'crow_caws', dholes: 'threat_wolf',
};

/** 2.3.0: the sound of each food being eaten. A Record, so a new food look without a sound fails the typecheck. */
export const MEAL_SFX: Record<FoodSprite, SfxId> = {
  seeds: 'eat_crunch', nuts: 'eat_crunch', acorns: 'eat_crunch', beetle: 'eat_crunch', cone: 'eat_crunch', bark: 'eat_crunch',
  twigs: 'eat_crunch', cache: 'eat_crunch', roots: 'eat_crunch', seedheads: 'eat_crunch', stalks: 'eat_crunch',
  grass: 'eat_munch', herbs: 'eat_munch', leaves: 'eat_munch', clover: 'eat_munch', heather: 'eat_munch', straw: 'eat_munch',
  reeds: 'eat_munch', ivy: 'eat_munch', buds: 'eat_munch', flowers: 'eat_munch', bramble: 'eat_munch', pellet: 'eat_munch',
  berries: 'eat_squish', bilberries: 'eat_squish', hips: 'eat_squish',
  grubs: 'eat_squirm', worms: 'eat_squirm',
  fish: 'eat_splash', lily: 'eat_splash',
  kill: 'eat_tear', carcass: 'eat_tear', vole: 'eat_tear', hare: 'eat_tear', deer: 'eat_tear', calf: 'eat_tear', nest: 'eat_tear',
};

/** 2.4.0: each kind of hunt's own sound, from the run-up to the strike. */
export const HUNT_SFX: Record<string, SfxId> = {
  pack: 'hunt_pack', test: 'hunt_sprint', calf: 'hunt_sprint', hare: 'hunt_pounce', voles: 'hunt_pounce', nest: 'hunt_pounce',
  kill: 'hunt_pounce', stalk: 'hunt_stalk', ambush: 'hunt_swipe', dive: 'dive_whistle', stoop: 'stoop_whistle', perch: 'flaps', fish: 'splash',
};

/** 2.4.0: a young one's voice, and its cry when one is lost (his pick: a short distress cry). */
export const YOUNG_SFX: Partial<Record<SpeciesId, SfxId>> = {
  mouse: 'young_squeak', dormouse: 'young_squeak', hare: 'young_squeak', deer: 'young_bleat', moose: 'young_bleat',
  wolf: 'young_mew', tiger: 'young_mew', hawk: 'young_cheep',
};
export const LOSS_SFX: Record<SpeciesId, SfxId> = {
  mouse: 'loss_squeal', dormouse: 'loss_squeal', hare: 'loss_squeal', deer: 'loss_bleat', moose: 'loss_bleat',
  wolf: 'loss_yelp', tiger: 'loss_yelp', hawk: 'loss_cheep', mayfly: 'loss_squeal',
};

/** 2.4.0: what your feet sound like here: snow all winter (and in a snow spell), else the ground of the place. */
export function stepSfx(biome: Biome, winter: boolean): SfxId {
  if (winter) return 'step_snow';
  return biome === 'forest' ? 'step_forest' : biome === 'river' ? 'step_river' : biome === 'highlands' ? 'step_highland' : 'step_meadow';
}

/** 2.4.0: a find's own sound, after the windfall chime. */
export const FIND_SFX: Record<string, SfxId> = {
  seed_fall: 'seed_patter', hazelnuts: 'nut_knock', berries: 'bees', vole_boom: 'vole_squeaks', carcass: 'crow_caws', water_plants: 'drips',
};

/** The food eaten this turn and whether the meal landed (a missed hunt gains no Food), or undefined if no meal. */
export function mealOf(after: RunState): { sprite: FoodSprite; ate: boolean; hunt: boolean } | undefined {
  const rep = after.report;
  if (!rep?.target || rep.actionId === 'rest' || rep.actionId === 'sleep_on') return undefined;
  const f = foodDef(rep.target);
  if (!f) return undefined;
  return { sprite: f.sprite, ate: rep.afterAction.satiety > rep.before.satiety || !rep.hunt, hunt: !!rep.hunt };
}

export interface TurnSounds {
  now: SfxId[];
  next: SfxId[];
  /** 2.4.0: group sounds and how many animals make them (a herd, a pack, a brood). Left out when there are none. */
  copies?: Partial<Record<SfxId, number>>;
}

const SEASON_OF = (r: RunState) => getView(r).seasonName;

/** Health at a fifth or less, or Energy at 0: the two warnings that can kill you next turn. */
function inDanger(r: RunState): boolean {
  return meterAlerts(getView(r)).some((a) => a.level === 'bad' && (a.meter === 'hp' || a.label === 'Exhausted'));
}

const BIG = new Set<SpeciesId>(['deer', 'moose', 'tiger', 'wolf']);

/** 2.4.0: the sound of an action, for this animal on this ground. */
export function actionSfx(id: string, sp: SpeciesId, before: RunState): SfxId | undefined {
  const v = getView(before);
  const winter = v.seasonName === 'Winter' || weatherOf(before) === 'snow';
  switch (id) {
    case 'travel':
      if (sp === 'deer') return 'move_herd';
      if (sp === 'wolf') return 'move_pack';
      if (sp === 'moose' || sp === 'tiger') return 'move_heavy';
      if (sp === 'hare') return 'move_hare';
      if (sp === 'hawk') return 'move_wings';
      if (sp === 'mayfly') return 'move_flutter';
      return stepSfx(v.biome, winter);
    case 'hide': return BIG.has(sp) ? 'hide_big' : 'hide_rustle';
    case 'bolt':
      if (sp === 'deer' || sp === 'moose') return 'bolt_herd';
      if (sp === 'hawk' || sp === 'mayfly') return 'bolt_wings';
      if (sp === 'mouse' || sp === 'dormouse' || sp === 'hare') return 'bolt_scrabble';
      return 'dash';
    case 'challenge': case 'vie': case 'fight':
      if (sp === 'deer' || sp === 'moose') return id === 'vie' ? 'rut_antlers' : 'fight_hooves';
      if (sp === 'wolf') return id === 'vie' ? 'vie_bark' : 'fight_snarl';
      if (sp === 'tiger') return 'hunt_swipe';
      if (sp === 'hawk') return 'fight_talons';
      if (sp === 'hare') return 'box_thumps';
      return 'clash';
    case 'mate':
      if (sp === 'hare') return 'box_thumps';
      if (sp === 'hawk') return 'skydance';
      if (sp === 'tiger') return 'chuff';
      if (sp === 'mayfly') return 'swarm_hum';
      return 'matecall';
    case 'howl': return sp === 'wolf' ? 'howl_chorus' : 'howl';
    case 'submit': return sp === 'wolf' ? 'whine' : 'yield';
    case 'warn': return sp === 'deer' || sp === 'moose' ? 'warn_deer' : 'call';
    default: return ACTION_SFX[id];
  }
}

/** 2.4.0: how many make a group sound: the herd (to 8), the pack (4), the young in the nest (to 6). */
function groupOf(id: SfxId, run: RunState): number {
  if (id === 'move_herd' || id === 'bolt_herd' || id === 'scatter') return Math.min(8, Math.max(1, run.herd));
  if (id === 'move_pack' || id === 'hunt_pack' || id === 'howl_chorus') return 4;
  if (id.startsWith('young_')) return Math.min(6, Math.max(1, run.nest?.pups ?? 2));
  return 1;
}

export function turnSounds(before: RunState, after: RunState): TurnSounds {
  const rep = after.report;
  const now: SfxId[] = [];
  const next: SfxId[] = [];
  if (!rep || rep.turn === 0 || after.turnsTaken === before.turnsTaken) return { now, next };
  const sp = after.species;

  // 2.3.0: a meal sounds like the food; a hunt is the chase, then the meal if it was caught
  // 2.4.0: each kind of hunt has its own run-up, and a dig, a wade or a paw through snow comes before the crunch
  const meal = mealOf(after);
  const food = rep.target ? foodDef(rep.target) : undefined;
  let actSfx: SfxId | undefined;
  if (rep.hunt) actSfx = (food?.hunt && HUNT_SFX[food.hunt]) || 'hunt';
  else if (meal) {
    const fid = food?.id ?? '';
    const texture: SfxId | undefined = /snow/.test(fid) ? 'act_snowdig'
      : food?.cls === 'water' && meal.sprite !== 'fish' && meal.sprite !== 'lily' ? 'act_wade'
        : /dig|root/.test(fid) ? 'act_dig' : undefined;
    if (texture) now.push(texture);
    actSfx = MEAL_SFX[meal.sprite];
  } else if (rep.actionId) actSfx = actionSfx(rep.actionId, sp, before);
  if (actSfx) now.push(actSfx);
  if (meal?.hunt && meal.ate) {
    now.push(MEAL_SFX[meal.sprite]);
    if (food?.hunt === 'pack' || meal.sprite === 'deer' || meal.sprite === 'calf') now.push('catch_chord');
  }
  // 2.3.1: your signature mutation worked (his test note: Burrow Dash fired and nothing said so)
  if (rep.sigs?.length) now.push('sig');

  // how it went
  if (after.ended) {
    now.push(after.ended.type === 'win' ? 'victory' : after.ended.type === 'old_age' ? 'oldage' : 'death');
    // death stays last (the tests check it), so drop from the front to make room
    return finish(now.slice(-3), next, after);
  }
  // 2.4.0: one of the herd or the young lost: a short distress cry, then the herd scatters (his pick)
  const mateLost = after.herd < before.herd;
  const youngLost = !!before.nest && !!after.nest && after.nest.pups < before.nest.pups;
  if (mateLost || youngLost) {
    now.unshift(LOSS_SFX[sp]);
    if (mateLost && (sp === 'deer' || sp === 'moose')) now.splice(1, 0, 'scatter');
  }
  if (rep.threat?.outcome === 'safe') now.push('escape');
  else if (rep.afterArrival.hp < rep.before.hp) now.push('hurt');

  // goal moments
  if (after.litters > before.litters) now.push('weaned');
  else if (!before.nest && after.nest) now.push('nest');
  if (rep.young?.moment === 'born' && YOUNG_SFX[sp]) now.push(YOUNG_SFX[sp]!);
  if (after.rank < before.rank) now.push('rankup');

  // the new turn
  if (stageOf(after) !== stageOf(before)) next.push('grow');
  else if (SEASON_OF(after) !== SEASON_OF(before)) next.push('season');
  const ev = after.event;
  const effect = ev ? EVENTS.find((e) => e.id === ev.id)?.effect : undefined;
  if (ev && ev.name === rep.newEvent) {
    if (ev.kind === 'threat' && ev.pred) next.push(THREAT_SFX[ev.pred]);
    else if (ev.kind === 'windfall') { next.push('windfall'); if (FIND_SFX[ev.id]) next.push(FIND_SFX[ev.id]); }
    else if (effect === 'rain') next.push(getView(after).seasonName === 'Summer' ? 'rain_hiss' : 'rain');
    else if (effect === 'cold') next.push('coldsnap');
    else if (effect === 'mist') next.push('mist_hush');
    else if (effect === 'sick') next.push('sick');
    else if (effect === 'mate') next.push('matecall');
    else if (effect === 'howl') next.push('distanthowl');
    else if (effect === 'witness') next.push('distant_hunt');
    else if (effect === 'tracks' || effect === 'scent') next.push('sniff');
    else if (ev.id === 'thermals') next.push('thermal');
    else if (ev.id === 'sunny') next.push('warm_hum');
    else if (ev.id === 'young_hungry' && YOUNG_SFX[sp]) next.push(YOUNG_SFX[sp]!);
  }
  if (inDanger(after) && !inDanger(before)) next.push('warning');
  return finish(now, next, after);
}

/**
 * Keep it to a few sounds a turn, in a sensible order, with no repeats (2.4.0: at most 3 each; the texture and travel
 * sounds go first when more matter), and say how many animals make each group sound.
 */
/** Sounds that say what happened to you; the cap drops others first. */
const KEEP = new Set<SfxId>(['sig', 'death', 'victory', 'oldage', 'hurt', 'escape', 'scatter']);

function finish(now: SfxId[], next: SfxId[], run: RunState): TurnSounds {
  const uniq = (xs: SfxId[]) => xs.filter((x, i) => xs.indexOf(x) === i);
  const n = uniq(now);
  while (n.length > 3) {
    const drop = n.findIndex((x) => x.startsWith('act_') || x.startsWith('step') || x.startsWith('move_') || x === 'catch_chord');
    const spare = n.findIndex((x) => !KEEP.has(x) && !x.startsWith('loss_'));
    n.splice(drop >= 0 ? drop : spare >= 0 ? spare : 3, 1);
  }
  const x = uniq(next).slice(0, 3);
  const out: TurnSounds = { now: n, next: x };
  const copies: Partial<Record<SfxId, number>> = {};
  for (const id of [...n, ...x]) { const c = groupOf(id, run); if (c > 1) copies[id] = c; }
  if (Object.keys(copies).length) out.copies = copies;
  return out;
}
