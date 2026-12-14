import { cleanName } from './names';
import {
  CODEX_NOTES, EVENTS, LOCATIONS, PATHS, PREDATORS, RULES_VERSION, SEASON_NAMES, SPECIES, START_OFFSETS, TIER2_USES,
  TRAITS, MASTERY_STEPS, YEAR_LEN,
} from './data';
import { clamp, nextRand, seededRand, weightedPick } from './rng';
import {
  countPred, initWorld, pathStep, seasonOf, threatsAt, worldStep,
} from './world';
import type {
  YoungKind, Account, Action, ActiveEvent, BirthRoll, CodexId, EventDef, MapNode, Neighbour, PredatorDef, RunState,
  RollNote, RunView, SpeciesId, Snap, Stage, Stat, TraitId, TurnReport,
} from './types';
import { STATS, STAT_LABEL } from './types';
import { meterAlerts } from './alerts';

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
/** Moose: rut fights to win in one autumn, and each rival bull's Strength in turn. */
export const RUT_NEED = 2;
export const RUT_STR = [9, 11];
/** Tiger: places it must mark as its territory before it can mate. 3 up to 1.13.2, 2 in 1.13.3 (birth place included). */
export const TERRITORY_NEED = 1;
/** Tiger: matings in its territory that win (1.13.3), and the turns before another tigress comes by. */
export const MATE_NEED = 3;
export const MATE_REST = 2;
/** Tiger: the chance a tigress answers its call (1.13.3). A call with no answer costs 6 Energy and a turn's wait. */
export const MATE_CHANCE = 0.45;
/** Mayfly: the turn (completed turns) from which the swarm rises at dusk. */
export const DUSK = 5;
/** Dormouse: fat used per turn of the winter sleep, the least fat to lie down with, and the cover it sleeps in. */
export const FAT_PER_SLEEP = 5;
export const FAT_TO_SLEEP = 20;
export const SLEEP_COVER = 3;
/** Hunters and rivals that are not on the map: their events are not weighted by how many are present. */
const AMBIENT = new Set(['rival', 'rival_tiger', 'swallow', 'trout']);
/** Species that raise young in a nest or den, and how many litters the goal needs. */
const LITTER_GOAL: Partial<Record<SpeciesId, number>> = { mouse: 2, hare: 1 };
/** Is this a hunter (no grazing, threats answered by standing ground)? */
const isHunter = (sp: SpeciesId) => sp === 'wolf' || sp === 'tiger';
/** Turns until the next spring begins. */
export function turnsToSpring(run: RunState): number {
  const pos = (run.startOffset + run.age) % YEAR_LEN;
  return YEAR_LEN - pos;
}
/** The time of day in a mayfly's one-day life. */
export function mayflyTime(age: number): string {
  return age < 3 ? 'Morning' : age < DUSK ? 'Afternoon' : age < 8 ? 'Dusk' : 'Nightfall';
}

// ---------- helpers ----------

const rnd = (run: RunState) => nextRand(run);

// ---------- dice notes for the player's log ----------
// While a turn is played, every roll is noted here and kept on that turn's report, so the player's log can show the
// odds and the roll behind each outcome. Noting a roll never changes it: the same numbers are drawn in the same order.

let rollNotes: RollNote[] | null = null;

function note(n: RollNote) {
  if (rollNotes) rollNotes.push(n);
}

/** Run `f` with its rolls noted, and return them. Nested turns (the shortcut's look-ahead) keep their own notes. */
function withNotes(f: () => void): RollNote[] {
  const saved = rollNotes;
  const mine: RollNote[] = [];
  rollNotes = mine;
  try { f(); } finally { rollNotes = saved; }
  return mine;
}

/** A yes-or-no roll that comes up yes with probability `p`. Same draw as `rnd(run) < p`. */
function chanceRoll(run: RunState, p: number, what: string): boolean {
  const r = rnd(run);
  const ok = r < p;
  note({ what, chance: Math.round(p * 1000) / 10, roll: Math.round(r * 1000) / 10, ok });
  return ok;
}

/** A random spread on an amount. Same draw as `rnd(run)`. */
function spreadRoll(run: RunState, what: string): number {
  const r = rnd(run);
  note({ what, roll: Math.round(r * 1000) / 10 });
  return r;
}

/** A trusted lead keeps the herd together. */
function keep(run: RunState): number {
  return run.rank <= 1 ? 0.3 : run.rank <= 3 ? 0.6 : 1;
}

function say(run: RunState, s: string) {
  run.last.push(s);
}

// ---------- the young (1.14) ----------
// A record of each litter, and a note on the turn's report so the card can show them. None of it draws a random
// number or changes play: the cosmetic counts (cubs, eggs, calves) come from a fixed mix of the life's own numbers.

/** A fixed number from lo to hi for this life and this moment: varies between lives, never touches the dice. */
function quietCount(run: RunState, salt: number, lo: number, hi: number): number {
  let h = (run.startOffset * 73856093) ^ (run.age * 19349663) ^ (salt * 83492791) ^ (run.loc.length * 2654435761) ^ ((run.stats.health ?? 0) * 40503);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h ^= h >>> 13;
  return lo + (Math.abs(h) % (hi - lo + 1));
}

function youngBorn(run: RunState, kind: YoungKind, count: number) {
  const place = LOCATIONS[run.loc].name;
  // pups and leverets count as raised once weaned; cubs (their mother raises them), eggs and calves once born
  const nursed = kind === 'pups' || kind === 'leverets';
  (run.young ??= []).push({ kind, born: count, ...(nursed ? {} : { raised: count }), place, turn: run.age + 1 });
  run.youngNote = { kind, count, place, moment: kind === 'eggs' ? 'laid' : 'born' };
}

function youngWeaned(run: RunState, count: number) {
  const rec = run.young?.[run.young.length - 1];
  if (rec && rec.raised === undefined) rec.raised = count;
  run.youngNote = { kind: rec?.kind ?? (run.species === 'hare' ? 'leverets' : 'pups'), count, place: LOCATIONS[run.loc].name, moment: 'weaned' };
}

export function stageOf(run: RunState): Stage {
  const d = SPECIES[run.species];
  const shift = upkeepOf(run.species, run.stats).growUp;
  if (run.age < d.adultAt + shift) return 'juvenile';
  if (run.age < d.elderAt) return 'adult';
  return 'elder';
}

export function effStat(run: RunState, s: Stat): number {
  let v = run.stats[s];
  const st = stageOf(run);
  if (st === 'juvenile' && (s === 'strength' || s === 'stamina')) v -= 1;
  if (st === 'elder' && (s === 'mobility' || s === 'stamina')) v -= 1;
  return Math.max(1, v);
}

const hasTrait = (run: RunState, t: TraitId) => run.traits.includes(t);
const tierOf = (run: RunState, t: TraitId) => run.traitTiers[t] ?? 1;
function useTrait(run: RunState, t: TraitId) {
  run.traitUsesRun[t] = (run.traitUsesRun[t] ?? 0) + 1;
}

export function maxHpOf(run: RunState): number {
  return (
    Math.round(3 + 1.5 * run.stats.health) + run.hpMod + (hasTrait(run, 'thick_coat') && tierOf(run, 'thick_coat') >= 2 ? 1 : 0)
  );
}

const above = (stats: Record<Stat, number>, species: SpeciesId, s: Stat) =>
  Math.max(0, stats[s] - SPECIES[species].baseStats[s]);

export interface Upkeep {
  /** Extra Food used each turn (Strength, Stamina and Intelligence above baseline). */
  hunger: number;
  /** Extra Energy lost each turn (Senses above baseline). */
  energy: number;
  /** Extra Energy per move, flee or hunt (Mobility above baseline). */
  move: number;
  /** Extra turns before adulthood (Health and Intelligence above baseline). */
  growUp: number;
}

/** The price of raised stats. The engine and the prep screen both read this. */
export function upkeepOf(species: SpeciesId, stats: Record<Stat, number>): Upkeep {
  return {
    hunger: Math.floor((above(stats, species, 'strength') + above(stats, species, 'stamina') + above(stats, species, 'intelligence')) / 2),
    energy: Math.floor(above(stats, species, 'senses') / 2),
    move: Math.floor(above(stats, species, 'mobility') / 2),
    growUp: above(stats, species, 'health') + above(stats, species, 'intelligence'),
  };
}

/** What one stat costs on its own, with every other stat at baseline. */
export function statUpkeep(species: SpeciesId, stat: Stat, value: number): Upkeep {
  const base = { ...SPECIES[species].baseStats };
  base[stat] = value;
  return upkeepOf(species, base);
}

function moveExtra(run: RunState): number {
  return upkeepOf(run.species, run.stats).move;
}

function addFam(run: RunState, id: CodexId, n: number, why: string) {
  const cur = run.famGain[id] ?? 0;
  const add = Math.min(n, 40 - cur);
  if (add <= 0) return;
  run.famGain[id] = cur + add;
  run.famNotes.push(`${CODEX_NOTES[id].name} familiarity +${add} (${why})`);
}

function clash(run: RunState, a: number, d: number, label: string) {
  const chance = clamp(50 + 8 * (a - d), 5, 95);
  const roll = 1 + Math.floor(rnd(run) * 100);
  const ok = roll <= chance;
  note({ what: label, chance, roll, ok, detail: `${a} vs ${d}` });
  return { ok, chance, roll };
}

function die(run: RunState, cause: string, killedBy?: CodexId) {
  if (run.ended) return;
  run.ended = { type: 'death', cause, killedBy };
  say(run, `You die. ${cause}`);
}

function energyCost(run: RunState, n: number) {
  run.energy = clamp(run.energy - n, 0, 100);
}

function gainSatiety(run: RunState, n: number) {
  run.satiety = clamp(run.satiety + n, 0, 100);
}

/** Food eaten past full that counts as gorging, and how many gorges in one life reveal the dormouse. */
export const GORGE_OVER = 10;
export const GORGES_FOR_DORMOUSE = 3;
const GORGE_LINES = [
  'You are already full, but it is too good to stop.',
  'Your belly is round and tight. You keep eating anyway.',
  'You eat like a dormouse. Something round stirs in the margins of your codex.',
];

/**
 * Eat a meal the player chose. Food stops at 100, and the sum it reports is what was really gained, so a meal eaten
 * when nearly full never claims more than it gave. Eating well past full is never punished: it counts as a gorge,
 * and enough gorges in one life reveal a hidden species (see GORGES_FOR_DORMOUSE). Returns the "Food +N" text.
 */
function eat(run: RunState, n: number): { sum: string; gorge?: string } {
  const before = run.satiety;
  gainSatiety(run, n);
  const got = Math.round(run.satiety - before);
  // a dormouse stores what it eats past full as fat for the winter sleep (1.12)
  let fatSum = '';
  if (run.species === 'dormouse' && before + n > 100) {
    const f0 = run.fat ?? 0;
    run.fat = Math.min(100, Math.round(f0 + (before + n - 100)));
    if (run.fat > f0) fatSum = `, Fat +${run.fat - f0}`;
  }
  let gorge: string | undefined;
  if (before + n - 100 >= GORGE_OVER) {
    run.gorges = (run.gorges ?? 0) + 1;
    if (run.gorges <= GORGE_LINES.length) gorge = GORGE_LINES[run.gorges - 1];
  }
  return { sum: (got < n ? `Food +${got} (full)` : `Food +${got}`) + fatSum, gorge };
}

/** Say a meal's line, then the gorging line if it was one. */
function sayMeal(run: RunState, line: string, meal: { gorge?: string }) {
  say(run, line);
  if (meal.gorge) say(run, meal.gorge);
}

/** Record Health lost to the world, so the turn report can name the cause. */
/** Health lost on a turn begun with no Energy, given how many such turns came just before it: 1, then 2, then 3, and so on. */
export function exhaustionLoss(before: number | undefined): number {
  return Math.max(0, before ?? 0) + 1;
}

function envHit(run: RunState, cause: string, chip: string, hp: number) {
  (run.envHits ??= []).push({ cause, chip, hp });
}

/** Heal up to the maximum; returns the Health actually gained. */
function heal(run: RunState, n: number): number {
  const was = run.hp;
  run.hp = Math.min(maxHpOf(run), run.hp + n);
  return Math.max(0, run.hp - was);
}

/** Food at or above this heals a little every few turns. */
export const WELL_FED = 60;
/** Energy at or below which the turn warns you to rest. */
export const LOW_ENERGY = 20;
/** How often (in turns) a well-fed animal heals 1 Health: every 2nd turn with Health 5 or more, else every 3rd. */
export function wellFedEvery(run: RunState): number {
  return run.stats.health >= 5 ? 2 : 3;
}

// ---------- birth and start ----------

const SEASON_BIRTH = [
  'Spring: mild weather and a long season ahead.',
  'Summer: plenty to eat, but the cold is coming.',
  'Autumn: winter is on its way.',
  'Late autumn: winter arrives within a few turns.',
];

const LITTER_LINE = {
  strong: 'A strong start: well fed, with family close by.',
  ordinary: 'An ordinary start: no head start, no handicap.',
  weak: 'A weak start: small, hungry, and short on help.',
};
const NEIGHBOUR_LINE = {
  quiet: 'A quiet patch with few predators about.',
  normal: '',
  predator: 'You were born at the edge of a predator\'s range.',
};

function placeLine(loc: string): string {
  const L = LOCATIONS[loc];
  if (loc === 'clover_field') return `Born in ${L.name}: food everywhere and cover close by.`;
  if (loc === 'windy_ridge') return `Born on ${L.name}: barren, exposed, and far from anything to eat.`;
  return `Born at ${L.name}. ${L.blurb}`;
}

export type BirthRowLabel = 'Season' | 'Start' | 'Place';

/** The birth panel as three labelled rows. Built from the same lines the birth roll writes. */
export function birthRows(birth: BirthRoll): { label: BirthRowLabel; text: string }[] {
  const si = seasonStartIndex(birth.startOffset);
  const place = [placeLine(birth.loc), NEIGHBOUR_LINE[birth.neighbours]].filter(Boolean).join(' ');
  return [
    { label: 'Season', text: SEASON_BIRTH[si] },
    { label: 'Start', text: LITTER_LINE[birth.litter] },
    { label: 'Place', text: place },
  ];
}

/** Which of the four birth times an offset is: 0 spring, 1 summer, 2 autumn, 3 late autumn. */
function seasonStartIndex(offset: number): number {
  const i = START_OFFSETS.indexOf(offset);
  return i >= 0 ? i : Math.min(3, Math.floor(offset / START_OFFSETS[1]));
}

export function rollBirth(species: SpeciesId, seed: number): BirthRoll {
  const r = seededRand(seed);
  const def = SPECIES[species];
  const loc = weightedPick(Object.entries(def.spawn).map(([k, w]) => ({ w, v: k })), r())!;
  const sr = r();
  let si0 = sr < 0.5 ? 0 : sr < 0.75 ? 1 : sr < 0.92 ? 2 : 3;
  // some species are only born in certain seasons (1.12); the same draw picks among them
  if (def.starts && !def.starts.includes(si0)) si0 = def.starts[si0 % def.starts.length];
  const startOffset = START_OFFSETS[si0];
  const lr = r();
  const litter = lr < 0.22 ? 'strong' : lr < 0.8 ? 'ordinary' : 'weak';
  const nr = r();
  const neighbours = nr < 0.2 ? 'quiet' : nr < 0.8 ? 'normal' : 'predator';

  let pts = 0;
  const lines: string[] = [];
  if (loc === 'clover_field') pts++;
  else if (loc === 'windy_ridge') pts--;
  lines.push(placeLine(loc));
  const si = seasonStartIndex(startOffset);
  if (si === 0) pts++;
  if (si === 3) pts--;
  lines.push(SEASON_BIRTH[si]);
  if (litter === 'strong') { pts++; lines.push(LITTER_LINE.strong); }
  if (litter === 'weak') { pts--; lines.push(LITTER_LINE.weak); }
  if (neighbours === 'quiet') { pts++; lines.push(NEIGHBOUR_LINE.quiet); }
  if (neighbours === 'predator') { pts--; lines.push(NEIGHBOUR_LINE.predator); }
  const luck = pts >= 2 ? 'lucky' : pts <= -2 ? 'unlucky' : 'average';
  return { seed, loc, startOffset, litter, neighbours, lines, luck };
}

export function visibilityFor(account: Account, species: SpeciesId, stats: Record<Stat, number>, traits: TraitId[]): number {
  let pts = 0;
  if (account.level >= 5) pts++;
  if (account.level >= 7) pts++;
  const m = account.mastery[species];
  pts += MASTERY_STEPS.filter((s) => m >= s && s > 0).length;
  if (stats.senses >= 8) pts++;
  if (traits.includes('keen_nose')) pts++;
  const known = Object.values(account.codex).reduce((a, b) => a + b, 0) / 5;
  if (known >= 40) pts++;
  return clamp(pts, 0, 3);
}

export function traitSlots(account: Account): number {
  return account.level >= 4 ? 2 : 1;
}

export const STAT_FLOOR = 1;

export function startRun(
  account: Account,
  species: SpeciesId,
  invest: Partial<Record<Stat, number>>,
  traits: TraitId[],
  birth: BirthRoll,
  seed: number,
  name?: string,
): { account: Account; run: RunState } {
  const def = SPECIES[species];
  if (!account.unlocked[species]) throw new Error('Species is locked.');
  const acc: Account = structuredClone(account);
  const stats = { ...def.baseStats };
  let spent = 0;
  for (const s of STATS) {
    const n = Math.floor(invest[s] ?? 0);
    const room = def.caps[s] - def.baseStats[s];
    const add = Math.max(STAT_FLOOR - def.baseStats[s], Math.min(n, room));
    stats[s] += add;
    spent += add;
  }
  if (spent > acc.gp[species]) throw new Error('Not enough Gene Points.');
  acc.gp[species] -= spent;

  const run: RunState = {
    species, rng: seed >>> 0, age: 0, turnsTaken: 0, startOffset: birth.startOffset, loc: birth.loc,
    stats, traits: traits.slice(0, traitSlots(acc)), traitTiers: {}, traitUsesRun: {},
    hp: 1, hpMod: birth.litter === 'strong' ? 1 : birth.litter === 'weak' ? -1 : 0,
    satiety: 70 + (birth.litter === 'strong' ? 10 : birth.litter === 'weak' ? -15 : 0),
    energy: 80, safety: 80, event: null,
    world: undefined as never, birth, mutation: null,
    herd: 8, rank: species === 'deer' ? (birth.litter === 'strong' ? 3 : 4) : birth.litter === 'strong' ? 4 : 5, standing: 0, cooldown: 0,
    nest: null, litters: 0, mateCall: false, trackBonus: false, cohesion: false,
    famGain: {}, famNotes: [], last: [], history: [], ended: null, visited: [birth.loc], visibilityTier: 0,
    showOdds: acc.level >= 2, report: null, rests: 0, exhaustion: 0, quietStreak: 0, rules: RULES_VERSION,
  };
  if (species === 'mayfly') { run.satiety = 100; run.mated = false; }
  if (species === 'tiger') run.territory = [];
  if (species === 'dormouse') run.fat = birth.litter === 'strong' ? 10 : 0;
  const given = cleanName(name);
  if (given) run.name = given;
  for (const t of run.traits) run.traitTiers[t] = (acc.traitUses[t] ?? 0) >= TIER2_USES ? 2 : 1;

  // mutation
  if (acc.lives > 0 && rnd(run) < 0.12) {
    const s = STATS[Math.floor(rnd(run) * STATS.length)];
    const up = rnd(run) < 0.6;
    run.stats[s] = clamp(run.stats[s] + (up ? 1 : -1), 1, 12);
    run.mutation = `Birth quirk: ${STAT_LABEL[s]} ${up ? '+1' : '-1'} for this life.`;
  }
  run.hp = maxHpOf(run);
  run.world = initWorld(() => rnd(run), birth, species);
  run.visibilityTier = visibilityFor(acc, species, run.stats, run.traits);
  say(run, `${SPECIES[species].name}, ${birth.lines[0].charAt(0).toLowerCase()}${birth.lines[0].slice(1)}`);
  if (species === 'tiger') say(run, `Once grown, mark one place as your territory, then mate ${MATE_NEED} times there.`);
  const bornLines = run.last;
  run.last = [];
  const snap0 = snapOf(run);
  const rolls = withNotes(() => beginTurn(run, true));
  run.report = {
    turn: 0, action: 'Born', resolve: bornLines, arrival: run.last, before: snap0, afterAction: snap0,
    afterArrival: snapOf(run), newEvent: run.event?.name,
  };
  if (rolls.length) run.report.rolls = rolls;
  run.last = bornLines;
  run.history.push(...bornLines, ...run.report.arrival);
  return { account: acc, run };
}

// ---------- turn start: upkeep and event ----------

/** What one turn passing takes from Food and Energy, here and now. */
function drainsOf(run: RunState): { food: number; energy: number } {
  const def = SPECIES[run.species];
  const season = seasonOf(run);
  const upkeep = upkeepOf(run.species, run.stats);
  let food = def.drain.satiety + upkeep.hunger;
  if (season === 3) food += 2;
  if (hasTrait(run, 'thick_coat') && season === 1) food += 1;
  let energy = def.drain.energy + upkeep.energy;
  if (hasTrait(run, 'keen_nose')) energy += 1;
  if (season === 3 && !LOCATIONS[run.loc].sheltered) energy += 1;
  // a mayfly never eats: it lives its one day on what it stored as a nymph
  if (run.species === 'mayfly') food = 0;
  return { food, energy };
}

/** Energy counts as close to costing Health when it would run out within this many turns. */
const URGENT_TURNS = 2;

/**
 * When Food and Energy are both low, the one that needs seeing to first: whichever would start costing Health
 * sooner. When Energy isn't close to running out, Food comes first, because starving costs Health straight away.
 */
export function urgentNeed(run: RunState): 'satiety' | 'energy' {
  const d = drainsOf(run);
  const turnsLeft = (v: number, per: number) => (v <= 0 ? 0 : Math.ceil(v / Math.max(1, per)));
  const food = turnsLeft(run.satiety, d.food);
  const energy = turnsLeft(run.energy, d.energy);
  return energy < food && energy <= URGENT_TURNS ? 'energy' : 'satiety';
}

/** Start a turn: upkeep, then the turn's event. `rested` is true when the turn before it was spent resting. */
function beginTurn(run: RunState, first = false, rested = false) {
  const def = SPECIES[run.species];
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  if (!first) {
    const { food: drain, energy: eDrain } = drainsOf(run);
    gainSatiety(run, -drain);
    energyCost(run, eDrain);
    say(run, `Time passes: Food -${drain}, Energy -${eDrain}.`);

    // running on empty: each turn begun with no Energy costs one more Health than the last, until you rest
    if (run.energy <= 0) {
      const loss = exhaustionLoss(run.exhaustion);
      run.exhaustion = (run.exhaustion ?? 0) + 1;
      run.hp -= loss;
      envHit(run, 'Exhaustion', 'exhaustion', loss);
      say(run, run.exhaustion === 1
        ? `You are out of Energy. -${loss} Health, and more each turn until you rest.`
        : `Still no rest, ${run.exhaustion} turns running on empty. -${loss} Health.`);
      if (run.hp <= 0) { die(run, 'You collapsed from exhaustion.'); return; }
    } else run.exhaustion = 0;

    if (run.satiety <= 0) {
      run.hp -= 2;
      envHit(run, 'Starving', 'starving', 2);
      say(run, 'You are starving. -2 Health.');
      if (run.hp <= 0) { die(run, 'You starved.'); return; }
    }
    if (season === 3 && loc.harsh) {
      if (hasTrait(run, 'thick_coat')) {
        useTrait(run, 'thick_coat');
        say(run, 'Your thick coat blunts the bitter wind.');
      } else {
        run.hp -= 1;
        envHit(run, 'Bitter wind', 'wind', 1);
        say(run, 'The bitter wind bites. -1 Health.');
        if (run.hp <= 0) { die(run, 'You froze on the ridge.'); return; }
      }
      if (run.species === 'deer' && run.herd > 1 && chanceRoll(run, 0.5 * keep(run), 'Herd-mate lost to the cold')) {
        run.herd--;
        say(run, 'A herd-mate falls to the cold.');
      }
    } else if (run.species === 'deer' && season === 3 && !loc.sheltered && run.herd > 1 && chanceRoll(run, 0.2 * keep(run), 'Herd-mate lost to winter')) {
      run.herd--;
      say(run, 'A weak herd-mate fails in the winter.');
    }
    if (run.species === 'deer' && run.satiety < 20 && run.herd > 1 && chanceRoll(run, 0.2 * keep(run), 'Herd-mate lost to hunger')) {
      run.herd--;
      say(run, 'A hungry herd-mate drops behind.');
    }
    // leverets lie out in the open: a hawk or fox at their place may find one (1.12)
    if (run.species === 'hare' && run.nest) {
      const hunters = countPred(run.world, run.nest.loc, 'hawk') + countPred(run.world, run.nest.loc, 'fox');
      if (hunters > 0 && chanceRoll(run, Math.min(0.7, 0.45 * hunters), 'A hunter finds a leveret')) {
        run.nest.pups--;
        say(run, run.nest.loc === run.loc ? 'A hunter finds one of the leverets.' : `Back at ${LOCATIONS[run.nest.loc].name}, a hunter finds one of the leverets.`);
        if (run.nest.pups <= 0) { run.nest = null; say(run, 'No leverets are left.'); }
      }
    }
    if (run.nest && run.satiety < 15) {
      run.nest.pups--;
      say(run, 'A pup weakens from hunger.');
      if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
    }
    // the rut is one autumn's contest: outside autumn a moose's rut wins count for nothing (1.12)
    if (run.species === 'moose' && season !== 2 && run.standing > 0) {
      run.standing = 0;
      say(run, 'The rut is over for this year. Next autumn starts from nothing.');
    }
    // passive regeneration: a well-fed animal heals a little every few turns. Said out loud since 1.11, so a Health
    // gain never comes from nowhere.
    if (run.satiety >= WELL_FED && run.age % wellFedEvery(run) === 0 && run.hp < maxHpOf(run)) {
      heal(run, 1);
      say(run, 'Well fed, you heal a little. Health +1.');
    }
  }

  // safety meter
  const threatCount = threatsAt(run.world, run.loc, run.species).length;
  run.safety = clamp(
    (isHunter(run.species) ? 85 : 90) - 16 * threatCount + 4 * (isHunter(run.species) ? 0 : loc.cover),
    0, 100,
  );

  drawEvent(run, rested);
}

/** Neighbouring places with enough cover for a mouse to nest. */
export function coverNear(run: RunState): string[] {
  return LOCATIONS[run.loc].adj.filter((id) => LOCATIONS[id].cover >= NEST_COVER).map((id) => LOCATIONS[id].name);
}

/** One line on where a grown mouse can nest from here. */
export function nestAdvice(run: RunState): string {
  if (LOCATIONS[run.loc].cover >= NEST_COVER) return `There is cover here at ${LOCATIONS[run.loc].name}, so you can nest now.`;
  const near = coverNear(run);
  return near.length
    ? `${LOCATIONS[run.loc].name} is too open for a nest, but ${near.join(' and ')} next door ${near.length === 1 ? 'has' : 'have'} cover.`
    : `${LOCATIONS[run.loc].name} is too open for a nest. Look for a place with cover.`;
}

function eligibleEvents(run: RunState): { w: number; v: EventDef }[] {
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  const out: { w: number; v: EventDef }[] = [];
  for (const e of EVENTS) {
    if (e.species && !e.species.includes(run.species)) continue;
    if (e.biomes && !e.biomes.includes(loc.biome)) continue;
    if (e.seasons && !e.seasons.includes(season)) continue;
    if (e.maxCover !== undefined && loc.cover > e.maxCover) continue;
    if (e.minAge !== undefined && run.age < e.minAge) continue;
    if (e.effect === 'mate' && (stageOf(run) === 'juvenile' || run.nest || run.mateCall)) continue;
    if (e.pred === 'rival_tiger' && !(run.territory ?? []).length) continue;
    let w = e.weight;
    if (e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) {
      // the hunters that are here are the ones that attack: each one present adds to its kind's chance, and a kind
      // with none here only rarely shows up (one passing through). Which hunter comes is a weighted draw among them.
      w *= presence(countPred(run.world, run.loc, e.pred)) * (run.species === 'deer' ? 3.4 : run.species === 'moose' ? 2.5 : 1);
      w *= clamp(1 + (60 - run.safety) / 100, 0.6, 1.6);
    }
    if (e.kind === 'windfall' && e.id !== 'carcass' && e.effect !== 'snack' && run.world.food[run.loc] < 2) w *= 0.3;
    if (e.effect === 'scent' && !scentFrom(run)) continue;
    // a turn with nothing in it makes the next one likelier to hold something
    if (e.kind === 'quiet') w *= QUIET_AFTER[Math.min(run.quietStreak ?? 0, QUIET_AFTER.length - 1)];
    out.push({ w, v: e });
  }
  return out;
}

/** How much a hunter's attack weighs with this many of its kind at your place (1.11; was 0.15 + 0.5 each). */
export function presence(n: number): number {
  return n <= 0 ? 0 : 0.25 + 0.5 * n;
}

/** How much a quiet event weighs after 0, 1, 2 or more quiet turns in a row. */
export const QUIET_AFTER = [1, 0.4, 0.1];

/** Something this animal could smell from a neighbouring place: a predator for prey, deer for a wolf. */
function scentFrom(run: RunState): { place: string; what: string } | null {
  for (const id of LOCATIONS[run.loc].adj) {
    if (isHunter(run.species)) {
      if (run.world.deer[id] >= 2) return { place: LOCATIONS[id].name, what: 'deer' };
      continue;
    }
    const t = threatsAt(run.world, id, run.species)[0];
    if (t) return { place: LOCATIONS[id].name, what: PREDATORS[t].name.toLowerCase() };
  }
  return null;
}

/** The chance, in percent, that a resting animal wakes before a threat is on it. Senses and cover help. */
export function wakeChance(run: RunState, pred: PredatorDef): number {
  return clamp(60 + 8 * (effStat(run, 'senses') + Math.floor(LOCATIONS[run.loc].cover / 2) - pred.senses), 10, 95);
}

function drawEvent(run: RunState, rested = false) {
  const options = eligibleEvents(run);
  const r = rnd(run);
  const def = weightedPick(options, r);
  const loc = LOCATIONS[run.loc];
  if (rollNotes) {
    const total = options.reduce((t, o) => t + Math.max(0, o.w), 0);
    const w = def ? options.filter((o) => o.v === def).reduce((t, o) => t + Math.max(0, o.w), 0) : 0;
    note({
      what: 'Event', roll: Math.round(r * 1000) / 10, chance: total > 0 ? Math.round((w / total) * 1000) / 10 : 0,
      detail: `${def ? def.id : 'none'} (of ${options.length} possible, ${run.quietStreak ?? 0} quiet turns before)`,
    });
  }
  if (!def) { run.event = null; run.quietStreak = (run.quietStreak ?? 0) + 1; return; }
  const ev: ActiveEvent = {
    id: def.id, name: def.name, kind: def.kind, pred: def.pred,
    text: def.text.replace('{loc}', loc.name),
  };
  if (def.effect === 'mate' && run.species !== 'mouse') {
    // hares have their young in the open, so any place will do
  } else if (def.effect === 'mate' && loc.cover < 2) {
    const near = coverNear(run);
    if (near.length) ev.text = `A mate is squeaking from ${near[0]}, next door. There is cover there for a nest: travel there and nest together.`;
  } else if (def.effect === 'mate') ev.text += ' There is cover here for a nest.';
  run.event = ev;
  run.quietStreak = def.kind === 'quiet' ? (run.quietStreak ?? 0) + 1 : 0;
  if (def.kind === 'threat') {
    if (hasTrait(run, 'keen_nose')) {
      ev.warned = true;
      useTrait(run, 'keen_nose');
      if (rested) ev.text += ' Your keen nose wakes you in time.';
      say(run, rested ? 'Your keen nose catches it early and wakes you in time.' : 'Your keen nose catches it early.');
    } else if (rested && def.pred) {
      // caught resting: Senses decides whether the animal is awake before the threat is on it
      const roll = 1 + Math.floor(rnd(run) * 100);
      const wake = wakeChance(run, PREDATORS[def.pred]);
      note({ what: 'Wake while resting', chance: wake, roll, ok: roll <= wake });
      if (roll <= wake) {
        ev.text += ' You wake in time.';
        say(run, 'You wake in time.');
      } else {
        ev.caught = true;
        ev.text += ' You were resting and wake too late to run.';
        say(run, 'Caught resting: you wake too late to run.');
      }
    }
    if (def.pred && def.pred !== 'rival') run.safety = Math.min(run.safety, 35);
  }
  switch (def.effect) {
    case 'cold':
      if (!loc.sheltered) {
        if (hasTrait(run, 'thick_coat')) {
          useTrait(run, 'thick_coat');
          say(run, 'Your thick coat shrugs off the cold.');
        } else {
          run.hp -= 1;
          energyCost(run, 8);
          envHit(run, 'Cold snap', 'cold', 1);
          say(run, 'The cold gets into you. -1 Health, -8 Energy.');
          if (run.hp <= 0) die(run, 'You froze.');
        }
      } else say(run, 'The glen keeps the worst of the cold off.');
      break;
    case 'rain':
      energyCost(run, 6);
      break;
    case 'sick': {
      const c = clash(run, effStat(run, 'health'), 5, 'Health vs sickness');
      if (!c.ok) {
        run.hp -= 3;
        energyCost(run, 10);
        envHit(run, 'Sickness', 'sickness', 3);
        say(run, 'The sickness takes hold. -3 Health, -10 Energy.');
        if (run.hp <= 0) die(run, 'You succumbed to sickness.');
      } else say(run, 'You shrug the sickness off.');
      break;
    }
    case 'mate': run.mateCall = true; break;
    case 'witness': {
      const id: CodexId = run.species === 'mouse' || run.species === 'hare' ? 'hawk' : 'wolf';
      addFam(run, id, 8, 'watched it hunt');
      break;
    }
    case 'howl': addFam(run, 'wolf', 4, 'heard it'); break;
    case 'tracks': run.trackBonus = true; break;
    case 'sun': energyCost(run, -4); break;
    case 'scent': {
      const s = scentFrom(run);
      if (s) ev.text += isHunter(run.species)
        ? ` It carries the scent of deer from ${s.place}.`
        : ` It carries the scent of a ${s.what} from ${s.place}.`;
      break;
    }
    case 'snack':
      { const b = run.satiety; gainSatiety(run, 8); say(run, `A small find. Food +${Math.round(run.satiety - b)}.`); }
      break;
    case 'mist':
      run.safety = clamp(run.safety + 15, 0, 100);
      break;
    default: break;
  }
}

// ---------- actions ----------

function foodLabel(stock: number, max: number): string {
  const r = stock / Math.max(1, max);
  return r < 0.15 ? 'scant' : r < 0.45 ? 'thin' : r < 0.75 ? 'fair' : 'rich';
}

function preyLabel(n: number): string {
  return n < 0.8 ? 'none' : n < 2 ? 'few' : n < 3.5 ? 'some' : 'many';
}

/** How much worse every response is when the animal was caught resting. */
export const CAUGHT_PENALTY = 2;

function threatParams(run: RunState, resp: string, pred: PredatorDef, warned: boolean, caught = false) {
  const p = threatParamsBase(run, resp, pred, warned);
  return caught && resp !== 'bolt' ? { ...p, a: p.a - CAUGHT_PENALTY } : p;
}

function threatParamsBase(run: RunState, resp: string, pred: PredatorDef, warned: boolean) {
  const cover = LOCATIONS[run.loc].cover;
  const nose = warned ? (tierOf(run, 'keen_nose') >= 2 ? 2 : 1) : 0;
  const zig = hasTrait(run, 'zigzag') ? (tierOf(run, 'zigzag') >= 2 ? 2 : 1) : 0;
  // a hare's coat suits the snow but not the green of spring (1.12)
  const coat = run.species === 'hare' ? (seasonOf(run) === 3 ? 2 : seasonOf(run) === 0 ? -1 : 0) : 0;
  // a moose kicks a lone wolf away; a pack wears it down
  if (resp === 'fight' && run.species === 'moose' && pred.id === 'wolf') {
    const wolves = countPred(run.world, run.loc, 'wolf');
    return { a: effStat(run, 'strength'), d: pred.strength - 2 + wolves, label: 'Strength' };
  }
  switch (resp) {
    case 'hide': return { a: effStat(run, 'senses') + Math.floor(cover / 2) + nose + coat, d: pred.senses, label: 'Senses' };
    case 'swim': return { a: effStat(run, 'stamina') + 2, d: pred.mobility, label: 'Stamina' };
    case 'bolt': return { a: effStat(run, 'mobility') + Math.floor(cover / 2) + zig, d: pred.mobility, label: 'Mobility' };
    case 'fight': return { a: effStat(run, 'strength') + Math.floor(run.standing / 3), d: pred.strength, label: 'Strength' };
    case 'warn': return { a: effStat(run, 'senses') + nose, d: pred.senses, label: 'Senses' };
    case 'risky': return { a: effStat(run, 'senses') + nose, d: pred.senses + 2, label: 'Senses' };
    default: return { a: 0, d: 0, label: '' };
  }
}

export function getActions(run: RunState): Action[] {
  if (run.ended) return [];
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  const stage = stageOf(run);
  const def = SPECIES[run.species];
  const ev = run.event;
  const acts: Action[] = [];
  const odds = (resp: string, pred: PredatorDef) => {
    const p = threatParams(run, resp, pred, !!ev?.warned, !!ev?.caught);
    const chance = clamp(50 + 8 * (p.a - p.d), 5, 95);
    return run.showOdds ? `${p.label} vs ${pred.name} (${chance}%)` : `${p.label} vs ${pred.name}`;
  };

  if (ev && ev.kind === 'threat' && ev.pred) {
    const pred = PREDATORS[ev.pred];
    const tired = run.energy < 10;
    // caught resting: there is no time to run
    const canRun = !ev.caught;
    if (isHunter(run.species)) {
      const tiger = run.species === 'tiger';
      const submitHint = !tiger ? 'Costs a little rank.'
        : pred.id === 'rival_tiger' ? 'Give up this place as your territory.' : 'Leave your kill to them. Food -15.';
      acts.push({ id: 'fight', label: 'Stand your ground', hint: odds('fight', pred) });
      acts.push({ id: 'submit', label: tiger ? 'Give way' : 'Back down', hint: submitHint });
      if (canRun) acts.push({ id: 'bolt', label: 'Slip away', hint: odds('bolt', pred), disabled: tired ? 'Too tired' : undefined });
      return acts;
    }
    const HIDE: Partial<Record<SpeciesId, string>> = {
      mouse: 'Freeze and hide', hare: 'Lie flat in your form', dormouse: 'Freeze in the branches', mayfly: 'Settle on a reed',
    };
    const BOLT: Partial<Record<SpeciesId, string>> = {
      mouse: 'Bolt for cover', hare: 'Sprint away', dormouse: 'Scurry up a tree', mayfly: 'Lift away', moose: 'Crash away through the trees',
    };
    acts.push({ id: 'hide', label: HIDE[run.species] ?? 'Stand still in cover', hint: odds('hide', pred) });
    if (canRun) {
      acts.push({
        id: 'bolt', label: BOLT[run.species] ?? 'Bolt with the herd',
        hint: odds('bolt', pred), disabled: tired ? 'Too tired' : undefined,
      });
    }
    if (run.species === 'deer') {
      acts.push({ id: 'fight', label: 'Stand and fight', hint: odds('fight', pred), disabled: tired ? 'Too tired' : undefined });
      acts.push({ id: 'warn', label: 'Call a warning to the herd', hint: odds('warn', pred) });
    }
    if (run.species === 'moose') {
      acts.push({ id: 'fight', label: 'Stand and kick', hint: odds('fight', pred), disabled: tired ? 'Too tired' : undefined });
      if (canRun && loc.biome === 'river') {
        acts.push({ id: 'swim', label: 'Swim the river', hint: odds('swim', pred), disabled: tired ? 'Too tired' : undefined });
      }
    }
    if (run.species !== 'mayfly') acts.push({ id: 'risky', label: 'Keep eating (risky)', hint: odds('risky', pred) });
    return acts;
  }

  // out of Energy: you can still feed, but every turn begun on empty costs Health, more each time (see beginTurn)
  const exhausted = run.energy <= 0;
  const onEmpty = exhausted ? ` Out of Energy: -${exhaustionLoss(run.exhaustion)} Health next turn unless you rest.` : '';

  if (isHunter(run.species)) {
    const deerHere = run.world.deer[run.loc];
    const mouseHere = run.world.mouse[run.loc];
    const tiger = run.species === 'tiger';
    if (ev?.id === 'carcass') acts.push({ id: 'scavenge', label: 'Feast on the carcass', hint: 'Safe. Big meal.' });
    acts.push({
      id: tiger ? 'stalk' : 'hunt_deer', label: tiger ? 'Stalk deer' : 'Hunt deer',
      hint: tiger ? 'Your Senses + Strength, and the cover here, vs the deer\'s.' : 'Your Mobility + Strength vs the deer\'s.',
      disabled: exhausted || run.energy < 15 ? 'Too tired' : deerHere < 1 ? 'No deer here' : undefined,
    });
    acts.push({ id: 'hunt_small', label: 'Hunt small prey', hint: `Easy, small meal.${onEmpty}`, disabled: mouseHere < 0.8 ? 'Nothing here' : undefined });
  } else if (run.species !== 'mayfly') {
    const FORAGE: Partial<Record<SpeciesId, string>> = {
      mouse: 'Forage for seeds', dormouse: 'Forage for nuts and berries', moose: 'Browse', hare: 'Graze',
    };
    acts.push({
      id: 'forage', label: FORAGE[run.species] ?? 'Graze',
      hint: `Food here: ${foodLabel(run.world.food[run.loc], loc.food * 2)}, about ${foragingCost(run.world.food[run.loc])} Energy.${onEmpty}`,
    });
  }
  acts.push({ id: 'rest', label: 'Rest', hint: exhausted ? 'Recover Energy and stop losing Health' : 'Recover Energy and a little Health' });

  const tooTiredToMove = run.energy < 8;
  // a mouse sees which places have cover for a nest, so where to raise a litter is never a guess
  const nestNote = (id: string) => (run.species === 'mouse' && run.litters < 2
    ? (LOCATIONS[id].cover >= NEST_COVER ? 'Cover: can nest' : 'Open: no nest')
    : run.species === 'tiger' && (run.territory ?? []).includes(id) ? 'Your territory'
    : run.species === 'mayfly' && LOCATIONS[id].biome === 'river' ? 'River: the swarm' : undefined);
  const moves = loc.adj.map((id) => ({ id, label: LOCATIONS[id].name, note: nestNote(id) }));
  if (run.species === 'deer') {
    const step = pathStep(run.loc, GLEN);
    const leads = run.rank <= 3;
    if (step.next) {
      acts.push({
        id: leads ? 'lead' : 'follow',
        label: leads ? 'Lead the herd toward the Glen' : 'Follow the herd toward the Glen',
        hint: `${step.dist} step${step.dist === 1 ? '' : 's'} away${leads ? '. The herd trusts your lead' : '. The herd keeps its own pace'}`,
        disabled: tooTiredToMove ? 'Too tired' : undefined,
      });
    } else {
      acts.push({ id: 'settle', label: 'Settle the herd', hint: run.herd >= 6 ? 'You are home' : 'Too few herd-mates', disabled: run.herd >= 6 ? undefined : 'Herd too small' });
    }
  }
  acts.push({
    id: 'travel', label: 'Travel',
    hint: run.nest ? (run.species === 'mouse' ? 'Leaving abandons the nest' : 'Your young stay hidden here. Come back to feed them.')
      : run.species === 'moose' ? 'Move to a neighbouring place. Your size costs 2 more Energy.' : 'Move to a neighbouring place',
    targets: moves, disabled: tooTiredToMove ? 'Too tired' : undefined,
  });

  if (run.species === 'mouse') {
    if (run.nest) {
      acts.push({ id: 'nurse', label: `Nurse the litter (${run.nest.turnsLeft} turn${run.nest.turnsLeft === 1 ? '' : 's'} to wean)`, hint: `${run.nest.pups} pup${run.nest.pups === 1 ? '' : 's'}. Costs ${NURSE_ENERGY} Energy.`, disabled: run.nest.loc !== run.loc ? 'Not at the nest' : undefined });
    } else {
      // each reason says what to do about it, so a greyed-out nest is never a puzzle
      let why: string | undefined;
      let hint = 'Goal: two litters weaned. Mice nest only under cover, and need Food 35 and Energy 15. Building the nest costs ' + NEST_ENERGY + ' Energy, and a litter takes ' + NEST_TURNS + ' turns of nursing at ' + NURSE_ENERGY + ' Energy each.';
      if (stage === 'juvenile') {
        why = 'Not grown yet';
        hint = `A mouse can nest once it is grown, from turn ${SPECIES.mouse.adultAt + upkeepOf(run.species, run.stats).growUp + 1}.`;
      } else if (loc.cover < NEST_COVER) {
        const near = coverNear(run);
        // the button itself says what is missing and where to find it, not only that this place is wrong
        why = near.length ? `Needs cover · ${near[0]} is next door` : 'Needs cover · travel to find some';
        hint = `Mice nest only where there is cover to hide the pups, and ${loc.name} is open ground. ` +
          (near.length ? `Next door, ${near.join(' and ')} ${near.length === 1 ? 'has' : 'have'} cover.` : 'Travel somewhere with cover, like Clover Field or Birch Edge.');
      } else if (run.satiety < 35) {
        why = 'Too hungry to nest';
        hint = 'A mouse needs Food at 35 or more to raise a litter. Eat first.';
      } else if (run.energy < 15) {
        why = 'Too tired to nest';
        hint = `A mouse needs Energy at 15 or more to build a nest, which costs ${NEST_ENERGY} Energy. Rest first.`;
      }
      acts.push({ id: 'breed', label: run.mateCall ? 'Join the calling mate and nest' : 'Find a mate and nest', hint, disabled: why });
    }
  }
  // ---- the five 1.12 species ----
  const nurseBtn = (young: string) => {
    const n = run.nest!;
    acts.push({
      id: 'nurse', label: `Feed the ${young} (${n.turnsLeft} turn${n.turnsLeft === 1 ? '' : 's'} to go)`,
      hint: `${n.pups} ${young}. Costs ${NURSE_ENERGY} Energy.`,
      disabled: n.loc !== run.loc ? `Not with the ${young} · they are at ${LOCATIONS[n.loc].name}` : undefined,
    });
  };
  if (run.species === 'hare' && run.litters < 1) {
    if (run.nest) nurseBtn('leverets');
    else {
      let why: string | undefined;
      if (stage === 'juvenile') why = 'Not grown yet';
      else if (run.satiety < 50) why = 'Too hungry';
      else if (run.energy < 15) why = 'Too tired';
      acts.push({
        id: 'breed', label: run.mateCall ? 'Join the boxing jack and mate' : 'Find a mate',
        hint: `Hares have their young in the open, anywhere. The leverets hide while you are away, but a hawk or fox nearby may find one. Feed them ${HARE_NURSE_TURNS} times to wean them. Needs Food 50 and Energy 15.`,
        disabled: why,
      });
    }
  }
  if (run.species === 'tiger') {
    const terr = run.territory ?? [];
    if (terr.length < TERRITORY_NEED || !terr.includes(run.loc)) {
      let why: string | undefined;
      if (terr.includes(run.loc)) why = 'Already yours';
      else if (terr.length >= TERRITORY_NEED) why = 'You already have a territory';
      else if (stage === 'juvenile') why = 'Not grown yet';
      else if (run.energy < 10) why = 'Too tired';
      acts.push({
        id: 'mark', label: 'Mark this place as your territory',
        hint: 'Scent and claw marks on the trees. Costs 6 Energy. Rival tigers may come to test you.', disabled: why,
      });
    }
    if (run.litters < MATE_NEED) {
      let why: string | undefined;
      if (stage === 'juvenile') why = 'Not grown yet';
      else if (terr.length < TERRITORY_NEED) why = 'Mark a territory first';
      else if (!terr.includes(run.loc)) why = 'Go to your territory';
      else if (run.cooldown > 0) why = `No tigress near yet (${run.cooldown})`;
      else if (run.satiety < 50) why = 'Too hungry';
      else if (run.energy < 20) why = 'Too tired';
      acts.push({
        id: 'mate', label: `Find a tigress and mate (${run.litters}/${MATE_NEED})`,
        hint: `Needs you in your territory, with Food 50 and Energy 20. A tigress answers a little under half the time. Mating costs ${NEST_ENERGY} Energy, and ${MATE_REST} turns pass before another comes by; an unanswered call costs 6 Energy.`,
        disabled: why,
      });
    }
  }
  if (run.species === 'moose') {
    let why: string | undefined;
    if (season !== 2) why = 'Only in autumn';
    else if (stage === 'juvenile') why = 'Not grown yet';
    else if (run.cooldown > 0) why = `Recovering (${run.cooldown})`;
    else if (run.energy < 20) why = 'Too tired';
    else if (run.satiety < 40) why = 'Too hungry';
    const rival = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
    acts.push({
      id: 'rut', label: `Clash antlers with a rival bull (Strength ${rival})`,
      hint: `Goal: win ${RUT_NEED} fights in one autumn. Wins so far: ${run.standing}/${RUT_NEED}. A loss costs 3 Health.`,
      disabled: why,
    });
  }
  if (run.species === 'mayfly') {
    const river = loc.biome === 'river';
    if (!run.mated) {
      let why: string | undefined;
      if (stage === 'juvenile') why = 'Wings not ready';
      else if (run.age < DUSK) why = 'The swarm rises at dusk';
      else if (!river) why = 'The swarm is over the river';
      else if (run.energy < 8) why = 'Too tired';
      acts.push({
        id: 'swarm', label: 'Dance in the swarm', hint: 'Find a mate in the dusk swarm over the river. Mobility vs the swarm. Costs 8 Energy.', disabled: why,
      });
    } else {
      acts.push({ id: 'lay', label: 'Lay your eggs on the water', hint: 'Goal: the next generation.', disabled: river ? undefined : 'Fly back to the river' });
    }
  }
  if (run.species === 'dormouse') {
    const fat = run.fat ?? 0;
    const sleep = turnsToSpring(run);
    let why: string | undefined;
    if (season < 2) why = 'Only in autumn or winter';
    else if (stage === 'juvenile') why = 'Not grown yet';
    else if (loc.cover < SLEEP_COVER) why = 'Needs thick cover';
    else if (fat < FAT_TO_SLEEP) why = `Too thin (Fat ${fat}/${FAT_TO_SLEEP})`;
    acts.push({
      id: 'hibernate', label: 'Curl up and hibernate',
      hint: `Sleep until spring, ${sleep} turns from now, burning ${FAT_PER_SLEEP} Fat a turn (${sleep * FAT_PER_SLEEP} in all). You have ${fat}. Eat past full to store more.`,
      disabled: why,
    });
  }
  if (run.species === 'deer') {
    const target = run.rank - 1;
    const need = vieNeed(target);
    let why: string | undefined;
    if (run.rank <= 1) why = 'You lead the herd';
    else if (stage === 'juvenile') why = 'Not grown yet';
    else if (run.cooldown > 0) why = `Recovering (${run.cooldown})`;
    else if (run.energy < 15) why = 'Too tired';
    else if (run.standing < need) why = `The herd does not trust you yet (rank progress ${run.standing.toFixed(1)}/${need.toFixed(1)})`;
    acts.push({
      id: 'vie', label: run.rank <= 1 ? 'Lead doe of the herd' : `Challenge for rank ${target}`,
      hint: 'Goal: become the herd leader. Wits and senses',
      disabled: why,
    });
  }
  if (run.species === 'wolf') {
    const target = run.rank > 1 ? run.rank - 1 : 0;
    let why: string | undefined;
    if (run.rank <= 1) why = 'You are the alpha';
    else if (stage === 'juvenile') why = 'Not grown yet';
    else if (run.cooldown > 0) why = `Recovering (${run.cooldown})`;
    else if (run.energy < 20) why = 'Too tired';
    else if (run.satiety < 30) why = 'Too hungry';
    acts.push({
      id: 'challenge', label: target ? `Challenge rank ${target} (Strength ${NPC_STR[target] ?? 7})` : 'Challenge', hint: 'Goal: rise to alpha', disabled: why,
    });
    acts.push({ id: 'howl', label: 'Howl with the pack', hint: 'Bond. A little rank progress.' });
  }
  void def;
  for (const a of acts) {
    const r = repeatOf(run, a);
    if (r) a.repeat = r;
  }
  return acts;
}

// ---------- the "a while" shortcut ----------

/** The meter level the shortcut stops at: well clear of the warnings, not full. */
export const WHILE_TARGET = 60;
/** The most turns one shortcut can take. */
export const WHILE_MAX = 10;

/** Which meter each repeatable action fills. */
const REPEAT_METER: Record<string, 'energy' | 'satiety'> = { rest: 'energy', forage: 'satiety', hunt_small: 'satiety' };
const METER_NAME = { energy: 'Energy', satiety: 'Food' } as const;

function repeatLabel(run: RunState, id: string): string {
  if (id === 'rest') return 'Rest a while';
  if (id === 'hunt_small') return 'Hunt a while';
  return run.species === 'deer' ? 'Graze a while' : 'Forage a while';
}

// set while repeatOf plays one turn ahead, so that turn's own actions don't look ahead again
let probing = false;

/**
 * The shortcut for an action, when it is worth having. Not when the meter it fills is already at the target, not
 * when Health or the other of Energy and Food is already in a warning (the first turn could make it worse), and not
 * when one turn would do. The action is played ahead and judged by where it leaves you before the next turn's event
 * (so the ⏩ never gives away what is coming): if that alone reaches the target or pushes another meter into a
 * warning, there is no ⏩.
 */
function repeatOf(run: RunState, a: Action): Action['repeat'] | undefined {
  const meter = REPEAT_METER[a.id];
  if (probing || !meter || a.disabled || run.event?.kind === 'threat') return undefined;
  if (run[meter] >= WHILE_TARGET) return undefined;
  const own = meter === 'energy' ? 'energy' : 'hunger';
  const partner = own === 'energy' ? 'hunger' : 'energy';
  // Another low meter hides the shortcut, except that when Food and Energy are both low it stays on the more
  // urgent of the two, so only one of them ever offers it.
  const others = (r: RunState) => meterAlerts({ ...r, maxHp: maxHpOf(r) }).filter((x) => x.meter !== own && x.meter !== 'safety');
  const startOthers = others(run);
  const partnerAt = startOthers.find((x) => x.meter === partner)?.level;
  if (startOthers.some((x) => x.meter !== partner) || (partnerAt && urgentNeed(run) !== meter)) return undefined;
  const both = !!partnerAt;
  probing = true;
  let next: RunState;
  try { next = act(run, a.id); } finally { probing = false; }
  const after = next.report?.afterAction;
  if (!after || next.report?.actionId !== a.id) return undefined;
  const mid: RunState = { ...run, hp: after.hp, satiety: after.satiety, energy: after.energy };
  // After one turn: no new low meter, and the other need no worse than it was (the shortcut would stop there anyway).
  const midOthers = others(mid);
  const partnerMid = midOthers.find((x) => x.meter === partner)?.level;
  const worse = partnerMid && (!partnerAt || (partnerAt === 'warn' && partnerMid === 'bad'));
  if (mid.hp <= 0 || mid[meter] >= WHILE_TARGET || midOthers.some((x) => x.meter !== partner) || worse) return undefined;
  const verb = a.id === 'rest' ? 'Rest' : a.id === 'hunt_small' ? 'Hunt' : run.species === 'deer' ? 'Graze' : 'Forage';
  return {
    label: repeatLabel(run, a.id),
    hint: `${verb} turn after turn until ${METER_NAME[meter]} is back to about ${WHILE_TARGET}. Stops when something needs you.`
      + (both ? ` ${METER_NAME[meter]} comes first: it would cost Health sooner.` : ''),
  };
}

export type WhileStop = 'reached' | 'threat' | 'event' | 'new' | 'hurt' | 'warning' | 'loss' | 'stalled' | 'ended' | 'limit' | 'unavailable' | 'grown';

/**
 * Does this event need the player? A threat or a mate is a choice; a carcass is a new meal to take; a windfall is
 * worth stopping a rest for (a forage already eats it). Anything else (weather, a scent, a small find, mist, a quiet
 * turn) is routine: it shows as a line in the log and never stops the shortcut. Since 1.15.
 */
export function needsPlayer(ev: ActiveEvent | null | undefined, actionId?: string): boolean {
  if (!ev) return false;
  if (ev.kind === 'threat' || ev.kind === 'social') return true;
  if (ev.id === 'carcass') return true;
  if (ev.kind === 'windfall' && !ev.id.startsWith('find_')) return actionId !== 'forage';
  return false;
}

export interface WhileResult {
  /** The run after the last turn. */
  run: RunState;
  /** The run after each turn, in order; the last one is `run`. Empty if nothing could be done. */
  steps: RunState[];
  stop: WhileStop;
  /** The meter the shortcut was filling. */
  meter: 'energy' | 'satiety';
  /** One line on why it stopped, for the summary card. */
  why: string;
}

const WARN_PHRASE: Record<string, string> = {
  Hurt: 'Health is low', Hungry: 'Food is running low', Tired: 'Energy is running low', Exhausted: 'you are out of Energy',
  Exposed: 'it is not safe here',
};

/**
 * Repeat Rest, Forage, Graze or Hunt small prey, turn after turn, until the meter it fills is back to about
 * WHILE_TARGET. Each turn is an ordinary turn. It stops early for anything that needs you (see needsPlayer): a
 * threat, a mate, a windfall; and for lost Health, a herd-mate or pup lost, another meter dropping into a warning, or
 * no progress two turns running. Routine events play through (1.15; before, any event stopped it). With `seen`, an
 * event the player has never met also stops it, once, so its full text can be read.
 * A threat is never answered for you: it stops on the turn the threat appears and the choice is yours.
 */
export function actWhile(run0: RunState, actionId: string, seen?: (eventId: string) => boolean): WhileResult {
  const meter = REPEAT_METER[actionId] ?? 'energy';
  const steps: RunState[] = [];
  let run = run0;
  const name = METER_NAME[meter];
  const done = (stop: WhileStop, why: string): WhileResult => ({ run, steps, stop, meter, why });
  if (!REPEAT_METER[actionId]) return done('unavailable', 'That cannot be repeated.');
  const level = (r: RunState) => Object.fromEntries(meterAlerts({ ...r, maxHp: maxHpOf(r) }).map((x) => [x.meter, x.level]));
  const startAlerts = level(run0);
  const own = meter === 'energy' ? 'energy' : 'hunger';
  let stalled = 0;
  while (steps.length < WHILE_MAX) {
    if (run.ended) return done('ended', run.ended.cause);
    const a = getActions(run).find((x) => x.id === actionId);
    if (!a || a.disabled) return done('unavailable', steps.length ? `You can't keep at it: ${a?.disabled ?? 'not now'}.` : 'That cannot be done right now.');
    const prev = run;
    run = act(run, actionId);
    steps.push(run);
    if (run.ended) return done('ended', run.ended.cause);
    const ev = run.event;
    if (ev?.kind === 'threat') return done('threat', `Stopped early: ${ev.name}.`);
    // growing up is when a mouse can first nest, so the shortcut never plays past it
    if (run.species === 'mouse' && stageOf(prev) === 'juvenile' && stageOf(run) !== 'juvenile' && !run.nest) {
      return done('grown', `Stopped early: you are grown. Mice nest only under cover. ${nestAdvice(run)}`);
    }
    if (needsPlayer(ev, actionId)) return done('event', `Stopped early: ${ev!.name}.`);
    if (run.hp < prev.hp) {
      const cause = (run.report?.envHits ?? []).map((h) => h.chip).join(', ');
      return done('hurt', `Stopped early: you lost Health${cause ? ` (${cause})` : ''}.`);
    }
    if (run.herd < prev.herd) return done('loss', 'Stopped early: a herd-mate was lost.');
    if (prev.nest && (!run.nest || run.nest.pups < prev.nest.pups)) return done('loss', 'Stopped early: a pup was lost.');
    if (ev && ev.kind !== 'quiet' && seen && !seen(ev.id)) return done('new', `Stopped early: something new, ${ev.name}.`);
    if (run[meter] >= WHILE_TARGET) return done('reached', `${name} is back to ${Math.round(run[meter])}.`);
    const now = level(run);
    for (const m of ['hp', 'hunger', 'energy', 'safety']) {
      if (m === own || !now[m]) continue;
      if (!startAlerts[m] || (startAlerts[m] === 'warn' && now[m] === 'bad')) {
        const label = meterAlerts({ ...run, maxHp: maxHpOf(run) }).find((x) => x.meter === m)!.label;
        return done('warning', `Stopped early: ${WARN_PHRASE[label] ?? label}.`);
      }
    }
    stalled = run[meter] > prev[meter] + 2 ? 0 : stalled + 1;
    if (stalled >= 2) {
      return done('stalled', meter === 'energy' ? 'Stopped early: you are not recovering.'
        : actionId === 'hunt_small' ? 'Stopped early: the hunting is poor here.' : 'Stopped early: there is little left to eat here.');
    }
  }
  return done('limit', `${name} is at ${Math.round(run[meter])} after ${WHILE_MAX} turns.`);
}

export const NPC_WIT: Record<number, number> = { 4: 3, 3: 4, 2: 5, 1: 7 };
export function vieNeed(target: number): number {
  return Math.max(0, (5 - target) * 0.5);
}

const CODEX_PREDS = new Set(['hawk', 'fox', 'wolf']);
function codexOf(pred: PredatorDef): CodexId | null {
  return CODEX_PREDS.has(pred.id) ? (pred.id as CodexId) : null;
}

function takeHit(run: RunState, pred: PredatorDef) {
  run.hp -= pred.damage;
  say(run, `The ${pred.name.toLowerCase()} strikes. -${pred.damage} Health.`);
  // young hidden elsewhere are safe; only a nest you are standing at is caught up in the attack
  if (run.nest && run.nest.loc === run.loc) {
    run.nest.pups--;
    say(run, 'A pup is lost in the chaos.');
    if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
  }
  if (run.hp <= 0) {
    if (pred.id === 'rival') die(run, 'A pack-mate killed you in a challenge.');
    else if (pred.id === 'rival_tiger') die(run, 'A rival tiger killed you.');
    else die(run, `A ${pred.name.toLowerCase()} killed you.`, codexOf(pred) ?? undefined);
  }
}

function resolveThreat(run: RunState, resp: string) {
  const ev = run.event!;
  const pred = PREDATORS[ev.pred!];
  const codex = codexOf(pred);
  const warned = !!ev.warned;
  const caught = !!ev.caught;
  const zig = hasTrait(run, 'zigzag');
  let hit = false;
  let herdP = 0;
  const wolfOnDeer = run.species === 'deer' && pred.id === 'wolf';

  const chase = () => {
    const p = threatParams(run, 'bolt', pred, warned);
    if (zig) useTrait(run, 'zigzag');
    const c = clash(run, p.a, p.d, 'Chase');
    energyCost(run, 6 + moveExtra(run) + (zig ? 4 : 0));
    if (c.ok) {
      say(run, `You scramble clear of the ${pred.name.toLowerCase()}.`);
      if (codex) addFam(run, codex, 15, 'escaped it');
      return true;
    }
    hit = true;
    return false;
  };

  switch (resp) {
    case 'hide': {
      const p = threatParams(run, 'hide', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Hide');
      energyCost(run, 2);
      if (c.ok) {
        say(run, `The ${pred.name.toLowerCase()} loses interest and passes on.`);
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = 0.5;
      } else {
        say(run, 'You were noticed!');
        const ok = chase();
        herdP = ok ? 0.6 : 1;
      }
      break;
    }
    case 'bolt': {
      const p = threatParams(run, 'bolt', pred, warned);
      if (zig) useTrait(run, 'zigzag');
      const c = clash(run, p.a, p.d, 'Flee');
      energyCost(run, 10 + moveExtra(run) + (zig ? 4 : 0));
      if (c.ok) {
        say(run, `You break away from the ${pred.name.toLowerCase()}.`);
        if (codex) addFam(run, codex, 15, 'escaped it');
        herdP = 0.25;
      } else {
        hit = true;
        herdP = 1;
      }
      break;
    }
    case 'fight': {
      const p = threatParams(run, 'fight', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Fight');
      energyCost(run, 12);
      if (c.ok) {
        say(run, `You drive off the ${pred.name.toLowerCase()}.`);
        if (codex) addFam(run, codex, 20, 'beat it');
        if (pred.id === 'rival') {
          run.standing += 1;
          say(run, 'Your rank progress grows.');
        }
        if (pred.id === 'rival_tiger') say(run, 'Your territory holds.');
      } else {
        hit = true;
        herdP = 1;
        if (pred.id === 'rival') run.standing = Math.max(0, run.standing - 0.5);
      }
      break;
    }
    case 'warn': {
      const p = threatParams(run, 'warn', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Warn');
      energyCost(run, 3);
      if (c.ok) {
        say(run, 'Your warning sends the herd away in time.');
        if (run.species === 'deer') { run.standing += 1; say(run, 'The herd takes note of you.'); }
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = 0.15;
      } else {
        say(run, 'The warning came too late.');
        const ok = chase();
        herdP = ok ? 0.6 : 1;
      }
      break;
    }
    case 'risky': {
      const p = threatParams(run, 'risky', pred, warned, caught);
      const c = clash(run, p.a, p.d, 'Gamble');
      energyCost(run, 3);
      if (c.ok) {
        forage(run, 0.8);
        say(run, `You eat on while the ${pred.name.toLowerCase()} passes.`);
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = 0.4;
      } else {
        forage(run, 0.4);
        hit = true;
        herdP = 1;
      }
      break;
    }
    case 'swim': {
      const p = threatParams(run, 'swim', pred, warned);
      const c = clash(run, p.a, p.d, 'Swim');
      energyCost(run, 10);
      if (c.ok) {
        say(run, `You wade out and swim the river. The ${pred.name.toLowerCase()} will not follow.`);
        if (codex) addFam(run, codex, 15, 'escaped it');
      } else {
        say(run, 'The current slows you, and they catch you in the shallows.');
        hit = true;
      }
      break;
    }
    case 'submit': {
      if (run.species === 'tiger') {
        if (pred.id === 'rival_tiger') {
          const terr = run.territory ?? [];
          const lost = terr.includes(run.loc) ? run.loc : terr[terr.length - 1];
          run.territory = terr.filter((id) => id !== lost);
          say(run, lost ? `You give way. ${LOCATIONS[lost].name} is no longer your territory.` : 'You give way.');
        } else {
          gainSatiety(run, -15);
          say(run, 'You leave your kill to them and slip off hungry. Food -15.');
        }
        break;
      }
      run.standing = Math.max(0, run.standing - 0.5);
      say(run, 'You lower your head and step aside.');
      break;
    }
    default: break;
  }
  if (hit) takeHit(run, pred);
  if (!run.ended && wolfOnDeer && run.herd > 1) {
    const p = (hit ? 1 : herdP) * (run.cohesion ? 0.5 : 1) * keep(run);
    if (chanceRoll(run, p, 'Herd-mate dragged down')) {
      run.herd--;
      say(run, 'A herd-mate is dragged down.');
    }
  }
  run.event = null;
}

function forage(run: RunState, mult = 1) {
  const stock = run.world.food[run.loc];
  const isMouse = run.species === 'mouse';
  const base = FORAGE_BASE[run.species] ?? 11;
  let gain = base + 3 * Math.min(stock, 5);
  gain *= 0.8 + 0.4 * spreadRoll(run, 'Forage yield');
  if (stock < 0.5) gain = 4 + spreadRoll(run, 'Scraps found') * 3;
  const ev = run.event;
  const boosted = ev && ev.kind === 'windfall' && ev.id !== 'carcass' && !ev.id.startsWith('find_');
  const found = gain;
  if (boosted) gain *= 1.8;
  gain = Math.round(gain * mult);
  const ate = eat(run, gain);
  run.world.food[run.loc] = Math.max(0, stock - (FORAGE_TAKE[run.species] ?? 1.5));
  const cost = foragingCost(stock);
  energyCost(run, cost);
  // the numbers come last, as their own sentence, so the turn's card can show the words and leave the sums to its chips
  // the words follow what was found (1.11.0): before, they followed only how much food the place had left
  const tail = boosted ? ' (a windfall!)' : '';
  const search = stock < 1 ? ' You search a long while.' : '';
  sayMeal(run, `${forageWords(found, isMouse, stock, base)}${tail}.${search} ${ate.sum}, Energy -${cost}.`, ate);
}

/** What a forage finds before the place's stock is added, and how much of the stock it uses up (1.12). */
const FORAGE_BASE: Partial<Record<SpeciesId, number>> = { mouse: 8, dormouse: 8, hare: 10, deer: 11, moose: 13 };
const FORAGE_TAKE: Partial<Record<SpeciesId, number>> = { mouse: 1, dormouse: 1, hare: 1.2, deer: 1.5, moose: 2 };

/** How a forage reads, from how much was found against what a rich place gives. */
export function forageWords(found: number, isMouse: boolean, stock: number, base?: number): string {
  if (stock < 0.5) return 'Only scraps are left';
  const share = found / ((base ?? (isMouse ? 8 : 11)) + 15);
  return share >= 0.7 ? 'You eat well' : share >= 0.45 ? 'A fair meal' : 'Slim pickings';
}

export function foragingCost(stock: number): number {
  return stock < 1 ? 9 : stock < 2.5 ? 7 : stock < 4.5 ? 5 : 4;
}

export function snapOf(run: RunState): Snap {
  return { hp: Math.max(0, run.hp), satiety: Math.round(run.satiety), energy: Math.round(run.energy), herd: run.herd };
}

function huntDeer(run: RunState) {
  const aBase = Math.floor((effStat(run, 'mobility') + effStat(run, 'strength')) / 2);
  const a = aBase + (effStat(run, 'senses') >= 8 ? 1 : 0) + (run.trackBonus ? 1 : 0);
  const c = clash(run, a, 6, 'Hunt');
  energyCost(run, 12 + moveExtra(run));
  run.trackBonus = false;
  if (c.ok) {
    const ate = eat(run, 45);
    run.standing += 1.3;
    run.world.deer[run.loc] = Math.max(0, run.world.deer[run.loc] - 1);
    sayMeal(run, `You bring down a deer. The pack respects the catch. ${ate.sum}.`, ate);
    addFam(run, 'deer', 20, 'ate it');
  } else {
    say(run, 'The deer bolts. The hunt fails.');
    if (chanceRoll(run, 0.35, 'Kicked by the deer')) {
      run.hp -= 2;
      say(run, 'A hoof catches you. -2 Health.');
      if (run.hp <= 0) die(run, 'A deer\'s kick killed you.');
    }
  }
}

/** A tiger's hunt: a silent approach from cover, so cover and Senses count where a wolf counts speed. */
function stalkDeer(run: RunState) {
  const cover = LOCATIONS[run.loc].cover;
  const a = Math.floor((effStat(run, 'senses') + effStat(run, 'strength')) / 2) + Math.floor(cover / 2) + (run.trackBonus ? 1 : 0);
  const c = clash(run, a, 7, 'Stalk');
  energyCost(run, 12);
  run.trackBonus = false;
  if (c.ok) {
    const ate = eat(run, 50);
    run.world.deer[run.loc] = Math.max(0, run.world.deer[run.loc] - 1);
    sayMeal(run, `You creep close and spring. The deer is yours. ${ate.sum}.`, ate);
    addFam(run, 'deer', 20, 'ate it');
  } else {
    say(run, 'A twig snaps. The deer is gone before you spring.');
  }
}

/** A dormouse sleeps from now to spring on its fat. A shallow sleeping place may be dug out by a fox. */
function hibernate(run: RunState) {
  const turns = turnsToSpring(run);
  const loc = LOCATIONS[run.loc];
  const need = turns * FAT_PER_SLEEP;
  say(run, `You curl into a tight ball at ${loc.name} and your heart slows. ${turns} turns of sleep lie ahead.`);
  if (loc.cover < 4 && chanceRoll(run, 0.12, 'A fox digs out the sleeper')) {
    run.hp = 0;
    die(run, 'A fox dug you out of your winter nest.', 'fox');
    return;
  }
  run.fat = (run.fat ?? 0) - need;
  if (run.fat < 0) {
    run.hp = 0;
    die(run, 'Your fat ran out before spring. You never woke.');
    return;
  }
  run.age = Math.min(run.age + turns - 1, SPECIES.dormouse.maxAge - 1);
  run.ended = { type: 'win', cause: 'You wake in spring.' };
  say(run, `Spring. You wake thin but alive, with ${run.fat} Fat to spare.`);
}

function perform(run: RunState, id: string, target?: string) {
  const loc = LOCATIONS[run.loc];
  switch (id) {
    case 'hide': case 'bolt': case 'fight': case 'warn': case 'risky': case 'submit': case 'swim':
      resolveThreat(run, id);
      return;
    case 'forage': forage(run); break;
    case 'hunt_deer': huntDeer(run); break;
    case 'stalk': stalkDeer(run); break;
    case 'mark': {
      energyCost(run, 6);
      (run.territory ??= []).push(run.loc);
      const n = run.territory.length;
      say(run, n >= TERRITORY_NEED
        ? `You mark ${loc.name} as your territory. Call for tigresses here. Energy -6.`
        : `You mark ${loc.name} as yours (${n}/${TERRITORY_NEED}). Energy -6.`);
      break;
    }
    case 'mate': {
      if (rnd(run) >= MATE_CHANCE) {
        run.cooldown = 1;
        energyCost(run, 6);
        say(run, `You call and call at ${loc.name}, but no tigress answers. Energy -6.`);
        break;
      }
      run.litters++;
      run.cooldown = MATE_REST;
      energyCost(run, NEST_ENERGY);
      youngBorn(run, 'cubs', quietCount(run, run.litters, 2, 4));
      say(run, run.litters >= MATE_NEED
        ? `A tigress answers your call at ${loc.name}. That is ${MATE_NEED} matings: your line will carry on here. Energy -${NEST_ENERGY}.`
        : `A tigress answers your call at ${loc.name}, and you mate (${run.litters}/${MATE_NEED}). She moves on. Energy -${NEST_ENERGY}.`);
      break;
    }
    case 'rut': {
      const d = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
      const c = clash(run, effStat(run, 'strength'), d, 'Rut');
      energyCost(run, 15);
      if (c.ok) {
        run.standing++;
        say(run, run.standing >= RUT_NEED ? 'The last rival turns away. The autumn is yours.' : `Antlers crash. The rival bull gives way (${run.standing}/${RUT_NEED}).`);
      } else {
        run.hp -= 3;
        run.cooldown = 2;
        say(run, 'The rival drives you back. -3 Health.');
        if (run.hp <= 0) die(run, 'A rival bull killed you in the rut.');
      }
      break;
    }
    case 'swarm': {
      const c = clash(run, effStat(run, 'mobility'), 6, 'Swarm');
      energyCost(run, 8);
      if (c.ok) {
        run.mated = true;
        say(run, 'In the dancing cloud over the water, you find a mate.');
      } else say(run, 'You rise and fall with the swarm, but find no mate yet. Energy -8.');
      break;
    }
    case 'lay':
      youngBorn(run, 'eggs', quietCount(run, 9, 30, 60) * 50);
      say(run, 'You dip to the water and lay your eggs. Next year they will rise from the river.');
      run.ended = { type: 'win', cause: 'Your eggs are on the river.' };
      break;
    case 'hibernate': hibernate(run); break;
    case 'hunt_small': {
      const a = effStat(run, 'mobility') + 1;
      const c = clash(run, a, 3, 'Hunt');
      energyCost(run, 8);
      if (c.ok) {
        const ate = eat(run, 18);
        run.world.mouse[run.loc] = Math.max(0.3, run.world.mouse[run.loc] - 0.5);
        sayMeal(run, `A quick snack. ${ate.sum}.`, ate);
        addFam(run, 'mouse', 20, 'ate it');
      } else say(run, 'It squirms out of reach.');
      break;
    }
    case 'scavenge': {
      const ate = eat(run, 40);
      run.standing += 0.7;
      energyCost(run, 3);
      sayMeal(run, `You gorge on the carcass. ${ate.sum}, Energy -3.`, ate);
      break;
    }
    case 'rest': {
      run.rests = (run.rests ?? 0) + 1;
      run.exhaustion = 0;
      const e0 = run.energy;
      energyCost(run, run.species === 'mayfly' ? -15 : -30);
      const healed = heal(run, 1 + (loc.cover >= 3 && run.satiety >= 30 ? 1 : 0));
      const sums = [run.energy > e0 ? `Energy +${Math.round(run.energy - e0)}` : '', healed ? `Health +${healed}` : ''].filter(Boolean);
      say(run, `You rest and recover.${sums.length ? ` ${sums.join(', ')}.` : ''}`);
      break;
    }
    case 'vie': {
      const target = run.rank - 1;
      const d = NPC_WIT[target] ?? 7;
      const a = Math.round((effStat(run, 'intelligence') + effStat(run, 'senses')) / 2) + Math.min(2, Math.floor(run.standing / 3));
      const c = clash(run, a, d, 'Vie');
      energyCost(run, 10);
      if (c.ok) {
        run.rank = target;
        say(run, target <= 1 ? 'The old lead doe steps aside. The herd looks to you.' : `The herd shifts to make room. You rise to rank ${run.rank}.`);
      } else {
        run.standing = Math.max(0, run.standing - 0.5);
        run.cooldown = 2;
        say(run, 'The herd is not convinced. You fall back, and your rank progress slips.');
      }
      break;
    }
    case 'travel': case 'lead': case 'follow': {
      let dest = target;
      if (id === 'lead' || id === 'follow') {
        dest = pathStep(run.loc, GLEN).next ?? undefined;
        if (id === 'lead') { run.cohesion = true; run.standing += 0.5; }
      }
      if (!dest || !loc.adj.includes(dest)) { say(run, 'There is no path that way.'); break; }
      if (run.nest && run.species === 'mouse') {
        say(run, 'You leave the nest behind. The pups are lost.');
        run.nest = null;
      } else if (run.nest && run.nest.loc === run.loc) {
        say(run, 'You leave the leverets lying still in the grass.');
      }
      energyCost(run, 6 + moveExtra(run) + (run.species === 'moose' ? 2 : 0));
      run.loc = dest;
      if (!(run.visited ??= []).includes(dest)) run.visited.push(dest);
      say(run, `You move on to ${LOCATIONS[dest].name}.`);
      if (run.species === 'mayfly' && LOCATIONS[dest].biome === 'river') say(run, 'The river is where the swarm gathers.');
      if (run.species === 'mouse' && stageOf(run) !== 'juvenile' && LOCATIONS[dest].cover >= 2) {
        say(run, run.mateCall ? 'There is cover here, and your mate is close. You can nest.' : 'There is cover here for a nest.');
      }
      break;
    }
    case 'settle':
      say(run, 'The herd settles in the glen.');
      break;
    case 'breed': {
      if (run.species === 'hare') {
        const lev = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0), 1, 5);
        run.nest = { pups: lev, turnsLeft: HARE_NURSE_TURNS, loc: run.loc };
        run.mateCall = false;
        youngBorn(run, 'leverets', lev);
        energyCost(run, NEST_ENERGY);
        say(run, `You find a mate. ${lev} leverets are born, already furred and wide-eyed, in a dip in the grass at ${loc.name}. Energy -${NEST_ENERGY}.`);
        break;
      }
      const pups = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0) - (seasonOf(run) === 3 ? 1 : 0), 1, 5);
      run.nest = { pups, turnsLeft: NEST_TURNS, loc: run.loc };
      run.mateCall = false;
      youngBorn(run, 'pups', pups);
      energyCost(run, NEST_ENERGY);
      say(run, `You find a mate and build a nest. ${pups} pups are born. Building the nest tires you out. Energy -${NEST_ENERGY}.`);
      break;
    }
    case 'nurse': {
      if (!run.nest) break;
      run.nest.turnsLeft--;
      energyCost(run, NURSE_ENERGY);
      if (run.nest.turnsLeft <= 0 && run.species !== 'mouse') {
        run.litters++;
        youngWeaned(run, run.nest.pups);
        say(run, `The leverets are weaned. ${run.nest.pups} young hare${run.nest.pups === 1 ? '' : 's'} lope off into the meadow.`);
        run.nest = null;
      } else if (run.species !== 'mouse') {
        say(run, `You slip back and feed the leverets. Energy -${NURSE_ENERGY}.`);
      } else if (run.nest.turnsLeft <= 0) {
        run.litters++;
        youngWeaned(run, run.nest.pups);
        say(run, `The litter is weaned. ${run.nest.pups} pup${run.nest.pups === 1 ? '' : 's'} scatter${run.nest.pups === 1 ? 's' : ''} into the grass. Energy -${NURSE_ENERGY}.`);
        run.nest = null;
      } else say(run, `You keep the pups warm and fed. Energy -${NURSE_ENERGY}.`);
      break;
    }
    case 'challenge': {
      const target = run.rank - 1;
      const d = NPC_STR[target] ?? 7;
      const a = effStat(run, 'strength') + Math.min(2, Math.floor(run.standing / 3));
      const c = clash(run, a, d, 'Challenge');
      energyCost(run, 15);
      if (c.ok) {
        run.rank = target;
        say(run, `You win the challenge and rise to rank ${run.rank}.`);
      } else {
        run.hp -= 3;
        run.cooldown = 2;
        run.standing = Math.max(0, run.standing - 1);
        say(run, 'You lose the challenge. -3 Health.');
        if (run.hp <= 0) die(run, 'A pack-mate killed you in a challenge.');
      }
      break;
    }
    case 'howl': {
      energyCost(run, 3);
      if (chanceRoll(run, 0.5, 'Pack answers the howl')) { run.standing += 0.7; say(run, 'The pack answers. Your bond grows.'); }
      else say(run, 'Your howl fades into the dark.');
      break;
    }
    default: break;
  }
}

function checkWin(run: RunState) {
  if (run.ended) return;
  const season = seasonOf(run);
  if (run.species === 'mouse' && run.litters >= 2) {
    run.ended = { type: 'win', cause: 'Two litters weaned.' };
  } else if (run.species === 'deer' && run.loc === GLEN && run.herd >= 6 && season === 3 && run.age >= 6 && run.rank <= 1) {
    run.ended = { type: 'win', cause: 'You lead the herd to the winter range.' };
  } else if (run.species === 'wolf' && run.rank <= 1) {
    run.ended = { type: 'win', cause: 'You are the pack alpha.' };
  } else if (run.species === 'hare' && run.litters >= 1 && run.age + 1 >= HARE_YEAR) {
    run.ended = { type: 'win', cause: 'A litter raised, and a full year lived.' };
  } else if (run.species === 'tiger' && run.litters >= MATE_NEED) {
    run.ended = { type: 'win', cause: `You held a territory and mated ${MATE_NEED} times in it.` };
  } else if (run.species === 'moose' && run.standing >= RUT_NEED) {
    run.ended = { type: 'win', cause: 'You won the autumn rut.' };
    youngBorn(run, 'calves', quietCount(run, 5, 1, 2));
  }
  if (run.ended) say(run, `Victory! ${run.ended.cause}`);
}

export function progressOf(run: RunState): number {
  if (run.ended?.type === 'win') return 1;
  if (run.species === 'mouse') {
    const nestPart = run.nest ? 0.35 * (1 - run.nest.turnsLeft / NEST_TURNS) : 0;
    return clamp((run.litters + nestPart) / 2, 0, 0.95);
  }
  if (run.species === 'deer') {
    const dist = Math.min(3, pathStep(run.loc, GLEN).dist);
    return clamp(0.35 * (1 - dist / 3) + 0.2 * Math.min(1, run.herd / 8) + 0.4 * ((5 - run.rank) / 4), 0, 0.95);
  }
  if (run.species === 'hare') {
    const nestPart = run.nest ? 0.3 * (1 - run.nest.turnsLeft / HARE_NURSE_TURNS) : 0;
    return clamp(0.5 * Math.min(1, run.litters + nestPart) + 0.5 * Math.min(1, (run.age + 1) / HARE_YEAR) - 0.05, 0, 0.95);
  }
  if (run.species === 'tiger') {
    return clamp(0.4 * Math.min(1, (run.territory ?? []).length / TERRITORY_NEED) + 0.6 * Math.min(1, run.litters / MATE_NEED), 0, 0.95);
  }
  if (run.species === 'moose') return clamp(run.standing / RUT_NEED, 0, 0.95);
  if (run.species === 'mayfly') {
    const river = LOCATIONS[run.loc].biome === 'river' ? 0.1 : 0;
    return clamp(run.mated ? 0.75 : 0.5 * Math.min(1, run.age / DUSK) + river, 0, 0.95);
  }
  if (run.species === 'dormouse') return clamp(0.8 * Math.min(1, (run.fat ?? 0) / 60), 0, 0.95);
  return clamp(((5 - run.rank) / 4) * 0.9 + (Math.min(run.standing, 6) / 6) * 0.1, 0, 0.95);
}

// ---------- the turn ----------

export function act(run0: RunState, actionId: string, target?: string): RunState {
  const run: RunState = structuredClone(run0);
  if (run.ended) return run;
  run.last = [];
  run.envHits = [];
  const a = getActions(run).find((x) => x.id === actionId);
  if (!a || a.disabled) {
    say(run, 'That cannot be done right now.');
    return run;
  }
  const rolls = withNotes(() => playTurn(run, a, actionId, target));
  if (rolls.length && run.report) run.report.rolls = rolls;
  return run;
}

function playTurn(run: RunState, a: Action, actionId: string, target?: string) {
  delete run.youngNote;
  run.turnsTaken++;
  const turnNo = run.age + 1;
  const ev0 = run.event;
  const wasThreat = !!ev0 && ev0.kind === 'threat' && !!ev0.pred;
  const wasQuiet = !wasThreat;
  const before = snapOf(run);
  let label = a.label;
  if (target && a.targets) label = `${a.label}: ${a.targets.find((t) => t.id === target)?.label ?? ''}`;
  perform(run, actionId, target);
  // events that were not threats are spent after the turn
  if (wasQuiet) run.event = null;
  if (!run.ended) checkWin(run);
  const afterAction = snapOf(run);
  const resolve = run.last;
  run.last = [];
  if (!run.ended) {
    worldStep(run, () => rnd(run));
    if (run.cooldown > 0) run.cooldown--;
    run.cohesion = false;
    const wasYoung = stageOf(run) === 'juvenile';
    run.age++;
    if (run.species === 'deer' && stageOf(run) === 'adult' && run.herd >= 4) run.standing += 0.5;
    if (run.age >= SPECIES[run.species].maxAge) {
      if (run.species === 'mayfly') {
        run.ended = { type: 'old_age', cause: 'Night falls. Your one day is over.' };
        say(run, 'Night falls. Your one day is over.');
      } else {
        run.ended = { type: 'old_age', cause: 'You lived a full life.' };
        say(run, 'You have grown old. Your time is done.');
      }
    } else {
      beginTurn(run, false, actionId === 'rest');
      // a nudge before Energy runs out (1.11.0), once as it drops to LOW_ENERGY and again as it nears empty
      if (!run.ended && run.energy > 0) {
        const e = Math.round(run.energy);
        if (run.energy <= LOW_ENERGY / 2 && before.energy > LOW_ENERGY / 2) {
          say(run, `Energy is nearly gone (${e}). Rest now: once it runs out, every turn costs Health.`);
        } else if (run.energy <= LOW_ENERGY && before.energy > LOW_ENERGY) {
          say(run, `Energy is getting low (${e}). Rest soon: once it runs out, every turn costs Health.`);
        }
      }
      if (!run.ended && run.species === 'mayfly') {
        if (wasYoung && stageOf(run) !== 'juvenile') say(run, 'You shed your last skin. Your wings are ready.');
        if (run.age === DUSK) say(run, 'Dusk. Over the river, the swarm begins to rise.');
      }
      if (!run.ended && run.species === 'dormouse' && seasonOf(run) === 2 && (run.age === 0 || seasonOf({ ...run, age: run.age - 1 }) !== 2)) {
        say(run, `Autumn. Eat past full to store Fat, then hibernate somewhere with thick cover. You need ${turnsToSpring(run) * FAT_PER_SLEEP} Fat to sleep through to spring from now.`);
      }
      if (!run.ended && run.species === 'mouse' && wasYoung && stageOf(run) !== 'juvenile' && !run.nest) {
        say(run, `You are grown, so you can find a mate and nest. Mice nest only where there is cover to hide the pups. ${nestAdvice(run)}`);
      }
    }
  }
  const arrival = run.last;
  const report: TurnReport = {
    turn: turnNo, action: label, actionId, resolve, arrival, before, afterAction, afterArrival: snapOf(run),
    newEvent: run.ended ? undefined : run.event?.name,
    envHits: run.envHits && run.envHits.length ? run.envHits : undefined,
    young: run.youngNote,
  };
  delete run.youngNote;
  if (wasThreat && ev0?.pred) {
    const killed = run.ended?.type === 'death' && afterAction.hp <= 0;
    report.threat = {
      name: ev0.name, pred: ev0.pred,
      outcome: killed ? 'killed' : afterAction.hp < before.hp ? 'hurt' : 'safe',
    };
  }
  run.report = report;
  run.last = [...resolve, ...arrival];
  run.history.push(`— Turn ${turnNo} —`, ...resolve, ...arrival);
  if (run.history.length > 80) run.history = run.history.slice(-80);
}

// ---------- view ----------

export function getView(run: RunState): RunView {
  const loc = LOCATIONS[run.loc];
  const def = SPECIES[run.species];
  const tier = run.visibilityTier;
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
  if (run.species === 'mouse') {
    goalLine = `Litters weaned: ${run.litters}/2. Mice nest only under cover.`;
    goalShort = `Litters ${run.litters}/2`;
  }
  if (run.species === 'deer') {
    goalLine = `Rank ${run.rank} in the herd (1 = leader). Herd ${run.herd}/8. Lead at least 6 of them to the Glen by winter.`;
    goalShort = `Rank ${run.rank} · Herd ${run.herd}/8`;
  }
  if (run.species === 'wolf') {
    goalLine = `Pack rank ${run.rank} of 6. Rank progress ${run.standing.toFixed(1)}.`;
    goalShort = `Rank ${run.rank}/6`;
  }
  if (run.species === 'hare') {
    goalLine = `Litter raised: ${Math.min(1, run.litters)}/1. Turns lived: ${run.age + 1}/${HARE_YEAR}.`;
    goalShort = `Litter ${Math.min(1, run.litters)}/1 · Year ${Math.min(run.age + 1, HARE_YEAR)}/${HARE_YEAR}`;
  }
  if (run.species === 'tiger') {
    const t = (run.territory ?? []).length;
    goalLine = `Territory: ${t >= TERRITORY_NEED ? 'marked' : 'not yet'}. Matings: ${run.litters}/${MATE_NEED}.`;
    goalShort = `Territory ${Math.min(t, TERRITORY_NEED)}/${TERRITORY_NEED} · Mated ${run.litters}/${MATE_NEED}`;
  }
  if (run.species === 'moose') {
    goalLine = `Rut wins this autumn: ${run.standing}/${RUT_NEED}. The rut is only in autumn.`;
    goalShort = `Rut ${run.standing}/${RUT_NEED}`;
  }
  if (run.species === 'mayfly') {
    goalLine = run.mated ? 'You have a mate. Lay your eggs on the river.' : `The swarm rises over the river at dusk, from turn ${DUSK + 1}.`;
    goalShort = run.mated ? 'Mated · lay eggs' : 'Find the swarm';
  }
  if (run.species === 'dormouse') {
    goalLine = `Fat stored: ${run.fat ?? 0}. Hibernate in autumn or winter under thick cover.`;
    goalShort = `Fat ${run.fat ?? 0}`;
  }
  return {
    locName: loc.name, biome: loc.biome, blurb: loc.blurb,
    seasonName: run.species === 'mayfly' ? mayflyTime(run.age) : SEASON_NAMES[seasonOf(run)], turn: run.age + 1, maxTurns: def.maxAge,
    stage: stageOf(run), name: run.name, hp: Math.max(0, run.hp), maxHp: maxHpOf(run), exhaustion: run.exhaustion ?? 0,
    satiety: Math.round(run.satiety), energy: Math.round(run.energy), safety: Math.round(run.safety),
    stats: Object.fromEntries(STATS.map((s) => [s, effStat(run, s)])) as Record<Stat, number>,
    event: run.event, actions: getActions(run), neighbours, tier,
    herd: run.species === 'deer' ? run.herd : undefined,
    rank: run.species === 'wolf' ? run.rank : undefined,
    standing: run.species === 'wolf' ? run.standing : undefined,
    nest: LITTER_GOAL[run.species] ? (run.nest ? { pups: run.nest.pups, turnsLeft: run.nest.turnsLeft } : null) : undefined,
    litters: LITTER_GOAL[run.species] ? run.litters : undefined,
    foodHere: isHunter(run.species)
      ? `Deer here: ${preyLabel(run.world.deer[run.loc])}`
      : run.species === 'mayfly' ? 'Mayflies do not eat.'
      : `Food here: ${foodLabel(run.world.food[run.loc], loc.food * 2)}`,
    fat: run.species === 'dormouse' ? run.fat ?? 0 : undefined,
    territory: run.species === 'tiger' ? (run.territory ?? []).length : undefined,
    goalLine,
    goalShort,
    map: mapOf(run),
  };
}

/** The minimap: every place, with fog for what this animal has not visited and cannot see. */
function mapOf(run: RunState): RunView['map'] {
  const here = LOCATIONS[run.loc];
  const tier = run.visibilityTier;
  const visited = new Set(run.visited ?? [run.loc]);
  const winter = seasonOf(run) === 3;
  const nodes: MapNode[] = Object.values(LOCATIONS).map((l) => {
    const isHere = l.id === run.loc;
    const adjacent = here.adj.includes(l.id);
    const goal = (run.species === 'deer' && l.id === GLEN)
      || (run.species === 'tiger' && (run.territory ?? []).includes(l.id))
      || (run.species === 'mayfly' && l.biome === 'river');
    const inSight = tier >= 3 || (tier >= 2 && pathStep(run.loc, l.id).dist <= 2);
    const known = isHere || adjacent || goal || visited.has(l.id) || inSight;
    const n: MapNode = {
      id: l.id, name: l.name, biome: l.biome, x: l.x, y: l.y, here: isHere, adjacent, known, goal,
      exposed: known && winter && !!l.harsh,
    };
    if (run.species === 'mouse' && run.litters < 2 && known && l.cover >= NEST_COVER) n.nest = true;
    if (adjacent && tier >= 1) {
      const t = threatsAt(run.world, l.id, run.species).length;
      n.danger = t === 0 ? 'calm' : t === 1 ? 'wary' : 'dangerous';
    }
    return n;
  });
  return { nodes, paths: PATHS, season: seasonOf(run) };
}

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
  if (!Array.isArray(run.visited)) run.visited = [run.loc];
  run.visited = run.visited.filter((id) => !!LOCATIONS[id]);
  if (!run.visited.includes(run.loc)) run.visited.push(run.loc);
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
  if (run.species === 'dormouse') run.fat = typeof run.fat === 'number' && run.fat >= 0 ? Math.min(100, Math.round(run.fat)) : 0;
  else delete run.fat;
  // 1.14: the record of the life's young, kept only when it is well formed
  if (Array.isArray(run.young)) {
    run.young = run.young.filter((y: any) => y && typeof y === 'object' && typeof y.kind === 'string' && typeof y.born === 'number' && y.born >= 0
      && typeof y.place === 'string' && typeof y.turn === 'number').slice(-20);
    if (!run.young.length) delete run.young;
  } else delete run.young;
  delete run.youngNote;
  if (run.species === 'mayfly') run.mated = run.mated === true;
  else delete run.mated;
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
