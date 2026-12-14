// The Goal sheet (1.14.0): for the animal you are playing, the whole goal in plain words, the stages on the way to
// it with what is done, and what stands between you and the next stage right now, read from the live game state.
// It only reads the run: nothing here changes a life or draws a random number.

import { LOCATIONS, PREDATORS, SEASON_LEN, SPECIES, YEAR_LEN } from './data';
import {
  coverNear, DUSK, effStat, FAT_PER_SLEEP, FAT_TO_SLEEP, GLEN, HARE_NURSE_TURNS, HARE_YEAR, HAWK_NEST_ENERGY,
  HAWK_NEST_FOOD, HAWK_NEST_SEASONS, HAWK_NURSE_TURNS, highPlace, MATE_CHANCE, MATE_NEED,
  MATE_REST, NEST_COVER, NEST_TURNS, NPC_STR, NPC_WIT, RUT_NEED, RUT_STR, SLEEP_COVER, stageOf, TERRITORY_NEED,
  turnsToSpring, upkeepOf, vieNeed,
} from './run';
import { pathStep, seasonAt, seasonOf } from './world';
import type { RunState } from './types';

export type GoalStepState = 'done' | 'now' | 'later';

export interface GoalStep {
  label: string;
  state: GoalStepState;
  /** A short count or note beside the stage, such as "1/2" or "3 steps away". */
  note?: string;
}

export interface GoalDetail {
  /** The whole goal, in plain words. */
  goal: string;
  /** The stages on the way, in order. The first one not done is 'now'. */
  steps: GoalStep[];
  /** What is in the way of the stage you are on, right now, each with what to do about it. Empty when nothing is. */
  blockers: string[];
  /** When nothing is in the way: what to do next. */
  next?: string;
  /** Time left, and anything else worth knowing about the stage you are on. */
  notes: string[];
  /** True when this life can no longer reach the goal. */
  outOfReach?: boolean;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** Turns from now until a season begins (0 if it is that season now), or null if not within a year. */
function turnsUntilSeason(run: RunState, s: number): number {
  for (let k = 0; k < YEAR_LEN; k++) if (seasonAt(run.startOffset, run.age + k) === s) return k;
  return YEAR_LEN;
}

/** Turns of a season still to play while it is that season now, counting this one. */
function seasonLeft(run: RunState, s: number): number {
  let k = 0;
  while (k < YEAR_LEN && seasonAt(run.startOffset, run.age + k) === s) k++;
  return k;
}

/** Turns of life left, counting this one. */
const turnsLeft = (run: RunState) => SPECIES[run.species].maxAge - run.age;

/** The turn (as the top bar counts them) on which this animal is grown. */
function grownTurn(run: RunState): number {
  return SPECIES[run.species].adultAt + upkeepOf(run.species, run.stats).growUp + 1;
}

function youngBlocker(run: RunState): string {
  const t = grownTurn(run);
  const wait = t - (run.age + 1);
  return `You are still young. You are grown on turn ${t}, ${plural(wait, 'turn')} from now. Eat, rest and stay safe until then.`;
}

const tired = (have: number, need: number, cost?: string) =>
  `Energy ${Math.round(have)}, and you need ${need}${cost ? ` (${cost})` : ''}. Rest first.`;
const hungry = (have: number, need: number) => `Food ${Math.round(have)}, and you need ${need}. Eat first.`;

/** The closest place matching `ok`, by paths, and how far it is. */
function nearest(run: RunState, ok: (id: string) => boolean): { name: string; dist: number } | null {
  let best: { name: string; dist: number } | null = null;
  for (const id of Object.keys(LOCATIONS)) {
    if (!ok(id)) continue;
    const dist = id === run.loc ? 0 : pathStep(run.loc, id).dist;
    if (!best || dist < best.dist) best = { name: LOCATIONS[id].name, dist };
  }
  return best;
}

const away = (d: number) => (d === 0 ? 'here' : `${plural(d, 'step')} away`);

/** Mark the first step that is not done as the one you are on. */
function markNow(steps: { label: string; done: boolean; note?: string }[]): GoalStep[] {
  let found = false;
  return steps.map((s) => {
    if (s.done) return { label: s.label, state: 'done', note: s.note };
    const state: GoalStepState = found ? 'later' : 'now';
    found = true;
    return { label: s.label, state, note: s.note };
  });
}

const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);

/**
 * When a goal hangs on a season and time is short (2.1.0, after his deer life missed winter without a word): a short
 * line for the goal chip, which turns amber, and a sentence for the Goal sheet. Nothing when time is not short.
 */
export function goalClock(run: RunState): { short: string; line: string } | undefined {
  if (run.ended || stageOf(run) === 'juvenile') return undefined;
  const season = seasonOf(run);
  const left = turnsLeft(run);
  switch (run.species) {
    case 'deer': {
      if (run.herd < 6) return undefined;
      const winter = season === 3;
      const n = winter ? Math.min(seasonLeft(run, 3), left) : turnsUntilSeason(run, 3);
      if (!winter && (n > SEASON_LEN || n >= left)) return undefined;
      const leader = run.rank <= 1;
      const atGlen = run.loc === GLEN;
      const dist = atGlen ? 0 : pathStep(run.loc, GLEN).dist;
      const todo: string[] = [];
      if (!leader) todo.push('become the herd leader');
      if (!atGlen) todo.push(`${leader ? 'lead' : 'bring'} the herd to the Glen (${away(dist)})`);
      todo.push(leader && atGlen ? 'stay there with 6 or more of the herd' : 'keep 6 or more of the herd');
      const need = !leader ? `Rank ${run.rank}` : !atGlen ? `Glen ${dist} away` : `Herd ${run.herd}/8`;
      return winter
        ? { short: `${need} · Winter: ${n} left`, line: `Winter ends in ${plural(n, 'turn')}. Before it does, ${andList(todo)}.` }
        : { short: `${need} · Winter in ${n}`, line: `Winter starts in ${plural(n, 'turn')}, and the goal counts at any point in it. By the end of winter, ${andList(todo)}.` };
    }
    case 'moose': {
      if (run.standing >= RUT_NEED) return undefined;
      const autumn = season === 2;
      const n = autumn ? Math.min(seasonLeft(run, 2), left) : turnsUntilSeason(run, 2);
      if (!autumn && (n > 3 || n >= left)) return undefined;
      const more = RUT_NEED - run.standing;
      return autumn
        ? { short: `Rut ${run.standing}/${RUT_NEED} · Autumn: ${n} left`, line: `The rut ends with autumn, in ${plural(n, 'turn')}. Win ${plural(more, 'more clash', 'more clashes')} before then.` }
        : { short: `Rut ${run.standing}/${RUT_NEED} · Autumn in ${n}`, line: `The rut starts in ${plural(n, 'turn')}. Eat and rest so you meet it strong.` };
    }
    case 'hawk': {
      if (run.litters >= 1 || run.nest || season !== 1) return undefined;
      const n = Math.min(seasonLeft(run, 1), left);
      return { short: `Brood 0/1 · Summer: ${n} left`, line: `Hawks nest only in spring and summer, and summer ends in ${plural(n, 'turn')}. Build your nest before then.` };
    }
    case 'dormouse': {
      if (season !== 3) return undefined;
      const n = Math.min(seasonLeft(run, 3), left);
      return { short: `Fat ${run.fat ?? 0} · Winter: ${n} left`, line: `You can hibernate only in autumn or winter, and winter ends in ${plural(n, 'turn')}. Hibernate before then.` };
    }
    default: return undefined;
  }
}

export function goalDetail(run: RunState): GoalDetail {
  const def = SPECIES[run.species];
  const loc = LOCATIONS[run.loc];
  const young = stageOf(run) === 'juvenile';
  const season = seasonOf(run);
  const left = turnsLeft(run);
  const blockers: string[] = [];
  const notes: string[] = [];
  let next: string | undefined;
  let outOfReach = false;
  let steps: GoalStep[] = [];

  if (run.ended) {
    const won = run.ended.type === 'win';
    return {
      goal: def.goal, steps: [], blockers: [], notes: [],
      next: won ? `Done: ${run.ended.cause}` : `This life is over: ${run.ended.cause}`,
    };
  }

  switch (run.species) {
    case 'mouse': {
      const litters = run.litters;
      const nest = run.nest;
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Raise a first litter', done: litters >= 1, note: litters < 1 && nest ? `nest built, ${plural(nest.turnsLeft, 'turn')} of nursing left` : undefined },
        { label: 'Raise a second litter', done: litters >= 2, note: litters === 1 && nest ? `nest built, ${plural(nest.turnsLeft, 'turn')} of nursing left` : undefined },
      ]);
      if (young) blockers.push(youngBlocker(run));
      else if (nest) {
        next = `Nurse the litter: ${plural(nest.turnsLeft, 'more turn')} until the pups are weaned (${NEST_TURNS} in all).`;
        notes.push('Leaving this place abandons the nest and the pups are lost. If your Food drops under 15, a pup weakens.');
      } else {
        if (loc.cover < NEST_COVER) {
          const near = coverNear(run);
          const far = nearest(run, (id) => LOCATIONS[id].cover >= NEST_COVER);
          blockers.push(`${loc.name} is open ground, and mice nest only under cover. ` + (near.length
            ? `${near.join(' and ')} next door ${near.length === 1 ? 'has' : 'have'} cover: travel there.`
            : far ? `The nearest cover is ${far.name}, ${away(far.dist)}.` : 'Travel to find cover.'));
        }
        if (run.satiety < 35) blockers.push(hungry(run.satiety, 35));
        if (run.energy < 15) blockers.push(tired(run.energy, 15, `building the nest costs 10`));
        if (!blockers.length) next = 'Tap Find a mate and nest. Then nurse the litter for 3 turns without leaving.';
      }
      const need = nest ? nest.turnsLeft + (1 - litters) * (1 + NEST_TURNS) : (2 - litters) * (1 + NEST_TURNS);
      if (litters < 2 && left < need) {
        outOfReach = true;
        notes.push(`You have ${plural(left, 'turn')} left, and ${2 - litters === 1 ? 'a litter' : 'two litters'} take at least ${need}. This life will not reach the goal, but every pup weaned still counts.`);
      } else notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'deer': {
      const leader = run.rank <= 1;
      const atGlen = run.loc === GLEN;
      const dist = atGlen ? 0 : pathStep(run.loc, GLEN).dist;
      const winter = season === 3;
      const toWinter = turnsUntilSeason(run, 3);
      steps = markNow([
        { label: 'Become the herd leader', done: leader, note: leader ? undefined : `rank ${run.rank} now, 1 is leader` },
        { label: 'Reach Sheltered Glen with the herd', done: atGlen, note: atGlen ? undefined : away(dist) },
        { label: 'Be in the Glen with 6 or more when winter comes', done: false, note: `herd ${run.herd}/8` },
      ]);
      if (run.herd < 6) {
        outOfReach = true;
        blockers.push(`Only ${run.herd} of the herd are left, and you need 6 in the Glen. A herd never grows back, so this life cannot reach the goal, but how far you get still counts.`);
      }
      if (!leader) {
        const target = run.rank - 1;
        const need = vieNeed(target);
        if (young) blockers.push(youngBlocker(run));
        else {
          if (run.cooldown > 0) blockers.push(`You are recovering from your last challenge: ${plural(run.cooldown, 'more turn')}.`);
          if (run.energy < 15) blockers.push(tired(run.energy, 15));
          if (run.standing < need) {
            blockers.push(`The herd does not trust you enough yet to challenge for rank ${target}: rank progress ${run.standing.toFixed(1)} of ${need.toFixed(1)}. ` +
              'It grows each grown turn you spend with 4 or more herd-mates, when you follow or lead the herd toward the Glen, and when your warning saves the herd.');
          }
        }
        if (!blockers.length) {
          const a = Math.round((effStat(run, 'intelligence') + effStat(run, 'senses')) / 2) + Math.min(2, Math.floor(run.standing / 3));
          next = `Challenge for rank ${target}. It is a roll: your Wits and Senses (${a}) against the doe above you (${NPC_WIT[target] ?? 7}).`;
        }
        if (!atGlen) notes.push(`On the way you can already move toward the Glen: Follow the herd, ${away(dist)}. Only the leader can lead them.`);
      } else if (!atGlen) {
        if (run.energy < 8) blockers.push(tired(run.energy, 8, 'to move on'));
        if (!blockers.length) next = `Lead the herd toward the Glen, ${away(dist)}. Keep them fed and warn them of wolves so none are lost.`;
      } else if (!winter) {
        if (!blockers.length) next = `Stay in the Glen and keep the herd safe until winter, ${plural(toWinter, 'turn')} from now.`;
      }
      if (!winter && toWinter >= left) {
        outOfReach = true;
        blockers.push(`Winter is ${plural(toWinter, 'turn')} away and you have ${plural(left, 'turn')} left, so it will not come again in this life.`);
      } else if (!goalClock(run)) notes.push(winter ? `It is winter now. ${plural(left, 'turn')} of life left.` : `Winter starts in ${plural(toWinter, 'turn')}. ${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'wolf': {
      const alpha = run.rank <= 1;
      steps = markNow([
        { label: 'Grow up', done: !young },
        ...[4, 3, 2, 1].map((t) => ({
          label: t === 1 ? 'Become the alpha (rank 1)' : `Rise to rank ${t}`,
          done: run.rank <= t,
          note: t === run.rank - 1 ? `their Strength ${NPC_STR[t] ?? 7}` : undefined,
        })),
      ]);
      if (!alpha) {
        const target = run.rank - 1;
        if (young) blockers.push(youngBlocker(run));
        else {
          if (run.cooldown > 0) blockers.push(`You are recovering from your last challenge: ${plural(run.cooldown, 'more turn')}.`);
          if (run.energy < 20) blockers.push(tired(run.energy, 20, 'a challenge costs 15'));
          if (run.satiety < 30) blockers.push(hungry(run.satiety, 30));
        }
        const bonus = Math.min(2, Math.floor(run.standing / 3));
        const a = effStat(run, 'strength') + bonus;
        const d = NPC_STR[target] ?? 7;
        if (!blockers.length) {
          next = `Challenge rank ${target}. It is a roll: your Strength ${a} against their ${d}. A loss costs 3 Health.`;
        }
        notes.push(`Rank progress ${run.standing.toFixed(1)} adds +${bonus} Strength in challenges (+1 for every 3, up to +2). Howl with the pack and feast on carcasses to raise it.`);
      }
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'hare': {
      const raised = run.litters >= 1;
      const nest = run.nest;
      const yearLeft = Math.max(0, HARE_YEAR - (run.age + 1));
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Raise a litter of leverets', done: raised, note: !raised && nest ? `born, ${plural(nest.turnsLeft, 'feed')} to go` : undefined },
        { label: `Live a full year (to turn ${HARE_YEAR})`, done: false, note: `turn ${Math.min(run.age + 1, HARE_YEAR)}/${HARE_YEAR}` },
      ]);
      if (!raised) {
        if (young) blockers.push(youngBlocker(run));
        else if (nest) {
          if (nest.loc !== run.loc) {
            const d = pathStep(run.loc, nest.loc).dist;
            blockers.push(`Your leverets are at ${LOCATIONS[nest.loc].name}, ${away(d)}. Go back to feed them.`);
          } else next = `Feed the leverets: ${plural(nest.turnsLeft, 'more time')} to wean them (${HARE_NURSE_TURNS} in all).`;
          notes.push('While you are away, a hawk or fox near the leverets may find one.');
        } else {
          if (run.satiety < 50) blockers.push(hungry(run.satiety, 50));
          if (run.energy < 15) blockers.push(tired(run.energy, 15, 'mating costs 10'));
          if (!blockers.length) next = 'Tap Find a mate. Hares have their young anywhere, in the open.';
        }
      } else next = yearLeft > 0 ? `Stay alive for ${plural(yearLeft, 'more turn')}.` : 'This is the last turn of your year: whatever you do now completes the goal.';
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'hawk': {
      const raised = run.litters >= 1;
      const nest = run.nest;
      const nestSeason = HAWK_NEST_SEASONS.includes(season);
      const high = highPlace(run.loc);
      const crag = nearest(run, highPlace);
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Build a nest high up, in spring or summer', done: raised || !!nest, note: !raised && !nest && !nestSeason ? 'not this season' : undefined },
        { label: `Feed the chicks until they fledge`, done: raised, note: nest ? `${HAWK_NURSE_TURNS - nest.turnsLeft}/${HAWK_NURSE_TURNS} feeds` : undefined },
      ]);
      if (!raised) {
        if (young) blockers.push(youngBlocker(run));
        else if (nest) {
          if (nest.loc !== run.loc) {
            const d = pathStep(run.loc, nest.loc).dist;
            blockers.push(`Your chicks are at ${LOCATIONS[nest.loc].name}, ${away(d)}. Fly back to feed them.`);
          } else if (run.satiety < 10) blockers.push(hungry(run.satiety, 10));
          else next = `Feed the chicks: ${plural(nest.turnsLeft, 'more time')} until they fledge (${HAWK_NURSE_TURNS} in all). Each feed shares your catch: Food -6.`;
          notes.push('While you are away from the nest, a rival hawk may raid it.');
        } else {
          if (!nestSeason) {
            const toSpring = turnsUntilSeason(run, 0);
            if (toSpring >= left) {
              outOfReach = true;
              blockers.push(`Hawks nest in spring and summer. Spring is ${plural(toSpring, 'turn')} away and you have ${plural(left, 'turn')} left.`);
            } else blockers.push(`Hawks nest in spring and summer. Spring starts in ${plural(toSpring, 'turn')}.`);
          }
          if (!high) blockers.push(`${loc.name} has no tall trees or crags.${crag ? ` The nearest high place is ${crag.name}, ${away(crag.dist)}. You can fly up to 2 paths in one move.` : ''}`);
          if (run.satiety < HAWK_NEST_FOOD) blockers.push(hungry(run.satiety, HAWK_NEST_FOOD));
          if (run.energy < HAWK_NEST_ENERGY) blockers.push(tired(run.energy, HAWK_NEST_ENERGY, 'building costs 10'));
          if (!blockers.length) next = 'Tap Find a mate and build a nest.';
        }
      }
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'tiger': {
      const terr = run.territory ?? [];
      const has = terr.length >= TERRITORY_NEED;
      const home = terr[0];
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Mark a territory', done: has, note: has ? LOCATIONS[home].name : undefined },
        ...Array.from({ length: MATE_NEED }, (_, i) => ({ label: `Mate in your territory (${i + 1}/${MATE_NEED})`, done: run.litters > i })),
      ]);
      if (young) blockers.push(youngBlocker(run));
      else if (!has) {
        if (run.energy < 10) blockers.push(tired(run.energy, 10, 'marking costs 6'));
        if (!blockers.length) next = `Mark ${loc.name} as your territory, or travel first to a place you want to hold. Any one place will do.`;
      } else {
        if (!terr.includes(run.loc)) {
          const d = pathStep(run.loc, home).dist;
          blockers.push(`You are away from your territory. Go back to ${LOCATIONS[home].name}, ${away(d)}.`);
        }
        if (run.cooldown > 0) blockers.push(`No tigress is near yet. One may come by in ${plural(run.cooldown, 'turn')}.`);
        if (run.satiety < 50) blockers.push(hungry(run.satiety, 50));
        if (run.energy < 20) blockers.push(tired(run.energy, 20, 'mating costs 10'));
        if (!blockers.length) {
          next = `Find a tigress and mate. One answers about ${Math.round(MATE_CHANCE * 100)}% of the time. After a mating, ${MATE_REST} turns pass before another comes by.`;
        }
        notes.push('A rival tiger may come to test you. Giving way gives up your territory.');
      }
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'moose': {
      const autumn = season === 2;
      const toAutumn = turnsUntilSeason(run, 2);
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Wait for the autumn rut', done: autumn, note: autumn ? undefined : `${plural(toAutumn, 'turn')} away` },
        ...Array.from({ length: RUT_NEED }, (_, i) => ({
          label: `Beat rival bull ${i + 1} (Strength ${RUT_STR[Math.min(i, RUT_STR.length - 1)]})`, done: run.standing > i,
        })),
      ]);
      if (!autumn) {
        if (toAutumn >= left) {
          outOfReach = true;
          blockers.push(`The rut is only in autumn. Autumn is ${plural(toAutumn, 'turn')} away and you have ${plural(left, 'turn')} left, so it will not come again in this life.`);
        } else blockers.push(`The rut is only in autumn, ${plural(toAutumn, 'turn')} from now. Grow strong and well fed until then.`);
      }
      if (young) blockers.push(youngBlocker(run));
      if (autumn && !young) {
        if (run.cooldown > 0) blockers.push(`You are recovering from your last clash: ${plural(run.cooldown, 'more turn')}.`);
        if (run.energy < 20) blockers.push(tired(run.energy, 20, 'a clash costs 15'));
        if (run.satiety < 40) blockers.push(hungry(run.satiety, 40));
        const d = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
        if (!blockers.length) next = `Clash antlers with a rival bull. It is a roll: your Strength ${effStat(run, 'strength')} against his ${d}. A loss costs 3 Health.`;
        const autumnLeft = 6 - ((run.startOffset + run.age) % 6);
        notes.push(`Both wins must come in this autumn: ${plural(autumnLeft, 'turn')} of it left. When autumn ends, the count goes back to 0.`);
      }
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'mayfly': {
      const river = loc.biome === 'river';
      const dusk = run.age >= DUSK;
      const riv = nearest(run, (id) => LOCATIONS[id].biome === 'river');
      steps = markNow([
        { label: 'Wings ready', done: !young },
        { label: 'Wait for dusk', done: dusk, note: dusk ? undefined : `from turn ${DUSK + 1}` },
        { label: 'Find a mate in the swarm over the river', done: !!run.mated, note: run.mated || river ? undefined : riv ? `river: ${riv.name}, ${away(riv.dist)}` : undefined },
        { label: 'Lay your eggs on the river', done: false, note: run.mated && !river && riv ? `${riv.name}, ${away(riv.dist)}` : undefined },
      ]);
      if (run.mated) {
        if (!river) blockers.push(`You must lay your eggs on the river. ${riv ? `Fly to ${riv.name}, ${away(riv.dist)}.` : ''}`.trim());
        else next = 'Lay your eggs on the water.';
      } else {
        if (young) blockers.push(youngBlocker(run).replace('You are still young. You are grown', 'Your wings are not ready yet. They are ready'));
        if (!dusk) blockers.push(`The swarm rises at dusk, on turn ${DUSK + 1}: ${plural(DUSK - run.age, 'turn')} from now. Rest so you have Energy to dance.`);
        if (!river) blockers.push(`The swarm is over the river. ${riv ? `The nearest is ${riv.name}, ${away(riv.dist)}.` : ''}`.trim());
        if (dusk && run.energy < 8) blockers.push(tired(run.energy, 8, 'dancing costs 8'));
        if (!blockers.length) next = 'Dance in the swarm. It is a roll: your Mobility against the swarm\'s 6. If you miss, try again.';
      }
      notes.push(`Night falls after turn ${def.maxAge}: ${plural(left, 'turn')} left. Mayflies do not eat.`);
      break;
    }

    case 'dormouse': {
      const fat = run.fat ?? 0;
      const sleepSeason = season >= 2;
      const toAutumn = sleepSeason ? 0 : turnsUntilSeason(run, 2);
      const sleep = turnsToSpring(run);
      const needNow = sleep * FAT_PER_SLEEP;
      const needAtAutumn = turnsToSpring({ ...run, age: run.age + toAutumn }) * FAT_PER_SLEEP;
      const fatNeed = Math.max(FAT_TO_SLEEP, sleepSeason ? needNow : needAtAutumn);
      const thick = loc.cover >= SLEEP_COVER;
      const den = nearest(run, (id) => LOCATIONS[id].cover >= SLEEP_COVER);
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Store enough Fat to sleep to spring', done: fat >= fatNeed, note: `Fat ${fat}/${fatNeed}${sleepSeason ? '' : ' if you sleep at the start of autumn'}` },
        { label: 'Wait for autumn or winter', done: sleepSeason, note: sleepSeason ? undefined : `${plural(toAutumn, 'turn')} away` },
        { label: 'Find thick cover', done: thick, note: thick ? undefined : den ? `${den.name}, ${away(den.dist)}` : undefined },
        { label: 'Hibernate and wake in spring', done: false },
      ]);
      if (young) blockers.push(youngBlocker(run));
      if (!sleepSeason) {
        if (toAutumn >= left) {
          outOfReach = true;
          blockers.push(`Hibernation starts in autumn, ${plural(toAutumn, 'turn')} away, and you have ${plural(left, 'turn')} left.`);
        } else blockers.push(`You can only hibernate in autumn or winter. Autumn starts in ${plural(toAutumn, 'turn')}.`);
      }
      if (fat < FAT_TO_SLEEP) blockers.push(`Too thin to sleep: Fat ${fat}, and you need at least ${FAT_TO_SLEEP}. Eat past full Food to store Fat.`);
      else if (sleepSeason && fat < needNow) {
        blockers.push(`Sleeping from now to spring (${plural(sleep, 'turn')}) burns ${needNow} Fat, and you have ${fat}. Sleep now and you would not wake. Eat past full to store more, or wait: the closer to spring you sleep, the less it takes.`);
      }
      if (!thick) blockers.push(`${loc.name}'s cover is too thin to sleep in safely.${den ? ` The nearest thick cover is ${den.name}, ${away(den.dist)}.` : ''}`);
      if (!blockers.length) next = `Curl up and hibernate. You have ${fat} Fat, and the sleep to spring takes ${needNow}.`;
      if (thick && loc.cover < 4) notes.push(`${loc.name} has cover, but a fox can dig out a sleeper here now and then. Deep Pines and Sheltered Glen are safest.`);
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }
  }

  // a threat comes first: the goal's actions are not on offer until it is answered
  if (run.event?.kind === 'threat' && run.event.pred) {
    const name = PREDATORS[run.event.pred]?.name ?? 'threat';
    blockers.unshift(`${name === 'threat' ? 'A threat' : `A ${name.toLowerCase()}`} is here. Deal with it first: the goal can wait one turn.`);
    next = undefined;
  }
  if (outOfReach && !blockers.length) next = undefined;
  // time is short: say so first, so a season-timed goal is never missed without a word
  const clock = outOfReach ? undefined : goalClock(run);
  if (clock) notes.unshift(clock.line);

  return { goal: def.goal, steps, blockers, next, notes, outOfReach: outOfReach || undefined };
}

