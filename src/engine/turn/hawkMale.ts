// 2.6.11: the male hawk. The female keeps the life the hawk always had: she builds the nest and feeds the chicks from
// her own catch. The male builds the nest with her, then she broods and he hunts for the family: each catch can be
// eaten or carried home, and too long with nothing brought costs a chick. While she sits on the nest, a rival hawk
// raids it half as often. The win is the same for both: the chicks fledge.

import { LOCATIONS } from '../data';
import { countPred } from '../world';
import { sexOf } from '../sexes';
import type { Action, RunState } from '../types';
import { chanceRoll, say } from './dice';
import { clash, effStat, energyCost, gainSatiety, youngWeaned } from './animal';
import { isHurt, needs } from './eating';

export const PROVIDE_FEEDS = 4;       // catches he brings home before the chicks fledge
export const PROVIDE_D = 5;           // a hunt for the chicks: Senses and Mobility against this
export const PROVIDE_ENERGY = 7;
export const CATCH_FOOD = 12;         // what a catch gives him if he eats it himself
export const LATE_TURNS = 3;          // turns with nothing brought before a chick weakens
export const MATE_GUARDS = 0.5;
export const NEAR_NEST = 1;          // the prey right by the nest is warier: -1 to a hunt there       // she sits on the nest: a raid comes this much as often

export const isMaleHawk = (run: Pick<RunState, 'species' | 'sex'>) => run.species === 'hawk' && sexOf(run) === 'male';

const nestName = (run: RunState) => (run.nest ? LOCATIONS[run.nest.loc].name : '');

/** His nest-time actions, in place of the female's "Feed the chicks". */
export function providerActions(run: RunState, acts: Action[]) {
  const n = run.nest;
  if (!n) return;
  const left = `${n.turnsLeft} to fledge`;
  if (!run.carrying) {
    acts.push({
      id: 'provide', label: `Hunt for the chicks (${left})`,
      hint: run.loc === n.loc
        ? `Senses and Mobility, -${NEAR_NEST} here: the voles by the nest are wary. A catch goes straight up to the chicks. Energy -${PROVIDE_ENERGY}.`
        : `Senses and Mobility. A catch is carried home when you fly to the nest, or you can eat it yourself (Food +${CATCH_FOOD}). Energy -${PROVIDE_ENERGY}.`,
      disabled: run.energy < PROVIDE_ENERGY + 2 ? needs(PROVIDE_ENERGY + 2, 'Energy') : undefined,
    });
    return;
  }
  acts.push({
    id: 'deliver', label: `Bring the catch to the nest (${left})`,
    hint: `Your mate tears it up for the chicks. ${n.pups} chick${n.pups === 1 ? '' : 's'}.`,
    disabled: n.loc !== run.loc ? `Fly back · the nest is at ${nestName(run)}` : undefined,
  });
  acts.push({
    id: 'eatcatch', label: `Eat the catch yourself (Food +${CATCH_FOOD})`,
    hint: 'The chicks go without this one.',
  });
}

export function providerPerform(run: RunState, id: string): boolean {
  if (!isMaleHawk(run) || !run.nest) return false;
  if (id === 'provide') {
    const cover = LOCATIONS[run.loc].cover;
    const open = cover <= 2 ? 1 : cover >= 4 ? -1 : 0;
    const home = run.loc === run.nest.loc;
    // the prey near the nest is wary of hawks: a catch there goes straight up to the chicks, but is harder to make
    const a = Math.floor((effStat(run, 'senses') + effStat(run, 'mobility')) / 2) + open - (home ? NEAR_NEST : 0) - (isHurt(run) ? 1 : 0);
    const c = clash(run, a, PROVIDE_D, 'Hunting for the chicks');
    energyCost(run, PROVIDE_ENERGY);
    if (c.ok && home) {
      say(run, `You stoop on a vole near the nest and carry it straight up. Energy -${PROVIDE_ENERGY}.`);
      run.carrying = true;
      deliverCatch(run);
    } else if (c.ok) {
      run.carrying = true;
      say(run, `You stoop on a vole and carry it off in your talons. Fly it home to ${nestName(run)}, or eat it yourself. Energy -${PROVIDE_ENERGY}.`);
    } else say(run, home
      ? `The voles near the nest have learned to watch the sky. This one gets away. Energy -${PROVIDE_ENERGY}.`
      : `The vole slips into the grass. Nothing to carry home this time. Energy -${PROVIDE_ENERGY}.`);
    return true;
  }
  if (id === 'deliver') {
    if (run.carrying && run.loc === run.nest.loc) deliverCatch(run);
    return true;
  }
  if (id === 'eatcatch') {
    if (!run.carrying) return true;
    run.carrying = false;
    gainSatiety(run, CATCH_FOOD);
    say(run, `You eat the catch yourself. Food +${CATCH_FOOD}.`);
    return true;
  }
  return false;
}

/** Drop the catch on the nest: on arrival there, or straight after a catch made by the nest. */
export function deliverCatch(run: RunState) {
  const n = run.nest;
  if (!n || !run.carrying) return;
  run.carrying = false;
  run.late = 0;
  n.turnsLeft--;
  if (n.turnsLeft <= 0) {
    run.litters++;
    youngWeaned(run, n.pups);
    say(run, `The chicks fledge. ${n.pups} young hawk${n.pups === 1 ? '' : 's'} take${n.pups === 1 ? 's' : ''} to the air.`);
    run.nest = null;
  } else say(run, `You drop the catch on the nest, and your mate tears it into strips for the chicks. ${n.turnsLeft} more to fledge.`);
}

/** At the start of each turn while the chicks are in the nest: a raid while he is away, and hunger if he is late. */
export function providerTick(run: RunState) {
  const n = run.nest;
  if (!isMaleHawk(run) || !n) return;
  if (n.loc !== run.loc) {
    const hawks = countPred(run.world, n.loc, 'hawk');
    if (hawks > 0 && chanceRoll(run, Math.min(0.6, 0.3 * hawks) * MATE_GUARDS, 'Another hawk raids the nest')) {
      n.pups--;
      say(run, `Back at ${nestName(run)}, another hawk drives your mate off the nest and takes a chick.`);
      if (n.pups <= 0) { run.nest = null; run.carrying = false; say(run, 'The nest is empty.'); return; }
    }
  }
  run.late = (run.late ?? 0) + 1;
  if (run.late > LATE_TURNS) {
    n.pups--;
    run.late = LATE_TURNS - 1;
    say(run, 'Nothing has come to the nest for too long. A chick weakens from hunger.');
    if (n.pups <= 0) { run.nest = null; run.carrying = false; say(run, 'The nest is empty.'); }
  }
}

export function providerGoalLine(run: RunState): { goalLine: string; goalShort: string } {
  const n = run.nest;
  if (!n) return { goalLine: 'Nest high with a mate, in the forest or the highlands, in spring or summer. Then hunt for the chicks until they fledge.', goalShort: 'Brood 0/1' };
  return {
    goalLine: `${n.pups} chick${n.pups === 1 ? '' : 's'} in the nest: bring ${n.turnsLeft} more catch${n.turnsLeft === 1 ? '' : 'es'} until they fledge.${run.carrying ? ' You carry one now.' : ''}`,
    goalShort: `Chicks · ${PROVIDE_FEEDS - n.turnsLeft}/${PROVIDE_FEEDS} brought`,
  };
}
