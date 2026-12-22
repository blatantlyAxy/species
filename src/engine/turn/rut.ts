// 2.6.10: the stag (male deer) and the moose cow. The doe and the bull keep the lives they always had.
//
// Stag (his alpha idea, 2.6 plan): stags have their own rank, kept from one rut to the next. Grown, he spars with
//   the stag ranked just above him (Strength and Stamina) in any season but winter. In the autumn rut he roars to
//   gather hinds; the higher his rank, the louder his roar. Roaring and fighting burn Food and Energy, so he must
//   fatten first. Hold three hinds and bring them to the Sheltered Glen, the winter range, as the rut ends or in winter.
//   His warnings earn respect from his bachelor group, which steadies his next spar.
// Cow: in the autumn rut she calls from the water's edge (Senses); the bulls fight over her. She carries the calf
//   through winter, which costs Food, and it is born in spring. She guards it from wolves until it is strong enough
//   to keep up with her: that is the win.
//
// Mating is kept subtle and in words only (his call, 2.6.0).

import { LOCATIONS } from '../data';
import { countPred, pathStep, seasonAt, seasonOf } from '../world';
import { sexOf } from '../sexes';
import type { Action, RunState } from '../types';
import { GLEN } from './species';
import { stepTravel } from '../stepTravel';
import { WALK_REACH, turnsTo } from '../area';
import { chanceRoll, rnd, say } from './dice';
import { clash, effStat, energyCost, quietCount, sig2, sigSay, stageOf, youngBorn, youngWeaned } from './animal';
import { matureIn, needs, recoverIn } from './eating';

export const HAREM_NEED = 3;          // hinds a stag holds through the rut
export const STAG_START_RANK = 4;     // a young stag starts at the bottom of the bachelor group
export const SPAR_D: Record<number, number> = { 3: 5, 2: 6, 1: 8 };  // the stag ranked just above you
export const ROAR_D = 4;              // a rival's roar; your rank adds to yours
export const ROAR_FOOD = 4;           // a roar or a rut fight costs Food as well as Energy
export const ROAR_ENERGY = 4;
export const CHALLENGE_D = 5;         // a rival stag who challenges for your hinds in the rut
export const CHALLENGE_ODDS = 0.15;   // each autumn turn you hold hinds
export const SPAR_ENERGY = 8;
export const COW_CALL_D = 6;          // her call: Senses against this
export const COW_CARRY_FOOD = 2;          // a winter carrying a calf costs this much more Food each turn
export const CALF_GUARD = 6;          // a spring's turns: her calf must live through its first spring
export const CALF_TAKEN = 0.4;        // each turn wolves share her place, the chance one takes a calf

export const isStag = (run: Pick<RunState, 'species' | 'sex'>) => run.species === 'deer' && sexOf(run) === 'male';
export const isCow = (run: Pick<RunState, 'species' | 'sex'>) => run.species === 'moose' && sexOf(run) === 'female';
export const isRutSex = (run: Pick<RunState, 'species' | 'sex'>) => isStag(run) || isCow(run);

const glenAway = (run: RunState) => (run.loc === GLEN ? 0 : pathStep(run.loc, GLEN).dist);
/** How far the Glen is, in words: places, or on the board (his pick, Dec 22: "Show turns") about how many turns of walking. */
const glenWords = (run: RunState) => {
  const d = glenAway(run);
  if (stepTravel()) { const t = turnsTo(run, GLEN, WALK_REACH); return `about ${t} turn${t === 1 ? '' : 's'} away`; }
  return `${d} step${d === 1 ? '' : 's'} away`;
};

export function rutActions(run: RunState, acts: Action[]) {
  const stage = stageOf(run);
  const season = seasonOf(run);
  if (isStag(run)) {
    if (run.rank > 1) {
      const target = run.rank - 1;
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (season === 3) why = 'No sparring in winter';
      else if (run.cooldown > 0) why = recoverIn(run.cooldown);
      else if (run.energy < 15) why = needs(15, 'Energy');
      else if (run.satiety < 30) why = needs(30, 'Food');
      acts.push({
        id: 'spar', label: `Spar for stag rank ${target}`,
        hint: `Strength and Stamina against the stag ranked ${target}. Your rank stays from one rut to the next.${(run.standing ?? 0) >= 2 ? ' Your group\'s respect steadies you: +1.' : ''}`,
        disabled: why,
      });
    }
    const hinds = run.hinds ?? 0;
    if (hinds < HAREM_NEED || season === 2) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (season !== 2) why = 'Only in the autumn rut';
      else if (hinds >= HAREM_NEED) why = 'You hold your hinds';
      else if (run.energy < 20) why = needs(20, 'Energy');
      else if (run.satiety < 40) why = needs(40, 'Food');
      acts.push({
        id: 'roar', label: `Roar to gather hinds (${hinds}/${HAREM_NEED})`,
        hint: `The higher your stag rank, the louder your roar; the top stag draws two hinds at once. Costs ${ROAR_FOOD} Food and ${ROAR_ENERGY} Energy.`,
        disabled: why,
      });
    }
    return;
  }
  if (isCow(run) && !run.calf) {
    let why: string | undefined;
    if (stage === 'juvenile') why = matureIn(run);
    else if (season !== 2) why = 'Only in the autumn rut';
    else if (run.cooldown > 0) why = recoverIn(run.cooldown);
    else if (LOCATIONS[run.loc].biome !== 'river') why = 'Call from the water\'s edge';
    else if (run.satiety < 40) why = needs(40, 'Food');
    else if (run.energy < 15) why = needs(15, 'Energy');
    acts.push({
      id: 'call', label: 'Call for a bull',
      hint: 'Senses. Your call carries over the water; the bulls fight over you, and you stay with the winner.',
      disabled: why,
    });
  }
}

export function rutPerform(run: RunState, id: string): boolean {
  if (isStag(run) && id === 'spar') {
    const target = run.rank - 1;
    const respect = (run.standing ?? 0) >= 2 ? 1 : 0;
    run.standing = 0;
    const a = Math.round((effStat(run, 'strength') + effStat(run, 'stamina')) / 2) + (run.satiety >= 70 ? 1 : 0) + respect;
    const c = clash(run, a, SPAR_D[target] ?? 8, `Sparring for rank ${target}`);
    energyCost(run, SPAR_ENERGY);
    run.cooldown = 1;
    if (c.ok) {
      run.rank = target;
      say(run, target === 1
        ? `You lock antlers and push the top stag back across the clearing. You are the top stag now. Energy -${SPAR_ENERGY}.`
        : `You lock antlers and push him back until he gives way. Stag rank ${target}. Energy -${SPAR_ENERGY}.`);
    } else if (rnd(run) < 0.3) {
      run.hp = Math.max(0, run.hp - 1);
      say(run, `He is stronger. A tine catches your shoulder as you break off. Energy -${SPAR_ENERGY}, Health -1.`);
    } else say(run, `He is stronger, and you break off first. Energy -${SPAR_ENERGY}. Rank ${run.rank} for now.`);
    return true;
  }
  if (isStag(run) && id === 'roar') {
    const a = Math.round((effStat(run, 'strength') + effStat(run, 'stamina')) / 2) + (4 - run.rank) + (run.satiety >= 70 ? 1 : 0);
    const c = clash(run, a, ROAR_D, 'Roaring in the rut');
    energyCost(run, ROAR_ENERGY);
    run.satiety = Math.max(0, run.satiety - ROAR_FOOD);
    if (c.ok) {
      // the top stag wins the does: his roar draws two hinds at once (the plan's stag rank)
      const gained = run.rank <= 1 ? 2 : 1;
      run.hinds = Math.min(HAREM_NEED, (run.hinds ?? 0) + gained);
      say(run, run.hinds >= HAREM_NEED
        ? `Your roar rolls over the hills and no stag answers it. ${HAREM_NEED} hinds stay with you. Now hold them in the Glen as the rut ends.`
        : gained === 2 ? `You roar, and two hinds come over to the top stag (${run.hinds}/${HAREM_NEED}). Food -${ROAR_FOOD}, Energy -${ROAR_ENERGY}.`
        : `You roar, and a hind drifts over to your group (${run.hinds}/${HAREM_NEED}). Food -${ROAR_FOOD}, Energy -${ROAR_ENERGY}.`);
    } else if ((run.hinds ?? 0) > 0 && rnd(run) < 0.35) {
      run.hinds = (run.hinds ?? 0) - 1;
      say(run, `A bigger stag roars you down and takes a hind with him (${run.hinds}/${HAREM_NEED}). Food -${ROAR_FOOD}, Energy -${ROAR_ENERGY}.`);
    } else say(run, `A louder stag answers, and the hinds stay where they are. Food -${ROAR_FOOD}, Energy -${ROAR_ENERGY}.`);
    return true;
  }
  if (isCow(run) && id === 'call') {
    const a = effStat(run, 'senses') + (run.satiety >= 70 ? 1 : 0);
    const c = clash(run, a, COW_CALL_D, 'Calling a bull');
    energyCost(run, 6);
    if (c.ok) {
      const count = quietCount(run, 7, 1, 2);
      run.calf = { stage: 'carry', left: 0, count };
      say(run, 'Your call carries over the water. Two bulls clash for you until one stands alone, and you stay with him a while. You will carry his calf through the winter.');
    } else {
      run.cooldown = 1;
      say(run, 'You call, but no bull comes to the water today. Energy -6.');
    }
    return true;
  }
  return false;
}

/** At the start of each turn. */
export function rutTick(run: RunState) {
  const season = seasonOf(run);
  if (isStag(run)) {
    if (season === 0 && (run.hinds ?? 0) > 0) {
      run.hinds = 0;
      say(run, 'Spring comes, and the hinds drift back to their own groups.');
    }
    // the plan's "each won clash keeps the harem": in the rut, a rival may come for your hinds
    if (season === 2 && (run.hinds ?? 0) > 0 && rnd(run) < CHALLENGE_ODDS) {
      const a = Math.round((effStat(run, 'strength') + effStat(run, 'stamina')) / 2) + (4 - run.rank);
      const c = clash(run, a, CHALLENGE_D, 'A rival stag challenges you');
      energyCost(run, 5);
      if (c.ok) say(run, 'A rival stag walks in on your hinds. You lock antlers and drive him off. Energy -5.');
      else {
        run.hinds = (run.hinds ?? 0) - 1;
        say(run, `A rival stag walks in on your hinds and drives you back. He leaves with one of them (${run.hinds}/${HAREM_NEED}). Energy -5.`);
      }
    }
    return;
  }
  if (!isCow(run) || !run.calf) return;
  const c = run.calf;
  if (c.stage === 'carry') {
    if (season === 0 || season === 1) {
      run.calf = { stage: 'with', left: CALF_GUARD, count: c.count };
      youngBorn(run, 'calves', c.count);
      const rec = run.young?.at(-1);
      if (rec) delete rec.raised;
      say(run, c.count === 2 ? `Spring. Twin calves are born at ${LOCATIONS[run.loc].name}. Keep them at your side and away from wolves.`
        : `Spring. Your calf is born at ${LOCATIONS[run.loc].name}. Keep it at your side and away from wolves.`);
      return;
    }
    run.satiety = Math.max(0, run.satiety - COW_CARRY_FOOD);
    return;
  }
  // with her: wolves here may take a calf
  if (countPred(run.world, run.loc, 'wolf') > 0) {
    const odds = CALF_TAKEN * (sig2(run, 'broad_antlers') ? 0.5 : 1);
    if (chanceRoll(run, odds, 'Wolves take a calf')) {
      c.count--;
      if (sig2(run, 'broad_antlers')) sigSay(run, 'broad_antlers', 'you kept them off, but not long enough.');
      if (c.count <= 0) {
        delete run.calf;
        const rec = run.young?.at(-1);
        if (rec) rec.raised = 0;
        say(run, 'Wolves circle in while you browse, and your calf is gone. Next autumn, you can call again.');
      } else say(run, 'Wolves circle in and take one of your calves. Move away from them.');
      return;
    }
  }
  if (--c.left <= 0) youngWeaned(run, c.count);
}

export function rutWin(run: RunState): string | null {
  if (isStag(run)) {
    // in winter, or on the rut's last turn: the rut is over and you still hold them (a stag born in autumn has his
    // first rut at the very end of his life, so the rut's last turn counts too)
    const s = seasonOf(run);
    const rutEnds = s === 2 && seasonAt(run.startOffset, run.age + 1) === 3;
    if ((run.hinds ?? 0) >= HAREM_NEED && (s === 3 || rutEnds) && run.loc === GLEN) {
      youngBorn(run, 'calves', quietCount(run, 5, 2, 3), true);
      return 'You held your hinds through the rut and brought them to the Glen, the winter range.';
    }
    return null;
  }
  if (isCow(run) && run.calf?.stage === 'with' && run.calf.left <= 0) {
    delete run.calf;
    return 'Your calf lived through its first spring at your side.';
  }
  return null;
}

export function rutProgress(run: RunState): number {
  if (isStag(run)) {
    const rank = (STAG_START_RANK - run.rank) / (STAG_START_RANK - 1);
    const hinds = Math.min(1, (run.hinds ?? 0) / HAREM_NEED);
    const glen = hinds >= 1 ? 0.2 * (1 - Math.min(3, glenAway(run)) / 3) : 0;
    return 0.3 * rank + 0.45 * hinds + glen;
  }
  const c = run.calf;
  if (!c) return stageOf(run) === 'juvenile' ? 0 : 0.1;
  if (c.stage === 'carry') return 0.45;
  return 0.6 + 0.35 * (1 - c.left / CALF_GUARD);
}

export function rutGoalLine(run: RunState): { goalLine: string; goalShort: string } {
  if (isStag(run)) {
    const h = run.hinds ?? 0;
    return {
      goalLine: `Stag rank ${run.rank}. Hinds ${h}/${HAREM_NEED}. Gather them in the autumn rut, and hold them in the Glen as the rut ends.`,
      goalShort: `Rank ${run.rank} · Hinds ${h}/${HAREM_NEED}`,
    };
  }
  const c = run.calf;
  if (!c) return { goalLine: 'Call for a bull from the water\'s edge in the autumn rut.', goalShort: 'Calf 0/1' };
  if (c.stage === 'carry') return { goalLine: 'You carry a calf. It is born in spring. Winter costs you more Food.', goalShort: 'Carrying · born in spring' };
  return {
    goalLine: `${c.count === 2 ? 'Twin calves' : 'Your calf'} at your side: ${c.left} more turn${c.left === 1 ? '' : 's'} of its first spring. Keep away from wolves.`,
    goalShort: `Calf · ${c.left} to go`,
  };
}

/** The Goal sheet's steps, blockers and next step. */
export function rutGoal(run: RunState, young: boolean, left: number) {
  const season = seasonOf(run);
  const blockers: string[] = [];
  const notes: string[] = [];
  let next = '';
  if (isStag(run)) {
    const h = run.hinds ?? 0;
    const steps = [
      { label: 'Grow up', done: !young },
      { label: 'Spar your way up the stag ranks', done: run.rank <= 1, note: `rank ${run.rank}` },
      { label: `Gather ${HAREM_NEED} hinds in the autumn rut`, done: h >= HAREM_NEED, note: `${h}/${HAREM_NEED}` },
      { label: 'Bring them to the Sheltered Glen as the rut ends', done: false, note: h >= HAREM_NEED && run.loc !== GLEN ? glenWords(run) : undefined },
    ];
    if (!young) {
      if (h >= HAREM_NEED) next = run.loc === GLEN ? (season === 3 ? 'Stay here: winter in the Glen completes the goal.' : 'Hold your hinds here in the Glen until the rut ends.') : `Take your hinds to the Sheltered Glen, ${glenWords(run)}, before winter ends.`;
      else if (season === 2) {
        if (run.satiety < 40) blockers.push('You need 40 Food to roar. Eat.');
        if (run.energy < 20) blockers.push('You need 20 Energy to roar. Rest.');
        if (!blockers.length) next = 'Roar to gather hinds. The higher your stag rank, the better your roar.';
      } else if (season === 3) blockers.push('The rut is over for this year. Survive to next autumn.');
      else next = run.rank > 1 ? 'Spar to rise in the stag ranks, and fatten up before the autumn rut.' : 'You are the top stag. Fatten up before the autumn rut.';
    notes.push('Roar near the Glen, so the walk there in winter is short.');
    }
    notes.push('Roaring and rut fights cost Food as well as Energy.');
    notes.push(`${left} turn${left === 1 ? '' : 's'} of life left.`);
    return { steps, blockers, notes, next };
  }
  const c = run.calf;
  const steps = [
    { label: 'Grow up', done: !young },
    { label: 'Call a bull in the autumn rut', done: !!c },
    { label: 'Carry the calf through winter', done: c?.stage === 'with' },
    { label: 'Keep the calf safe through its first spring', done: false, note: c?.stage === 'with' ? `${c.left} more turn${c.left === 1 ? '' : 's'}` : undefined },
  ];
  if (!young) {
    if (!c) {
      if (season !== 2) next = 'Eat well and wait for the autumn rut.';
      else if (LOCATIONS[run.loc].biome !== 'river') next = 'Go to the water\'s edge (Shallow Ford or Reed Bank) and call.';
      else {
        if (run.satiety < 40) blockers.push('You need 40 Food first. Eat.');
        if (run.energy < 15) blockers.push('You need 15 Energy first. Rest.');
        if (!blockers.length) next = 'Call for a bull.';
      }
    } else if (c.stage === 'carry') next = 'Stay fed through winter. The calf is born in spring.';
    else next = countPred(run.world, run.loc, 'wolf') > 0 ? 'Wolves are here. Move your calf away from them.' : 'Keep your calf away from wolves, and stay fed.';
  }
  notes.push(`${left} turn${left === 1 ? '' : 's'} of life left.`);
  return { steps, blockers, notes, next };
}
