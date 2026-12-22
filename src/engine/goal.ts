// The Goal sheet (1.14.0): for the animal you are playing, the whole goal in plain words, the stages on the way to
// it with what is done, and what stands between you and the next stage right now, read from the live game state.
// It only reads the run: nothing here changes a life or draws a random number.

import { LOCATIONS, PREDATORS, SEASON_LEN, SPECIES, YEAR_LEN } from './data';
import {
  coverNear, duskOf, effStat, fatPerSleep, FAT_TO_SLEEP, GLEN, hareNurseTurns, HARE_YEAR, HAWK_NEST_ENERGY,
  HAWK_NEST_FOOD, HAWK_NEST_SEASONS, HAWK_NURSE_TURNS, highPlace, MATE_CHANCE, MATE_NEED,
  MATE_REST, NEST_COVER, NEST_TURNS, NPC_STR, NPC_WIT, RUT_NEED, RUT_STR, SLEEP_COVER, stageOf, TERRITORY_NEED,
  turnsToSpring, upkeepOf, vieNeed,
} from './run';
import { pathStep, seasonAt, seasonOf } from './world';
import { stepTravel } from './stepTravel';
import { HERD_REACH, WALK_REACH, turnsTo } from './area';
import type { RunState } from './types';
import { runGoal } from './sexes';
import { familyBlockers, familySteps } from './turn/family';
import { isSuitor, suitorGoal } from './turn/suitors';
import { HAREM_NEED, isCow, isRutSex, isStag, rutGoal } from './turn/rut';
import { isMaleHawk, LATE_TURNS, PROVIDE_ENERGY, PROVIDE_FEEDS } from './turn/hawkMale';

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
  return `You need to mature, ${plural(Math.max(1, wait), 'turn')} away. Eat, rest and stay safe.`;
}

// 2.2.0 (his words): never "you have x, you need y". The Goal sheet says how much more is needed, which helps plan
// ("Need 5 more Energy"); the buttons say the bar itself ("Needs 15 Energy").
const more = (have: number, need: number, what: string) => `Need ${Math.max(1, Math.ceil(need - have))} more ${what}`;
const tired = (have: number, need: number, cost?: string) => `${more(have, need, 'Energy')}${cost ? ` (${cost})` : ''}. Rest first.`;
const hungry = (have: number, need: number) => `${more(have, need, 'Food')}. Eat first.`;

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
/**
 * 2.8.0 (his pick, Dec 22: "Show turns"): on the board, how far the Glen is, in turns of walking (the herd walks
 * three spots a turn, a stag two). Elsewhere it stays in places, as before.
 */
function glenGap(run: RunState, herd: boolean): { d: number; away: string; short: string } {
  const d = run.loc === GLEN ? 0 : pathStep(run.loc, GLEN).dist;
  if (!stepTravel() || d === 0) return { d, away: away(d), short: `Glen ${d} away` };
  const t = turnsTo(run, GLEN, herd ? HERD_REACH : WALK_REACH);
  return { d, away: `about ${plural(t, 'turn')} away`, short: `Glen ~${plural(t, 'turn')}` };
}
export { glenGap };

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
  // 2.6.10: the stag's rut and winter, and the cow's call
  if (isStag(run)) {
    const h = run.hinds ?? 0;
    if (h >= HAREM_NEED) {
      if (run.loc === GLEN) return undefined;
      const g = glenGap(run, false);
      const winter = season === 3;
      const n = winter ? Math.min(seasonLeft(run, 3), left) : turnsUntilSeason(run, 3);
      if (!winter && n >= left) return undefined;
      return winter
        ? { short: `${g.short} · Winter: ${n} left`, line: `Winter ends in ${plural(n, 'turn')}. Before it does, bring your hinds to the Glen (${g.away}).` }
        : { short: `${g.short} · Winter in ${n}`, line: `The rut ends in ${plural(n, 'turn')}. Bring your hinds to the Glen by then, or before winter ends (${g.away}).` };
    }
    const autumn = season === 2;
    const n = autumn ? Math.min(seasonLeft(run, 2), left) : turnsUntilSeason(run, 2);
    if (!autumn && (n > 3 || n >= left)) return undefined;
    const more = HAREM_NEED - h;
    return autumn
      ? { short: `Hinds ${h}/${HAREM_NEED} · Autumn: ${n} left`, line: `The rut ends with autumn, in ${plural(n, 'turn')}. Gather ${plural(more, 'more hind')} before then.` }
      : { short: `Hinds ${h}/${HAREM_NEED} · Autumn in ${n}`, line: `The rut starts in ${plural(n, 'turn')}. Eat and rest so you meet it strong.` };
  }
  if (isCow(run)) {
    if (run.calf) return undefined;
    const autumn = season === 2;
    const n = autumn ? Math.min(seasonLeft(run, 2), left) : turnsUntilSeason(run, 2);
    if (!autumn && (n > 3 || n >= left)) return undefined;
    return autumn
      ? { short: `Calf 0/1 · Autumn: ${n} left`, line: `The rut ends with autumn, in ${plural(n, 'turn')}. Call a bull from the water's edge before then.` }
      : { short: `Calf 0/1 · Autumn in ${n}`, line: `The rut starts in ${plural(n, 'turn')}. Eat well so you can carry a calf through winter.` };
  }
  switch (run.species) {
    case 'deer': {
      if (run.herd < 6) return undefined;
      const winter = season === 3;
      const n = winter ? Math.min(seasonLeft(run, 3), left) : turnsUntilSeason(run, 3);
      if (!winter && (n > SEASON_LEN || n >= left)) return undefined;
      const leader = run.rank <= 1;
      const atGlen = run.loc === GLEN;
      const g = glenGap(run, true);
      const todo: string[] = [];
      if (!leader) todo.push('become the herd leader');
      if (!atGlen) todo.push(`${leader ? 'lead' : 'bring'} the herd to the Glen (${g.away})`);
      todo.push(leader && atGlen ? 'stay there with 6 or more of the herd' : 'keep 6 or more of the herd');
      const need = !leader ? `Rank ${run.rank}` : !atGlen ? g.short : `Herd ${run.herd}/8`;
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
      goal: runGoal(run), steps: [], blockers: [], notes: [],
      next: won ? `Done: ${run.ended.cause}` : `This life is over: ${run.ended.cause}`,
    };
  }

  if (isSuitor(run)) {
    // 2.6.7: a male mouse or a jack (turn/suitors.ts)
    const g = suitorGoal(run, young, left);
    steps = markNow(g.steps);
    if (young) blockers.push(youngBlocker(run));
    blockers.push(...g.blockers);
    if (g.next) next = g.next;
    notes.push(...g.notes);
  } else if (isRutSex(run)) {
    // 2.6.10: a stag or a moose cow (turn/rut.ts)
    const g = rutGoal(run, young, left);
    steps = markNow(g.steps);
    if (young) blockers.push(youngBlocker(run));
    blockers.push(...g.blockers);
    if (g.next) next = g.next;
    notes.push(...g.notes);
  } else switch (run.species) {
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
        next = `Nurse ${plural(nest.turnsLeft, 'more turn')} to wean the pups.`;
        notes.push('Leaving loses them. Stay fed, or a pup weakens.');
      } else {
        if (loc.cover < NEST_COVER) {
          const near = coverNear(run);
          const far = nearest(run, (id) => LOCATIONS[id].cover >= NEST_COVER);
          blockers.push('Cover needed. ' + (near.length
            ? `Nearest cover in ${near.join(' or ')}.`
            : far ? `Nearest cover is ${far.name}, ${away(far.dist)}.` : 'Travel to find cover.'));
        }
        if (run.satiety < 35) blockers.push(hungry(run.satiety, 35));
        if (run.energy < 15) blockers.push(tired(run.energy, 15, `building the nest costs 10`));
        if (!blockers.length) next = 'Tap Find a mate and nest. Then nurse the litter for 3 turns without leaving.';
      }
      const need = nest ? nest.turnsLeft + (1 - litters) * (1 + NEST_TURNS) : (2 - litters) * (1 + NEST_TURNS);
      if (litters < 2 && left < need) {
        outOfReach = true;
        notes.push(`${plural(left, 'turn')} left, not enough to raise ${2 - litters === 1 ? 'a litter' : 'two litters'}. This life will not reach the goal, but every pup weaned still counts.`);
      } else notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'deer': {
      const leader = run.rank <= 1;
      const atGlen = run.loc === GLEN;
      const g = glenGap(run, true);
      const dist = g.d;
      const winter = season === 3;
      const toWinter = turnsUntilSeason(run, 3);
      steps = markNow([
        { label: 'Become the herd leader', done: leader, note: leader ? undefined : `rank ${run.rank} now, 1 is leader` },
        { label: 'Reach Sheltered Glen with the herd', done: atGlen, note: atGlen ? undefined : g.away },
        { label: 'Be in the Glen with 6 or more when winter comes', done: false, note: `herd ${run.herd}/8` },
      ]);
      if (run.herd < 6) {
        outOfReach = true;
        blockers.push(`Needs 6 herd-mates, and too few are left. This life will not reach the goal, but how far you get still counts.`);
      }
      if (!leader) {
        const target = run.rank - 1;
        const need = vieNeed(target);
        if (young) blockers.push(youngBlocker(run));
        else {
          if (run.cooldown > 0) blockers.push(`You need to recover, ${plural(run.cooldown, 'turn')} away.`);
          if (run.energy < 15) blockers.push(tired(run.energy, 15));
          if (run.standing < need) {
            blockers.push('The herd pushes back. Gain their trust by spending time with them, following them toward the Glen, or warning them of threats.');
          }
        }
        if (!blockers.length) {
          const a = Math.round((effStat(run, 'intelligence') + effStat(run, 'senses')) / 2) + Math.min(2, Math.floor(run.standing / 3));
          next = `Challenge for rank ${target}. It is a roll: your Wits and Senses (${a}) against the doe above you (${NPC_WIT[target] ?? 7}).`;
        }
        if (!atGlen) notes.push(`On the way you can already move toward the Glen: Follow the herd, ${g.away}. Only the leader can lead them.`);
      } else if (!atGlen) {
        if (run.energy < 8) blockers.push(tired(run.energy, 8, 'to move on'));
        if (!blockers.length) next = `Lead the herd toward the Glen, ${g.away}. Keep them fed and warn them of wolves so none are lost.`;
      } else if (!winter) {
        if (!blockers.length) next = `Stay in the Glen and keep the herd safe until winter, ${plural(toWinter, 'turn')} from now.`;
      }
      if (!winter && toWinter >= left) {
        outOfReach = true;
        blockers.push(`Winter is ${plural(toWinter, 'turn')} away and you have ${plural(left, 'turn')} left, so it will not come again in this life.`);
      } else if (!goalClock(run)) notes.push(winter ? `It is winter now. ${plural(left, 'turn')} of life left.` : `Winter starts in ${plural(toWinter, 'turn')}. ${plural(left, 'turn')} of life left.`);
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
          } else next = `Feed the leverets: ${plural(nest.turnsLeft, 'more time')} to wean them (${hareNurseTurns(run)} in all).`;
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
      const maleHawk = isMaleHawk(run);
      steps = markNow([
        { label: 'Grow up', done: !young },
        { label: 'Build a nest high up, in spring or summer', done: raised || !!nest, note: !raised && !nest && !nestSeason ? 'not this season' : undefined },
        maleHawk
          ? { label: 'Hunt for the family and bring each catch home', done: raised, note: nest ? `${PROVIDE_FEEDS - nest.turnsLeft}/${PROVIDE_FEEDS} brought` : undefined }
          : { label: `Feed the chicks until they fledge`, done: raised, note: nest ? `${HAWK_NURSE_TURNS - nest.turnsLeft}/${HAWK_NURSE_TURNS} feeds` : undefined },
      ]);
      if (!raised) {
        if (young) blockers.push(youngBlocker(run));
        else if (nest && maleHawk) {
          const d = nest.loc === run.loc ? 0 : pathStep(run.loc, nest.loc).dist;
          if (run.carrying) next = d ? `Fly the catch back to the nest at ${LOCATIONS[nest.loc].name}, ${away(d)}.` : 'Bring the catch to the nest.';
          else if (run.energy < PROVIDE_ENERGY + 2) blockers.push(tired(run.energy, PROVIDE_ENERGY + 2, `a hunt costs ${PROVIDE_ENERGY}`));
          else next = `Hunt for the chicks: ${plural(nest.turnsLeft, 'more catch', 'more catches')} until they fledge.`;
          notes.push(`A chick weakens if nothing reaches the nest for ${LATE_TURNS} turns.`);
          notes.push('Eat for yourself too: your own hunger does not reach the chicks.');
        } else if (nest) {
          if (nest.loc !== run.loc) {
            const d = pathStep(run.loc, nest.loc).dist;
            blockers.push(`Your chicks are at ${LOCATIONS[nest.loc].name}, ${away(d)}. Fly back to feed them.`);
          } else if (run.satiety < 10) blockers.push(hungry(run.satiety, 10));
          else next = `Feed the chicks ${plural(nest.turnsLeft, 'more time')} until they fledge.`;
          notes.push('A rival may raid the nest while you are away.');
        } else {
          if (!nestSeason) {
            const toSpring = turnsUntilSeason(run, 0);
            if (toSpring >= left) {
              outOfReach = true;
              blockers.push('Hawks nest in spring and summer. Spring is too far away for this life.');
            } else blockers.push(`Hawks nest in spring and summer, ${plural(toSpring, 'turn')} away.`);
          }
          if (!high) blockers.push(`No high places at ${loc.name}.${crag ? ` Nearest is ${crag.name}, ${away(crag.dist)}.` : ''}`);
          if (run.satiety < HAWK_NEST_FOOD) blockers.push(hungry(run.satiety, HAWK_NEST_FOOD));
          if (run.energy < HAWK_NEST_ENERGY) blockers.push(tired(run.energy, HAWK_NEST_ENERGY, 'building costs 10'));
          if (!blockers.length) next = 'Tap Find a mate and build a nest.';
        }
      }
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'tiger':
    case 'wolf': {
      // 2.6.0: male and female lives (turn/family.ts)
      steps = markNow(familySteps(run, young));
      if (young) blockers.push(youngBlocker(run));
      else {
        const f = familyBlockers(run);
        blockers.push(...f.blockers);
        next = f.next;
        notes.push(...f.notes);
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
          label: `Beat rival ${i + 1} (Strength ${RUT_STR[Math.min(i, RUT_STR.length - 1)]})`, done: run.standing > i,
        })),
      ]);
      if (!autumn) {
        if (toAutumn >= left) {
          outOfReach = true;
          blockers.push('The rut is only in autumn. Autumn is too far away for this life. XP is still gained.');
        } else blockers.push(`The rut comes in autumn, ${plural(toAutumn, 'turn')} away. Grow strong and well fed.`);
      }
      if (young) blockers.push(youngBlocker(run));
      if (autumn && !young) {
        if (run.cooldown > 0) blockers.push(`You need to recover, ${plural(run.cooldown, 'turn')} away.`);
        if (run.energy < 20) blockers.push(tired(run.energy, 20, 'a clash costs 15'));
        if (run.satiety < 40) blockers.push(hungry(run.satiety, 40));
        const d = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
        if (!blockers.length) next = `Clash with a rival: your Strength ${effStat(run, 'strength')} against theirs ${d}. Losing hurts.`;
        const autumnLeft = 6 - ((run.startOffset + run.age) % 6);
        notes.push(`Win both this autumn: ${plural(autumnLeft, 'turn')} left. The count resets after.`);
      }
      notes.push(`${plural(left, 'turn')} of life left.`);
      break;
    }

    case 'mayfly': {
      const river = loc.biome === 'river';
      const dusk = run.age >= duskOf(run);
      const riv = nearest(run, (id) => LOCATIONS[id].biome === 'river');
      steps = markNow([
        { label: 'Wings ready', done: !young },
        { label: 'Wait for dusk', done: dusk, note: dusk ? undefined : `from turn ${duskOf(run) + 1}` },
        { label: 'Find a mate in the swarm over the river', done: !!run.mated, note: run.mated || river ? undefined : riv ? `river: ${riv.name}, ${away(riv.dist)}` : undefined },
        { label: 'Lay your eggs on the river', done: false, note: run.mated && !river && riv ? `${riv.name}, ${away(riv.dist)}` : undefined },
      ]);
      if (run.mated) {
        if (!river) blockers.push(`You must lay your eggs on the river. ${riv ? `Fly to ${riv.name}, ${away(riv.dist)}.` : ''}`.trim());
        else next = 'Lay your eggs on the water.';
      } else {
        if (young) blockers.push(`You need to mature, ${plural(Math.max(1, grownTurn(run) - (run.age + 1)), 'turn')} away. Rest and stay safe.`);
        if (!dusk) blockers.push(`The swarm rises at dusk, ${plural(duskOf(run) - run.age, 'turn')} away. Rest for the dance.`);
        if (!river) blockers.push(`The swarm is over the river. ${riv ? `The nearest is ${riv.name}, ${away(riv.dist)}.` : ''}`.trim());
        if (dusk && run.energy < 8) blockers.push(tired(run.energy, 8, 'dancing costs 8'));
        if (!blockers.length) next = 'Dance in the swarm to find a mate. Missed? Try again.';
      }
      notes.push(`Night falls after turn ${def.maxAge}: ${plural(left, 'turn')} left. Mayflies do not eat.`);
      break;
    }

    case 'dormouse': {
      const fat = run.fat ?? 0;
      const sleepSeason = season >= 2;
      const toAutumn = sleepSeason ? 0 : turnsUntilSeason(run, 2);
      const sleep = turnsToSpring(run);
      const needNow = sleep * fatPerSleep(run);
      const needAtAutumn = turnsToSpring({ ...run, age: run.age + toAutumn }) * fatPerSleep(run);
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
      if (fat < FAT_TO_SLEEP) blockers.push(`${more(fat, FAT_TO_SLEEP, 'Fat')} to sleep. Eat past full Food to store Fat.`);
      else if (sleepSeason && fat < needNow) {
        blockers.push(`${more(fat, needNow, 'Fat')} to reach spring. Eat past full, or sleep closer to spring.`);
      }
      if (!thick) blockers.push(`${loc.name}'s cover is too thin to sleep in safely.${den ? ` The nearest thick cover is ${den.name}, ${away(den.dist)}.` : ''}`);
      if (!blockers.length) next = `Curl up and hibernate. You have enough Fat to sleep to spring.`;
      if (thick && loc.cover < 4) notes.push('A fox may dig out a sleeper here. Deep Pines and Sheltered Glen are safest.');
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

  return { goal: runGoal(run), steps, blockers, next, notes, outOfReach: outOfReach || undefined };
}

