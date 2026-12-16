// Species rules: the numbers each animal's own goal and habits run on (nesting, rut fights, territory, the
// mayfly's dusk, the dormouse's sleep fat, the hawk's flight), and who hunts or flies.
import { YEAR_LEN, LOCATIONS } from '../data';
import { pathStep } from '../world';
import type { SpeciesId, RunState } from '../types';

export const GLEN = 'sheltered_glen';
/** Turns of nursing before a litter is weaned. 4 up to 1.7; 3 from 1.8, when lives got a quarter shorter. */
export const NEST_TURNS = 3;
/** Energy it costs a mouse to find a mate and build a nest, and to nurse the litter for a turn. */
export const NEST_ENERGY = 10;
export const NURSE_ENERGY = 3;
/** The cover a mouse needs to nest. */
export const NEST_COVER = 2;
export const NPC_STR: Record<number, number> = { 1: 10, 2: 9, 3: 9, 4: 8 };

// ---- 1.12: the five new species ----
/** Hare: a litter weaned and this many turns lived (a full year) wins. */
export const HARE_YEAR = YEAR_LEN;
/** Hare: feeds it takes to wean the leverets, who lie out in the open all that time. */
export const HARE_NURSE_TURNS = 4;
/** Moose: rut fights to win in one autumn, and each rival's Strength in turn. */
export const RUT_NEED = 2;
export const RUT_STR = [9, 11];
/** Tiger: places it must mark as its territory before it can mate. 3 up to 1.13.2, 2 in 1.13.3 (birth place included). */
export const TERRITORY_NEED = 1;
/** Tiger: matings in its territory that win (1.13.3), and the turns before another mate comes by. */
export const MATE_NEED = 3;
export const MATE_REST = 2;
/** Tiger: the chance a mate answers its call (1.13.3). A call with no answer costs 6 Energy and a turn's wait. */
export const MATE_CHANCE = 0.45;
/** Mayfly: the turn (completed turns) from which the swarm rises at dusk. */
export const DUSK = 5;
/** Dormouse: fat used per turn of the winter sleep, the least fat to lie down with, and the cover it sleeps in. */
export const FAT_PER_SLEEP = 5;
export const FAT_TO_SLEEP = 20;
export const SLEEP_COVER = 3;
// ---- 1.18: the hawk, the first species that flies ----
/** Hawk: feeds it takes for the chicks to fledge, and the Food each feed takes from you (you share your catch). */
export const HAWK_NURSE_TURNS = 5;
export const HAWK_FEED_FOOD = 6;
/** Hawk: how many paths one flight can cross. Every other animal walks one. */
export const FLY_RANGE = 2;
/** Hawk: what it needs to build a nest, and the seasons it nests in (spring and summer). */
export const HAWK_NEST_FOOD = 40;
export const HAWK_NEST_ENERGY = 20;
export const HAWK_NEST_SEASONS = [0, 1];
/** Hawk: Energy for soaring, and for a stoop on a hare. */
export const SOAR_ENERGY = 3;
export const STOOP_ENERGY = 12;
/** A dive on a vole or mouse. */
export const DIVE_ENERGY = 6;
/** Hunters and rivals that are not on the map: their events are not weighted by how many are present. */
export const AMBIENT = new Set(['rival', 'rival_tiger', 'swallow', 'trout', 'rival_hawk', 'crows', 'dholes']);
/** Species that raise young in a nest or den, and how many litters the goal needs. */
export const LITTER_GOAL: Partial<Record<SpeciesId, number>> = { mouse: 2, hare: 1, hawk: 1 };
/** Is this a hunter (no grazing, threats answered by standing ground)? */
export const isHunter = (sp: SpeciesId) => sp === 'wolf' || sp === 'tiger';
/** Does this species fly? Only the hawk, so far (1.18). */
export const isFlyer = (sp: SpeciesId) => sp === 'hawk';
/** A hawk nests high: in a tall tree (forest) or on a crag (highlands). */
export const highPlace = (id: string) => LOCATIONS[id].biome === 'forest' || LOCATIONS[id].biome === 'highlands';

/**
 * Where one move can take this animal from `from`: the places next door, and for a flyer every place within
 * FLY_RANGE paths, nearest first. The order is fixed (next door in path order, then the rest in map order).
 */
export function reachFrom(species: SpeciesId, from: string): string[] {
  const near = LOCATIONS[from].adj;
  if (!isFlyer(species)) return near;
  const far = Object.keys(LOCATIONS).filter((id) => id !== from && !near.includes(id) && pathStep(from, id).dist <= FLY_RANGE);
  return [...near, ...far];
}
/** Turns until the next spring begins. */
export function turnsToSpring(run: RunState): number {
  const pos = (run.startOffset + run.age) % YEAR_LEN;
  return YEAR_LEN - pos;
}
/** The time of day in a mayfly's one-day life. */
export function mayflyTime(age: number): string {
  return age < 3 ? 'Morning' : age < DUSK ? 'Afternoon' : age < 8 ? 'Dusk' : 'Nightfall';
}
