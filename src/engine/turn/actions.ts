// The action list, and doing an action, with the win check and the goal's progress.
import { LOCATIONS, SPECIES, PREDATORS } from '../data';
import { stepTravel } from '../stepTravel';
import { AREA_R, WALK_REACH, areaHexes, arrivalPos, crossingFrom, hexDist, hexKey, parseHex, posOf, ringOf, stepTowardPlace, HERD_REACH } from '../area';
import { clamp } from '../rng';
import { seasonOf, pathStep } from '../world';
import type { RunState, Action, PredatorDef, SpeciesId } from '../types';
import { EAT_LABEL } from '../food';
import type { RestKind } from '../food';
import {
  FAT_TO_SLEEP, FLY_RANGE, GLEN, HARE_YEAR, HAWK_FEED_FOOD, HAWK_NEST_ENERGY, HAWK_NEST_FOOD, HAWK_NEST_SEASONS,
  HAWK_NURSE_TURNS, MATE_CHANCE, MATE_NEED, MATE_REST, NEST_COVER, NEST_ENERGY, NEST_TURNS, NPC_STR,
  NURSE_ENERGY, RUT_NEED, RUT_STR, SLEEP_COVER, SOAR_ENERGY, TERRITORY_NEED, highPlace, isFlyer, isHunter,
  reachFrom, turnsToSpring,
} from './species';
import { chanceRoll, rnd, say } from './dice';
import {
  ANTLER_SNAG, clash, die, duskOf, eat, effStat, energyCost, fatPerSleep, gainSatiety, hareNurseTurns, moveExtra,
  quietCount, sayMeal, sig, sig2, sigSay, stageOf, upkeepOf, useTrait, youngBorn, youngWeaned,
} from './animal';
import { coverNear } from './turnStart';
import { eatFood, foodDef, foodMenu, matureIn, needs, recoverIn } from './eating';
import { restMenu, restTurn } from './rest';
import { FOOD_FULL, NURSE_ALL, repeatOf } from './repeat';
import { NPC_WIT, hibernate, resolveThreat, threatParams, vieNeed } from './threats';
import { leadRoute } from './turn';
import { BACK_DOWN_ENERGY, denMoveTo, familyActions, familyPerform, familyProgress, familyWin, wolfBackDown } from './family';
import { isSuitor, suitorActions, suitorPerform, suitorProgress, suitorWin } from './suitors';
import { isCow, isRutSex, isStag, rutActions, rutPerform, rutProgress, rutWin } from './rut';
import { deliverCatch, isMaleHawk, PROVIDE_FEEDS, providerActions, providerPerform } from './hawkMale';

export function getActions(run: RunState): Action[] {
  if (run.ended) return [];
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  const stage = stageOf(run);
  const def = SPECIES[run.species];
  const ev = run.event;
  const acts: Action[] = [];
  const odds = (resp: string, pred: PredatorDef) => {
    const p = threatParams(run, resp, pred, !!ev?.warned, !!ev?.caught);
    const chance = clamp(50 + 8 * (p.a - p.d), 5, 95);
    return run.showOdds ? `${p.label} vs ${pred.name} (${chance}%)` : `${p.label} vs ${pred.name}`;
  };

  if (ev && ev.kind === 'threat' && ev.pred) {
    const pred = PREDATORS[ev.pred];
    const tired = run.energy < 10;
    // caught resting: there is no time to run
    const canRun = !ev.caught;
    if (isFlyer(run.species)) {
      const rival = pred.id === 'rival_hawk';
      const BOLT = rival ? 'Break away' : pred.id === 'crows' ? 'Outfly them' : 'Take to the air';
      const FIGHT = rival ? 'Lock talons in the air' : pred.id === 'crows' ? 'Turn on them' : 'Strike with your talons';
      if (canRun) acts.push({ id: 'bolt', label: BOLT, hint: odds('bolt', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      acts.push({ id: 'fight', label: FIGHT, hint: odds('fight', pred) });
      if (rival) acts.push({ id: 'submit', label: 'Give way', hint: 'Drop your catch and leave it the sky. Food -10.' });
      return acts;
    }
    if (pred.id === 'dholes') {
      // 2.6.0: wild dogs at a tigress's den. Stand over the cubs, or carry them away to other thick cover.
      const to = denMoveTo(run);
      acts.push({ id: 'fight', label: 'Stand your ground over the cubs', hint: `${odds('fight', pred)} Lose, and a cub may be taken.` });
      acts.push({
        id: 'submit', label: 'Move the cubs',
        hint: to ? `Carry them one by one to ${LOCATIONS[to].name}. Nursing there takes a turn more. Energy -8.` : 'No thick cover next door to take them to.',
        disabled: !to ? 'No thick cover next door' : run.energy < 8 ? needs(8, 'Energy') : undefined,
      });
      return acts;
    }
    if (isHunter(run.species)) {
      const tiger = run.species === 'tiger';
      const submitHint = !tiger
        ? (wolfBackDown(run) === 'bond' ? 'Costs a little bond.' : `Go the long way round. Energy -${BACK_DOWN_ENERGY}.`)
        : pred.id === 'rival_tiger' ? 'Give up this place as your territory.' : 'Leave your kill to them. Food -15.';
      acts.push({ id: 'fight', label: 'Stand your ground', hint: odds('fight', pred) });
      acts.push({ id: 'submit', label: tiger ? 'Give way' : 'Back down', hint: submitHint });
      if (canRun) acts.push({ id: 'bolt', label: 'Slip away', hint: odds('bolt', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      return acts;
    }
    const HIDE: Partial<Record<SpeciesId, string>> = {
      mouse: 'Freeze and hide', hare: 'Lie flat in your form', dormouse: 'Freeze in the branches', mayfly: 'Settle on a reed',
    };
    const BOLT: Partial<Record<SpeciesId, string>> = {
      mouse: 'Bolt for cover', hare: 'Sprint away', dormouse: 'Scurry up a tree', mayfly: 'Lift away', moose: 'Crash away through the trees',
    };
    acts.push({ id: 'hide', label: HIDE[run.species] ?? 'Stand still in cover', hint: odds('hide', pred) });
    if (canRun) {
      acts.push({
        // only a doe has a herd to run with (Dec 28: a stag, a wolf and a tiger were told to bolt with one)
        id: 'bolt', label: BOLT[run.species] ?? (run.species === 'deer' ? (isStag(run) ? 'Bound away' : 'Bolt with the herd') : 'Run for it'),
        hint: odds('bolt', pred), disabled: tired ? needs(10, 'Energy') : undefined,
      });
    }
    if (run.species === 'deer') {
      acts.push({ id: 'fight', label: 'Stand and fight', hint: odds('fight', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      acts.push({ id: 'warn', label: isStag(run) ? 'Bark a warning to the deer near you' : 'Call a warning to the herd', hint: odds('warn', pred) });
    }
    if (run.species === 'moose') {
      acts.push({ id: 'fight', label: 'Stand and kick', hint: odds('fight', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      if (canRun && loc.biome === 'river') {
        acts.push({ id: 'swim', label: 'Swim the river', hint: odds('swim', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      }
    }
    if (run.species !== 'mayfly') acts.push({ id: 'risky', label: 'Keep eating (risky)', hint: odds('risky', pred) });
    return acts;
  }

  // out of Energy: you can still feed, but every turn begun on empty costs Health, more each time (see beginTurn)
  const exhausted = run.energy <= 0;
  const onEmpty = exhausted ? ' Out of Energy: rest, or lose Health.' : '';

  // 2.1.0: one eat button that flips to the foods here, and one Rest button that flips to its three lengths
  if (ev?.id === 'carcass') acts.push({ id: 'scavenge', label: 'Feast on the carcass', hint: 'Safe. Big meal.' });
  if (ev?.id === 'stir' && run.sleep) {
    acts.push({ id: 'sleep_on', label: 'Keep sleeping', hint: `${run.sleep.left} more turn${run.sleep.left === 1 ? '' : 's'} of deep sleep. The hunter next door may not come.` });
    acts.push({ id: 'wake', label: 'Wake and watch', hint: 'The sleep ends. You lift your head and keep watch this turn.' });
  }
  if (run.species !== 'mayfly') {
    const foods = foodMenu(run);
    const full = run.satiety >= FOOD_FULL;
    const ok = foods.filter((o) => !o.disabled);
    const word = EAT_LABEL[run.species] ?? 'Eat';
    const best = ok[0];
    acts.push({
      id: 'eat', label: word, foods,
      hint: (ok.length ? `${ok.length} food${ok.length === 1 ? '' : 's'} here.${best ? ` Best: ${best.label} (Food +${best.food}).` : ''}` : 'Nothing you can eat here right now.') + onEmpty,
      disabled: ok.length ? undefined : (foods[0]?.disabled ?? 'Nothing to eat here'),
      menuNote: full ? (run.species === 'dormouse' ? 'You are full. Eating more stores Fat.' : 'You are full: food past 100 is wasted.') : undefined,
    });
    const last = foods.find((o) => o.again && !o.disabled);
    const lastDef = last ? foodDef(last.id) : undefined;
    if (last && lastDef) {
      acts.push({
        id: 'eat_again', target: last.id, label: last.label,
        hint: `Food about +${last.food}, Energy -${last.energy}.${last.odds !== undefined ? ` ${last.odds}% chance.` : ''}${onEmpty}`,
      });
    }
  }
  if (isFlyer(run.species)) {
    acts.push({
      id: 'soar', label: run.aloft ? 'Keep soaring' : 'Soar on rising air',
      hint: 'Rise up to see hunters and prey around. Better hunt next round.',
      disabled: run.energy < SOAR_ENERGY + 3 ? needs(SOAR_ENERGY + 3, 'Energy') : undefined,
    });
  }
  const rests = restMenu(run);
  acts.push({
    id: 'rest', label: 'Rest', rests: rests.length > 1 ? rests : undefined,
    hint: exhausted ? 'Recover Energy and stop losing Health' : rests.length > 1 ? 'Nap, rest or sleep deep' : 'Recover Energy and a little Health',
  });

  const tooTiredToMove = run.energy < 8;
  // 2.8.0 groundwork (preview): you walk the place's hexes, and cross into the next place from the edge facing it
  const walking = stepTravel() && !isFlyer(run.species);
  const crossing = walking ? crossingFrom(run) : undefined;
  // a mouse sees which places have cover for a nest, so where to raise a litter is never a guess
  const suitor = isSuitor(run);
  const nestNote = (id: string) => (suitor ? (run.scent?.loc === id ? (run.species === 'hare' ? 'A jill is here' : 'A female is here') : undefined)
    : run.species === 'mouse' && run.litters < 2
    ? (LOCATIONS[id].cover >= NEST_COVER ? 'Cover: can nest' : 'Open: no nest')
    : run.species === 'tiger' && (run.territory ?? []).includes(id) ? 'Your territory'
    : run.species === 'mayfly' && LOCATIONS[id].biome === 'river' ? 'River: the swarm' : undefined);
  const moves = reachFrom(run.species, run.loc).filter((id) => !walking || id === crossing).map((id) => ({
    id, label: LOCATIONS[id].name,
    // a hawk sees which places are high enough to nest in, and which are two paths off in one flight
    note: isFlyer(run.species)
      ? [loc.adj.includes(id) ? '' : '2 paths, one flight', run.litters < 1 && !run.nest && highPlace(id) ? 'High: can nest' : ''].filter(Boolean).join(' · ') || undefined
      : nestNote(id),
  }));
  // 2.6.10: a stag does not lead or follow the doe herd; he gathers his own hinds in the rut (rut.ts)
  if (run.species === 'deer' && !isStag(run)) {
    const step = pathStep(run.loc, GLEN);
    // 2.1.0: only the leader leads. Below rank 1 you follow, and the herd keeps its own pace (Akshay's call)
    const leads = run.rank <= 1;
    if (step.next) {
      // 2.1.0: when you can see danger on the next step, the button flips to a warning and a way round (Adam's note)
      const round = leadRoute(run);
      acts.push({
        id: leads ? 'lead' : 'follow',
        label: leads ? 'Lead the herd toward the Glen' : 'Follow the herd toward the Glen',
        hint: round
          ? `Danger seen at ${LOCATIONS[step.next].name}, the next step`
          // 2.8.0: on the board the herd walks to the edge first, then crosses
          : walking ? (crossing === step.next ? `Cross into ${LOCATIONS[step.next].name} with the herd` : `Walk with the herd toward ${LOCATIONS[step.next].name}, then cross`)
          : `${step.dist} step${step.dist === 1 ? '' : 's'} away${leads ? '. The herd trusts your lead' : '. The herd keeps its own pace'}`,
        disabled: tooTiredToMove ? needs(8, 'Energy') : undefined,
        targets: round ? [
          { id: step.next, label: `${leads ? 'Lead' : 'Follow'} on to ${LOCATIONS[step.next].name}`, note: `${round.foe} there` },
          ...(round.alt ? [{ id: round.alt, label: leads ? `Lead them round by ${LOCATIONS[round.alt].name}` : `Warn them and go round by ${LOCATIONS[round.alt].name}`, note: `Safer${round.extra ? `, ${round.extra} step${round.extra === 1 ? '' : 's'} longer` : ''} · builds rank` }] : []),
        ] : undefined,
        menuNote: round ? `${round.foe} at ${LOCATIONS[step.next].name}, your next step to the Glen.${round.alt ? ` You can ${leads ? 'take the herd round' : 'warn them and go round'} by ${LOCATIONS[round.alt].name}.` : ' There is no safe way round from here.'}` : undefined,
      });
    } else if (leads) {
      acts.push({ id: 'settle', label: 'Settle the herd', hint: run.herd >= 6 ? 'You are home' : 'Too few herd-mates', disabled: run.herd >= 6 ? undefined : needs(6, 'herd-mates') });
    }
  }
  acts.push({
    id: 'travel', label: isFlyer(run.species) ? 'Fly' : 'Travel',
    hint: run.nest ? (run.species === 'mouse' ? 'Leaving abandons the nest'
      : isMaleHawk(run) ? 'Your mate guards the nest while you hunt. Bring each catch back.'
      : run.species === 'hawk' ? 'Your chicks wait in the nest. A rival may raid it while you are away.'
      : 'Your young stay hidden here. Come back to feed them.')
      : run.species === 'moose' ? 'Move to a neighbouring place. Your size costs 2 more Energy.'
      : isFlyer(run.species) ? `Fly next door, or up to ${FLY_RANGE} paths away in one flight (more Energy).` : 'Move to a neighbouring place',
    targets: moves, disabled: walking && !moves.length ? 'Walk to an edge of this place first' : tooTiredToMove ? needs(8, 'Energy') : undefined,
  });
  if (stepTravel()) {
    const here = posOf(run);
    const reach = areaHexes().filter((h) => { const d = hexDist(h, here); return d > 0 && d <= WALK_REACH; });
    acts.push({
      id: 'walk', label: 'Walk', hint: 'Walk a little way across this place.',
      targets: reach.map((h) => ({ id: hexKey(h), label: hexDist(h, here) === 1 ? 'A few steps' : 'A little way' })),
      disabled: run.energy < 2 ? needs(2, 'Energy') : undefined,
    });
  }

  // 2.0: one turn of nursing is its own tap; the turns left to weaning are an option of their own
  function nurseAll(label: string, _until: string, disabled: string | undefined) {
    const n = run.nest!;
    if (n.turnsLeft < 2) return;
    acts.push({
      id: NURSE_ALL, label: `${label} (${n.turnsLeft} turns)`,
      hint: 'Only a threat stops it.',
      disabled,
    });
  }
  // 2.6.7: a male mouse or jack courts; he has no nest or leverets of his own
  if (suitor) suitorActions(run, acts);
  // 2.6.10: the stag spars and roars; the moose cow calls in the rut and raises her calf
  if (isRutSex(run)) rutActions(run, acts);
  if (run.species === 'mouse' && !suitor) {
    if (run.nest) {
      acts.push({ id: 'nurse', label: `Nurse the litter (${run.nest.turnsLeft} turn${run.nest.turnsLeft === 1 ? '' : 's'} to wean)`, hint: `${run.nest.pups} pup${run.nest.pups === 1 ? '' : 's'}. Costs ${NURSE_ENERGY} Energy.`, disabled: run.nest.loc !== run.loc ? 'Not at the nest' : undefined });
      nurseAll('Nurse until weaned', 'Nurse until weaned', run.nest.loc !== run.loc ? 'Not at the nest' : undefined);
    } else {
      // each reason says what to do about it, so a greyed-out nest is never a puzzle
      let why: string | undefined;
      let hint = `Mating needs: well fed, rested and under cover. Then nurse ${NEST_TURNS} turns at the nest. Raise two litters to win.`;
      if (stage === 'juvenile') {
        why = matureIn(run);
        hint = `A mouse can nest once it is grown, from turn ${SPECIES.mouse.adultAt + upkeepOf(run.species, run.stats).growUp + 1}.`;
      } else if (loc.cover < NEST_COVER) {
        const near = coverNear(run);
        // the button itself says what is missing and where to find it, not only that this place is wrong
        why = near.length ? `Needs cover · ${near[0]} is next door` : 'Needs cover · travel to find some';
        hint = near.length ? `Cover needed. Nearest cover in ${near.join(' or ')}.` : 'Cover needed. Try Clover Field or Birch Edge.';
      } else if (run.satiety < 35) {
        why = needs(35, 'Food');
        hint = 'A mouse needs 35 Food to raise a litter. Eat first.';
      } else if (run.energy < 15) {
        why = needs(15, 'Energy');
        hint = `A mouse needs 15 Energy to build a nest, which costs ${NEST_ENERGY} Energy. Rest first.`;
      }
      acts.push({ id: 'breed', label: run.mateCall ? 'Join the calling mate and nest' : 'Find a mate and nest', hint, disabled: why });
    }
  }
  // ---- the five 1.12 species ----
  const nurseBtn = (young: string) => {
    const n = run.nest!;
    const away = n.loc !== run.loc ? `Not with the ${young} · they are at ${LOCATIONS[n.loc].name}` : undefined;
    acts.push({
      id: 'nurse', label: `Feed the ${young} (${n.turnsLeft} turn${n.turnsLeft === 1 ? '' : 's'} to go)`,
      hint: `${n.pups} ${young}. Costs ${NURSE_ENERGY} Energy.`,
      disabled: away,
    });
    nurseAll(`Feed the ${young} until weaned`, `the ${young} are weaned`, away);
  };
  if (run.species === 'hare' && !suitor && run.litters < 1) {
    if (run.nest) nurseBtn('leverets');
    else {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.satiety < 50) why = needs(50, 'Food');
      else if (run.energy < 15) why = needs(15, 'Energy');
      acts.push({
        id: 'breed', label: run.mateCall ? 'Join the boxing jack and mate' : 'Find a mate',
        hint: `Mating needs: well fed and rested. Leverets are born anywhere and hide while you roam. Come back to feed them ${hareNurseTurns(run)} times.`,
        disabled: why,
      });
    }
  }
  if (run.species === 'hawk' && run.litters < 1) {
    // 2.6.11: the male hunts for the family and carries each catch home (hawkMale.ts)
    if (run.nest && isMaleHawk(run)) providerActions(run, acts);
    else if (run.nest) {
      const n = run.nest;
      acts.push({
        id: 'nurse', label: `Feed the chicks (${n.turnsLeft} turn${n.turnsLeft === 1 ? '' : 's'} to fledge)`,
        hint: `${n.pups} chick${n.pups === 1 ? '' : 's'}. You share your catch: Food -${HAWK_FEED_FOOD}, Energy -${NURSE_ENERGY}.`,
        disabled: n.loc !== run.loc ? `Not at the nest · it is at ${LOCATIONS[n.loc].name}`
          : run.satiety < HAWK_FEED_FOOD + 4 ? `${needs(HAWK_FEED_FOOD + 4, 'Food')} to share · hunt first` : undefined,
      });
      nurseAll('Feed the chicks until they fledge', 'Feed until fledged',
        n.loc !== run.loc ? 'Not at the nest' : run.satiety < HAWK_FEED_FOOD + 4 ? `${needs(HAWK_FEED_FOOD + 4, 'Food')} to share · hunt first` : undefined);
    } else {
      let why: string | undefined;
      const highNear = reachFrom(run.species, run.loc).filter(highPlace).map((id) => LOCATIONS[id].name);
      if (stage === 'juvenile') why = matureIn(run);
      else if (!HAWK_NEST_SEASONS.includes(season)) why = 'Only in spring or summer';
      else if (!highPlace(run.loc)) why = highNear.length ? `Needs a tall tree or crag · ${highNear[0]}` : 'Needs a tall tree or crag';
      else if (run.satiety < HAWK_NEST_FOOD) why = needs(HAWK_NEST_FOOD, 'Food');
      else if (run.energy < HAWK_NEST_ENERGY) why = needs(HAWK_NEST_ENERGY, 'Energy');
      acts.push({
        id: 'breed', label: run.mateCall ? 'Join the dancing hawk and nest' : 'Find a mate and build a nest',
        hint: `In summers or springs, hawks build their nests high. Forests or highlands are ideal choices. Nesting hawks need to be well fed and rested for nursing ${HAWK_NURSE_TURNS} turns.`,
        disabled: why,
      });
    }
  }
  // 2.6.0: the tiger's and the wolf's lives differ by sex (family.ts)
  if (run.species === 'tiger' || run.species === 'wolf') familyActions(run, acts);
  if (run.species === 'moose' && !isCow(run)) {
    let why: string | undefined;
    if (season !== 2) why = 'Only in autumn';
    else if (stage === 'juvenile') why = matureIn(run);
    else if (run.cooldown > 0) why = recoverIn(run.cooldown);
    else if (run.energy < 20) why = needs(20, 'Energy');
    else if (run.satiety < 40) why = needs(40, 'Food');
    const rival = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
    acts.push({
      id: 'rut', label: `Clash with a rival (Strength ${rival})`,
      hint: `Win ${RUT_NEED} clashes in one autumn. Wins ${run.standing}/${RUT_NEED}.`,
      disabled: why,
    });
  }
  if (run.species === 'mayfly') {
    const river = loc.biome === 'river';
    if (!run.mated) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.age < duskOf(run)) why = 'The swarm rises at dusk';
      else if (!river) why = 'The swarm is over the river';
      else if (run.energy < 8) why = needs(8, 'Energy');
      acts.push({
        id: 'swarm', label: 'Dance in the swarm', hint: 'Find a mate in the dusk swarm over the river.', disabled: why,
      });
    } else {
      acts.push({ id: 'lay', label: 'Lay your eggs on the water', hint: 'Goal: the next generation.', disabled: river ? undefined : 'Fly back to the river' });
    }
  }
  if (run.species === 'dormouse') {
    const fat = run.fat ?? 0;
    const sleep = turnsToSpring(run);
    let why: string | undefined;
    if (season < 2) why = 'Only in autumn or winter';
    else if (stage === 'juvenile') why = matureIn(run);
    else if (loc.cover < SLEEP_COVER) why = 'Needs thick cover';
    else if (fat < FAT_TO_SLEEP) why = needs(FAT_TO_SLEEP, 'Fat');
    acts.push({
      id: 'hibernate', label: 'Curl up and hibernate',
      hint: `Hibernating burns ${fatPerSleep(run)} Fat each turn.`,
      disabled: why,
    });
  }
  if (run.species === 'deer' && !isStag(run)) {
    const target = run.rank - 1;
    const need = vieNeed(target);
    let why: string | undefined;
    if (run.rank <= 1) why = 'You lead the herd';
    else if (stage === 'juvenile') why = matureIn(run);
    else if (run.cooldown > 0) why = recoverIn(run.cooldown);
    else if (run.energy < 15) why = needs(15, 'Energy');
    else if (run.standing < need) why = "Gain the herd's trust";
    acts.push({
      id: 'vie', label: run.rank <= 1 ? 'Lead doe of the herd' : `Challenge for rank ${target}`,
      hint: 'Goal: become the herd leader. Wits and senses',
      disabled: why,
    });
  }
  void def;
  for (const a of acts) {
    const r = repeatOf(run, a);
    if (r) a.repeat = r;
  }
  return acts;
}

export function perform(run: RunState, id: string, target?: string) {
  const loc = LOCATIONS[run.loc];
  // a hawk comes down from a soar for anything but more soaring (1.18)
  const wasAloft = !!run.aloft;
  if (run.aloft && id !== 'soar') delete run.aloft;
  // a deep sleep ends on anything but more deep sleep (2.1.0)
  if (run.sleep && !(id === 'rest' && target === 'deep')) delete run.sleep;
  if ((run.species === 'tiger' || run.species === 'wolf') && familyPerform(run, id)) return;
  if (isSuitor(run) && suitorPerform(run, id)) return;
  if (isRutSex(run) && rutPerform(run, id)) return;
  if (isMaleHawk(run) && providerPerform(run, id)) return;
  switch (id) {
    case 'hide': case 'bolt': case 'fight': case 'warn': case 'risky': case 'submit': case 'swim':
      resolveThreat(run, id);
      return;
    case 'eat': eatFood(run, target!); break;
    case 'wake':
      delete run.sleep;
      say(run, 'You lift your head and keep watch.');
      break;
    case 'rut': {
      const d = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
      // Broad Antlers: +1 Strength in the rut, and awakened, a lost clash costs 2 Health (2.2.0)
      const antlers = sig(run, 'broad_antlers');
      if (antlers) { useTrait(run, 'broad_antlers'); sigSay(run, 'broad_antlers', '+1 Strength in the rut.'); }
      const c = clash(run, effStat(run, 'strength') + (antlers ? 1 : 0), d, 'Rut');
      energyCost(run, 15);
      if (c.ok) {
        run.standing++;
        say(run, run.standing >= RUT_NEED ? 'The last rival turns away. The autumn is yours.' : `Antlers crash. The rival gives way (${run.standing}/${RUT_NEED}).`);
      } else {
        const lost = sig2(run, 'broad_antlers') ? 2 : 3;
        run.hp -= lost;
        run.cooldown = 2;
        say(run, `The rival drives you back. -${lost} Health.`);
        if (lost === 2) sigSay(run, 'broad_antlers', 'your antlers take the worst of it, 1 less Health lost.');
        if (run.hp <= 0) die(run, 'A rival killed you in the rut.');
      }
      break;
    }
    case 'swarm': {
      // Early Swarm: each dance counts, and awakened it gets +1 (2.2.0)
      if (sig(run, 'early_swarm')) useTrait(run, 'early_swarm');
      if (sig2(run, 'early_swarm')) sigSay(run, 'early_swarm', '+1 on this dance.');
      const c = clash(run, effStat(run, 'mobility') + (sig2(run, 'early_swarm') ? 1 : 0), 6, 'Swarm');
      energyCost(run, 8);
      if (c.ok) {
        run.mated = true;
        say(run, 'In the dancing cloud over the water, you find a mate.');
      } else say(run, 'You rise and fall with the swarm, but find no mate yet. Energy -8.');
      break;
    }
    case 'lay':
      youngBorn(run, 'eggs', quietCount(run, 9, 30, 60) * 50);
      say(run, 'You lay your eggs on the water. Next year they rise from the river.');
      run.ended = { type: 'win', cause: 'Your eggs are on the river.' };
      break;
    case 'hibernate': hibernate(run); break;
    case 'soar': {
      energyCost(run, SOAR_ENERGY);
      run.aloft = true;
      run.trackBonus = true;
      say(run, wasAloft
        ? `You keep circling over ${loc.name}.`
        : `You climb on rising air. Everything that moves at ${loc.name} is in view.`);
      break;
    }
    case 'scavenge': {
      const ate = eat(run, 40);
      run.standing += 0.7;
      energyCost(run, 3);
      sayMeal(run, `You gorge on the carcass. ${ate.sum}, Energy -3.`, ate);
      break;
    }
    case 'rest': restTurn(run, (target as RestKind) ?? 'nap'); break;
    case 'vie': {
      const target = run.rank - 1;
      const d = NPC_WIT[target] ?? 7;
      const a = Math.round((effStat(run, 'intelligence') + effStat(run, 'senses')) / 2) + Math.min(2, Math.floor(run.standing / 3));
      const c = clash(run, a, d, 'Vie');
      energyCost(run, 10);
      if (c.ok) {
        run.rank = target;
        say(run, target <= 1 ? 'The old lead doe steps aside. The herd looks to you.' : `The herd shifts to make room. You rise to rank ${run.rank}.`);
      } else {
        run.standing = Math.max(0, run.standing - 0.5);
        run.cooldown = 2;
        say(run, 'The herd is not convinced. You fall back, and your rank progress slips.');
      }
      break;
    }
    case 'travel': case 'lead': case 'follow': {
      let dest = target;
      if (id === 'lead' || id === 'follow') {
        const next = pathStep(run.loc, GLEN).next ?? undefined;
        // 2.1.0: a target other than the next step is the way round danger, and leading the herd round it builds rank
        const round = !!target && target !== next && reachFrom(run.species, run.loc).includes(target);
        dest = round ? target : next;
        // following with the herd earns a little trust too, so rising to leader is not only luck (2.1.0)
        if (id === 'lead' || round) { run.cohesion = true; run.standing += 0.5; } else run.standing += 0.25;
        // 2.8.0 (his note, Dec 22: no changing places in one tap): on the board the herd walks to the edge facing the
        // next place first, a turn's walk at a time, and crosses only from there. Each turn with the herd earns trust.
        if (stepTravel() && dest && reachFrom(run.species, run.loc).includes(dest) && crossingFrom(run) !== dest) {
          const to = stepTowardPlace(run, dest, HERD_REACH);
          if (to) {
            const n = hexDist(to, posOf(run));
            energyCost(run, n);
            run.pos = to;
            const name = LOCATIONS[dest].name;
            const how = id === 'lead' ? (round ? 'You steer the herd round the danger, toward' : 'You lead the herd on toward')
              : round ? 'You warn the herd and turn aside, toward' : 'The herd moves on toward';
            say(run, `${how} ${name}${id === 'follow' && !round ? ', and you keep with them' : ''}. Energy -${n}.${crossingFrom(run) === dest ? ` ${name} lies just ahead.` : ''}`);
            break;
          }
        }
        if (round) say(run, id === 'lead' ? 'You steer the herd round the danger. They follow your lead.' : 'You warn the herd and turn aside. They follow you round the danger.');
      }
      if (!dest || !reachFrom(run.species, run.loc).includes(dest)) { say(run, 'There is no path that way.'); break; }
      // 2.8.0 groundwork: on the preview you cross from the edge you walked to, and come in at the far side's edge
      const stepped = stepTravel() && !isFlyer(run.species);
      const from = run.loc;
      if (stepTravel()) run.pos = isFlyer(run.species) ? { q: 0, r: 0 } : arrivalPos(from, dest);
      if (run.nest && run.species === 'mouse') {
        say(run, 'You leave the nest behind. The pups are lost.');
        run.nest = null;
      } else if (run.nest && run.nest.loc === run.loc) {
        say(run, isMaleHawk(run) ? 'You leave your mate brooding the chicks.' : run.species === 'hawk' ? 'You leave the chicks calling in the nest.' : 'You leave the leverets lying still in the grass.');
      }
      if (isFlyer(run.species)) {
        // one flight: cheaper than walking next door, a little more for two paths at once (1.18)
        const far = !loc.adj.includes(dest);
        const cost = (far ? 8 : 5) + moveExtra(run);
        energyCost(run, cost);
        run.loc = dest;
        if (!(run.visited ??= []).includes(dest)) run.visited.push(dest);
        say(run, far ? `You fly high over ${LOCATIONS[pathStep(loc.id, dest).next!].name} and on to ${LOCATIONS[dest].name}. Energy -${cost}.`
          : `You fly on to ${LOCATIONS[dest].name}. Energy -${cost}.`);
        // 2.6.11: a male hawk carrying a catch drops it on the nest as he lands
        if (isMaleHawk(run) && run.carrying && run.nest?.loc === dest) deliverCatch(run);
        if (stageOf(run) !== 'juvenile' && run.litters < 1 && !run.nest && highPlace(dest) && HAWK_NEST_SEASONS.includes(seasonOf(run))) {
          say(run, 'There are tall trees or crags here, high enough for a nest.');
        }
        break;
      }
      // Broad Antlers snag in the trees (2.2.0)
      const snag = sig(run, 'broad_antlers') && (dest === 'birch_edge' || dest === 'deep_pines') ? ANTLER_SNAG : 0;
      // 2.8.0 groundwork: the walk to the edge was most of the way, so the crossing itself is cheaper
      energyCost(run, (stepped ? 3 : 6) + moveExtra(run) + (run.species === 'moose' ? 2 : 0) + snag);
      run.loc = dest;
      if (snag) say(run, isCow(run) ? `The close trees slow your big frame. Energy -${snag} more.` : `Your antlers catch in the branches. Energy -${snag} more.`);
      if (!(run.visited ??= []).includes(dest)) run.visited.push(dest);
      say(run, stepTravel() && id !== 'travel' ? `You cross into ${LOCATIONS[dest].name} with the herd.` : `You move on to ${LOCATIONS[dest].name}.`);
      if (run.species === 'mayfly' && LOCATIONS[dest].biome === 'river') say(run, 'The river is where the swarm gathers.');
      if (run.species === 'mouse' && !isSuitor(run) && stageOf(run) !== 'juvenile' && LOCATIONS[dest].cover >= 2) {
        say(run, run.mateCall ? 'There is cover here, and your mate is close. You can nest.' : 'There is cover here for a nest.');
      }
      break;
    }
    case 'walk': {
      const to = target ? parseHex(target) : null;
      const here = posOf(run);
      if (!to || ringOf(to) > AREA_R || hexDist(to, here) > WALK_REACH || hexDist(to, here) === 0) { say(run, 'You cannot walk there this turn.'); break; }
      const n = hexDist(to, here);
      energyCost(run, n);
      run.pos = to;
      const edge = !isFlyer(run.species) ? crossingFrom(run) : undefined;
      say(run, `${n === 1 ? 'You take a few steps' : `You walk a little way across ${loc.name}`}. Energy -${n}.${edge ? ` ${LOCATIONS[edge].name} lies just ahead.` : ''}`);
      break;
    }
    case 'settle':
      say(run, 'The herd settles in the glen.');
      break;
    case 'breed': {
      if (run.species === 'hawk') {
        const chicks = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0), 1, 4);
        const male = isMaleHawk(run);
        run.nest = { pups: chicks, turnsLeft: male ? PROVIDE_FEEDS : HAWK_NURSE_TURNS, loc: run.loc };
        run.mateCall = false;
        if (male) { run.late = 0; run.carrying = false; }
        youngBorn(run, 'chicks', chicks);
        energyCost(run, NEST_ENERGY);
        say(run, male
          ? `You and your mate build a nest high at ${loc.name}. ${chicks} chicks hatch, always hungry. She broods them; you hunt for all of you.`
          : `You and your mate build a nest high at ${loc.name}. ${chicks} chicks hatch, always hungry.`);
        break;
      }
      if (run.species === 'hare') {
        const lev = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0), 1, 5);
        run.nest = { pups: lev, turnsLeft: hareNurseTurns(run), loc: run.loc };
        run.mateCall = false;
        youngBorn(run, 'leverets', lev);
        energyCost(run, NEST_ENERGY);
        say(run, `You find a mate. ${lev} leverets are born at ${loc.name}, furred and wide-eyed.`);
        break;
      }
      const pups = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0) - (seasonOf(run) === 3 ? 1 : 0), 1, 5);
      run.nest = { pups, turnsLeft: NEST_TURNS, loc: run.loc };
      run.mateCall = false;
      youngBorn(run, 'pups', pups);
      energyCost(run, NEST_ENERGY);
      say(run, `You find a mate and nest. ${pups} pups are born.`);
      break;
    }
    case 'nurse': {
      if (!run.nest) break;
      run.nest.turnsLeft--;
      energyCost(run, NURSE_ENERGY);
      if (run.species === 'hawk') {
        gainSatiety(run, -HAWK_FEED_FOOD);
        if (run.nest.turnsLeft <= 0) {
          run.litters++;
          youngWeaned(run, run.nest.pups);
          say(run, `The chicks fledge. ${run.nest.pups} young hawk${run.nest.pups === 1 ? '' : 's'} take${run.nest.pups === 1 ? 's' : ''} to the air.`);
          run.nest = null;
        } else say(run, `You tear your catch into strips for the chicks. Food -${HAWK_FEED_FOOD}, Energy -${NURSE_ENERGY}.`);
        break;
      }
      // Scattered Young: each feed is a use and costs 2 more Energy, the leverets being hidden apart (2.2.0)
      if (run.species === 'hare' && sig(run, 'scattered_young')) { useTrait(run, 'scattered_young'); if (!sig2(run, 'scattered_young')) energyCost(run, 2); }
      if (run.nest.turnsLeft <= 0 && run.species !== 'mouse') {
        run.litters++;
        youngWeaned(run, run.nest.pups);
        say(run, `The leverets are weaned. ${run.nest.pups} young hare${run.nest.pups === 1 ? '' : 's'} lope off.`);
        run.nest = null;
      } else if (run.species !== 'mouse') {
        say(run, `You slip back and feed the leverets. Energy -${NURSE_ENERGY + (sig(run, 'scattered_young') ? 2 : 0)}.`);
      } else if (run.nest.turnsLeft <= 0) {
        run.litters++;
        youngWeaned(run, run.nest.pups);
        say(run, `The litter is weaned. ${run.nest.pups} pup${run.nest.pups === 1 ? '' : 's'} scatter${run.nest.pups === 1 ? 's' : ''} into the grass.`);
        run.nest = null;
      } else say(run, `You keep the pups warm and fed. Energy -${NURSE_ENERGY}.`);
      break;
    }
    default: break;
  }
}

export function checkWin(run: RunState) {
  if (run.ended) return;
  const season = seasonOf(run);
  if (isSuitor(run)) {
    const w = suitorWin(run);
    if (w) run.ended = { type: 'win', cause: w };
  } else if (isRutSex(run)) {
    const w = rutWin(run);
    if (w) run.ended = { type: 'win', cause: w };
  } else if (run.species === 'mouse' && run.litters >= 2) {
    run.ended = { type: 'win', cause: 'Two litters weaned. Your line goes on.' };
  } else if (run.species === 'deer' && run.loc === GLEN && run.herd >= 6 && season === 3 && run.age >= 6 && run.rank <= 1) {
    run.ended = { type: 'win', cause: 'You lead the herd to the winter range.' };
  } else if ((run.species === 'wolf' || run.species === 'tiger') && familyWin(run)) {
    run.ended = { type: 'win', cause: familyWin(run)! };
  } else if (run.species === 'hare' && run.litters >= 1 && run.age + 1 >= HARE_YEAR) {
    run.ended = { type: 'win', cause: 'A litter raised, and a full year lived.' };
  } else if (run.species === 'hawk' && run.litters >= 1) {
    run.ended = { type: 'win', cause: 'Your chicks have fledged.' };
  } else if (run.species === 'moose' && run.standing >= RUT_NEED) {
    run.ended = { type: 'win', cause: 'You won the autumn rut.' };
    youngBorn(run, 'calves', quietCount(run, 5, 1, 2));
  }
  if (run.ended) say(run, `Victory! ${run.ended.cause}`);
}

export function progressOf(run: RunState): number {
  if (run.ended?.type === 'win') return 1;
  if (isSuitor(run)) return clamp(suitorProgress(run), 0, 0.95);
  if (isRutSex(run)) return clamp(rutProgress(run), 0, 0.95);
  if (run.species === 'mouse') {
    const nestPart = run.nest ? 0.35 * (1 - run.nest.turnsLeft / NEST_TURNS) : 0;
    return clamp((run.litters + nestPart) / 2, 0, 0.95);
  }
  if (run.species === 'deer') {
    const dist = Math.min(3, pathStep(run.loc, GLEN).dist);
    return clamp(0.35 * (1 - dist / 3) + 0.2 * Math.min(1, run.herd / 8) + 0.4 * ((5 - run.rank) / 4), 0, 0.95);
  }
  if (run.species === 'hare') {
    const nestPart = run.nest ? 0.3 * (1 - run.nest.turnsLeft / hareNurseTurns(run)) : 0;
    return clamp(0.5 * Math.min(1, run.litters + nestPart) + 0.5 * Math.min(1, (run.age + 1) / HARE_YEAR) - 0.05, 0, 0.95);
  }
  if (run.species === 'tiger' || run.species === 'wolf') return clamp(familyProgress(run), 0, 0.95);
  if (run.species === 'moose') return clamp(run.standing / RUT_NEED, 0, 0.95);
  if (run.species === 'hawk') {
    const grown = stageOf(run) === 'juvenile' ? 0 : 0.2;
    const nestPart = run.nest ? 0.25 + 0.5 * (1 - run.nest.turnsLeft / (isMaleHawk(run) ? PROVIDE_FEEDS : HAWK_NURSE_TURNS)) : 0;
    return clamp(grown + nestPart, 0, 0.95);
  }
  if (run.species === 'mayfly') {
    const river = LOCATIONS[run.loc].biome === 'river' ? 0.1 : 0;
    return clamp(run.mated ? 0.75 : 0.5 * Math.min(1, run.age / duskOf(run)) + river, 0, 0.95);
  }
  if (run.species === 'dormouse') return clamp(0.8 * Math.min(1, (run.fat ?? 0) / 60), 0, 0.95);
  return clamp(((5 - run.rank) / 4) * 0.9 + (Math.min(run.standing, 6) / 6) * 0.1, 0, 0.95);
}
