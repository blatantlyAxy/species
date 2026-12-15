// The rest menu (2.1.0): a nap, a rest, or the five-turn deep sleep.
import { LOCATIONS, PREDATORS } from '../data';
import { threatsAt, seasonOf } from '../world';
import type { RunState, RestOption } from '../types';
import { DEEP_SLEEP, DOZE_FAT, DEEP_ENERGY, DEEP_HEAL, REST_TURNS } from '../food';
import type { RestKind } from '../food';
import { highPlace } from './species';
import { say } from './dice';
import { energyCost, heal } from './animal';
import { needs } from './eating';

/** Why this animal can't start a deep sleep here, or undefined when it can. */
function deepWhy(run: RunState): string | undefined {
  const spec = DEEP_SLEEP[run.species];
  if (!spec) return 'Not for a mayfly';
  const loc = LOCATIONS[run.loc];
  if (run.species === 'hawk' ? !highPlace(run.loc) : loc.cover < spec.cover && !(run.species === 'deer' && run.herd >= 6)) {
    // 2.2.3: his words for it, "Needs more cover"
    return run.species === 'hawk' ? 'Needs a tall tree or crag' : 'Needs more cover';
  }
  for (const id of [run.loc, ...loc.adj]) {
    const t = threatsAt(run.world, id, run.species)[0];
    if (t) return `Not safe: a ${PREDATORS[t].name.toLowerCase()} is ${id === run.loc ? 'here' : `at ${LOCATIONS[id].name}`}`;
  }
  if (run.safety < 60) return needs(60, 'Safety');
  if (run.nest) return 'Your young need feeding';
  if (seasonOf(run) === 3 && loc.harsh) return 'Not here: the wind costs Health';
  if (run.species === 'dormouse') { if ((run.fat ?? 0) < DOZE_FAT * 5) return needs(DOZE_FAT * 5, 'Fat'); }
  else if (run.satiety < spec.food) return needs(spec.food, 'Food');
  return undefined;
}

/** The three rest lengths, as menu lines. */
export function restMenu(run: RunState): RestOption[] {
  // 2.2.1 (his test note): the card already says how many turns, so the hint never says it again
  const napEnergy = run.species === 'mayfly' ? 15 : 30;
  const nap: RestOption = { id: 'nap', label: 'Nap', turns: 1, hint: `Energy +${napEnergy}, Health +1 (+2 fed, in cover).` };
  if (run.species === 'mayfly') return [nap];
  const spec = DEEP_SLEEP[run.species]!;
  return [
    nap,
    // 2.2.3: his wording, from his notes on the 2.2.2 test
    { id: 'rest', label: 'Rest', turns: 3, hint: 'Only a threat stops it.' },
    {
      id: 'deep', label: run.sleep ? 'Keep sleeping' : spec.label, turns: run.sleep ? run.sleep.left : 5,
      hint: run.species === 'dormouse'
        ? `Energy +${DEEP_ENERGY}, Health +${DEEP_HEAL} every turn. Burns ${DOZE_FAT} Fat a turn, not Food.`
        : `Energy +${DEEP_ENERGY}, Health +${DEEP_HEAL} every turn. Slows food consumption.`,
      disabled: run.sleep ? undefined : deepWhy(run),
    },
  ];
}

/** One turn of rest of the given length (2.1.0). A nap and a rest turn are the old Rest. */
export function restTurn(run: RunState, kind: RestKind) {
  const loc = LOCATIONS[run.loc];
  run.rests = (run.rests ?? 0) + 1;
  run.exhaustion = 0;
  const e0 = run.energy;
  if (kind === 'deep') {
    const first = !run.sleep;
    run.sleep = { left: (run.sleep?.left ?? REST_TURNS.deep) - 1 };
    energyCost(run, -DEEP_ENERGY);
    const healed = heal(run, DEEP_HEAL);
    const sums = [run.energy > e0 ? `Energy +${Math.round(run.energy - e0)}` : '', healed ? `Health +${healed}` : ''].filter(Boolean);
    const name = DEEP_SLEEP[run.species]?.label ?? 'Deep sleep';
    say(run, `${first ? `${name}: you sink into a deep sleep.` : 'You sleep on, deep and still.'}${sums.length ? ` ${sums.join(', ')}.` : ''}`);
    if (run.sleep.left <= 0) delete run.sleep;
    return;
  }
  delete run.sleep;
  energyCost(run, run.species === 'mayfly' ? -15 : -30);
  heal(run, 1 + (loc.cover >= 3 && run.satiety >= 30 ? 1 : 0));
  say(run, kind === 'nap' ? 'Napped.' : 'Rested.');
}

/** Woken before a deep sleep is over, by your own choice to stop: groggy for the next turn (2.1.0). */
export function wakeEarly(run0: RunState): RunState {
  if (!run0.sleep) return run0;
  const run = structuredClone(run0);
  delete run.sleep;
  run.groggy = true;
  return run;
}
