// The start of each turn: hunger and Energy drain, the weather, scent, and which event comes.
import { SPECIES, LOCATIONS, PREDATORS, EVENTS } from '../data';
import { clamp, weightedPick } from '../rng';
import { stepTravel } from '../stepTravel';
import { patchExposure } from '../area';
import { seasonOf, countPred, threatsAt } from '../world';
import type { RunState, EventDef, PredatorDef, SpeciesId, ActiveEvent, CodexId } from '../types';
import { DOZE_FAT, defaultWeather, FOODS, DEEP_WAKE_PENALTY, SPELL_TURNS } from '../food';
import type { RestKind, Exposure, WeatherId } from '../food';
import { AMBIENT, NEST_COVER, isFlyer, isHunter } from './species';
import { chanceRoll, chanceRollAt, keep, note, rnd, rollNotes, say } from './dice';
import {
  SCATTER_FIND, WELL_FED, addFam, clash, die, effStat, energyCost, envHit, exhaustionLoss, gainSatiety, hasTrait,
  heal, maxHpOf, sig, sigSay, stageOf, upkeepOf, useTrait, wellFedEvery,
} from './animal';
import { familyHunger, familyTick } from './family';
import { isSuitor, suitorTick } from './suitors';
import { isCow, isRutSex, rutTick } from './rut';
import { isMaleHawk, providerTick } from './hawkMale';

/** What one turn passing takes from Food and Energy, here and now. */
function drainsOf(run: RunState, rest?: RestKind): { food: number; energy: number } {
  const def = SPECIES[run.species];
  const season = seasonOf(run);
  const upkeep = upkeepOf(run.species, run.stats);
  let food = def.drain.satiety + upkeep.hunger;
  if (season === 3) food += 2;
  if (hasTrait(run, 'thick_coat') && season === 1) food += 1;
  food += familyHunger(run);
  let energy = def.drain.energy + upkeep.energy;
  if (hasTrait(run, 'keen_nose')) energy += 1;
  if (sig(run, 'early_swarm')) energy += 1;
  if (season === 3 && !LOCATIONS[run.loc].sheltered) energy += 1;
  // a mayfly never eats: it lives its one day on what it stored as a nymph
  if (run.species === 'mayfly') food = 0;
  // 2.1.0: a deep sleep burns half the Food; a dormouse's long doze burns Fat instead (see beginTurn)
  if (rest === 'deep') food = run.species === 'dormouse' ? 0 : Math.ceil(food / 2);
  return { food, energy };
}

/** What one turn's hunger takes from Food here and now, awake (2.2.3: the eat menu and the repeat card say it). */
export function hungerOf(run: RunState): number {
  return drainsOf(run).food;
}

/** Energy counts as close to costing Health when it would run out within this many turns. */
const URGENT_TURNS = 2;

/**
 * When Food and Energy are both low, the one that needs seeing to first: whichever would start costing Health
 * sooner. When Energy isn't close to running out, Food comes first, because starving costs Health straight away.
 */
export function urgentNeed(run: RunState): 'satiety' | 'energy' {
  const d = drainsOf(run);
  const turnsLeft = (v: number, per: number) => (v <= 0 ? 0 : Math.ceil(v / Math.max(1, per)));
  const food = turnsLeft(run.satiety, d.food);
  const energy = turnsLeft(run.energy, d.energy);
  return energy < food && energy <= URGENT_TURNS ? 'energy' : 'satiety';
}

/**
 * Start a turn: upkeep, then the turn's event. `rest` is how the turn before it was spent resting, if it was, and
 * `exposure` how exposed the last meal left you (2.1.0).
 */
export function beginTurn(run: RunState, first = false, rest?: RestKind, exposure?: Exposure, nursed?: boolean) {
  const def = SPECIES[run.species];
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  if (!first) {
    const { food: drain, energy: eDrain } = drainsOf(run, rest);
    gainSatiety(run, -drain);
    energyCost(run, eDrain);
    say(run, `Food -${drain}, Energy -${eDrain} over time.`);
    if (rest === 'deep' && run.species === 'dormouse') run.fat = Math.max(0, (run.fat ?? 0) - DOZE_FAT);
    // 2.1.0: spells, windfall foods and a kill to come back to wear off
    if (run.weather && (--run.weather.turns <= 0 || (run.weather.kind === 'snow' && season !== 3))) delete run.weather;
    if (run.windfall && --run.windfall.turns <= 0) delete run.windfall;
    if (run.kill && --run.kill.left <= 0) delete run.kill;

    // running on empty: each turn begun with no Energy costs one more Health than the last, until you rest
    if (run.energy <= 0) {
      const loss = exhaustionLoss(run.exhaustion);
      run.exhaustion = (run.exhaustion ?? 0) + 1;
      run.hp -= loss;
      envHit(run, 'Exhaustion', 'exhaustion', loss);
      say(run, run.exhaustion === 1
        ? 'Out of Energy. Health drops each turn until you rest.'
        : `${run.exhaustion} turns without rest. Health -${loss}.`);
      if (run.hp <= 0) { die(run, 'You collapsed from exhaustion.'); return; }
    } else run.exhaustion = 0;

    if (run.satiety <= 0) {
      run.hp -= 2;
      envHit(run, 'Starving', 'starving', 2);
      say(run, 'You are starving. -2 Health.');
      if (run.hp <= 0) { die(run, 'You starved.'); return; }
    }
    if (season === 3 && loc.harsh) {
      if (hasTrait(run, 'thick_coat')) {
        useTrait(run, 'thick_coat');
        say(run, 'Your thick coat blunts the bitter wind.');
      } else {
        run.hp -= 1;
        envHit(run, 'Bitter wind', 'wind', 1);
        say(run, 'The bitter wind bites. -1 Health.');
        if (run.hp <= 0) { die(run, 'You froze on the ridge.'); return; }
      }
      if (run.species === 'deer' && run.herd > 1 && chanceRoll(run, 0.5 * keep(run), 'Herd-mate lost to the cold')) {
        run.herd--;
        say(run, 'A herd-mate falls to the cold.');
      }
    } else if (run.species === 'deer' && season === 3 && !loc.sheltered && run.herd > 1 && chanceRoll(run, 0.2 * keep(run), 'Herd-mate lost to winter')) {
      run.herd--;
      say(run, 'A weak herd-mate dies in the winter.');
    }
    if (run.species === 'deer' && run.satiety < 20 && run.herd > 1 && chanceRoll(run, 0.2 * keep(run), 'Herd-mate lost to hunger')) {
      run.herd--;
      say(run, 'A hungry herd-mate drops behind.');
    }
    // leverets lie out in the open: a hawk or fox at their place may find one (1.12)
    if (run.species === 'hare' && run.nest) {
      const hunters = countPred(run.world, run.nest.loc, 'hawk') + countPred(run.world, run.nest.loc, 'fox');
      // Scattered Young: a quarter less often (2.2.0)
      const scattered = sig(run, 'scattered_young');
      const base = Math.min(0.7, 0.45 * hunters);
      const find = hunters > 0 ? chanceRollAt(run, base * (scattered ? SCATTER_FIND : 1), 'A hunter finds a leveret') : { ok: false, r: 1 };
      // the roll would have found one without the signature: say it was the hiding apart that saved it
      if (scattered && !find.ok && find.r < base) sigSay(run, 'scattered_young', 'a hunter passes close, but your leverets are hidden apart.');
      if (find.ok) {
        run.nest.pups--;
        say(run, run.nest.loc === run.loc ? 'A hunter finds one of the leverets.' : `Back at ${LOCATIONS[run.nest.loc].name}, a hunter finds one of the leverets.`);
        if (run.nest.pups <= 0) { run.nest = null; say(run, 'No leverets are left.'); }
      }
    }
    // a hawk's nest is out of reach of anything on the ground, but another hawk may raid it while you are away (1.18)
    if (run.species === 'hawk' && !isMaleHawk(run) && run.nest && run.nest.loc !== run.loc) {
      const hawks = countPred(run.world, run.nest.loc, 'hawk');
      if (hawks > 0 && chanceRoll(run, Math.min(0.6, 0.3 * hawks), 'Another hawk raids the nest')) {
        run.nest.pups--;
        say(run, `Back at ${LOCATIONS[run.nest.loc].name}, another hawk raids your nest and takes a chick.`);
        if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
      }
    }
    // 2.6.11: a male hawk's own hunger doesn't starve the chicks; a late catch does (providerTick)
    if (isMaleHawk(run)) providerTick(run);
    else if (run.nest && run.satiety < 15) {
      run.nest.pups--;
      say(run, run.species === 'hawk' ? 'You have too little to share. A chick weakens from hunger.' : 'A pup weakens from hunger.');
      if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
    }
    // 2.6.0: a tiger's or wolf's family life moves on: carrying, fading marks, a tigress's scent, hungry young
    if (run.species === 'tiger' || run.species === 'wolf') familyTick(run);
    // 2.6.7: a male mouse's or jack's female scent fades or drifts in
    if (isSuitor(run)) suitorTick(run);
    // 2.6.10: a stag's hinds go home in spring; a cow carries, then guards, her calf
    if (isRutSex(run)) rutTick(run);
    // the rut is one autumn's contest: outside autumn a moose's rut wins count for nothing (1.12)
    if (run.species === 'moose' && !isCow(run) && season !== 2 && run.standing > 0) {
      run.standing = 0;
      say(run, 'The rut is over for this year. Next autumn you start again from zero.');
    }
    // passive regeneration: a well-fed animal heals a little every few turns. Said out loud since 1.11, so a Health
    // gain never comes from nowhere.
    if (run.satiety >= WELL_FED && run.age % wellFedEvery(run) === 0 && run.hp < maxHpOf(run)) {
      heal(run, 1);
      say(run, 'Well fed, you heal a little. Health +1.');
    }
  }

  // safety meter
  const threatCount = threatsAt(run.world, run.loc, run.species).length;
  // a hawk is a hunter too, and cover hides nothing in the sky (1.18)
  const apex = isHunter(run.species) || isFlyer(run.species);
  run.safety = clamp(
    (apex ? 85 : 90) - 16 * threatCount + 4 * (apex ? 0 : loc.cover),
    0, 100,
  );
  // soaring high, nothing on the ground can reach you
  if (run.aloft) run.safety = clamp(run.safety + 15, 0, 100);
  // 2.1.0: how exposed the last meal left you
  if (exposure === 'low') run.safety = clamp(run.safety + 10, 0, 100);
  if (exposure === 'high') run.safety = clamp(run.safety - 15, 0, 100);

  drawEvent(run, rest, exposure, nursed);
  delete run.raided;
  // 2.1.0: deep in sleep, a hunter that could catch you moving in next door may stir you, if your Senses catch it
  if (!run.ended && rest === 'deep' && run.sleep && run.event?.kind !== 'threat') {
    const near = loc.adj.find((id) => threatsAt(run.world, id, run.species).length > 0);
    if (near) {
      const pred = PREDATORS[threatsAt(run.world, near, run.species)[0]];
      const p = clamp(50 + 8 * (effStat(run, 'senses') - pred.senses), 10, 90);
      if (chanceRoll(run, p / 100, 'Stir in your sleep')) {
        run.event = {
          id: 'stir', name: 'You Stir', kind: 'sight',
          text: `You stir. A ${pred.name.toLowerCase()} is moving at ${LOCATIONS[near].name}, next door. Keep sleeping, or wake up?`,
        };
        say(run, `You stir: a ${pred.name.toLowerCase()} is next door at ${LOCATIONS[near].name}.`);
        run.sensed = { loc: near, age: run.age };
      }
    }
  }
}

/** The weather now: a spell while one lasts, else the season's own (2.1.0). */
export function weatherOf(run: RunState): WeatherId {
  return run.weather?.kind ?? defaultWeather(seasonOf(run));
}

/** Neighbouring places with enough cover for a mouse to nest. */
export function coverNear(run: RunState): string[] {
  return LOCATIONS[run.loc].adj.filter((id) => LOCATIONS[id].cover >= NEST_COVER).map((id) => LOCATIONS[id].name);
}

/** One line on where a grown mouse can nest from here. */
export function nestAdvice(run: RunState): string {
  if (LOCATIONS[run.loc].cover >= NEST_COVER) return `${LOCATIONS[run.loc].name} has cover.`;
  const near = coverNear(run);
  return near.length ? `Cover needed. Nearest cover in ${near.join(' or ')}.` : 'Cover needed. Look for a place with cover.';
}

function eligibleEvents(run: RunState, exposure?: Exposure, nursed?: boolean): { w: number; v: EventDef }[] {
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  const out: { w: number; v: EventDef }[] = [];
  for (const e of EVENTS) {
    if (e.species && !e.species.includes(run.species)) continue;
    // 2.8.0: the first life's guided start keeps the tour's first turns calm
    if (run.guided && (e.kind === 'threat' || e.kind === 'hazard' || e.kind === 'weather')) continue;
    if (e.biomes && !e.biomes.includes(loc.biome)) continue;
    if (e.seasons && !e.seasons.includes(season)) continue;
    if (e.maxCover !== undefined && loc.cover > e.maxCover) continue;
    if (e.minAge !== undefined && run.age < e.minAge) continue;
    if (e.effect === 'mate' && (stageOf(run) === 'juvenile' || run.nest || run.mateCall || isSuitor(run))) continue;
    // the young call only when there are young, and not on the turn you just fed them
    if (e.id === YOUNG_HUNGRY && (!run.nest || nursed || isMaleHawk(run))) continue;
    if (e.pred === 'rival_tiger' && !(run.territory ?? []).length) continue;
    // wild dogs only come for a tigress's cubs, while she is at the den with them
    if (e.pred === 'dholes' && !(run.breed?.stage === 'den' && run.breed.loc === run.loc && run.sex === 'female')) continue;
    // a soaring hawk is out of reach of anything on the ground (1.18)
    if (run.aloft && e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) continue;
    // down a burrow after Burrow Dash: no hunter finds you this turn (2.2.0)
    if (run.burrowed && e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) continue;
    let w = e.weight;
    if (e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) {
      // the hunters that are here are the ones that attack: each one present adds to its kind's chance, and a kind
      // with none here only rarely shows up (one passing through). Which hunter comes is a weighted draw among them.
      w *= presence(countPred(run.world, run.loc, e.pred)) * (run.species === 'deer' ? 3.4 : run.species === 'moose' ? 2.5 : 1);
      w *= clamp(1 + (60 - run.safety) / 100, 0.6, 1.6);
      // 2.1.0: a low-exposure meal makes a threat 40% less likely, a high one 60% more
      if (exposure === 'low') w *= 0.6;
      if (exposure === 'high') w *= 1.6;
      // 2.8.0 groundwork: where you stand in the place matters: cover hides you, open ground shows you
      if (stepTravel()) w *= patchExposure(run);
      // the crows come for a hawk that raided a songbird nest
      if (e.pred === 'crows' && run.raided) w *= 3;
      // a rival tiger smells a kill left lying
      if (e.pred === 'rival_tiger' && run.kill?.loc === run.loc) w *= 1.5;
    }
    if (e.kind === 'windfall' && e.id !== 'carcass' && e.effect !== 'snack' && run.world.food[run.loc] < 2) w *= 0.3;
    // a windfall already here doesn't come again on top of itself
    if (e.kind === 'windfall' && run.windfall?.id === e.id && run.windfall.loc === run.loc) continue;
    if (e.effect === 'scent' && !scentFrom(run)) continue;
    // a turn with nothing in it makes the next one likelier to hold something
    if (e.kind === 'quiet') w *= QUIET_AFTER[Math.min(run.quietStreak ?? 0, QUIET_AFTER.length - 1)];
    out.push({ w, v: e });
  }
  return out;
}

/** How much a hunter's attack weighs with this many of its kind at your place (1.11; was 0.15 + 0.5 each). */
export function presence(n: number): number {
  return n <= 0 ? 0 : 0.25 + 0.5 * n;
}

/** How much a quiet event weighs after 0, 1, 2 or more quiet turns in a row. */
export const QUIET_AFTER = [1, 0.4, 0.1];

/** Something this animal could smell from a neighbouring place: a predator for prey, deer for a wolf. */
function scentFrom(run: RunState): { id: string; place: string; what: string } | null {
  for (const id of LOCATIONS[run.loc].adj) {
    if (isHunter(run.species)) {
      if (run.world.deer[id] >= 2) return { id, place: LOCATIONS[id].name, what: 'deer' };
      continue;
    }
    const t = threatsAt(run.world, id, run.species)[0];
    if (t) return { id, place: LOCATIONS[id].name, what: PREDATORS[t].name.toLowerCase() };
  }
  return null;
}

/** The chance, in percent, that a resting animal wakes before a threat is on it. Senses and cover help. */
export function wakeChance(run: RunState, pred: PredatorDef): number {
  return clamp(60 + 8 * (effStat(run, 'senses') + Math.floor(LOCATIONS[run.loc].cover / 2) - pred.senses), 10, 95);
}

/** The event where your young call for food (2.2.3). */
export const YOUNG_HUNGRY = 'young_hungry';
const YOUNG_HUNGRY_TEXT: Partial<Record<SpeciesId, string>> = {
  mouse: 'Your pups are squeaking with hunger. Nurse them soon.',
  hare: 'Your leverets are hungry. Slip back and feed them soon.',
  hawk: 'Your chicks are calling for food. Feed them soon.',
};

function drawEvent(run: RunState, rest?: RestKind, exposure?: Exposure, nursed?: boolean) {
  const rested = !!rest;
  // mist leaves every meal one step less exposed
  const exp: Exposure | undefined = run.weather?.kind === 'mist' && exposure ? (exposure === 'high' ? 'normal' : 'low') : exposure;
  const options = eligibleEvents(run, exp, nursed);
  delete run.burrowed;
  const r = rnd(run);
  const def = weightedPick(options, r);
  const loc = LOCATIONS[run.loc];
  if (rollNotes) {
    const total = options.reduce((t, o) => t + Math.max(0, o.w), 0);
    const w = def ? options.filter((o) => o.v === def).reduce((t, o) => t + Math.max(0, o.w), 0) : 0;
    note({
      what: 'Event', roll: Math.round(r * 1000) / 10, chance: total > 0 ? Math.round((w / total) * 1000) / 10 : 0,
      detail: `${def ? def.id : 'none'} (of ${options.length} possible, ${run.quietStreak ?? 0} quiet turns before)`,
    });
  }
  if (!def) { run.event = null; run.quietStreak = (run.quietStreak ?? 0) + 1; return; }
  const ev: ActiveEvent = {
    id: def.id, name: def.name, kind: def.kind, pred: def.pred,
    text: def.id === YOUNG_HUNGRY ? (YOUNG_HUNGRY_TEXT[run.species] ?? def.text) : def.text.replace('{loc}', loc.name),
  };
  if (def.effect === 'mate' && run.species !== 'mouse') {
    // hares have their young in the open, so any place will do
  } else if (def.effect === 'mate' && loc.cover < 2) {
    const near = coverNear(run);
    if (near.length) ev.text = `A mate is squeaking from ${near[0]}. Travel there to nest.`;
  } else if (def.effect === 'mate') ev.text += ' Sufficient cover for nesting.';
  run.event = ev;
  run.quietStreak = def.kind === 'quiet' ? (run.quietStreak ?? 0) + 1 : 0;
  // 2.1.0: a windfall is a food for two turns, not a card
  if (def.kind === 'windfall' && def.id !== 'carcass' && !def.id.startsWith('find_') && def.effect !== 'snack') {
    run.windfall = { id: def.id, loc: run.loc, turns: 2 };
    const f = FOODS.find((x) => x.windfall === def.id && x.species.includes(run.species));
    if (f) ev.text += ` ${f.label} is on your food list for two turns.`;
  }
  if (def.kind === 'threat') {
    // a deep sleep ends when something comes; you wake groggy if you wake in time
    const deep = rest === 'deep';
    if (deep) delete run.sleep;
    if (hasTrait(run, 'keen_nose')) {
      ev.warned = true;
      useTrait(run, 'keen_nose');
      if (deep) run.groggy = true;
      if (rested) ev.text += ' Your keen nose wakes you in time.';
      say(run, rested ? 'Your keen nose catches it early and wakes you in time.' : 'Your keen nose catches it early.');
    } else if (rested && def.pred) {
      // caught resting: Senses decides whether the animal is awake before the threat is on it
      const roll = 1 + Math.floor(rnd(run) * 100);
      const wake = Math.max(5, wakeChance(run, PREDATORS[def.pred]) - (deep ? DEEP_WAKE_PENALTY : 0));
      note({ what: deep ? 'Wake from deep sleep' : 'Wake while resting', chance: wake, roll, ok: roll <= wake });
      if (roll <= wake) {
        ev.text += deep ? ' You wake in time, groggy.' : ' You wake in time.';
        say(run, deep ? 'You wake in time, but groggy: Mobility and Senses -1 this turn.' : 'You wake in time.');
        if (deep) run.groggy = true;
      } else {
        ev.caught = true;
        ev.text += ' You wake too late to run.';
        say(run, 'You wake too late to run.');
      }
    }
    if (def.pred && def.pred !== 'rival') run.safety = Math.min(run.safety, 35);
  }
  // 2.1.0: rain, mist and a cold snap leave a spell behind that lasts a few turns
  const spell: WeatherId | undefined = def.effect === 'rain' ? 'rain' : def.effect === 'mist' ? 'mist'
    : def.effect === 'cold' ? (seasonOf(run) === 3 ? 'snow' : 'cold') : undefined;
  if (spell) run.weather = { kind: spell as 'rain' | 'mist' | 'cold' | 'snow', turns: SPELL_TURNS[spell] ?? 1 };
  switch (def.effect) {
    case 'cold':
      if (!loc.sheltered) {
        if (hasTrait(run, 'thick_coat')) {
          useTrait(run, 'thick_coat');
          say(run, 'Your thick coat shrugs off the cold.');
        } else {
          run.hp -= 1;
          energyCost(run, 8);
          envHit(run, 'Cold snap', 'cold', 1);
          say(run, 'The cold gets into you. -1 Health, -8 Energy.');
          if (run.hp <= 0) die(run, 'You froze.');
        }
      } else say(run, 'The glen keeps the worst of the cold off.');
      break;
    case 'rain':
      energyCost(run, 6);
      break;
    case 'sick': {
      const c = clash(run, effStat(run, 'health'), 5, 'Health vs sickness');
      if (!c.ok) {
        run.hp -= 3;
        energyCost(run, 10);
        envHit(run, 'Sickness', 'sickness', 3);
        say(run, 'The sickness takes hold. -3 Health, -10 Energy.');
        if (run.hp <= 0) die(run, 'You succumbed to sickness.');
      } else say(run, 'You shrug the sickness off.');
      break;
    }
    case 'mate': run.mateCall = true; break;
    case 'witness': {
      const id: CodexId = run.species === 'mouse' || run.species === 'hare' ? 'hawk' : 'wolf';
      addFam(run, id, 8, 'watched it hunt');
      break;
    }
    case 'howl': addFam(run, 'wolf', 4, 'heard it'); break;
    case 'tracks': run.trackBonus = true; break;
    case 'sun': energyCost(run, -4); break;
    case 'scent': {
      const s = scentFrom(run);
      if (s) ev.text += isHunter(run.species)
        ? ` It carries the scent of deer from ${s.place}.`
        : ` It carries the scent of a ${s.what} from ${s.place}.`;
      // 2.1.0: what the wind told you is remembered for this turn and the next, so Lead can warn you
      if (s && !isHunter(run.species)) run.sensed = { loc: s.id, age: run.age };
      break;
    }
    case 'snack':
      { const b = run.satiety; gainSatiety(run, 8); say(run, `A small find. Food +${Math.round(run.satiety - b)}.`); }
      break;
    case 'mist':
      run.safety = clamp(run.safety + 15, 0, 100);
      break;
    default: break;
  }
}
