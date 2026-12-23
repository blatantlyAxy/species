// 2.6.7: the male mouse and the jack (male hare). The female mouse and the jill keep the lives they always had.
//
// Both males follow the male tiger's pattern (family.ts), without the territory: once grown, a female's scent drifts
// in from a place here or next door, and he goes to her and courts her. Sometimes another male is there first, and he
// must chase him off before she lets him near. A father gives no care: she raises the young.
//
// Male mouse: her scent comes from a place with cover, all year but winter. Court her on Wits and Senses.
//   Father litters with two females, at two different places, to win.
// Jack: a jill's scent comes from an open place, in spring and summer only. Chase her on Speed and Stamina; she
//   boxes him to test him, so a failed chase can cost Health. Father two litters and live a full year to win.
//   The chase runs in the open, so the turn draws hunters as a risky meal does.
//
// Mating is kept subtle and in words only (his call, 2.6.0).

import { LOCATIONS } from '../data';
import { seasonOf } from '../world';
import { sexOf } from '../sexes';
import type { Action, RunState } from '../types';
import { HARE_YEAR, MATE_REST, NEST_COVER, reachFrom } from './species';
import { chanceRoll, rnd, say } from './dice';
import { clash, effStat, energyCost, quietCount, sig, sig2, sigSay, stageOf, useTrait, youngBorn } from './animal';
import { matureIn, needs, recoverIn } from './eating';

export const SIRE_NEED = 2;          // litters a male mouse or a jack fathers to win
export const SUITOR_SCENT = 0.5;     // each turn a grown male may catch a female's scent
export const SUITOR_SCENT_TURNS = 3; // and it lingers this long
export const RIVAL_CHANCE = 0.3;     // another male is there first
export const RIVAL_D = 4;            // chasing him off: Strength against this (mouse); a jack's rival is stronger
export const MOUSE_COURT_D = 8;      // courting her: Wits and Senses against this
export const JACK_CHASE_D = 4;       // chasing a jill: Speed and Stamina against this
export const COURT_ENERGY = 8;       // what courting costs when it works
export const MOUSE_SPURN = 5;        // and when she chases a male mouse off
export const JACK_SPURN = 8;         // or boxes a jack off
export const JACK_SEASONS = [0, 1];  // hares breed in spring and summer
export const SCATTER_CHASE = 2;      // Scattered Young, for a jack: each chase costs this much more Energy

/** A male mouse or a jack. */
export const isSuitor = (run: Pick<RunState, 'species' | 'sex'>) =>
  (run.species === 'mouse' || run.species === 'hare') && sexOf(run) === 'male';

const jack = (run: RunState) => run.species === 'hare';
const her = (run: RunState) => (jack(run) ? 'the jill' : 'the female');
const herCap = (run: RunState) => (jack(run) ? 'The jill' : 'The female');

/** Where a female can be: cover for a mouse's nest, open ground for a jill. */
function herPlace(run: RunState, id: string): boolean {
  const L = LOCATIONS[id];
  if (jack(run)) return L.biome === 'meadow' || L.cover <= 1;
  return L.cover >= NEST_COVER && !(run.sired ?? []).includes(id);
}

/** Whether a female can be found at all this turn: grown, not resting from the last one, and in season. */
function inSeason(run: RunState): boolean {
  const s = seasonOf(run);
  return jack(run) ? JACK_SEASONS.includes(s) : s !== 3;
}

export function suitorActions(run: RunState, acts: Action[]) {
  if (run.litters >= SIRE_NEED) return;
  const stage = stageOf(run);
  const s = run.scent;
  let why: string | undefined;
  if (stage === 'juvenile') why = matureIn(run);
  else if (!s) why = run.cooldown > 0 ? recoverIn(run.cooldown) : !inSeason(run) ? (jack(run) ? 'Hares mate in spring and summer' : 'No mice mate in winter') : `Wait for ${her(run)}'s scent`;
  else if (s.loc !== run.loc) why = `Her scent is at ${LOCATIONS[s.loc].name}`;
  else if (run.satiety < 30) why = needs(30, 'Food');
  else if (run.energy < 15) why = needs(15, 'Energy');
  const rival = s?.rival && s.loc === run.loc;
  if (jack(run)) {
    acts.push({
      id: 'court', label: rival ? 'Drive off the other jack' : `Chase the jill (${run.litters}/${SIRE_NEED})`,
      hint: rival ? 'Strength. Another jack is chasing her too.'
        : `Speed and Stamina. She boxes you to test you. A chase runs in the open, where hunters see you.`,
      disabled: why,
    });
  } else {
    acts.push({
      id: 'court', label: rival ? 'Chase off the other male' : `Court the female (${run.litters}/${SIRE_NEED})`,
      hint: rival ? 'Strength. Another male is at her nest first.' : 'Wits and Senses. She may chase you off. She raises the pups alone.',
      disabled: why,
    });
  }
}

/** The jack's chase draws hunters as a risky meal does. */
export const suitorExposure = (run: RunState, actionId: string) =>
  actionId === 'court' && isSuitor(run) && jack(run) ? 'high' as const : undefined;

export function suitorPerform(run: RunState, id: string): boolean {
  if (id !== 'court') return false;
  const s = run.scent;
  if (!s) return true;
  if (s.rival) {
    const a = effStat(run, 'strength') + (run.satiety >= 70 ? 1 : 0);
    const c = clash(run, a, RIVAL_D + (jack(run) ? 0 : -1), jack(run) ? 'Driving off a jack' : 'Chasing off a male');
    energyCost(run, 6);
    if (c.ok) {
      delete s.rival;
      say(run, jack(run) ? 'You rear up and box the other jack until he lopes away. Energy -6. The jill is still here.'
        : 'You chase the other male off through the stems. Energy -6. She is still here.');
    } else {
      delete run.scent;
      run.cooldown = 1;
      say(run, jack(run) ? 'The other jack is stronger. He drives you off, and the jill runs with him. Energy -6.'
        : 'The other male is stronger and drives you off. She stays with him. Energy -6.');
    }
    return true;
  }
  const scatter = jack(run) && sig(run, 'scattered_young');
  if (scatter) useTrait(run, 'scattered_young');
  const a = jack(run)
    ? Math.round((effStat(run, 'mobility') + effStat(run, 'stamina')) / 2) + (scatter ? 1 : 0)
    : Math.round((effStat(run, 'intelligence') + effStat(run, 'senses')) / 2) + (run.satiety >= 70 ? 1 : 0);
  const extra = scatter && !sig2(run, 'scattered_young') ? SCATTER_CHASE : 0;
  const c = clash(run, a, jack(run) ? JACK_CHASE_D : MOUSE_COURT_D, jack(run) ? 'Chasing the jill' : 'Courting');
  if (!c.ok) {
    const cost = (jack(run) ? JACK_SPURN : MOUSE_SPURN) + extra;
    energyCost(run, cost);
    if (--s.left <= 0) delete run.scent;
    const still = run.scent ? ' She is still near.' : ' Her scent fades.';
    if (jack(run) && rnd(run) < 0.35) {
      run.hp = Math.max(0, run.hp - 1);
      say(run, `The jill turns and boxes you hard. Energy -${cost}, Health -1.${still}`);
    } else say(run, jack(run) ? `The jill outruns you and boxes you off. Energy -${cost}.${still}` : `She chases you out of her nest. Energy -${cost}.${still}`);
    return true;
  }
  energyCost(run, COURT_ENERGY + extra);
  if (scatter && c.ok) sigSay(run, 'scattered_young', 'your speed keeps you with her.');
  run.litters++;
  run.cooldown = MATE_REST;
  (run.sired ??= []).push(run.loc);
  delete run.scent;
  youngBorn(run, jack(run) ? 'leverets' : 'pups', quietCount(run, run.litters, jack(run) ? 2 : 3, jack(run) ? 4 : 6), true);
  const tail = run.litters >= SIRE_NEED
    ? (jack(run) ? ' Two litters fathered.' : ' Two litters fathered, with two females.')
    : ` (${run.litters}/${SIRE_NEED})`;
  say(run, jack(run)
    ? `You keep up with her through every turn and blow. At last she lets you stay.${tail} She will raise the leverets alone.`
    : `She lets you stay a while, then sends you on.${tail} She will raise the pups alone.`);
  return true;
}

/** At the start of each turn: a scent fades, or a new one drifts in. */
export function suitorTick(run: RunState) {
  if (run.scent && --run.scent.left <= 0) {
    delete run.scent;
    say(run, `${herCap(run)}'s scent is gone. She has moved on.`);
  }
  if (run.scent || run.litters >= SIRE_NEED || run.cooldown > 0 || stageOf(run) === 'juvenile' || !inSeason(run)) return;
  const near = [run.loc, ...reachFrom(run.species, run.loc)].filter((id) => herPlace(run, id));
  if (!near.length || !chanceRoll(run, SUITOR_SCENT, `${herCap(run)}'s scent`)) return;
  const at = near[Math.floor(rnd(run) * near.length)];
  run.scent = { loc: at, left: SUITOR_SCENT_TURNS, ...(rnd(run) < RIVAL_CHANCE ? { rival: true } : {}) };
  const where = at === run.loc ? 'right here' : `at ${LOCATIONS[at].name}`;
  say(run, jack(run) ? `A jill is ready to mate, ${where}.${run.scent.rival ? ' Another jack is already after her.' : ''}`
    : `You catch the scent of a female ready to mate, ${where}.${run.scent.rival ? ' Another male is near her too.' : ''}`);
}

export function suitorWin(run: RunState): string | null {
  if (run.litters < SIRE_NEED) return null;
  if (jack(run)) return run.age + 1 >= HARE_YEAR ? 'Two litters fathered, and a full year lived.' : null;
  return 'Litters fathered with two females.';
}

export function suitorProgress(run: RunState): number {
  const sired = Math.min(1, run.litters / SIRE_NEED);
  if (jack(run)) return 0.5 * sired + 0.5 * Math.min(1, (run.age + 1) / HARE_YEAR) - 0.05;
  return 0.9 * sired + (run.scent?.loc === run.loc ? 0.05 : 0);
}

export function suitorGoalLine(run: RunState): { goalLine: string; goalShort: string } {
  const scent = run.scent ? ` ${jack(run) ? 'A jill' : 'A female'} at ${LOCATIONS[run.scent.loc].name}.` : '';
  if (jack(run)) {
    return {
      goalLine: `Litters fathered: ${Math.min(run.litters, SIRE_NEED)}/${SIRE_NEED}. Turns lived: ${Math.min(run.age + 1, HARE_YEAR)}/${HARE_YEAR}.${scent}`,
      goalShort: `Litters ${Math.min(run.litters, SIRE_NEED)}/${SIRE_NEED} · Year ${Math.min(run.age + 1, HARE_YEAR)}/${HARE_YEAR}`,
    };
  }
  return { goalLine: `Litters fathered: ${run.litters}/${SIRE_NEED}, with two females.${scent}`, goalShort: `Fathered ${run.litters}/${SIRE_NEED}` };
}

/** The Goal sheet's steps, blockers and next step. */
export function suitorGoal(run: RunState, young: boolean, left: number) {
  const steps = [
    { label: 'Grow up', done: !young },
    { label: jack(run) ? 'Father a first litter' : 'Father a litter with a first female', done: run.litters >= 1 },
    { label: jack(run) ? 'Father a second litter' : 'Father a litter with a second female', done: run.litters >= 2 },
    ...(jack(run) ? [{ label: `Live a full year (to turn ${HARE_YEAR})`, done: false, note: `turn ${Math.min(run.age + 1, HARE_YEAR)}/${HARE_YEAR}` }] : []),
  ];
  const blockers: string[] = [];
  const notes: string[] = [];
  let next = '';
  if (run.litters < SIRE_NEED && !young) {
    const s = run.scent;
    if (!inSeason(run)) blockers.push(jack(run) ? 'Hares mate in spring and summer. Stay alive until spring.' : 'No mice mate in winter. Stay alive until spring.');
    else if (!s) next = run.cooldown > 0 ? 'Rest a little: you can look for another female soon.'
      : jack(run) ? 'Roam the open meadows and wait for a jill\'s scent.' : 'Wait for a female\'s scent from a place with cover nearby. Each litter must be with a different female, at a different place.';
    else if (s.loc !== run.loc) next = `Go to ${LOCATIONS[s.loc].name}: ${her(run)} there is ready to mate.`;
    else {
      if (run.satiety < 30) blockers.push(`You need 30 Food first. Eat.`);
      if (run.energy < 15) blockers.push(`You need 15 Energy first. Rest.`);
      if (!blockers.length) next = s.rival ? (jack(run) ? 'Drive off the other jack, then chase the jill.' : 'Chase off the other male, then court her.')
        : jack(run) ? 'Chase the jill.' : 'Court the female.';
    }
    if (jack(run)) notes.push('A chase runs in the open, where hawks and foxes see you.');
  } else if (jack(run) && run.litters >= SIRE_NEED) {
    const yl = Math.max(0, HARE_YEAR - (run.age + 1));
    next = yl > 0 ? `Stay alive for ${yl} more turn${yl === 1 ? '' : 's'}.` : 'This is the last turn of your year: whatever you do now completes the goal.';
  }
  notes.push(`${left} turn${left === 1 ? '' : 's'} of life left.`);
  return { steps, blockers, notes, next };
}
