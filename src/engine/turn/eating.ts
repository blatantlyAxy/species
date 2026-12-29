// The food menu and eating (2.1.0): what is here to eat, what it gives and costs, and the hunts.
import { SPECIES, LOCATIONS } from '../data';
import { clamp } from '../rng';
import { seasonOf } from '../world';
import { stepTravel } from '../stepTravel';
import { patchYield } from '../area';
import type { RunState, Stat, FoodOption } from '../types';
import { PICK_AT, FOODS, EAT_ANYTHING, FOOD_BY_ID } from '../food';
import type { FoodDef, Exposure } from '../food';
import { isFlyer, isHunter } from './species';
import { chanceRoll, say, spreadRoll } from './dice';
import {
  GHOST_COVER, LOW_ENERGY, RALLY_FOOD, RALLY_HUNT, SENTINEL_GRAZE, addFam, clash, die, eat, effStat, energyCost,
  envHit, hasTrait, heal, maxHpOf, moveExtra, sayMeal, sig, sig2, sigSay, stageOf, upkeepOf, useTrait,
} from './animal';
import { weatherOf } from './turnStart';
import { FORAGE_TAKE, foragingCost } from './threats';
import { familyKill } from './family';
import { foodLabel } from '../sexes';

const PLANT = new Set(['seed', 'grass', 'browse', 'fruit', 'water']);
/** Health at a third or less: rich foods and big hunts are too much. */
export const isHurt = (run: RunState) => run.hp <= maxHpOf(run) / 3;

// 2.2.0 (his words): every locked option says only what it needs, never where you are now.
// "Needs 15 Energy", "Needs 40 Food", "You need to mature, 3 turns away".
const turnsWord = (n: number) => `${n} turn${n === 1 ? '' : 's'}`;
/** "Needs 15 Energy" and the like: the bar to reach, with no current value. */
export const needs = (n: number, what: string) => `Needs ${Math.ceil(n)} ${what}`;
/** Turns until this animal is grown (0 once it is). */
export function turnsToGrow(run: RunState): number {
  return Math.max(0, SPECIES[run.species].adultAt + upkeepOf(run.species, run.stats).growUp - run.age);
}
/** The reason a young animal can't do something yet. */
export const matureIn = (run: RunState) => `You need to mature, ${turnsWord(Math.max(1, turnsToGrow(run)))} away`;
/** The reason an animal still getting over a clash can't try again yet. */
export const recoverIn = (n: number) => `You need to recover, ${turnsWord(n)} away`;
/** The Health a hurt animal needs before big prey (more than a third of its most). */
export const hurtNeed = (run: RunState) => Math.floor(maxHpOf(run) / 3) + 1;
/** Food under this: "Eat anything" goes to the top. */
export const STARVING = 15;
/** The most foods the menu shows. */
export const MENU_MAX = 4;

/** Is this food here, in this season and weather, and is there prey for it? null: not listed. A string: listed, greyed. */
export function foodAvail(run: RunState, f: FoodDef): null | { why?: string } {
  const loc = LOCATIONS[run.loc];
  const w = weatherOf(run);
  if (!f.species.includes(run.species)) return null;
  if (f.windfall) return run.windfall?.id === f.windfall && run.windfall.loc === run.loc ? {} : null;
  if ((f.biomes || f.places) && !(f.biomes?.includes(loc.biome) || f.places?.includes(run.loc))) return null;
  if (f.seasons && !f.seasons.includes(seasonOf(run))) return null;
  if (f.weathers && !f.weathers.includes(w)) return null;
  if (f.notIn?.includes(w)) return null;
  if (f.cls === 'grub' && (w === 'frost' || w === 'snow')) return null;
  const deer = run.world.deer[run.loc];
  const small = run.world.mouse[run.loc];
  switch (f.hunt) {
    case 'pack': case 'test': case 'stalk':
      return deer < 1 ? { why: 'No deer here' } : {};
    case 'ambush':
      return deer < 1 && !loc.adj.some((id) => run.world.deer[id] >= 1) ? { why: 'No deer near the water' } : {};
    case 'voles': case 'dive': case 'perch':
      return f.windfall || small >= 0.8 ? {} : { why: 'Nothing here' };
    case 'stoop': {
      if (loc.cover <= 2) return {};
      // 2.2.0 (his test note): say why and where to go, not just "Needs open ground" cut short on a phone
      const open = loc.adj.find((id) => LOCATIONS[id].cover <= 2);
      return { why: open ? `Needs open ground · ${LOCATIONS[open].name} is open` : 'Needs open ground · find some' };
    }
    case 'kill':
      return run.kill?.loc === run.loc ? {} : null;
    default: break;
  }
  if (f.id === 'reeat') {
    if (loc.cover < 2) return null;
    const wait = run.reeat === undefined ? 0 : 3 - (run.age - run.reeat);
    return wait > 0 ? { why: `Again in ${wait} turn${wait === 1 ? '' : 's'}` } : {};
  }
  return {};
}

/** How much a food gives here and now, before the roll's spread. */
export function foodYield(run: RunState, f: FoodDef): number {
  let food = f.food;
  if (f.stock) food *= 0.4 + 0.6 * Math.min(run.world.food[run.loc], 5) / 5;
  if (f.id === 'seed_heads' && run.loc === 'clover_field') food *= 1.15;
  const w = weatherOf(run);
  // 2.3.0: a store in your burrow is out of the weather
  if (f.stored) return Math.max(1, Math.round(food));
  const grassy = f.cls === 'seed' || f.cls === 'grass';
  if (w === 'rain') { if (grassy) food *= 0.8; if (f.cls === 'grub') food *= 1.5; }
  if (w === 'cold') { if (PLANT.has(f.cls)) food *= 0.8; if (f.cls === 'grub') food *= 0.5; }
  if (w === 'snow' && grassy && f.id !== 'paw_snow') food *= 0.5;
  if (w === 'warm') { if (f.cls === 'water' || f.cls === 'grub') food *= 1.2; }
  // 2.2.0: Sentinel grazes with its head up; with Rally Howl the pack eats first
  if (sig(run, 'sentinel') && f.cls === 'grass') food -= SENTINEL_GRAZE;
  if (sig(run, 'rally_howl') && (f.hunt === 'pack' || f.hunt === 'test') && run.rallied) food -= RALLY_FOOD;
  return Math.max(1, Math.round(food));
}

/** What a food costs in Energy here and now. */
function foodEnergy(run: RunState, f: FoodDef): number {
  let e = f.energy;
  if (f.stock && f.id !== PICK_AT.id) e += foragingCost(run.world.food[run.loc]) - 4;
  if (f.hunt === 'pack') e += moveExtra(run);
  // 2.3.0: the cheapest foods (2 Energy or less) stay cheap in the cold, as the old scraps did, so there is always one
  if (weatherOf(run) === 'cold' && f.energy > 2 && !f.stored && !hasTrait(run, 'thick_coat')) e += 2;
  return e;
}

/** How exposed a food leaves you. A deer grazing in the open with a big herd has many eyes. */
export function foodExposure(run: RunState, f: FoodDef): Exposure {
  if (f.id === 'graze_open' && run.herd >= 6) return 'normal';
  return f.exposure;
}

/** The contest a hunt rolls: your side, the prey's, and its name. */
function huntContest(run: RunState, f: FoodDef): { a: number; d: number; label: string } | null {
  const st = (s: Stat) => effStat(run, s);
  const w = weatherOf(run);
  const cover = LOCATIONS[run.loc].cover;
  const track = run.trackBonus ? 1 : 0;
  let a: number;
  let d: number;
  let label = 'Hunt';
  switch (f.hunt) {
    case 'pack': case 'test':
      a = Math.floor((st('mobility') + st('strength')) / 2) + (st('senses') >= 8 ? 1 : 0) + track + (f.hunt === 'test' ? 2 : 0);
      d = 6;
      if (w === 'snow') a += 1;
      break;
    case 'hare': a = st('mobility'); d = 6; label = 'Chase'; break;
    case 'voles':
      a = st('mobility') + 1; d = 3;
      if (w === 'snow' && st('senses') < 8) a -= 1;
      break;
    case 'stalk': case 'ambush':
      a = Math.floor((st('senses') + st('strength')) / 2) + Math.floor(cover / 2) + track + (f.hunt === 'ambush' ? 1 : 0);
      d = 7; label = f.hunt === 'stalk' ? 'Stalk' : 'Ambush';
      if (w === 'mist') a += 1;
      if (w === 'snow') a += 1;
      if (f.hunt === 'ambush' && w === 'warm') a += 1;
      break;
    case 'calf': a = Math.floor((st('senses') + st('strength')) / 2) + Math.floor(cover / 2); d = 7; label = 'Calf'; break;
    case 'dive': {
      const open = cover <= 2 ? 1 : cover >= 4 ? -1 : 0;
      a = Math.floor((st('senses') + st('mobility')) / 2) + open + track + (f.windfall ? 2 : 0);
      d = 4 + (seasonOf(run) === 3 ? 1 : 0); label = 'Dive';
      if (w === 'snow' || w === 'rain') a -= 1;
      break;
    }
    case 'stoop': a = Math.floor((st('mobility') + st('strength')) / 2) + track; d = 7; label = 'Stoop'; break;
    case 'perch': a = st('senses'); d = 5; label = 'Perch'; break;
    case 'nest': a = st('mobility'); d = 4; label = 'Raid'; break;
    // 2.3.0: fish in the shallows, for the hawk and the tiger; they rise in the warm
    case 'fish': a = Math.floor((st('senses') + st('mobility')) / 2) + (w === 'warm' ? 1 : 0); d = 5; label = 'Fish'; break;
    default: return null;
  }
  // scent washes away in the rain for anything that hunts on the ground
  if (w === 'rain' && isHunter(run.species)) a -= 1;
  // hurt or old, every hunt is harder
  if (isHurt(run)) a -= 1;
  if (stageOf(run) === 'elder') a -= 1;
  // 2.2.0 signatures
  if (sig(run, 'ghost_stripes')) {
    if ((f.hunt === 'stalk' || f.hunt === 'ambush') && cover >= 3) a += GHOST_COVER;
    if (cover <= 1) a -= 1;
  }
  if (sig(run, 'rally_howl') && run.rallied && (f.hunt === 'pack' || f.hunt === 'test')) a += RALLY_HUNT;
  return { a, d, label };
}

/** Turn a food into its menu line. */
function foodOption(run: RunState, f: FoodDef, why?: string): FoodOption {
  const c = huntContest(run, f);
  const energy = foodEnergy(run, f);
  const o: FoodOption = {
    id: f.id, label: foodLabel(run, f), food: foodYield(run, f), energy, exposure: foodExposure(run, f), note: f.note,
    repeat: f.repeat, sprite: f.sprite, kind: f.kind,
  };
  if (c && run.showOdds) o.odds = clamp(50 + 8 * (c.a - c.d), 5, 95);
  const stage = stageOf(run);
  let dis = why;
  if (!dis && f.big && stage === 'juvenile') dis = matureIn(run);
  if (!dis && f.big && isHurt(run)) dis = needs(hurtNeed(run), 'Health');
  if (!dis && energy > Math.max(0, run.energy) && energy > 3) dis = needs(energy, 'Energy');
  if (dis) o.disabled = dis;
  return o;
}

/**
 * What an older save's "scraps" (or quick bite) eats now: the cheapest of this animal's own foods here (2.3.0, his
 * note: always a named food with its costs). The old scraps only if there is none at all, which no plant eater meets.
 */
export function pickAtFor(run: RunState): FoodDef {
  const own = FOODS.filter((f) => { const a = foodAvail(run, f); return !!a && !a.why && !f.hunt && f.id !== 'reeat'; });
  return own.sort((x, y) => foodEnergy(run, x) - foodEnergy(run, y) || x.food - y.food)[0] ?? PICK_AT;
}

/**
 * Every food this animal could eat right now, as menu lines: at most MENU_MAX, your last pick first, then by Food.
 * 2.3.0 (his note): only named foods, each with its Food and Energy. A starving hunter gets an old carcass on top; low
 * on Energy, one food of 3 Energy or less is always there (every plant eater has one of its own everywhere).
 */
export function foodMenu(run: RunState): FoodOption[] {
  if (run.species === 'mayfly') return [];
  const all = FOODS.map((f) => ({ f, a: foodAvail(run, f) })).filter((x) => x.a).map((x) => foodOption(run, x.f, x.a!.why));
  const plantEater = !isHunter(run.species) && !isFlyer(run.species);
  all.sort((x, y) => (x.disabled ? 1 : 0) - (y.disabled ? 1 : 0) || y.food - x.food);
  const last = all.findIndex((o) => o.id === run.lastFood);
  if (last > 0) all.unshift(...all.splice(last, 1));
  if (last >= 0) all[0].again = true;
  if (run.satiety < STARVING && !plantEater) all.unshift(foodOption(run, EAT_ANYTHING));
  let shown = all.slice(0, MENU_MAX);
  // always something cheap to eat when Energy is low
  if (run.energy < LOW_ENERGY && !shown.some((o) => !o.disabled && o.energy <= 3)) {
    const cheap = all.find((o) => !o.disabled && o.energy <= 3);
    if (cheap) shown = [...shown.filter((o) => o.id !== cheap.id).slice(0, MENU_MAX - 1), cheap];
  }
  return shown;
}

/** The food behind an id: the table's, or one of the two the menu adds itself. */
export function foodDef(id: string): FoodDef | undefined {
  return FOOD_BY_ID[id] ?? (id === PICK_AT.id ? PICK_AT : id === EAT_ANYTHING.id ? EAT_ANYTHING : undefined);
}

/** A meal's words, from how much it gave against what the food gives at its best. */
export function mealWords(got: number, f: FoodDef): string {
  const share = got / f.food;
  return share >= 0.85 ? 'You eat well' : share >= 0.55 ? 'A fair meal' : 'Slim pickings';
}

/** Eat one food from the menu (2.1.0). */
export function eatFood(run: RunState, id: string) {
  const f = id === PICK_AT.id ? pickAtFor(run) : foodDef(id)!;
  let energy = foodEnergy(run, f);
  const exp = foodExposure(run, f);
  if (f.id !== EAT_ANYTHING.id) run.lastFood = f.id;
  const c = huntContest(run, f);
  if (!c) {
    // plants, grubs and the like: no contest, a share of what is here
    let gain = foodYield(run, f) * (0.8 + 0.4 * spreadRoll(run, 'Food found'));
    // 2.8.0 groundwork: a rich patch gives more, bare ground less
    if (stepTravel()) gain *= patchYield(run);
    if (f.stock && run.world.food[run.loc] < 0.5) gain = Math.min(gain, 4 + spreadRoll(run, 'Scraps found') * 3);
    gain = Math.round(gain);
    const ate = eat(run, gain, f.id === 'hazel' || f.id === 'wf_hazel' ? 2 : 1);
    if (f.stock) {
      const take = (FORAGE_TAKE[run.species] ?? 1.2) * (f.kind === 'rich' ? 1.5 : 1);
      run.world.food[run.loc] = Math.max(0, run.world.food[run.loc] - take);
    }
    energyCost(run, energy);
    let extra = '';
    if (f.id === 'acorns') { const h = heal(run, 1); if (h) extra = `, Health +${h}`; }
    if (f.id === 'reeat') run.reeat = run.age;
    const words = f.id === 'anything' ? 'You tear what you can from an old carcass'
      : f.id === 'reeat' ? 'You curl up in your hollow and eat your soft droppings, to get the last goodness out of your food'
      : f === PICK_AT ? 'You make do with scraps'
      // 2.2.4: the feed and the log already name the meal (the button's words), so the line starts with how it went
      : mealWords(gain, f);
    sayMeal(run, `${words}${f.windfall ? ' (a windfall!)' : ''}. ${ate.sum}${extra}, Energy -${energy}.`, ate);
    if (f.id === 'anything' && chanceRoll(run, 0.1, 'Sick from bad food')) {
      run.hp -= 2;
      envHit(run, 'Bad food', 'sickness', 2);
      say(run, 'It was bad. You feel sick. -2 Health.');
      if (run.hp <= 0) die(run, 'You ate something bad.');
    }
    if (exp === 'high') say(run, 'You are out in the open while you eat.');
    return;
  }
  run.trackBonus = false;
  if (f.hunt === 'kill') {
    const ate = eat(run, f.food);
    energyCost(run, energy);
    sayMeal(run, `You go back to the kill and eat again. ${ate.sum}, Energy -${energy}.`, ate);
    delete run.kill;
    return;
  }
  const r = clash(run, c.a, c.d, c.label);
  // 2.2.0: a stalk or ambush is a Ghost Stripes use; awakened, a miss costs half the Energy
  const ghostHunt = sig(run, 'ghost_stripes') && (f.hunt === 'stalk' || f.hunt === 'ambush');
  if (ghostHunt) useTrait(run, 'ghost_stripes');
  if (ghostHunt && LOCATIONS[run.loc].cover >= 3) sigSay(run, 'ghost_stripes', `the cover hides you, +${GHOST_COVER} on the hunt.`);
  // 2.6.0: a tigress's awakened Ghost Stripes teach her cubs instead (family.ts)
  if (!r.ok && ghostHunt && sig2(run, 'ghost_stripes') && run.sex !== 'female') {
    energy = Math.ceil(energy / 2);
    sigSay(run, 'ghost_stripes', 'the miss costs half the Energy.');
  }
  energyCost(run, energy);
  // the pack-mate the howl rallied joins this hunt, and then goes back to the pack
  const rallyJoined = !!run.rallied && (f.hunt === 'pack' || f.hunt === 'test');
  if (rallyJoined) {
    delete run.rallied;
    sigSay(run, 'rally_howl', `${run.breed?.stage === 'home' ? 'a wolf of your family' : run.breed?.stage === 'alone' ? 'a wolf' : 'your mate'} runs with you, +${RALLY_HUNT} on the hunt.`);
  }
  const deerKill = () => {
    run.world.deer[run.loc] = Math.max(0, run.world.deer[run.loc] - 1);
    addFam(run, 'deer', 20, 'ate it');
    run.kill = { loc: run.loc, left: 3 };
  };
  if (r.ok) {
    let food = f.food;
    if (f.hunt === 'dive' && !f.windfall) food = foodYield(run, f);
    if (sig(run, 'rally_howl') && (f.hunt === 'pack' || f.hunt === 'test') && rallyJoined) food = Math.max(1, food - RALLY_FOOD);
    const ate = eat(run, food);
    let line = '';
    switch (f.hunt) {
      // 2.6.0: a wolf's kill bonds it to its mate, or is its pups' first hunt (family.ts)
      case 'pack': deerKill(); line = familyKill(run, 'You bring down a deer.'); break;
      case 'test': deerKill(); line = familyKill(run, 'You run the herd until a weak one falls behind, and take it.'); break;
      case 'hare': line = 'You run the hare down in a burst of speed.'; break;
      case 'voles': run.world.mouse[run.loc] = Math.max(0.3, run.world.mouse[run.loc] - 0.5); addFam(run, 'mouse', 20, 'ate it'); line = 'A quick snack.'; break;
      // 2.6.0: a tigress teaches her cubs on big kills (family.ts)
      case 'stalk': deerKill(); line = familyKill(run, 'You creep close and spring. The deer is yours.'); break;
      case 'ambush': deerKill(); line = familyKill(run, 'A deer lowers its head to drink, and you are on it.'); break;
      case 'calf': run.kill = { loc: run.loc, left: 3 }; line = familyKill(run, 'You cut a calf away from its mother and take it.'); break;
      case 'dive':
        run.world.mouse[run.loc] = Math.max(0.3, run.world.mouse[run.loc] - 0.5);
        addFam(run, 'mouse', 20, 'ate it');
        line = `You drop out of the sky and come up with a vole${f.windfall ? ', and another, and another' : ''}.`;
        break;
      case 'stoop': line = 'You fold your wings and fall like a stone. The hare never sees you.'; break;
      case 'perch': line = 'You wait on a branch, still as bark, and drop on a mouse below.'; break;
      case 'nest': run.raided = true; line = 'You tear a songbird nest open. The crows have seen you.'; break;
      case 'fish': line = run.species === 'hawk' ? 'You skim the water and lift out a fish.' : 'One swipe, and a fish flaps on the bank.'; break;
      default: break;
    }
    sayMeal(run, `${line} ${ate.sum}, Energy -${energy}.`, ate);
    return;
  }
  switch (f.hunt) {
    case 'pack':
      say(run, `The deer bolts. The hunt fails. Energy -${energy}.`);
      if (chanceRoll(run, 0.35, 'Kicked by the deer')) {
        run.hp -= 2;
        say(run, 'A hoof catches you. -2 Health.');
        if (run.hp <= 0) die(run, 'A deer\'s kick killed you.');
      }
      break;
    case 'calf':
      run.hp -= 3;
      envHit(run, 'The moose charges', 'charge', 3);
      say(run, `The mother moose drives you off. -3 Health, Energy -${energy}.`);
      if (run.hp <= 0) die(run, 'A mother moose killed you.');
      break;
    case 'stoop':
      say(run, `The hare jinks at the last moment. Energy -${energy}.`);
      if (chanceRoll(run, 0.3, 'Hard landing')) {
        run.hp -= 1;
        envHit(run, 'Hard landing', 'landing', 1);
        say(run, 'You hit the ground hard. -1 Health.');
        if (run.hp <= 0) die(run, 'You hit the ground too hard.');
      }
      break;
    case 'nest': run.raided = true; say(run, `The parents mob you off the nest. The crows have seen you. Energy -${energy}.`); break;
    case 'stalk': say(run, `A twig snaps. The deer is gone before you spring. Energy -${energy}.`); break;
    case 'dive': say(run, `You drop, but it is under a tussock before your talons close. Energy -${energy}.`); break;
    case 'fish': say(run, `The fish slips away under the surface. Energy -${energy}.`); break;
    default: say(run, `It gets away. Energy -${energy}.`); break;
  }
}
