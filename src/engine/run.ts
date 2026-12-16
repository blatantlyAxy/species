// The turn engine, split by subject into src/engine/turn/ (one file per section). This file only re-exports what
// run.ts always exported, so every import of './run' keeps working unchanged.
export {
  GLEN, NEST_TURNS, NEST_ENERGY, NURSE_ENERGY, NEST_COVER, NPC_STR, HARE_YEAR, HARE_NURSE_TURNS, RUT_NEED,
  RUT_STR, TERRITORY_NEED, MATE_NEED, MATE_REST, MATE_CHANCE, DUSK, FAT_PER_SLEEP, FAT_TO_SLEEP, SLEEP_COVER,
  HAWK_NURSE_TURNS, HAWK_FEED_FOOD, FLY_RANGE, HAWK_NEST_FOOD, HAWK_NEST_ENERGY, HAWK_NEST_SEASONS, SOAR_ENERGY,
  STOOP_ENERGY, DIVE_ENERGY, isFlyer, highPlace, reachFrom, turnsToSpring, mayflyTime,
} from './turn/species';
export {
  stageOf, effStat, duskOf, fatPerSleep, hareNurseTurns, maxHpOf, upkeepOf, statUpkeep, GORGE_OVER,
  GORGES_FOR_DORMOUSE, exhaustionLoss, WELL_FED, LOW_ENERGY, wellFedEvery,
} from './turn/animal';
export type { Upkeep } from './turn/animal';
export {
  birthRows, rollBirth, visibilityFor, traitSlots, STAT_FLOOR, startRun,
} from './turn/birth';
export type { BirthRowLabel } from './turn/birth';
export {
  hungerOf, urgentNeed, weatherOf, coverNear, nestAdvice, presence, QUIET_AFTER, wakeChance, YOUNG_HUNGRY,
} from './turn/turnStart';
export {
  isHurt, needs, turnsToGrow, matureIn, recoverIn, hurtNeed, STARVING, MENU_MAX, pickAtFor, foodMenu, foodDef,
} from './turn/eating';
export {
  restMenu, wakeEarly,
} from './turn/rest';
export {
  WHILE_TARGET, FOOD_FULL, CRITICAL, WHILE_MAX, NURSE_ALL, playedAs, needsPlayer, actWhile,
} from './turn/repeat';
export type { WhileStop, WhileResult } from './turn/repeat';
export {
  CAUGHT_PENALTY, NPC_WIT, vieNeed, forageWords, foragingCost, snapOf,
} from './turn/threats';
export {
  getActions, progressOf,
} from './turn/actions';
export {
  act, leadRoute,
} from './turn/turn';
export {
  getView,
} from './turn/view';
export {
  normalizeRun,
} from './turn/saves';
export {
  MALE_MARKS, MARK_FADE, LITTERS_NEED, DEN_COVER, DEN_TURNS, WOLF_DEN, BOND_NEED, TEACH_KILLS, denMoveTo,
} from './turn/family';
