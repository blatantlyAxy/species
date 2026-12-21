// Loading old saves: filling in what an older save lacks, and moving it to today's rules.
import { cleanName } from '../names';
import { SPECIES, LOCATIONS, PREDATORS, TRAITS, RULES_VERSION, START_OFFSETS } from '../data';
import { STATS } from '../types';
import type { RunState, SpeciesId } from '../types';
import { FOODS, REST_TURNS } from '../food';
import { MATE_NEED } from './species';
import { foodDef } from './eating';
import { sexBefore, splitsBySex } from '../sexes';

/**
 * Check a run loaded from storage. Returns null when it cannot be played (damaged, or from a build whose
 * places or species no longer exist), so the caller can drop it instead of crashing.
 */
export function normalizeRun(raw: any): RunState | null {
  if (!raw || typeof raw !== 'object') return null;
  if (!SPECIES[raw.species as SpeciesId] || !LOCATIONS[raw.loc]) return null;
  if (!raw.world || typeof raw.world !== 'object' || !raw.world.food || !Array.isArray(raw.world.preds)) return null;
  if (!raw.stats || STATS.some((s) => typeof raw.stats[s] !== 'number')) return null;
  if (!raw.birth || typeof raw.rng !== 'number' || typeof raw.age !== 'number') return null;
  if (!Array.isArray(raw.traits) || !Array.isArray(raw.history)) return null;
  if (Object.keys(LOCATIONS).some((id) => typeof raw.world.food[id] !== 'number')) return null;
  if (raw.world.preds.some((p: any) => !p || !PREDATORS[p.id as keyof typeof PREDATORS] || !LOCATIONS[p.loc])) return null;
  const run = raw as RunState;
  // 2.2.0: the birth quirk was called mutation up to 2.1.0; unknown mutations are dropped
  if (typeof raw.birthQuirk !== 'string') run.birthQuirk = typeof raw.mutation === 'string' ? raw.mutation : null;
  delete raw.mutation;
  run.traits = run.traits.filter((t) => !!TRAITS[t]);
  if (run.burrowed !== true) delete run.burrowed;
  if (run.rallied !== true || run.species !== 'wolf') delete run.rallied;
  if (!Array.isArray(run.visited)) run.visited = [run.loc];
  run.visited = run.visited.filter((id) => !!LOCATIONS[id]);
  if (!run.visited.includes(run.loc)) run.visited.push(run.loc);
  if (run.sensed !== undefined && !(run.sensed && typeof run.sensed.loc === 'string' && LOCATIONS[run.sensed.loc] && typeof run.sensed.age === 'number')) delete run.sensed;
  if (run.goalSeen !== undefined && !(Array.isArray(run.goalSeen) && run.goalSeen.every((x) => typeof x === 'string'))) delete run.goalSeen;
  const name = cleanName(run.name);
  if (name) run.name = name; else delete run.name;
  // a rest count that can't be trusted counts as unknown, which never reveals the mayfly
  if (typeof run.rests !== 'number' || !Number.isInteger(run.rests) || run.rests < 0) delete run.rests;
  if (typeof run.exhaustion !== 'number' || !Number.isInteger(run.exhaustion) || run.exhaustion < 0) delete run.exhaustion;
  if (typeof run.quietStreak !== 'number' || !Number.isInteger(run.quietStreak) || run.quietStreak < 0) run.quietStreak = 0;
  if (typeof run.gorges !== 'number' || !Number.isInteger(run.gorges) || run.gorges < 0) delete run.gorges;
  if (run.species === 'tiger') {
    run.territory = Array.isArray(run.territory) ? [...new Set(run.territory.filter((id) => !!LOCATIONS[id]))].slice(0, 3) : [];
    // 1.13.3: tigers mate instead of raising cubs; a den from an older save counts as one mating
    if (run.nest) { run.litters = Math.min(MATE_NEED - 1, (run.litters ?? 0) + 1); run.nest = null; }
  } else delete run.territory;
  // 2.6.0: male and female lives. A tiger or wolf saved before 2.6.0 plays on as a male.
  // 2.6.7: a mouse or hare saved before 2.6.7 plays on as a female, as it always did.
  if (splitsBySex(run.species)) {
    if (run.sex !== 'female' && run.sex !== 'male') run.sex = sexBefore(run.species);
  } else delete run.sex;
  const STAGES = ['home', 'alone', 'paired', 'carrying', 'ready', 'den', 'teach'];
  if (run.breed !== undefined && !(run.breed && typeof run.breed === 'object' && STAGES.includes(run.breed.stage)
    && (run.breed.loc === undefined || !!LOCATIONS[run.breed.loc]))) delete run.breed;
  if (run.breed?.stage === 'den' && !run.breed.loc) delete run.breed;
  if (run.species === 'wolf') {
    // the old pack ladder is gone: a wolf from before 2.6.0 starts its family life with its family
    if (!run.breed) { run.breed = { stage: 'home' }; run.standing = 0; }
  } else if (run.species !== 'tiger') delete run.breed;
  if (run.species === 'tiger' && run.sex === 'male') {
    const marks: Record<string, number> = run.marks && typeof run.marks === 'object' ? run.marks : {};
    for (const id of Object.keys(marks)) if (!(run.territory ?? []).includes(id) || typeof marks[id] !== 'number') delete marks[id];
    for (const id of run.territory ?? []) if (typeof marks[id] !== 'number') marks[id] = run.age;
    run.marks = marks;
    if (run.scent !== undefined && !(run.scent && LOCATIONS[run.scent.loc] && typeof run.scent.left === 'number')) delete run.scent;
    delete run.breed;
  } else if ((run.species === 'mouse' || run.species === 'hare') && run.sex === 'male') {
    // 2.6.7: a male mouse or jack keeps a female's scent and the places he fathered litters at
    delete run.marks;
    if (run.scent !== undefined && !(run.scent && LOCATIONS[run.scent.loc] && typeof run.scent.left === 'number')) delete run.scent;
    run.sired = Array.isArray(run.sired) ? run.sired.filter((id) => !!LOCATIONS[id]) : [];
    run.nest = null;
  } else { delete run.marks; delete run.scent; delete run.sired; }
  if (run.species === 'dormouse') run.fat = typeof run.fat === 'number' && run.fat >= 0 ? Math.min(100, Math.round(run.fat)) : 0;
  else delete run.fat;
  // 1.14: the record of the life's young, kept only when it is well formed
  if (Array.isArray(run.young)) {
    run.young = run.young.filter((y: any) => y && typeof y === 'object' && typeof y.kind === 'string' && typeof y.born === 'number' && y.born >= 0
      && typeof y.place === 'string' && typeof y.turn === 'number').slice(-20);
    if (!run.young.length) delete run.young;
  } else delete run.young;
  delete run.youngNote;
  delete run.sigHits;
  if (run.species === 'mayfly') run.mated = run.mated === true;
  else delete run.mated;
  if (run.species === 'hawk' && run.aloft === true) run.aloft = true;
  else delete run.aloft;
  // 2.1.0: anything odd in the new fields is dropped, and an older life starts in the season's own weather
  const turnsOk = (n: any, max: number) => typeof n === 'number' && Number.isInteger(n) && n > 0 && n <= max;
  if (!(run.weather && ['rain', 'mist', 'cold', 'snow'].includes(run.weather.kind) && turnsOk(run.weather.turns, 5))) delete run.weather;
  if (!(run.windfall && FOODS.some((f) => f.windfall === run.windfall!.id) && LOCATIONS[run.windfall.loc] && turnsOk(run.windfall.turns, 2))) delete run.windfall;
  if (typeof run.lastFood !== 'string' || !foodDef(run.lastFood)) delete run.lastFood;
  if (!(run.sleep && turnsOk(run.sleep.left, REST_TURNS.deep))) delete run.sleep;
  if (run.groggy !== true) delete run.groggy;
  if (!(run.kill && LOCATIONS[run.kill.loc] && turnsOk(run.kill.left, 3))) delete run.kill;
  if (typeof run.reeat !== 'number' || !Number.isInteger(run.reeat)) delete run.reeat;
  delete run.raided;
  if (run.rules !== RULES_VERSION) migrateRules(run);
  return run;
}

/**
 * Bring a life begun before 1.8 (eight-turn seasons, longer lives) onto six-turn seasons. Its age and its place in
 * the year shrink by the same quarter, so it keeps its season and its share of a life, and it stays playable.
 */
function migrateRules(run: RunState) {
  const OLD_STARTS = [0, 8, 16, 22];
  const near = (o: number) => {
    const i = OLD_STARTS.indexOf(o);
    return i >= 0 ? START_OFFSETS[i] : Math.round(o * 0.75);
  };
  run.startOffset = near(run.startOffset);
  if (run.birth) run.birth = { ...run.birth, startOffset: near(run.birth.startOffset) };
  const max = SPECIES[run.species].maxAge;
  run.age = Math.max(0, Math.min(Math.round(run.age * 0.75), run.ended ? max : max - 1));
  run.rules = RULES_VERSION;
}

export { TRAITS };
