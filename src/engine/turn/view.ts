// What the screen shows: the view of a run and the map.
import { goalClock } from '../goal';
import { isMaleHawk, providerGoalLine } from './hawkMale';
import { LOCATIONS, SPECIES, PREDATORS, SEASON_NAMES, PATHS } from '../data';
import { threatsAt, seasonOf, pathStep } from '../world';
import { STATS } from '../types';
import type { RunState, RunView, Neighbour, Stat, MapNode } from '../types';
import { WEATHER } from '../food';
import {
  GLEN, HARE_YEAR, HAWK_NURSE_TURNS, LITTER_GOAL, MATE_NEED, NEST_COVER, RUT_NEED, TERRITORY_NEED, highPlace,
  isFlyer, isHunter, mayflyTime, reachFrom,
} from './species';
import { duskOf, effStat, maxHpOf, stageOf } from './animal';
import { weatherOf } from './turnStart';
import { getActions } from './actions';
import { familyGoalLine } from './family';
import { isSuitor, suitorGoalLine } from './suitors';
import { isRutSex, rutGoalLine } from './rut';

function foodLabel(stock: number, max: number): string {
  const r = stock / Math.max(1, max);
  return r < 0.15 ? 'scant' : r < 0.45 ? 'thin' : r < 0.75 ? 'fair' : 'rich';
}

function preyLabel(n: number): string {
  return n < 0.8 ? 'none' : n < 2 ? 'few' : n < 3.5 ? 'some' : 'many';
}


export function getView(run: RunState): RunView {
  const loc = LOCATIONS[run.loc];
  const def = SPECIES[run.species];
  // soaring, a hawk sees everything around it (1.18)
  const tier = run.aloft ? 3 : run.visibilityTier;
  const neighbours: Neighbour[] = loc.adj.map((id) => {
    const l = LOCATIONS[id];
    const n: Neighbour = { id, name: l.name };
    if (tier >= 1) {
      const t = threatsAt(run.world, id, run.species).length;
      n.danger = t === 0 ? 'calm' : t === 1 ? 'wary' : 'dangerous';
    }
    if (tier >= 2) {
      n.food = foodLabel(run.world.food[id], l.food * 2);
      if (isHunter(run.species)) n.prey = preyLabel(run.world.deer[id]);
    }
    if (tier >= 3) {
      n.predators = [...new Set(run.world.preds.filter((p) => p.loc === id).map((p) => PREDATORS[p.id].name))];
    }
    return n;
  });
  let goalLine = '';
  let goalShort = '';
  if (run.species === 'mouse' && !isSuitor(run)) {
    goalLine = `Litters weaned: ${run.litters}/2. Mice nest only under cover.`;
    goalShort = `Litters ${run.litters}/2`;
  }
  if (run.species === 'deer') {
    goalLine = `Current Rank ${run.rank}. Herd ${run.herd}/8. Minimum 6 should reach Glen under your lead in winter.`;
    goalShort = `Rank ${run.rank} · Herd ${run.herd}/8`;
  }
  if (run.species === 'wolf' || run.species === 'tiger') ({ goalLine, goalShort } = familyGoalLine(run));
  if (isSuitor(run)) ({ goalLine, goalShort } = suitorGoalLine(run));
  if (run.species === 'hare' && !isSuitor(run)) {
    goalLine = `Litter raised: ${Math.min(1, run.litters)}/1. Turns lived: ${run.age + 1}/${HARE_YEAR}.`;
    goalShort = `Litter ${Math.min(1, run.litters)}/1 · Year ${Math.min(run.age + 1, HARE_YEAR)}/${HARE_YEAR}`;
  }
  if (run.species === 'moose') {
    goalLine = `Rut wins this autumn: ${run.standing}/${RUT_NEED}. The rut is only in autumn.`;
    goalShort = `Rut ${run.standing}/${RUT_NEED}`;
  }
  if (isRutSex(run)) ({ goalLine, goalShort } = rutGoalLine(run));
  if (run.species === 'mayfly') {
    goalLine = run.mated ? 'You have a mate. Lay your eggs on the river.' : `The swarm rises over the river at dusk, from turn ${duskOf(run) + 1}.`;
    goalShort = run.mated ? 'Mated · lay eggs' : 'Find the swarm';
  }
  if (run.species === 'dormouse') {
    goalLine = `Fat stored: ${run.fat ?? 0}. Hibernate in autumn or winter under thick cover.`;
    goalShort = `Fat ${run.fat ?? 0}`;
  }
  if (run.species === 'hawk') {
    goalLine = run.nest
      ? `${run.nest.pups} chick${run.nest.pups === 1 ? '' : 's'} in the nest: ${run.nest.turnsLeft} more feed${run.nest.turnsLeft === 1 ? '' : 's'} until they fledge.`
      : 'Nest high, in the forest or the highlands, in spring or summer. Then feed the chicks until they fledge.';
    goalShort = run.nest ? `Chicks · ${HAWK_NURSE_TURNS - run.nest.turnsLeft}/${HAWK_NURSE_TURNS} fed` : 'Brood 0/1';
    if (isMaleHawk(run)) ({ goalLine, goalShort } = providerGoalLine(run));
  }
  // a season-timed goal with little time left shows the time on the chip, in amber (2.1.0)
  const clock = goalClock(run);
  if (clock) { goalShort = clock.short; goalLine = `${goalLine} ${clock.line}`; }
  return {
    goalTight: clock ? true : undefined,
    locName: run.trail ? `On the way to ${LOCATIONS[run.trail.to].name}` : loc.name, biome: loc.biome, blurb: loc.blurb,
    seasonName: run.species === 'mayfly' ? mayflyTime(run.age) : SEASON_NAMES[seasonOf(run)], turn: run.age + 1, maxTurns: def.maxAge,
    stage: stageOf(run), name: run.name, hp: Math.max(0, run.hp), maxHp: maxHpOf(run), exhaustion: run.exhaustion ?? 0,
    satiety: Math.round(run.satiety), energy: Math.round(run.energy), safety: Math.round(run.safety),
    stats: Object.fromEntries(STATS.map((s) => [s, effStat(run, s)])) as Record<Stat, number>,
    event: run.event, actions: getActions(run), neighbours, tier,
    herd: run.species === 'deer' ? run.herd : undefined,
    rank: undefined,
    standing: run.species === 'wolf' && run.breed?.stage === 'paired' ? run.standing : undefined,
    nest: LITTER_GOAL[run.species] ? (run.nest ? { pups: run.nest.pups, turnsLeft: run.nest.turnsLeft } : null) : undefined,
    litters: LITTER_GOAL[run.species] ? run.litters : undefined,
    weather: (() => {
      const w = weatherOf(run);
      return { id: w, ...WEATHER[w], turns: run.weather?.turns };
    })(),
    foodHere: isHunter(run.species)
      ? `Deer here: ${preyLabel(run.world.deer[run.loc])}`
      : run.species === 'mayfly' ? 'Mayflies do not eat.'
      : isFlyer(run.species) ? `Prey here: ${preyLabel(run.world.mouse[run.loc])}`
      : `Food here: ${foodLabel(run.world.food[run.loc], loc.food * 2)}`,
    fat: run.species === 'dormouse' ? run.fat ?? 0 : undefined,
    territory: run.species === 'tiger' ? (run.territory ?? []).length : undefined,
    goalLine,
    goalShort,
    map: mapOf(run),
  };
}

/** The minimap: every place, with fog for what this animal has not visited and cannot see. */
const LEVEL: Record<string, number> = { scant: 0, thin: 1, fair: 2, rich: 3, none: 0, few: 1, some: 2, many: 3 };
/** 2.3.0: the map's food pips for one place, from the same labels the rest of the screen uses. Mayflies do not eat. */
function foodPips(run: RunState, id: string): Pick<MapNode, 'food' | 'foodKind'> {
  if (run.species === 'mayfly') return {};
  if (isHunter(run.species)) return { food: LEVEL[preyLabel(run.world.deer[id])], foodKind: 'prey' };
  if (isFlyer(run.species)) return { food: LEVEL[preyLabel(run.world.mouse[id])], foodKind: 'prey' };
  return { food: LEVEL[foodLabel(run.world.food[id], LOCATIONS[id].food * 2)], foodKind: 'plants' };
}

function mapOf(run: RunState): RunView['map'] {
  const here = LOCATIONS[run.loc];
  const tier = run.aloft ? 3 : run.visibilityTier;
  // where one move reaches: next door, or for a hawk two paths off (1.18)
  const reach = reachFrom(run.species, run.loc);
  const visited = new Set(run.visited ?? [run.loc]);
  const winter = seasonOf(run) === 3;
  const nodes: MapNode[] = Object.values(LOCATIONS).map((l) => {
    const isHere = l.id === run.loc;
    const adjacent = reach.includes(l.id);
    const goal = (run.species === 'deer' && l.id === GLEN)
      || (run.species === 'tiger' && (run.territory ?? []).includes(l.id))
      || (run.species === 'mayfly' && l.biome === 'river');
    const inSight = tier >= 3 || (tier >= 2 && pathStep(run.loc, l.id).dist <= 2);
    const known = isHere || adjacent || goal || visited.has(l.id) || inSight;
    const n: MapNode = {
      id: l.id, name: l.name, biome: l.biome, x: l.x, y: l.y, here: isHere, adjacent, known, goal,
      exposed: known && winter && !!l.harsh,
    };
    if (run.species === 'mouse' && !isSuitor(run) && run.litters < 2 && known && l.cover >= NEST_COVER) n.nest = true;
    if (run.species === 'hawk' && run.litters < 1 && !run.nest && known && highPlace(l.id)) n.nest = true;
    if (adjacent && tier >= 1) {
      const t = threatsAt(run.world, l.id, run.species).length;
      n.danger = t === 0 ? 'calm' : t === 1 ? 'wary' : 'dangerous';
    }
    if (isHere || (adjacent && tier >= 2)) Object.assign(n, foodPips(run, l.id));
    return n;
  });
  return { nodes, paths: PATHS, season: seasonOf(run) };
}
