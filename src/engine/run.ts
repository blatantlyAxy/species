import { cleanName } from './names';
import { goalClock, goalDetail } from './goal';
import {
  CODEX_NOTES, EVENTS, LOCATIONS, PATHS, PREDATORS, RULES_VERSION, SEASON_NAMES, SPECIES, START_OFFSETS,
  TRAITS, MASTERY_STEPS, YEAR_LEN,
} from './data';
import { clamp, nextRand, seededRand, weightedPick } from './rng';
import {
  countPred, initWorld, pathStep, seasonOf, threatsAt, worldStep,
} from './world';
import type {
  YoungKind, Account, Action, ActiveEvent, BirthRoll, CodexId, EventDef, MapNode, Neighbour, PredatorDef, RunState,
  RollNote, RunView, SignatureId, SpeciesId, Snap, Stage, Stat, TraitId, TurnReport,
} from './types';
import { STATS, STAT_LABEL } from './types';
import type { FoodOption, RestOption } from './types';
import {
  DEEP_ENERGY, DEEP_HEAL, DEEP_SLEEP, DEEP_WAKE_PENALTY, DOZE_FAT, EAT_ANYTHING, EAT_LABEL, FOODS, FOOD_BY_ID, OLD_EAT, PICK_AT, QUICK_BITE,
  REST_TURNS, SPELL_TURNS, WEATHER, defaultWeather,
} from './food';
import type { Exposure, FoodDef, RestKind, WeatherId } from './food';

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
const AMBIENT = new Set(['rival', 'rival_tiger', 'swallow', 'trout', 'rival_hawk', 'crows']);
/** Species that raise young in a nest or den, and how many litters the goal needs. */
const LITTER_GOAL: Partial<Record<SpeciesId, number>> = { mouse: 2, hare: 1, hawk: 1 };
/** Is this a hunter (no grazing, threats answered by standing ground)? */
const isHunter = (sp: SpeciesId) => sp === 'wolf' || sp === 'tiger';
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
  return chanceRollAt(run, p, what).ok;
}
/** The same roll, with the number it drew, for when a signature's share of the odds decided it (2.2.3). */
function chanceRollAt(run: RunState, p: number, what: string): { ok: boolean; r: number } {
  const r = rnd(run);
  const ok = r < p;
  note({ what, chance: Math.round(p * 1000) / 10, roll: Math.round(r * 1000) / 10, ok });
  return { ok, r };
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
  // pups and leverets count as raised once weaned, chicks once fledged; cubs (their mother raises them), eggs and
  // calves once born
  const nursed = kind === 'pups' || kind === 'leverets' || kind === 'chicks';
  (run.young ??= []).push({ kind, born: count, ...(nursed ? {} : { raised: count }), place, turn: run.age + 1 });
  run.youngNote = { kind, count, place, moment: kind === 'eggs' ? 'laid' : 'born' };
}

function youngWeaned(run: RunState, count: number) {
  const rec = run.young?.[run.young.length - 1];
  if (rec && rec.raised === undefined) rec.raised = count;
  run.youngNote = { kind: rec?.kind ?? (run.species === 'hare' ? 'leverets' : run.species === 'hawk' ? 'chicks' : 'pups'), count, place: LOCATIONS[run.loc].name, moment: 'weaned' };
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
  // woken suddenly from a sleep (2.1.0)
  if (run.groggy && (s === 'mobility' || s === 'senses')) v -= 1;
  return Math.max(1, v);
}

const hasTrait = (run: RunState, t: TraitId) => run.traits.includes(t);
const tierOf = (run: RunState, t: TraitId) => run.traitTiers[t] ?? 1;
function useTrait(run: RunState, t: TraitId) {
  run.traitUsesRun[t] = (run.traitUsesRun[t] ?? 0) + 1;
}
/** 2.2.3 (his test note): a signature that just worked says so in the log, by name, so you know it did something. */
function sigSay(run: RunState, t: SignatureId, s: string) {
  say(run, `${TRAITS[t].name}: ${s}`);
}
/** 2.2.0: the signature mutation is carried this life, and at Tier II (awakened) or not. */
/** 2.2.0 signature numbers, tuned in the simulator (scripts/sigsim.ts, 15 Dec). */
const RALLY_FOOD = 4;      // the pack-mate a Rally Howl brings eats first: the hunt it joins gives this much less Food
const RALLY_HUNT = 2;      // and that hunt is this much likelier
const SENTINEL_GRAZE = 2;  // Sentinel grazes with its head up
const SCATTER_FIND = 0.75; // Scattered Young: hunters find leverets a quarter less often
const ANTLER_SNAG = 3;     // Broad Antlers: extra Energy into Birch Edge or Deep Pines
const BURROW_COST = 2;     // Burrow Dash: extra Energy on Bolt for cover
const GHOST_COVER = 2;     // Ghost Stripes: on stalks and ambushes where cover is 3 or more
const RAZOR_RIVAL = 2;     // Razor Talons: on Lock talons in the air against a rival hawk
const RAZOR_BOLT = 1;      // Razor Talons' price: on Take to the air and Break away

const sig = (run: RunState, t: SignatureId) => run.traits.includes(t);
const sig2 = (run: RunState, t: SignatureId) => sig(run, t) && tierOf(run, t) >= 2;

/** Mayfly: the turn the swarm rises for this animal. One turn earlier with Early Swarm (2.2.0). */
export function duskOf(run: RunState): number {
  return DUSK - (sig(run, 'early_swarm') ? 1 : 0);
}
/** Dormouse: Fat each turn of the winter sleep burns. 4, not 5, with Round Belly awakened (2.2.0). */
export function fatPerSleep(run: RunState): number {
  return FAT_PER_SLEEP - (sig2(run, 'round_belly') ? 1 : 0);
}
/** Hare: feeds it takes to wean the leverets (one place to read it, kept from the 2.2.0 drafts). */
export function hareNurseTurns(_run: RunState): number {
  return HARE_NURSE_TURNS;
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
  'You eat like a dormouse.',
];

/**
 * Eat a meal the player chose. Food stops at 100, and the sum it reports is what was really gained, so a meal eaten
 * when nearly full never claims more than it gave. Eating well past full is never punished: it counts as a gorge,
 * and enough gorges in one life reveal a hidden species (see GORGES_FOR_DORMOUSE). Returns the "Food +N" text.
 */
function eat(run: RunState, n: number, fatMult = 1): { sum: string; gorge?: string; belly?: boolean } {
  const before = run.satiety;
  gainSatiety(run, n);
  const got = Math.round(run.satiety - before);
  // a dormouse stores what it eats past full as fat for the winter sleep (1.12)
  let fatSum = '';
  let bellyHit = false;
  if (run.species === 'dormouse' && before + n > 100) {
    const f0 = run.fat ?? 0;
    // Round Belly stores half again as much (2.2.0)
    const belly = sig(run, 'round_belly') ? 1.5 : 1;
    run.fat = Math.min(100, Math.round(f0 + (before + n - 100) * fatMult * belly));
    if (run.fat > f0) fatSum = `, Fat +${run.fat - f0}`;
    if (belly > 1) useTrait(run, 'round_belly');
    if (belly > 1 && fatSum) bellyHit = true;
  }
  let gorge: string | undefined;
  if (before + n - 100 >= GORGE_OVER) {
    run.gorges = (run.gorges ?? 0) + 1;
    if (run.gorges <= GORGE_LINES.length) gorge = GORGE_LINES[run.gorges - 1];
  }
  return { sum: (got < n ? `Food +${got} (full)` : `Food +${got}`) + fatSum, gorge, belly: bellyHit };
}

/** Say a meal's line, then the gorging line if it was one. */
function sayMeal(run: RunState, line: string, meal: { gorge?: string; belly?: boolean }) {
  say(run, line);
  if (meal.belly) sigSay(run, 'round_belly', 'half again as much of it goes to Fat.');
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

/** The picked mutations this species may carry: known ones, no repeats, and its own signature only once open (2.2.0). */
function carryable(acc: Account, species: SpeciesId, traits: TraitId[]): TraitId[] {
  const out: TraitId[] = [];
  for (const t of traits) {
    const def = TRAITS[t];
    if (!def || out.includes(t)) continue;
    if (def.species && (def.species !== species || (acc.livesAs?.[species] ?? 0) < 1)) continue;
    out.push(t);
  }
  return out;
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
    stats, traits: carryable(acc, species, traits).slice(0, traitSlots(acc)), traitTiers: {}, traitUsesRun: {},
    hp: 1, hpMod: birth.litter === 'strong' ? 1 : birth.litter === 'weak' ? -1 : 0,
    satiety: 70 + (birth.litter === 'strong' ? 10 : birth.litter === 'weak' ? -15 : 0),
    energy: 80, safety: 80, event: null,
    world: undefined as never, birth, birthQuirk: null,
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
  for (const t of run.traits) run.traitTiers[t] = (acc.traitUses[t] ?? 0) >= (TRAITS[t].tier2Uses ?? 10) ? 2 : 1;

  // the birth quirk (not a mutation the player picks)
  if (acc.lives > 0 && rnd(run) < 0.12) {
    const s = STATS[Math.floor(rnd(run) * STATS.length)];
    const up = rnd(run) < 0.6;
    run.stats[s] = clamp(run.stats[s] + (up ? 1 : -1), 1, 12);
    run.birthQuirk = `Birth quirk: ${STAT_LABEL[s]} ${up ? '+1' : '-1'} for this life.`;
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
function drainsOf(run: RunState, rest?: RestKind): { food: number; energy: number } {
  const def = SPECIES[run.species];
  const season = seasonOf(run);
  const upkeep = upkeepOf(run.species, run.stats);
  let food = def.drain.satiety + upkeep.hunger;
  if (season === 3) food += 2;
  if (hasTrait(run, 'thick_coat') && season === 1) food += 1;
  let energy = def.drain.energy + upkeep.energy;
  if (hasTrait(run, 'keen_nose')) energy += 1;
  if (sig(run, 'early_swarm')) energy += 1;
  if (season === 3 && !LOCATIONS[run.loc].sheltered) energy += 1;
  // a mayfly never eats: it lives its one day on what it stored as a nymph
  if (run.species === 'mayfly') food = 0;
  // 2.1.0: a deep sleep burns half the Food; a dormouse's long doze burns Fat instead (see beginTurn)
  if (rest === 'deep') food = run.species === 'dormouse' ? 0 : Math.ceil(food / 2);
  return { food, energy };
}

/** What one turn's hunger takes from Food here and now, awake (2.2.3: the eat menu and the repeat card say it). */
export function hungerOf(run: RunState): number {
  return drainsOf(run).food;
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

/**
 * Start a turn: upkeep, then the turn's event. `rest` is how the turn before it was spent resting, if it was, and
 * `exposure` how exposed the last meal left you (2.1.0).
 */
function beginTurn(run: RunState, first = false, rest?: RestKind, exposure?: Exposure, nursed?: boolean) {
  const def = SPECIES[run.species];
  const loc = LOCATIONS[run.loc];
  const season = seasonOf(run);
  if (!first) {
    const { food: drain, energy: eDrain } = drainsOf(run, rest);
    gainSatiety(run, -drain);
    energyCost(run, eDrain);
    say(run, `Food -${drain}, Energy -${eDrain} over time.`);
    if (rest === 'deep' && run.species === 'dormouse') run.fat = Math.max(0, (run.fat ?? 0) - DOZE_FAT);
    // 2.1.0: spells, windfall foods and a kill to come back to wear off
    if (run.weather && (--run.weather.turns <= 0 || (run.weather.kind === 'snow' && season !== 3))) delete run.weather;
    if (run.windfall && --run.windfall.turns <= 0) delete run.windfall;
    if (run.kill && --run.kill.left <= 0) delete run.kill;

    // running on empty: each turn begun with no Energy costs one more Health than the last, until you rest
    if (run.energy <= 0) {
      const loss = exhaustionLoss(run.exhaustion);
      run.exhaustion = (run.exhaustion ?? 0) + 1;
      run.hp -= loss;
      envHit(run, 'Exhaustion', 'exhaustion', loss);
      say(run, run.exhaustion === 1
        ? 'Out of Energy. Health drops each turn until you rest.'
        : `${run.exhaustion} turns without rest. Health -${loss}.`);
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
      say(run, 'A weak herd-mate dies in the winter.');
    }
    if (run.species === 'deer' && run.satiety < 20 && run.herd > 1 && chanceRoll(run, 0.2 * keep(run), 'Herd-mate lost to hunger')) {
      run.herd--;
      say(run, 'A hungry herd-mate drops behind.');
    }
    // leverets lie out in the open: a hawk or fox at their place may find one (1.12)
    if (run.species === 'hare' && run.nest) {
      const hunters = countPred(run.world, run.nest.loc, 'hawk') + countPred(run.world, run.nest.loc, 'fox');
      // Scattered Young: a quarter less often (2.2.0)
      const scattered = sig(run, 'scattered_young');
      const base = Math.min(0.7, 0.45 * hunters);
      const find = hunters > 0 ? chanceRollAt(run, base * (scattered ? SCATTER_FIND : 1), 'A hunter finds a leveret') : { ok: false, r: 1 };
      // the roll would have found one without the signature: say it was the hiding apart that saved it
      if (scattered && !find.ok && find.r < base) sigSay(run, 'scattered_young', 'a hunter passes close, but your leverets are hidden apart.');
      if (find.ok) {
        run.nest.pups--;
        say(run, run.nest.loc === run.loc ? 'A hunter finds one of the leverets.' : `Back at ${LOCATIONS[run.nest.loc].name}, a hunter finds one of the leverets.`);
        if (run.nest.pups <= 0) { run.nest = null; say(run, 'No leverets are left.'); }
      }
    }
    // a hawk's nest is out of reach of anything on the ground, but another hawk may raid it while you are away (1.18)
    if (run.species === 'hawk' && run.nest && run.nest.loc !== run.loc) {
      const hawks = countPred(run.world, run.nest.loc, 'hawk');
      if (hawks > 0 && chanceRoll(run, Math.min(0.6, 0.3 * hawks), 'Another hawk raids the nest')) {
        run.nest.pups--;
        say(run, `Back at ${LOCATIONS[run.nest.loc].name}, another hawk raids your nest and takes a chick.`);
        if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
      }
    }
    if (run.nest && run.satiety < 15) {
      run.nest.pups--;
      say(run, run.species === 'hawk' ? 'You have too little to share. A chick weakens from hunger.' : 'A pup weakens from hunger.');
      if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
    }
    // the rut is one autumn's contest: outside autumn a moose's rut wins count for nothing (1.12)
    if (run.species === 'moose' && season !== 2 && run.standing > 0) {
      run.standing = 0;
      say(run, 'The rut is over for this year. Next autumn you start again from zero.');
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
  // a hawk is a hunter too, and cover hides nothing in the sky (1.18)
  const apex = isHunter(run.species) || isFlyer(run.species);
  run.safety = clamp(
    (apex ? 85 : 90) - 16 * threatCount + 4 * (apex ? 0 : loc.cover),
    0, 100,
  );
  // soaring high, nothing on the ground can reach you
  if (run.aloft) run.safety = clamp(run.safety + 15, 0, 100);
  // 2.1.0: how exposed the last meal left you
  if (exposure === 'low') run.safety = clamp(run.safety + 10, 0, 100);
  if (exposure === 'high') run.safety = clamp(run.safety - 15, 0, 100);

  drawEvent(run, rest, exposure, nursed);
  delete run.raided;
  // 2.1.0: deep in sleep, a hunter that could catch you moving in next door may stir you, if your Senses catch it
  if (!run.ended && rest === 'deep' && run.sleep && run.event?.kind !== 'threat') {
    const near = loc.adj.find((id) => threatsAt(run.world, id, run.species).length > 0);
    if (near) {
      const pred = PREDATORS[threatsAt(run.world, near, run.species)[0]];
      const p = clamp(50 + 8 * (effStat(run, 'senses') - pred.senses), 10, 90);
      if (chanceRoll(run, p / 100, 'Stir in your sleep')) {
        run.event = {
          id: 'stir', name: 'You Stir', kind: 'sight',
          text: `You stir. A ${pred.name.toLowerCase()} is moving at ${LOCATIONS[near].name}, next door. Keep sleeping, or wake up?`,
        };
        say(run, `You stir: a ${pred.name.toLowerCase()} is next door at ${LOCATIONS[near].name}.`);
        run.sensed = { loc: near, age: run.age };
      }
    }
  }
}

/** The weather now: a spell while one lasts, else the season's own (2.1.0). */
export function weatherOf(run: RunState): WeatherId {
  return run.weather?.kind ?? defaultWeather(seasonOf(run));
}

/** Neighbouring places with enough cover for a mouse to nest. */
export function coverNear(run: RunState): string[] {
  return LOCATIONS[run.loc].adj.filter((id) => LOCATIONS[id].cover >= NEST_COVER).map((id) => LOCATIONS[id].name);
}

/** One line on where a grown mouse can nest from here. */
export function nestAdvice(run: RunState): string {
  if (LOCATIONS[run.loc].cover >= NEST_COVER) return `${LOCATIONS[run.loc].name} has cover.`;
  const near = coverNear(run);
  return near.length ? `Cover needed. Nearest cover in ${near.join(' or ')}.` : 'Cover needed. Look for a place with cover.';
}

function eligibleEvents(run: RunState, exposure?: Exposure, nursed?: boolean): { w: number; v: EventDef }[] {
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
    // the young call only when there are young, and not on the turn you just fed them
    if (e.id === YOUNG_HUNGRY && (!run.nest || nursed)) continue;
    if (e.pred === 'rival_tiger' && !(run.territory ?? []).length) continue;
    // a soaring hawk is out of reach of anything on the ground (1.18)
    if (run.aloft && e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) continue;
    // down a burrow after Burrow Dash: no hunter finds you this turn (2.2.0)
    if (run.burrowed && e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) continue;
    let w = e.weight;
    if (e.kind === 'threat' && e.pred && !AMBIENT.has(e.pred)) {
      // the hunters that are here are the ones that attack: each one present adds to its kind's chance, and a kind
      // with none here only rarely shows up (one passing through). Which hunter comes is a weighted draw among them.
      w *= presence(countPred(run.world, run.loc, e.pred)) * (run.species === 'deer' ? 3.4 : run.species === 'moose' ? 2.5 : 1);
      w *= clamp(1 + (60 - run.safety) / 100, 0.6, 1.6);
      // 2.1.0: a low-exposure meal makes a threat 40% less likely, a high one 60% more
      if (exposure === 'low') w *= 0.6;
      if (exposure === 'high') w *= 1.6;
      // the crows come for a hawk that raided a songbird nest
      if (e.pred === 'crows' && run.raided) w *= 3;
      // a rival tiger smells a kill left lying
      if (e.pred === 'rival_tiger' && run.kill?.loc === run.loc) w *= 1.5;
    }
    if (e.kind === 'windfall' && e.id !== 'carcass' && e.effect !== 'snack' && run.world.food[run.loc] < 2) w *= 0.3;
    // a windfall already here doesn't come again on top of itself
    if (e.kind === 'windfall' && run.windfall?.id === e.id && run.windfall.loc === run.loc) continue;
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
function scentFrom(run: RunState): { id: string; place: string; what: string } | null {
  for (const id of LOCATIONS[run.loc].adj) {
    if (isHunter(run.species)) {
      if (run.world.deer[id] >= 2) return { id, place: LOCATIONS[id].name, what: 'deer' };
      continue;
    }
    const t = threatsAt(run.world, id, run.species)[0];
    if (t) return { id, place: LOCATIONS[id].name, what: PREDATORS[t].name.toLowerCase() };
  }
  return null;
}

/** The chance, in percent, that a resting animal wakes before a threat is on it. Senses and cover help. */
export function wakeChance(run: RunState, pred: PredatorDef): number {
  return clamp(60 + 8 * (effStat(run, 'senses') + Math.floor(LOCATIONS[run.loc].cover / 2) - pred.senses), 10, 95);
}

/** The event where your young call for food (2.2.3). */
export const YOUNG_HUNGRY = 'young_hungry';
const YOUNG_HUNGRY_TEXT: Partial<Record<SpeciesId, string>> = {
  mouse: 'Your pups are squeaking with hunger. Nurse them soon.',
  hare: 'Your leverets are hungry. Slip back and feed them soon.',
  hawk: 'Your chicks are calling for food. Feed them soon.',
};

function drawEvent(run: RunState, rest?: RestKind, exposure?: Exposure, nursed?: boolean) {
  const rested = !!rest;
  // mist leaves every meal one step less exposed
  const exp: Exposure | undefined = run.weather?.kind === 'mist' && exposure ? (exposure === 'high' ? 'normal' : 'low') : exposure;
  const options = eligibleEvents(run, exp, nursed);
  delete run.burrowed;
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
    text: def.id === YOUNG_HUNGRY ? (YOUNG_HUNGRY_TEXT[run.species] ?? def.text) : def.text.replace('{loc}', loc.name),
  };
  if (def.effect === 'mate' && run.species !== 'mouse') {
    // hares have their young in the open, so any place will do
  } else if (def.effect === 'mate' && loc.cover < 2) {
    const near = coverNear(run);
    if (near.length) ev.text = `A mate is squeaking from ${near[0]}. Travel there to nest.`;
  } else if (def.effect === 'mate') ev.text += ' Sufficient cover for nesting.';
  run.event = ev;
  run.quietStreak = def.kind === 'quiet' ? (run.quietStreak ?? 0) + 1 : 0;
  // 2.1.0: a windfall is a food for two turns, not a card
  if (def.kind === 'windfall' && def.id !== 'carcass' && !def.id.startsWith('find_') && def.effect !== 'snack') {
    run.windfall = { id: def.id, loc: run.loc, turns: 2 };
    const f = FOODS.find((x) => x.windfall === def.id && x.species.includes(run.species));
    if (f) ev.text += ` ${f.label} is on your food list for two turns.`;
  }
  if (def.kind === 'threat') {
    // a deep sleep ends when something comes; you wake groggy if you wake in time
    const deep = rest === 'deep';
    if (deep) delete run.sleep;
    if (hasTrait(run, 'keen_nose')) {
      ev.warned = true;
      useTrait(run, 'keen_nose');
      if (deep) run.groggy = true;
      if (rested) ev.text += ' Your keen nose wakes you in time.';
      say(run, rested ? 'Your keen nose catches it early and wakes you in time.' : 'Your keen nose catches it early.');
    } else if (rested && def.pred) {
      // caught resting: Senses decides whether the animal is awake before the threat is on it
      const roll = 1 + Math.floor(rnd(run) * 100);
      const wake = Math.max(5, wakeChance(run, PREDATORS[def.pred]) - (deep ? DEEP_WAKE_PENALTY : 0));
      note({ what: deep ? 'Wake from deep sleep' : 'Wake while resting', chance: wake, roll, ok: roll <= wake });
      if (roll <= wake) {
        ev.text += deep ? ' You wake in time, groggy.' : ' You wake in time.';
        say(run, deep ? 'You wake in time, but groggy: Mobility and Senses -1 this turn.' : 'You wake in time.');
        if (deep) run.groggy = true;
      } else {
        ev.caught = true;
        ev.text += ' You wake too late to run.';
        say(run, 'You wake too late to run.');
      }
    }
    if (def.pred && def.pred !== 'rival') run.safety = Math.min(run.safety, 35);
  }
  // 2.1.0: rain, mist and a cold snap leave a spell behind that lasts a few turns
  const spell: WeatherId | undefined = def.effect === 'rain' ? 'rain' : def.effect === 'mist' ? 'mist'
    : def.effect === 'cold' ? (seasonOf(run) === 3 ? 'snow' : 'cold') : undefined;
  if (spell) run.weather = { kind: spell as 'rain' | 'mist' | 'cold' | 'snow', turns: SPELL_TURNS[spell] ?? 1 };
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
      // 2.1.0: what the wind told you is remembered for this turn and the next, so Lead can warn you
      if (s && !isHunter(run.species)) run.sensed = { loc: s.id, age: run.age };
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

// ---------- 2.1.0: the food menu ----------

const PLANT = new Set(['seed', 'grass', 'browse', 'fruit', 'water']);
/** Health at a third or less: rich foods and big hunts are too much. */
export const isHurt = (run: RunState) => run.hp <= maxHpOf(run) / 3;

// 2.2.0 (his words): every locked option says only what it needs, never where you are now.
// "Needs 15 Energy", "Needs 40 Food", "You need to mature, 3 turns away".
const turnsWord = (n: number) => `${n} turn${n === 1 ? '' : 's'}`;
/** "Needs 15 Energy" and the like: the bar to reach, with no current value. */
export const needs = (n: number, what: string) => `Needs ${Math.ceil(n)} ${what}`;
/** Turns until this animal is grown (0 once it is). */
export function turnsToGrow(run: RunState): number {
  return Math.max(0, SPECIES[run.species].adultAt + upkeepOf(run.species, run.stats).growUp - run.age);
}
/** The reason a young animal can't do something yet. */
export const matureIn = (run: RunState) => `You need to mature, ${turnsWord(Math.max(1, turnsToGrow(run)))} away`;
/** The reason an animal still getting over a clash can't try again yet. */
export const recoverIn = (n: number) => `You need to recover, ${turnsWord(n)} away`;
/** The Health a hurt animal needs before big prey (more than a third of its most). */
export const hurtNeed = (run: RunState) => Math.floor(maxHpOf(run) / 3) + 1;
/** Food under this: "Eat anything" goes to the top. */
export const STARVING = 15;
/** The most foods the menu shows. */
export const MENU_MAX = 4;

/** Is this food here, in this season and weather, and is there prey for it? null: not listed. A string: listed, greyed. */
function foodAvail(run: RunState, f: FoodDef): null | { why?: string } {
  const loc = LOCATIONS[run.loc];
  const w = weatherOf(run);
  if (!f.species.includes(run.species)) return null;
  if (f.windfall) return run.windfall?.id === f.windfall && run.windfall.loc === run.loc ? {} : null;
  if ((f.biomes || f.places) && !(f.biomes?.includes(loc.biome) || f.places?.includes(run.loc))) return null;
  if (f.seasons && !f.seasons.includes(seasonOf(run))) return null;
  if (f.weathers && !f.weathers.includes(w)) return null;
  if (f.notIn?.includes(w)) return null;
  if (f.cls === 'grub' && (w === 'frost' || w === 'snow')) return null;
  const deer = run.world.deer[run.loc];
  const small = run.world.mouse[run.loc];
  switch (f.hunt) {
    case 'pack': case 'test': case 'stalk':
      return deer < 1 ? { why: 'No deer here' } : {};
    case 'ambush':
      return deer < 1 && !loc.adj.some((id) => run.world.deer[id] >= 1) ? { why: 'No deer near the water' } : {};
    case 'voles': case 'dive': case 'perch':
      return f.windfall || small >= 0.8 ? {} : { why: 'Nothing here' };
    case 'stoop': {
      if (loc.cover <= 2) return {};
      // 2.2.0 (his test note): say why and where to go, not just "Needs open ground" cut short on a phone
      const open = loc.adj.find((id) => LOCATIONS[id].cover <= 2);
      return { why: open ? `Needs open ground · ${LOCATIONS[open].name} is open` : 'Needs open ground · find some' };
    }
    case 'kill':
      return run.kill?.loc === run.loc ? {} : null;
    default: break;
  }
  if (f.id === 'reeat') {
    if (loc.cover < 2) return null;
    const wait = run.reeat === undefined ? 0 : 3 - (run.age - run.reeat);
    return wait > 0 ? { why: `Again in ${wait} turn${wait === 1 ? '' : 's'}` } : {};
  }
  return {};
}

/** How much a food gives here and now, before the roll's spread. */
function foodYield(run: RunState, f: FoodDef): number {
  let food = f.food;
  if (f.stock) food *= 0.4 + 0.6 * Math.min(run.world.food[run.loc], 5) / 5;
  if (f.id === 'seed_heads' && run.loc === 'clover_field') food *= 1.15;
  const w = weatherOf(run);
  const grassy = f.cls === 'seed' || f.cls === 'grass';
  if (w === 'rain') { if (grassy) food *= 0.8; if (f.cls === 'grub') food *= 1.5; }
  if (w === 'cold') { if (PLANT.has(f.cls)) food *= 0.8; if (f.cls === 'grub') food *= 0.5; }
  if (w === 'snow' && grassy && f.id !== 'paw_snow') food *= 0.5;
  if (w === 'warm') { if (f.cls === 'water' || f.cls === 'grub') food *= 1.2; }
  // 2.2.0: Sentinel grazes with its head up; with Rally Howl the pack eats first
  if (sig(run, 'sentinel') && f.cls === 'grass') food -= SENTINEL_GRAZE;
  if (sig(run, 'rally_howl') && (f.hunt === 'pack' || f.hunt === 'test') && run.rallied) food -= RALLY_FOOD;
  return Math.max(1, Math.round(food));
}

/** What a food costs in Energy here and now. */
function foodEnergy(run: RunState, f: FoodDef): number {
  let e = f.energy;
  if (f.stock && f.id !== PICK_AT.id) e += foragingCost(run.world.food[run.loc]) - 4;
  if (f.hunt === 'pack') e += moveExtra(run);
  if (weatherOf(run) === 'cold' && f.id !== PICK_AT.id && !hasTrait(run, 'thick_coat')) e += 2;
  return e;
}

/** How exposed a food leaves you. A deer grazing in the open with a big herd has many eyes. */
function foodExposure(run: RunState, f: FoodDef): Exposure {
  if (f.id === 'graze_open' && run.herd >= 6) return 'normal';
  return f.exposure;
}

/** The contest a hunt rolls: your side, the prey's, and its name. */
function huntContest(run: RunState, f: FoodDef): { a: number; d: number; label: string } | null {
  const st = (s: Stat) => effStat(run, s);
  const w = weatherOf(run);
  const cover = LOCATIONS[run.loc].cover;
  const track = run.trackBonus ? 1 : 0;
  let a: number;
  let d: number;
  let label = 'Hunt';
  switch (f.hunt) {
    case 'pack': case 'test':
      a = Math.floor((st('mobility') + st('strength')) / 2) + (st('senses') >= 8 ? 1 : 0) + track + (f.hunt === 'test' ? 2 : 0);
      d = 6;
      if (w === 'snow') a += 1;
      break;
    case 'hare': a = st('mobility'); d = 6; label = 'Chase'; break;
    case 'voles':
      a = st('mobility') + 1; d = 3;
      if (w === 'snow' && st('senses') < 8) a -= 1;
      break;
    case 'stalk': case 'ambush':
      a = Math.floor((st('senses') + st('strength')) / 2) + Math.floor(cover / 2) + track + (f.hunt === 'ambush' ? 1 : 0);
      d = 7; label = f.hunt === 'stalk' ? 'Stalk' : 'Ambush';
      if (w === 'mist') a += 1;
      if (w === 'snow') a += 1;
      if (f.hunt === 'ambush' && w === 'warm') a += 1;
      break;
    case 'calf': a = Math.floor((st('senses') + st('strength')) / 2) + Math.floor(cover / 2); d = 7; label = 'Calf'; break;
    case 'dive': {
      const open = cover <= 2 ? 1 : cover >= 4 ? -1 : 0;
      a = Math.floor((st('senses') + st('mobility')) / 2) + open + track + (f.windfall ? 2 : 0);
      d = 4 + (seasonOf(run) === 3 ? 1 : 0); label = 'Dive';
      if (w === 'snow' || w === 'rain') a -= 1;
      break;
    }
    case 'stoop': a = Math.floor((st('mobility') + st('strength')) / 2) + track; d = 7; label = 'Stoop'; break;
    case 'perch': a = st('senses'); d = 5; label = 'Perch'; break;
    case 'nest': a = st('mobility'); d = 4; label = 'Raid'; break;
    default: return null;
  }
  // scent washes away in the rain for anything that hunts on the ground
  if (w === 'rain' && isHunter(run.species)) a -= 1;
  // hurt or old, every hunt is harder
  if (isHurt(run)) a -= 1;
  if (stageOf(run) === 'elder') a -= 1;
  // 2.2.0 signatures
  if (sig(run, 'ghost_stripes')) {
    if ((f.hunt === 'stalk' || f.hunt === 'ambush') && cover >= 3) a += GHOST_COVER;
    if (cover <= 1) a -= 1;
  }
  if (sig(run, 'rally_howl') && run.rallied && (f.hunt === 'pack' || f.hunt === 'test')) a += RALLY_HUNT;
  return { a, d, label };
}

/** Turn a food into its menu line. */
function foodOption(run: RunState, f: FoodDef, why?: string): FoodOption {
  const c = huntContest(run, f);
  const energy = foodEnergy(run, f);
  const o: FoodOption = {
    id: f.id, label: f.act ?? f.label, food: foodYield(run, f), energy, exposure: foodExposure(run, f), note: f.note,
    repeat: f.repeat, sprite: f.sprite, kind: f.kind,
  };
  if (c && run.showOdds) o.odds = clamp(50 + 8 * (c.a - c.d), 5, 95);
  const stage = stageOf(run);
  let dis = why;
  if (!dis && f.big && stage === 'juvenile') dis = matureIn(run);
  if (!dis && f.big && isHurt(run)) dis = needs(hurtNeed(run), 'Health');
  if (!dis && energy > Math.max(0, run.energy) && energy > 3) dis = needs(energy, 'Energy');
  if (dis) o.disabled = dis;
  return o;
}

/**
 * The fallback food: "Make do with scraps" only where food really is scarce (the place is picked bare, or none of
 * this animal's own food is here), otherwise "Take a quick bite" (2.1.0, his test note: scraps in Clover Field).
 */
export function pickAtFor(run: RunState): FoodDef {
  const ownFood = FOODS.some((f) => { const a = foodAvail(run, f); return !!a && !a.why; });
  return run.world.food[run.loc] < 1 || !ownFood ? PICK_AT : QUICK_BITE;
}

/**
 * Every food this animal could eat right now, as menu lines: at most MENU_MAX, your last pick first, then by Food.
 * Starving puts "Eat anything" on top; a list with fewer than two gets the fallback (a quick bite, or scraps where food is scarce); low on Energy, one
 * food of 3 Energy or less is always there.
 */
export function foodMenu(run: RunState): FoodOption[] {
  if (run.species === 'mayfly') return [];
  let all = FOODS.map((f) => ({ f, a: foodAvail(run, f) })).filter((x) => x.a).map((x) => foodOption(run, x.f, x.a!.why));
  const plantEater = !isHunter(run.species) && !isFlyer(run.species);
  // a plant eater always has a second, poorer choice: pick at what is here
  if (plantEater && all.filter((o) => !o.disabled).length < 2) all.push(foodOption(run, pickAtFor(run)));
  all.sort((x, y) => (x.disabled ? 1 : 0) - (y.disabled ? 1 : 0) || y.food - x.food);
  const last = all.findIndex((o) => o.id === run.lastFood);
  if (last > 0) all.unshift(...all.splice(last, 1));
  if (last >= 0) all[0].again = true;
  if (run.satiety < STARVING) all.unshift(foodOption(run, EAT_ANYTHING));
  let shown = all.slice(0, MENU_MAX);
  // always something cheap to eat when Energy is low
  if (run.energy < LOW_ENERGY && !shown.some((o) => !o.disabled && o.energy <= 3)) {
    const cheap = all.find((o) => !o.disabled && o.energy <= 3) ?? (plantEater ? foodOption(run, pickAtFor(run)) : undefined);
    if (cheap) shown = [...shown.filter((o) => o.id !== cheap.id).slice(0, MENU_MAX - 1), cheap];
  }
  return shown;
}

/** The food behind an id: the table's, or one of the two the menu adds itself. */
export function foodDef(id: string): FoodDef | undefined {
  return FOOD_BY_ID[id] ?? (id === PICK_AT.id ? PICK_AT : id === EAT_ANYTHING.id ? EAT_ANYTHING : undefined);
}

/** A meal's words, from how much it gave against what the food gives at its best. */
function mealWords(got: number, f: FoodDef): string {
  const share = got / f.food;
  return share >= 0.85 ? 'You eat well' : share >= 0.55 ? 'A fair meal' : 'Slim pickings';
}

/** Eat one food from the menu (2.1.0). */
function eatFood(run: RunState, id: string) {
  const f = id === PICK_AT.id ? pickAtFor(run) : foodDef(id)!;
  let energy = foodEnergy(run, f);
  const exp = foodExposure(run, f);
  if (f.id !== EAT_ANYTHING.id) run.lastFood = f.id;
  const c = huntContest(run, f);
  if (!c) {
    // plants, grubs and the like: no contest, a share of what is here
    let gain = foodYield(run, f) * (0.8 + 0.4 * spreadRoll(run, 'Food found'));
    if (f.stock && run.world.food[run.loc] < 0.5) gain = Math.min(gain, 4 + spreadRoll(run, 'Scraps found') * 3);
    gain = Math.round(gain);
    const ate = eat(run, gain, f.id === 'hazel' || f.id === 'wf_hazel' ? 2 : 1);
    if (f.stock) {
      const take = (FORAGE_TAKE[run.species] ?? 1.2) * (f.kind === 'rich' ? 1.5 : 1);
      run.world.food[run.loc] = Math.max(0, run.world.food[run.loc] - take);
    }
    energyCost(run, energy);
    let extra = '';
    if (f.id === 'acorns') { const h = heal(run, 1); if (h) extra = `, Health +${h}`; }
    if (f.id === 'reeat') run.reeat = run.age;
    const words = f.id === 'anything' ? 'You eat whatever you can find'
      : f.id === 'reeat' ? 'You curl up in your hollow and eat your soft droppings, to get the last goodness out of your food'
      : f === PICK_AT ? 'You make do with scraps'
      : f === QUICK_BITE ? 'You take a quick bite'
      // 2.2.4: the feed and the log already name the meal (the button's words), so the line starts with how it went
      : mealWords(gain, f);
    sayMeal(run, `${words}${f.windfall ? ' (a windfall!)' : ''}. ${ate.sum}${extra}, Energy -${energy}.`, ate);
    if (f.id === 'anything' && chanceRoll(run, 0.1, 'Sick from bad food')) {
      run.hp -= 2;
      envHit(run, 'Bad food', 'sickness', 2);
      say(run, 'It was bad. You feel sick. -2 Health.');
      if (run.hp <= 0) die(run, 'You ate something bad.');
    }
    if (exp === 'high') say(run, 'You are out in the open while you eat.');
    return;
  }
  run.trackBonus = false;
  if (f.hunt === 'kill') {
    const ate = eat(run, f.food);
    energyCost(run, energy);
    sayMeal(run, `You go back to the kill and eat again. ${ate.sum}, Energy -${energy}.`, ate);
    delete run.kill;
    return;
  }
  const r = clash(run, c.a, c.d, c.label);
  // 2.2.0: a stalk or ambush is a Ghost Stripes use; awakened, a miss costs half the Energy
  const ghostHunt = sig(run, 'ghost_stripes') && (f.hunt === 'stalk' || f.hunt === 'ambush');
  if (ghostHunt) useTrait(run, 'ghost_stripes');
  if (ghostHunt && LOCATIONS[run.loc].cover >= 3) sigSay(run, 'ghost_stripes', `the cover hides you, +${GHOST_COVER} on the hunt.`);
  if (!r.ok && ghostHunt && sig2(run, 'ghost_stripes')) {
    energy = Math.ceil(energy / 2);
    sigSay(run, 'ghost_stripes', 'the miss costs half the Energy.');
  }
  energyCost(run, energy);
  // the pack-mate the howl rallied joins this hunt, and then goes back to the pack
  const rallyJoined = !!run.rallied && (f.hunt === 'pack' || f.hunt === 'test');
  if (rallyJoined) {
    delete run.rallied;
    sigSay(run, 'rally_howl', `a pack-mate runs with you, +${RALLY_HUNT} on the hunt.`);
  }
  const deerKill = () => {
    run.world.deer[run.loc] = Math.max(0, run.world.deer[run.loc] - 1);
    addFam(run, 'deer', 20, 'ate it');
    run.kill = { loc: run.loc, left: 3 };
  };
  if (r.ok) {
    let food = f.food;
    if (f.hunt === 'dive' && !f.windfall) food = foodYield(run, f);
    if (sig(run, 'rally_howl') && (f.hunt === 'pack' || f.hunt === 'test') && rallyJoined) food = Math.max(1, food - RALLY_FOOD);
    const ate = eat(run, food);
    let line = '';
    switch (f.hunt) {
      case 'pack': run.standing += 1.3; deerKill(); line = 'You bring down a deer. The pack sees what you can do.'; break;
      case 'test': run.standing += 1.3; deerKill(); line = 'You run the herd until a weak one falls behind, and take it.'; break;
      case 'hare': line = 'You run the hare down in a burst of speed.'; break;
      case 'voles': run.world.mouse[run.loc] = Math.max(0.3, run.world.mouse[run.loc] - 0.5); addFam(run, 'mouse', 20, 'ate it'); line = 'A quick snack.'; break;
      case 'stalk': deerKill(); line = 'You creep close and spring. The deer is yours.'; break;
      case 'ambush': deerKill(); line = 'A deer lowers its head to drink, and you are on it.'; break;
      case 'calf': run.kill = { loc: run.loc, left: 3 }; line = 'You cut a calf away from its mother and take it.'; break;
      case 'dive':
        run.world.mouse[run.loc] = Math.max(0.3, run.world.mouse[run.loc] - 0.5);
        addFam(run, 'mouse', 20, 'ate it');
        line = `You drop out of the sky and come up with a vole${f.windfall ? ', and another, and another' : ''}.`;
        break;
      case 'stoop': line = 'You fold your wings and fall like a stone. The hare never sees you.'; break;
      case 'perch': line = 'You wait on a branch, still as bark, and drop on a mouse below.'; break;
      case 'nest': run.raided = true; line = 'You tear a songbird nest open. The crows have seen you.'; break;
      default: break;
    }
    sayMeal(run, `${line} ${ate.sum}, Energy -${energy}.`, ate);
    return;
  }
  switch (f.hunt) {
    case 'pack':
      say(run, `The deer bolts. The hunt fails. Energy -${energy}.`);
      if (chanceRoll(run, 0.35, 'Kicked by the deer')) {
        run.hp -= 2;
        say(run, 'A hoof catches you. -2 Health.');
        if (run.hp <= 0) die(run, 'A deer\'s kick killed you.');
      }
      break;
    case 'calf':
      run.hp -= 3;
      envHit(run, 'The moose charges', 'charge', 3);
      say(run, `The mother moose drives you off. -3 Health, Energy -${energy}.`);
      if (run.hp <= 0) die(run, 'A mother moose killed you.');
      break;
    case 'stoop':
      say(run, `The hare jinks at the last moment. Energy -${energy}.`);
      if (chanceRoll(run, 0.3, 'Hard landing')) {
        run.hp -= 1;
        envHit(run, 'Hard landing', 'landing', 1);
        say(run, 'You hit the ground hard. -1 Health.');
        if (run.hp <= 0) die(run, 'You hit the ground too hard.');
      }
      break;
    case 'nest': run.raided = true; say(run, `The parents mob you off the nest. The crows have seen you. Energy -${energy}.`); break;
    case 'stalk': say(run, `A twig snaps. The deer is gone before you spring. Energy -${energy}.`); break;
    case 'dive': say(run, `You drop, but it is under a tussock before your talons close. Energy -${energy}.`); break;
    default: say(run, `It gets away. Energy -${energy}.`); break;
  }
}

// ---------- 2.1.0: the rest menu ----------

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
function restTurn(run: RunState, kind: RestKind) {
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
  // a chase after a hide or warning that failed rolls like a bolt, but it is not the player's Bolt (2.2.0)
  const p = threatParamsBase(run, resp === 'chase' ? 'bolt' : resp, pred, warned);
  const a = p.a + signatureEdge(run, resp, pred);
  return caught && resp !== 'bolt' ? { ...p, a: a - CAUGHT_PENALTY } : { ...p, a };
}

/** 2.2.0: what a signature mutation adds to a threat response, or takes away. */
function signatureEdge(run: RunState, resp: string, pred: PredatorDef): number {
  let n = 0;
  if (resp === 'bolt' && sig2(run, 'burrow_dash')) n += 1;
  if (resp === 'bolt' && sig(run, 'round_belly') && (run.fat ?? 0) >= 20) n -= 1;
  if (resp === 'warn' && sig2(run, 'sentinel')) n += 1;
  if (resp === 'bolt' && sig(run, 'razor_talons')) n -= RAZOR_BOLT;
  if (resp === 'fight' && sig(run, 'razor_talons')) n += pred.id === 'rival_hawk' ? RAZOR_RIVAL : pred.id === 'crows' ? 1 : 0;
  if (resp === 'fight' && sig(run, 'broad_antlers') && run.species === 'moose' && pred.id === 'wolf') n += 1;
  return n;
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
    // a hawk takes to the air: nothing on the ground can follow, and cover does nothing for it (1.18)
    case 'bolt': return isFlyer(run.species)
      ? { a: effStat(run, 'mobility') + (AMBIENT.has(pred.id) ? 0 : 2) + zig, d: pred.mobility, label: 'Mobility' }
      : { a: effStat(run, 'mobility') + Math.floor(cover / 2) + zig, d: pred.mobility, label: 'Mobility' };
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
    if (isFlyer(run.species)) {
      const rival = pred.id === 'rival_hawk';
      const BOLT = rival ? 'Break away' : pred.id === 'crows' ? 'Outfly them' : 'Take to the air';
      const FIGHT = rival ? 'Lock talons in the air' : pred.id === 'crows' ? 'Turn on them' : 'Strike with your talons';
      if (canRun) acts.push({ id: 'bolt', label: BOLT, hint: odds('bolt', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      acts.push({ id: 'fight', label: FIGHT, hint: odds('fight', pred) });
      if (rival) acts.push({ id: 'submit', label: 'Give way', hint: 'Drop your catch and leave it the sky. Food -10.' });
      return acts;
    }
    if (isHunter(run.species)) {
      const tiger = run.species === 'tiger';
      const submitHint = !tiger ? 'Costs a little rank.'
        : pred.id === 'rival_tiger' ? 'Give up this place as your territory.' : 'Leave your kill to them. Food -15.';
      acts.push({ id: 'fight', label: 'Stand your ground', hint: odds('fight', pred) });
      acts.push({ id: 'submit', label: tiger ? 'Give way' : 'Back down', hint: submitHint });
      if (canRun) acts.push({ id: 'bolt', label: 'Slip away', hint: odds('bolt', pred), disabled: tired ? needs(10, 'Energy') : undefined });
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
        hint: odds('bolt', pred), disabled: tired ? needs(10, 'Energy') : undefined,
      });
    }
    if (run.species === 'deer') {
      acts.push({ id: 'fight', label: 'Stand and fight', hint: odds('fight', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      acts.push({ id: 'warn', label: 'Call a warning to the herd', hint: odds('warn', pred) });
    }
    if (run.species === 'moose') {
      acts.push({ id: 'fight', label: 'Stand and kick', hint: odds('fight', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      if (canRun && loc.biome === 'river') {
        acts.push({ id: 'swim', label: 'Swim the river', hint: odds('swim', pred), disabled: tired ? needs(10, 'Energy') : undefined });
      }
    }
    if (run.species !== 'mayfly') acts.push({ id: 'risky', label: 'Keep eating (risky)', hint: odds('risky', pred) });
    return acts;
  }

  // out of Energy: you can still feed, but every turn begun on empty costs Health, more each time (see beginTurn)
  const exhausted = run.energy <= 0;
  const onEmpty = exhausted ? ' Out of Energy: rest, or lose Health.' : '';

  // 2.1.0: one eat button that flips to the foods here, and one Rest button that flips to its three lengths
  if (ev?.id === 'carcass') acts.push({ id: 'scavenge', label: 'Feast on the carcass', hint: 'Safe. Big meal.' });
  if (ev?.id === 'stir' && run.sleep) {
    acts.push({ id: 'sleep_on', label: 'Keep sleeping', hint: `${run.sleep.left} more turn${run.sleep.left === 1 ? '' : 's'} of deep sleep. The hunter next door may not come.` });
    acts.push({ id: 'wake', label: 'Wake and watch', hint: 'The sleep ends. You lift your head and keep watch this turn.' });
  }
  if (run.species !== 'mayfly') {
    const foods = foodMenu(run);
    const full = run.satiety >= FOOD_FULL;
    const ok = foods.filter((o) => !o.disabled);
    const word = EAT_LABEL[run.species] ?? 'Eat';
    const best = ok[0];
    acts.push({
      id: 'eat', label: word, foods,
      hint: (ok.length ? `${ok.length} food${ok.length === 1 ? '' : 's'} here.${best ? ` Best: ${best.label} (Food +${best.food}).` : ''}` : 'Nothing you can eat here right now.') + onEmpty,
      disabled: ok.length ? undefined : (foods[0]?.disabled ?? 'Nothing to eat here'),
      menuNote: full ? (run.species === 'dormouse' ? 'You are full. Eating more stores Fat.' : 'You are full: food past 100 is wasted.') : undefined,
    });
    const last = foods.find((o) => o.again && !o.disabled);
    const lastDef = last ? foodDef(last.id) : undefined;
    if (last && lastDef) {
      acts.push({
        id: 'eat_again', target: last.id, label: last.label,
        hint: `Food about +${last.food}, Energy -${last.energy}.${last.odds !== undefined ? ` ${last.odds}% chance.` : ''}${onEmpty}`,
      });
    }
  }
  if (isFlyer(run.species)) {
    acts.push({
      id: 'soar', label: run.aloft ? 'Keep soaring' : 'Soar on rising air',
      hint: 'Rise up to see hunters and prey around. Better hunt next round.',
      disabled: run.energy < SOAR_ENERGY + 3 ? needs(SOAR_ENERGY + 3, 'Energy') : undefined,
    });
  }
  const rests = restMenu(run);
  acts.push({
    id: 'rest', label: 'Rest', rests: rests.length > 1 ? rests : undefined,
    hint: exhausted ? 'Recover Energy and stop losing Health' : rests.length > 1 ? 'Nap, rest or sleep deep' : 'Recover Energy and a little Health',
  });

  const tooTiredToMove = run.energy < 8;
  // a mouse sees which places have cover for a nest, so where to raise a litter is never a guess
  const nestNote = (id: string) => (run.species === 'mouse' && run.litters < 2
    ? (LOCATIONS[id].cover >= NEST_COVER ? 'Cover: can nest' : 'Open: no nest')
    : run.species === 'tiger' && (run.territory ?? []).includes(id) ? 'Your territory'
    : run.species === 'mayfly' && LOCATIONS[id].biome === 'river' ? 'River: the swarm' : undefined);
  const moves = reachFrom(run.species, run.loc).map((id) => ({
    id, label: LOCATIONS[id].name,
    // a hawk sees which places are high enough to nest in, and which are two paths off in one flight
    note: isFlyer(run.species)
      ? [loc.adj.includes(id) ? '' : '2 paths, one flight', run.litters < 1 && !run.nest && highPlace(id) ? 'High: can nest' : ''].filter(Boolean).join(' · ') || undefined
      : nestNote(id),
  }));
  if (run.species === 'deer') {
    const step = pathStep(run.loc, GLEN);
    // 2.1.0: only the leader leads. Below rank 1 you follow, and the herd keeps its own pace (Akshay's call)
    const leads = run.rank <= 1;
    if (step.next) {
      // 2.1.0: when you can see danger on the next step, the button flips to a warning and a way round (Adam's note)
      const round = leadRoute(run);
      acts.push({
        id: leads ? 'lead' : 'follow',
        label: leads ? 'Lead the herd toward the Glen' : 'Follow the herd toward the Glen',
        hint: round
          ? `Danger seen at ${LOCATIONS[step.next].name}, the next step`
          : `${step.dist} step${step.dist === 1 ? '' : 's'} away${leads ? '. The herd trusts your lead' : '. The herd keeps its own pace'}`,
        disabled: tooTiredToMove ? needs(8, 'Energy') : undefined,
        targets: round ? [
          { id: step.next, label: `${leads ? 'Lead' : 'Follow'} on to ${LOCATIONS[step.next].name}`, note: `${round.foe} there` },
          ...(round.alt ? [{ id: round.alt, label: leads ? `Lead them round by ${LOCATIONS[round.alt].name}` : `Warn them and go round by ${LOCATIONS[round.alt].name}`, note: `Safer${round.extra ? `, ${round.extra} step${round.extra === 1 ? '' : 's'} longer` : ''} · builds rank` }] : []),
        ] : undefined,
        menuNote: round ? `${round.foe} at ${LOCATIONS[step.next].name}, your next step to the Glen.${round.alt ? ` You can ${leads ? 'take the herd round' : 'warn them and go round'} by ${LOCATIONS[round.alt].name}.` : ' There is no safe way round from here.'}` : undefined,
      });
    } else if (leads) {
      acts.push({ id: 'settle', label: 'Settle the herd', hint: run.herd >= 6 ? 'You are home' : 'Too few herd-mates', disabled: run.herd >= 6 ? undefined : needs(6, 'herd-mates') });
    }
  }
  acts.push({
    id: 'travel', label: isFlyer(run.species) ? 'Fly' : 'Travel',
    hint: run.nest ? (run.species === 'mouse' ? 'Leaving abandons the nest'
      : run.species === 'hawk' ? 'Your chicks wait in the nest. A rival may raid it while you are away.'
      : 'Your young stay hidden here. Come back to feed them.')
      : run.species === 'moose' ? 'Move to a neighbouring place. Your size costs 2 more Energy.'
      : isFlyer(run.species) ? `Fly next door, or up to ${FLY_RANGE} paths away in one flight (more Energy).` : 'Move to a neighbouring place',
    targets: moves, disabled: tooTiredToMove ? needs(8, 'Energy') : undefined,
  });

  // 2.0: one turn of nursing is its own tap; the turns left to weaning are an option of their own
  function nurseAll(label: string, _until: string, disabled: string | undefined) {
    const n = run.nest!;
    if (n.turnsLeft < 2) return;
    acts.push({
      id: NURSE_ALL, label: `${label} (${n.turnsLeft} turns)`,
      hint: 'Only a threat stops it.',
      disabled,
    });
  }
  if (run.species === 'mouse') {
    if (run.nest) {
      acts.push({ id: 'nurse', label: `Nurse the litter (${run.nest.turnsLeft} turn${run.nest.turnsLeft === 1 ? '' : 's'} to wean)`, hint: `${run.nest.pups} pup${run.nest.pups === 1 ? '' : 's'}. Costs ${NURSE_ENERGY} Energy.`, disabled: run.nest.loc !== run.loc ? 'Not at the nest' : undefined });
      nurseAll('Nurse until weaned', 'Nurse until weaned', run.nest.loc !== run.loc ? 'Not at the nest' : undefined);
    } else {
      // each reason says what to do about it, so a greyed-out nest is never a puzzle
      let why: string | undefined;
      let hint = `Mating needs: well fed, rested and under cover. Then nurse ${NEST_TURNS} turns at the nest. Raise two litters to win.`;
      if (stage === 'juvenile') {
        why = matureIn(run);
        hint = `A mouse can nest once it is grown, from turn ${SPECIES.mouse.adultAt + upkeepOf(run.species, run.stats).growUp + 1}.`;
      } else if (loc.cover < NEST_COVER) {
        const near = coverNear(run);
        // the button itself says what is missing and where to find it, not only that this place is wrong
        why = near.length ? `Needs cover · ${near[0]} is next door` : 'Needs cover · travel to find some';
        hint = near.length ? `Cover needed. Nearest cover in ${near.join(' or ')}.` : 'Cover needed. Try Clover Field or Birch Edge.';
      } else if (run.satiety < 35) {
        why = needs(35, 'Food');
        hint = 'A mouse needs 35 Food to raise a litter. Eat first.';
      } else if (run.energy < 15) {
        why = needs(15, 'Energy');
        hint = `A mouse needs 15 Energy to build a nest, which costs ${NEST_ENERGY} Energy. Rest first.`;
      }
      acts.push({ id: 'breed', label: run.mateCall ? 'Join the calling mate and nest' : 'Find a mate and nest', hint, disabled: why });
    }
  }
  // ---- the five 1.12 species ----
  const nurseBtn = (young: string) => {
    const n = run.nest!;
    const away = n.loc !== run.loc ? `Not with the ${young} · they are at ${LOCATIONS[n.loc].name}` : undefined;
    acts.push({
      id: 'nurse', label: `Feed the ${young} (${n.turnsLeft} turn${n.turnsLeft === 1 ? '' : 's'} to go)`,
      hint: `${n.pups} ${young}. Costs ${NURSE_ENERGY} Energy.`,
      disabled: away,
    });
    nurseAll(`Feed the ${young} until weaned`, `the ${young} are weaned`, away);
  };
  if (run.species === 'hare' && run.litters < 1) {
    if (run.nest) nurseBtn('leverets');
    else {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.satiety < 50) why = needs(50, 'Food');
      else if (run.energy < 15) why = needs(15, 'Energy');
      acts.push({
        id: 'breed', label: run.mateCall ? 'Join the boxing jack and mate' : 'Find a mate',
        hint: `Mating needs: well fed and rested. Leverets are born anywhere and hide while you roam. Come back to feed them ${hareNurseTurns(run)} times.`,
        disabled: why,
      });
    }
  }
  if (run.species === 'hawk' && run.litters < 1) {
    if (run.nest) {
      const n = run.nest;
      acts.push({
        id: 'nurse', label: `Feed the chicks (${n.turnsLeft} turn${n.turnsLeft === 1 ? '' : 's'} to fledge)`,
        hint: `${n.pups} chick${n.pups === 1 ? '' : 's'}. You share your catch: Food -${HAWK_FEED_FOOD}, Energy -${NURSE_ENERGY}.`,
        disabled: n.loc !== run.loc ? `Not at the nest · it is at ${LOCATIONS[n.loc].name}`
          : run.satiety < HAWK_FEED_FOOD + 4 ? `${needs(HAWK_FEED_FOOD + 4, 'Food')} to share · hunt first` : undefined,
      });
      nurseAll('Feed the chicks until they fledge', 'Feed until fledged',
        n.loc !== run.loc ? 'Not at the nest' : run.satiety < HAWK_FEED_FOOD + 4 ? `${needs(HAWK_FEED_FOOD + 4, 'Food')} to share · hunt first` : undefined);
    } else {
      let why: string | undefined;
      const highNear = reachFrom(run.species, run.loc).filter(highPlace).map((id) => LOCATIONS[id].name);
      if (stage === 'juvenile') why = matureIn(run);
      else if (!HAWK_NEST_SEASONS.includes(season)) why = 'Only in spring or summer';
      else if (!highPlace(run.loc)) why = highNear.length ? `Needs a tall tree or crag · ${highNear[0]}` : 'Needs a tall tree or crag';
      else if (run.satiety < HAWK_NEST_FOOD) why = needs(HAWK_NEST_FOOD, 'Food');
      else if (run.energy < HAWK_NEST_ENERGY) why = needs(HAWK_NEST_ENERGY, 'Energy');
      acts.push({
        id: 'breed', label: run.mateCall ? 'Join the dancing hawk and nest' : 'Find a mate and build a nest',
        hint: `In summers or springs, hawks build their nests high. Forests or highlands are ideal choices. Nesting hawks need to be well fed and rested for nursing ${HAWK_NURSE_TURNS} turns.`,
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
      else if (stage === 'juvenile') why = matureIn(run);
      else if (run.energy < 10) why = needs(10, 'Energy');
      acts.push({
        id: 'mark', label: 'Mark this place as your territory',
        hint: 'Claim this place as yours. Rival tigers may come to test you.', disabled: why,
      });
    }
    if (run.litters < MATE_NEED) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (terr.length < TERRITORY_NEED) why = 'Mark a territory first';
      else if (!terr.includes(run.loc)) why = 'Go to your territory';
      else if (run.cooldown > 0) why = `No mate near yet (${run.cooldown})`;
      else if (run.satiety < 50) why = needs(50, 'Food');
      else if (run.energy < 20) why = needs(20, 'Energy');
      acts.push({
        id: 'mate', label: `Find a mate (${run.litters}/${MATE_NEED})`,
        hint: 'Mating needs: well fed and rested. Mates often refuse calls. Mating and being refused both cost Energy.',
        disabled: why,
      });
    }
  }
  if (run.species === 'moose') {
    let why: string | undefined;
    if (season !== 2) why = 'Only in autumn';
    else if (stage === 'juvenile') why = matureIn(run);
    else if (run.cooldown > 0) why = recoverIn(run.cooldown);
    else if (run.energy < 20) why = needs(20, 'Energy');
    else if (run.satiety < 40) why = needs(40, 'Food');
    const rival = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
    acts.push({
      id: 'rut', label: `Clash with a rival (Strength ${rival})`,
      hint: `Win ${RUT_NEED} clashes in one autumn. Wins ${run.standing}/${RUT_NEED}.`,
      disabled: why,
    });
  }
  if (run.species === 'mayfly') {
    const river = loc.biome === 'river';
    if (!run.mated) {
      let why: string | undefined;
      if (stage === 'juvenile') why = matureIn(run);
      else if (run.age < duskOf(run)) why = 'The swarm rises at dusk';
      else if (!river) why = 'The swarm is over the river';
      else if (run.energy < 8) why = needs(8, 'Energy');
      acts.push({
        id: 'swarm', label: 'Dance in the swarm', hint: 'Find a mate in the dusk swarm over the river.', disabled: why,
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
    else if (stage === 'juvenile') why = matureIn(run);
    else if (loc.cover < SLEEP_COVER) why = 'Needs thick cover';
    else if (fat < FAT_TO_SLEEP) why = needs(FAT_TO_SLEEP, 'Fat');
    acts.push({
      id: 'hibernate', label: 'Curl up and hibernate',
      hint: `Hibernating burns ${fatPerSleep(run)} Fat each turn.`,
      disabled: why,
    });
  }
  if (run.species === 'deer') {
    const target = run.rank - 1;
    const need = vieNeed(target);
    let why: string | undefined;
    if (run.rank <= 1) why = 'You lead the herd';
    else if (stage === 'juvenile') why = matureIn(run);
    else if (run.cooldown > 0) why = recoverIn(run.cooldown);
    else if (run.energy < 15) why = needs(15, 'Energy');
    else if (run.standing < need) why = "Gain the herd's trust";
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
    else if (stage === 'juvenile') why = matureIn(run);
    else if (run.cooldown > 0) why = recoverIn(run.cooldown);
    else if (run.energy < 20) why = needs(20, 'Energy');
    else if (run.satiety < 30) why = needs(30, 'Food');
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

// ---------- one tap keeps going (2.0; the "a while" shortcut before) ----------

/** Rest stops itself here: well clear of the warnings, not full. */
export const WHILE_TARGET = 60;
/** Eating stops itself here: Food is full (a full meal less the turn's upkeep lands in the 90s). */
export const FOOD_FULL = 90;
/** Food or Energy under this is critical (red): dropping into it stops the repeat, once. */
export const CRITICAL = 20;
/** The most turns one tap can play. */
export const WHILE_MAX = 30;

/** The option that nurses until the young are weaned: Nurse played turn after turn (2.0). One Nurse is one turn. */
export const NURSE_ALL = 'nurse_all';

/**
 * What a tap really plays, and on what (2.1.0). "Seeds again" plays the eat action on the last food; the old
 * one-button actions (Forage, Hunt small prey, Hunt deer, Stalk, Stoop) play their food; Keep sleeping is a deep
 * sleep; a bare Rest is a nap; Nurse until weaned plays Nurse.
 */
export function playedAs(run: RunState, id: string, target?: string): { id: string; target?: string } {
  if (id === NURSE_ALL) return { id: 'nurse' };
  if (id === 'eat_again') return { id: 'eat', target: target ?? run.lastFood };
  if (id === 'sleep_on') return { id: 'rest', target: 'deep' };
  if (id === 'rest') return { id, target: target ?? 'nap' };
  const old = OLD_EAT[id]?.[run.species];
  if (old || (id === 'eat' && !target)) {
    if (target) return { id: 'eat', target };
    // an old button name (saved games, older tests) or a bare Eat: that food if it is on the menu now, else the
    // last food, else the first one that can be eaten
    const ok = foodMenu(run).filter((o) => !o.disabled);
    return { id: 'eat', target: (ok.find((o) => o.id === old) ?? ok.find((o) => o.id === run.lastFood) ?? ok[0])?.id ?? old };
  }
  return { id, target };
}

const METER_NAME = { energy: 'Energy', satiety: 'Food' } as const;

/**
 * One tap keeps these going (2.0; 2.1.0 for food and rest lengths): a food that repeats, from the eat menu or its
 * "again" button; Rest and deep sleep, which play their set turns; Nurse until weaned.
 */
function repeatOf(run: RunState, a: Action): Action['repeat'] | undefined {
  if (a.disabled || run.event?.kind === 'threat') return undefined;
  if (a.id === NURSE_ALL) {
    return { label: run.species === 'mouse' ? 'Nursing' : run.species === 'hawk' ? 'Feeding the chicks' : 'Feeding the young', hint: `${run.species === 'hawk' ? 'Feed until fledged' : 'Nurse until weaned'}. Interrupts if threatened.` };
  }
  if (a.id === 'sleep_on') return { label: 'Sleeping', hint: 'Rest until rested. Interrupts if threatened.' };
  if (a.id === 'eat_again' && a.target && foodDef(a.target)?.repeat) {
    return { label: eatingWord(run, a.target), hint: 'Eat until sated. Interrupts if threatened.' };
  }
  return undefined;
}

function eatingWord(run: RunState, food?: string): string {
  const f = food ? foodDef(food) : undefined;
  return f?.cls === 'hunt' ? 'Hunting' : run.species === 'deer' || run.species === 'hare' ? 'Grazing' : run.species === 'moose' ? 'Browsing' : 'Foraging';
}

export type WhileStop = 'reached' | 'threat' | 'event' | 'new' | 'hurt' | 'warning' | 'loss' | 'stalled' | 'ended' | 'limit' | 'unavailable' | 'grown' | 'paused'
  | 'gone' | 'better' | 'menu' | 'woke' | 'goal';

/**
 * Does this event need the player? A threat or a mate is a choice; a carcass is a new meal to take; a windfall is
 * worth stopping a rest for (a forage already eats it). Anything else (weather, a scent, a small find, mist, a quiet
 * turn) is routine: it shows as a line in the log and never stops the repeat. Since 1.15.
 */
export function needsPlayer(ev: ActiveEvent | null | undefined, actionId?: string): boolean {
  if (!ev) return false;
  if (ev.kind === 'threat' || ev.kind === 'social') return true;
  if (ev.id === 'carcass') return true;
  // 2.1.0: a windfall is a new food on the list, not a card (the repeat stops for it as a better food)
  if (ev.id === 'stir') return true;
  // 2.2.3: your young calling for food stops a meal you keep eating, so you can go and feed them
  if (ev.id === YOUNG_HUNGRY) return true;
  void actionId;
  return false;
}

export interface WhileResult {
  /** The run after the last turn. */
  run: RunState;
  /** The run after each turn, in order; the last one is `run`. Empty if nothing could be done. */
  steps: RunState[];
  stop: WhileStop;
  /** The meter shown first on the summary card. */
  meter: 'energy' | 'satiety';
  /** One line on why it stopped, for the summary card. */
  why: string;
}

/** The condition locks on a menu, so a repeat can tell when getting hurt, growing up or growing old changed it. */
// a locked big prey: young or hurt. The young reason counts down each turn, so it is named by kind, not by its words.
const lockKind = (why?: string) => (!why ? '' : why.startsWith('You need to mature') ? 'young' : / Health$/.test(why) ? 'hurt' : '');
const lockSig = (foods: FoodOption[]) => foods.filter((o) => lockKind(o.disabled)).map((o) => `${o.id}:${lockKind(o.disabled)}`).sort().join('|');

/** Why a food left the list, in one line, from what changed. */
function goneWhy(prev: RunState, run: RunState, food: string): string {
  const f = food === PICK_AT.id ? pickAtFor(prev) : foodDef(food);
  const name = f?.short ?? 'That food';
  const w0 = weatherOf(prev);
  const w1 = weatherOf(run);
  if (w0 !== w1) {
    if (w0 === 'rain') return `The rain stopped. ${name} ${name.endsWith('s') ? 'are' : 'is'} scarce again.`;
    return `The weather turned ${WEATHER[w1].name.toLowerCase()}. No more ${name.toLowerCase()}.`;
  }
  if (seasonOf(prev) !== seasonOf(run)) return `${SEASON_NAMES[seasonOf(run)]} has come. No more ${name.toLowerCase()}.`;
  if (f?.windfall) return `The ${name.toLowerCase()} are finished.`;
  if (f?.hunt === 'kill') return 'Nothing is left of the kill.';
  const why = foodMenu(run).find((o) => o.id === food)?.disabled;
  return why ? `${name}: ${why.toLowerCase()}.` : `No more ${name.toLowerCase()} here.`;
}

/**
 * Keep one choice going turn after turn (2.0; 2.1.0 for foods and rest lengths). Each turn is an ordinary turn.
 *  - A food (the eat action with its food, or its "again" button): until Food is full. It stops for anything that
 *    needs you (see needsPlayer), lost Health, a herd-mate or young lost, Food or Energy dropping under CRITICAL,
 *    the place running out; and since 2.1.0 when the food is gone (season, spell or place), when a better food
 *    appears (once), and when your condition changes the menu.
 *  - Rest (3 turns) plays all three, stopping only for a threat. A deep sleep (5 turns) stops only for a threat or
 *    a stir; pausing one wakes you groggy (wakeEarly).
 *  - Nurse until weaned: until the young are weaned.
 * With `seen`, an event the player has never met also stops a food or nursing repeat, once, so its text can be read.
 * A threat is never answered for you.
 */
export function actWhile(run0: RunState, actionId: string, seen?: (eventId: string) => boolean, target0?: string): WhileResult {
  const { id, target } = playedAs(run0, actionId, target0 ?? getActions(run0).find((a) => a.id === actionId)?.target);
  const steps: RunState[] = [];
  let run = run0;
  const rest = id === 'rest' ? (target as RestKind) : undefined;
  const eating = id === 'eat';
  const meter: 'energy' | 'satiety' = eating ? 'satiety' : 'energy';
  const done = (stop: WhileStop, why: string): WhileResult => ({ run, steps, stop, meter, why });
  const repeats = eating ? !!(target && foodDef(target)?.repeat) : rest ? rest !== 'nap' : id === 'nurse' && actionId === NURSE_ALL;
  if (!repeats) return done('unavailable', 'That cannot be repeated.');
  const turns = rest ? (rest === 'deep' ? (run0.sleep?.left ?? REST_TURNS.deep) : REST_TURNS[rest]) : WHILE_MAX;
  let stalled = 0;
  let better = false;
  const already = eating && run0.satiety >= FOOD_FULL;
  while (steps.length < turns) {
    if (run.ended) return done('ended', run.ended.cause);
    if (eating) {
      const o = getActions(run).find((x) => x.id === 'eat')?.foods?.find((x) => x.id === target);
      if (!o || o.disabled) return steps.length ? done('gone', `Stopped: ${goneWhy(steps.length > 1 ? steps[steps.length - 2] : run0, run, target!)}`) : done('unavailable', 'That cannot be done right now.');
    } else if (rest) {
      const r = getActions(run).find((x) => x.id === 'rest')?.rests?.find((x) => x.id === rest);
      if (steps.length && rest === 'deep' && !run.sleep) return done('reached', 'You wake rested.');
      if (r?.disabled && !(rest === 'deep' && run.sleep)) return done('unavailable', steps.length ? `You can't keep at it: ${r.disabled}.` : `Not now: ${r.disabled}.`);
    } else {
      const a = getActions(run).find((x) => x.id === id);
      if (!a || a.disabled) return done('unavailable', steps.length ? `You can't keep at it: ${a?.disabled ?? 'not now'}.` : 'That cannot be done right now.');
    }
    const prev = run;
    const menu0 = eating ? foodMenu(prev) : [];
    run = act(run, id, target);
    steps.push(run);
    if (run.ended) return done('ended', run.ended.cause);
    const ev = run.event;
    if (ev?.kind === 'threat') return done('threat', `Stopped early: ${ev.name}.`);
    if (rest) {
      if (ev?.id === 'stir') return done('woke', `Stopped: ${ev.text.split('.')[0]}.`);
      if (run.report?.goal?.length) return done('goal', `Stopped early: ${run.report.goal.map((g) => g.line).join(', ')}.`);
      continue;
    }
    // growing up is when a mouse can first nest, so it never plays past it
    if (run.species === 'mouse' && stageOf(prev) === 'juvenile' && stageOf(run) !== 'juvenile' && !run.nest) {
      return done('grown', `Stopped early: you are mature, and can mate. ${nestAdvice(run)}`);
    }
    if (needsPlayer(ev, id)) return done('event', `Stopped early: ${ev!.name}.`);
    // the litter weaned is the end of nursing anyway: say so, and the card still shows the goal stage
    if (id === 'nurse' && prev.nest && !run.nest && run.herd >= prev.herd) {
      return done('reached', run.species === 'mouse' ? 'The litter is weaned.' : run.species === 'hawk' ? 'The chicks have fledged.' : 'The young are weaned.');
    }
    if (run.report?.goal?.length) return done('goal', `Stopped early: ${run.report.goal.map((g) => g.line).join(', ')}.`);
    if (run.hp < prev.hp) {
      const cause = (run.report?.envHits ?? []).map((h) => h.chip).join(', ');
      return done('hurt', `Stopped early: you lost Health${cause ? ` (${cause})` : ''}.`);
    }
    if (run.herd < prev.herd) return done('loss', 'Stopped early: a herd-mate was lost.');
    if (prev.nest && run.nest && run.nest.pups < prev.nest.pups) return done('loss', `Stopped early: a ${run.species === 'hawk' ? 'chick' : 'pup'} was lost.`);
    if (prev.nest && !run.nest) {
      if (id === 'nurse') return done('reached', run.species === 'mouse' ? 'The litter is weaned.' : run.species === 'hawk' ? 'The chicks have fledged.' : 'The young are weaned.');
      return done('loss', 'Stopped early: the nest is lost.');
    }
    // 2.1.0: an event never met before no longer stops it; only a threat or a choice does (Adam's note)
    if (already) return done('reached', `Food is ${Math.round(run.satiety)}.`);
    if (eating && run.satiety >= FOOD_FULL) return done('reached', `Food is full (${Math.round(run.satiety)}).`);
    // Food or Energy dropping into the red asks you once; already in the red when you tapped, it carries on
    for (const m of ['satiety', 'energy'] as const) {
      if (prev[m] >= CRITICAL && run[m] < CRITICAL) {
        return done('warning', `Stopped early: ${METER_NAME[m]} is down to ${Math.max(0, Math.round(run[m]))}.`);
      }
    }
    if (eating) {
      const menu1 = foodMenu(run);
      const mine = menu1.find((o) => o.id === target);
      if (!mine || mine.disabled) return done('gone', `Stopped: ${goneWhy(prev, run, target!)}`);
      if (lockSig(menu0) !== lockSig(menu1)) return done('menu', 'Stopped: your condition changed what you can eat.');
      const richer = menu1.find((o) => !o.disabled && o.id !== target && !menu0.some((p) => p.id === o.id) && o.food > mine.food);
      if (richer && !better) { better = true; return done('better', `Stopped: something better to eat, ${(foodDef(richer.id)?.label ?? richer.label).toLowerCase()}.`); }
      stalled = run.satiety > prev.satiety + 2 ? 0 : stalled + 1;
      if (stalled >= 2) {
        return done('stalled', foodDef(target!)?.cls === 'hunt' ? 'Stopped early: the hunting is poor here.' : 'Stopped early: there is little left to eat here.');
      }
    }
  }
  if (rest === 'rest') return done('reached', 'Rested 3 turns.');
  if (rest === 'deep') return done('reached', 'You wake rested.');
  return done('limit', `${steps.length} turns in a row. Tap again to keep going.`);
}

export const NPC_WIT: Record<number, number> = { 4: 3, 3: 4, 2: 5, 1: 6 };
export function vieNeed(target: number): number {
  return Math.max(0, (5 - target) * 0.5);
}

const CODEX_PREDS = new Set(['hawk', 'fox', 'wolf']);
function codexOf(pred: PredatorDef): CodexId | null {
  // a fight with another hawk teaches you hawks (1.18)
  if (pred.id === 'rival_hawk') return 'hawk';
  return CODEX_PREDS.has(pred.id) ? (pred.id as CodexId) : null;
}

function takeHit(run: RunState, pred: PredatorDef, softer = 0) {
  const dmg = Math.max(1, pred.damage - softer);
  run.hp -= dmg;
  say(run, `The ${pred.name.toLowerCase()} strikes. -${dmg} Health.`);
  // young hidden elsewhere are safe; only a nest you are standing at is caught up in the attack. A hawk's nest is
  // high up, out of the fight.
  if (run.nest && run.nest.loc === run.loc && run.species !== 'hawk') {
    run.nest.pups--;
    say(run, 'A pup is lost in the chaos.');
    if (run.nest.pups <= 0) { run.nest = null; say(run, 'The nest is empty.'); }
  }
  if (run.hp <= 0) {
    if (pred.id === 'rival') die(run, 'A pack-mate killed you in a challenge.');
    else if (pred.id === 'rival_tiger') die(run, 'A rival tiger killed you.');
    else if (pred.id === 'rival_hawk') die(run, 'A rival hawk killed you in the air.', 'hawk');
    else if (pred.id === 'crows') die(run, 'The crows mobbed you until you fell.');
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
  let softer = 0;
  let herdP = 0;
  const wolfOnDeer = run.species === 'deer' && pred.id === 'wolf';

  const chase = () => {
    const p = threatParams(run, 'chase', pred, warned);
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
      const dash = sig(run, 'burrow_dash');
      if (sig2(run, 'burrow_dash')) sigSay(run, 'burrow_dash', '+1 on Bolt for cover.');
      const c = clash(run, p.a, p.d, 'Flee');
      energyCost(run, 10 + moveExtra(run) + (zig ? 4 : 0) + (dash ? BURROW_COST : 0));
      if (c.ok) {
        say(run, isFlyer(run.species) && !AMBIENT.has(pred.id)
          ? `You beat your wings and lift out of the ${pred.name.toLowerCase()}'s reach.`
          : `You break away from the ${pred.name.toLowerCase()}.`);
        if (codex) addFam(run, codex, 15, 'escaped it');
        herdP = 0.25;
        // Burrow Dash: down a burrow, where no hunter finds you next turn (2.2.0)
        if (dash) {
          run.burrowed = true;
          useTrait(run, 'burrow_dash');
          sigSay(run, 'burrow_dash', 'you drop into a burrow. No hunter finds you next turn.');
        }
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
      // Razor Talons: a talon clash with a rival hawk counts, and awakened, a lost one hurts less (2.2.0)
      if (sig(run, 'razor_talons') && pred.id === 'rival_hawk') {
        useTrait(run, 'razor_talons');
        if (sig2(run, 'razor_talons')) softer = 1;
        sigSay(run, 'razor_talons', `+${RAZOR_RIVAL} in the talon clash.`);
      }
      if (sig(run, 'razor_talons') && pred.id === 'crows') sigSay(run, 'razor_talons', '+1 against the crows.');
      if (sig(run, 'broad_antlers') && run.species === 'moose' && pred.id === 'wolf') sigSay(run, 'broad_antlers', '+1 Strength as you kick.');
      if (c.ok) {
        say(run, pred.id === 'crows' ? 'You turn on the crows and scatter them.' : `You drive off the ${pred.name.toLowerCase()}.`);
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
      if (run.species === 'deer' && sig2(run, 'sentinel')) sigSay(run, 'sentinel', '+1 on Call a warning.');
      const c = clash(run, p.a, p.d, 'Warn');
      energyCost(run, 3);
      if (c.ok) {
        say(run, 'Your warning sends the herd away in time.');
        // Sentinel: every herd-mate safe, and double the rank progress (2.2.0)
        const sentinel = run.species === 'deer' && sig(run, 'sentinel');
        if (run.species === 'deer') { run.standing += sentinel ? 2 : 1; if (sentinel) sigSay(run, 'sentinel', 'the whole herd is safe, and they look to you. Rank progress +2.'); else say(run, 'The herd takes note of you.'); }
        if (codex) addFam(run, codex, 4, 'spotted it');
        herdP = sentinel ? 0 : 0.15;
        if (sentinel) useTrait(run, 'sentinel');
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
      if (run.species === 'hawk') {
        gainSatiety(run, -10);
        say(run, `You drop your catch and slide away low over the trees. The other hawk takes ${LOCATIONS[run.loc].name}'s sky for now. Food -10.`);
        break;
      }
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
  if (hit) takeHit(run, pred, softer);
  if (hit && softer && run.hp > 0) sigSay(run, 'razor_talons', 'you lose 1 less Health in the clash.');
  if (!run.ended && wolfOnDeer && run.herd > 1) {
    const p = (hit ? 1 : herdP) * (run.cohesion ? 0.5 : 1) * keep(run);
    if (chanceRoll(run, p, 'Herd-mate dragged down')) {
      run.herd--;
      say(run, 'A herd-mate is dragged down.');
    }
  }
  run.event = null;
}

/** Keep eating through a threat ("Keep eating (risky)"): a share of your usual food, as the old Forage did. */
function forage(run: RunState, mult = 1) {
  const last = run.lastFood ? foodDef(run.lastFood) : undefined;
  const f = last && !last.hunt && foodAvail(run, last) ? last : (FOODS.find((x) => x.kind === 'staple' && x.species.includes(run.species)) ?? PICK_AT);
  const stock = run.world.food[run.loc];
  let gain = foodYield(run, f) * (0.8 + 0.4 * spreadRoll(run, 'Forage yield'));
  if (f.stock && stock < 0.5) gain = 4 + spreadRoll(run, 'Scraps found') * 3;
  gain = Math.round(gain * mult);
  const ate = eat(run, gain);
  if (f.stock) run.world.food[run.loc] = Math.max(0, stock - (FORAGE_TAKE[run.species] ?? 1.5));
  const cost = foragingCost(stock);
  energyCost(run, cost);
  sayMeal(run, `${mealWords(gain, f)}. ${ate.sum}, Energy -${cost}.`, ate);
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

/** A dormouse sleeps from now to spring on its fat. A shallow sleeping place may be dug out by a fox. */
function hibernate(run: RunState) {
  const turns = turnsToSpring(run);
  const loc = LOCATIONS[run.loc];
  const need = turns * fatPerSleep(run);
  say(run, `You curl up at ${loc.name} and sleep. ${turns} turns to spring.`);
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
  // a hawk comes down from a soar for anything but more soaring (1.18)
  const wasAloft = !!run.aloft;
  if (run.aloft && id !== 'soar') delete run.aloft;
  // a deep sleep ends on anything but more deep sleep (2.1.0)
  if (run.sleep && !(id === 'rest' && target === 'deep')) delete run.sleep;
  switch (id) {
    case 'hide': case 'bolt': case 'fight': case 'warn': case 'risky': case 'submit': case 'swim':
      resolveThreat(run, id);
      return;
    case 'eat': eatFood(run, target!); break;
    case 'wake':
      delete run.sleep;
      say(run, 'You lift your head and keep watch.');
      break;
    case 'mark': {
      energyCost(run, 6);
      (run.territory ??= []).push(run.loc);
      const n = run.territory.length;
      say(run, n >= TERRITORY_NEED
        ? `You mark ${loc.name} as your territory. Call for a mate here. Energy -6.`
        : `You mark ${loc.name} as yours (${n}/${TERRITORY_NEED}). Energy -6.`);
      break;
    }
    case 'mate': {
      if (rnd(run) >= MATE_CHANCE) {
        run.cooldown = 1;
        energyCost(run, 6);
        say(run, `You call and call at ${loc.name}, but no mate answers. Energy -6.`);
        break;
      }
      run.litters++;
      run.cooldown = MATE_REST;
      energyCost(run, NEST_ENERGY);
      youngBorn(run, 'cubs', quietCount(run, run.litters, 2, 4));
      say(run, run.litters >= MATE_NEED
        ? `A mate answers at ${loc.name}. ${MATE_NEED} matings: your line carries on here.`
        : `A mate answers your call at ${loc.name} (${run.litters}/${MATE_NEED}), then moves on.`);
      break;
    }
    case 'rut': {
      const d = RUT_STR[Math.min(run.standing, RUT_STR.length - 1)];
      // Broad Antlers: +1 Strength in the rut, and awakened, a lost clash costs 2 Health (2.2.0)
      const antlers = sig(run, 'broad_antlers');
      if (antlers) { useTrait(run, 'broad_antlers'); sigSay(run, 'broad_antlers', '+1 Strength in the rut.'); }
      const c = clash(run, effStat(run, 'strength') + (antlers ? 1 : 0), d, 'Rut');
      energyCost(run, 15);
      if (c.ok) {
        run.standing++;
        say(run, run.standing >= RUT_NEED ? 'The last rival turns away. The autumn is yours.' : `Antlers crash. The rival gives way (${run.standing}/${RUT_NEED}).`);
      } else {
        const lost = sig2(run, 'broad_antlers') ? 2 : 3;
        run.hp -= lost;
        run.cooldown = 2;
        say(run, `The rival drives you back. -${lost} Health.`);
        if (lost === 2) sigSay(run, 'broad_antlers', 'your antlers take the worst of it, 1 less Health lost.');
        if (run.hp <= 0) die(run, 'A rival killed you in the rut.');
      }
      break;
    }
    case 'swarm': {
      // Early Swarm: each dance counts, and awakened it gets +1 (2.2.0)
      if (sig(run, 'early_swarm')) useTrait(run, 'early_swarm');
      if (sig2(run, 'early_swarm')) sigSay(run, 'early_swarm', '+1 on this dance.');
      const c = clash(run, effStat(run, 'mobility') + (sig2(run, 'early_swarm') ? 1 : 0), 6, 'Swarm');
      energyCost(run, 8);
      if (c.ok) {
        run.mated = true;
        say(run, 'In the dancing cloud over the water, you find a mate.');
      } else say(run, 'You rise and fall with the swarm, but find no mate yet. Energy -8.');
      break;
    }
    case 'lay':
      youngBorn(run, 'eggs', quietCount(run, 9, 30, 60) * 50);
      say(run, 'You lay your eggs on the water. Next year they rise from the river.');
      run.ended = { type: 'win', cause: 'Your eggs are on the river.' };
      break;
    case 'hibernate': hibernate(run); break;
    case 'soar': {
      energyCost(run, SOAR_ENERGY);
      run.aloft = true;
      run.trackBonus = true;
      say(run, wasAloft
        ? `You keep circling over ${loc.name}.`
        : `You climb on rising air. Everything that moves at ${loc.name} is in view.`);
      break;
    }
    case 'scavenge': {
      const ate = eat(run, 40);
      run.standing += 0.7;
      energyCost(run, 3);
      sayMeal(run, `You gorge on the carcass. ${ate.sum}, Energy -3.`, ate);
      break;
    }
    case 'rest': restTurn(run, (target as RestKind) ?? 'nap'); break;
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
        const next = pathStep(run.loc, GLEN).next ?? undefined;
        // 2.1.0: a target other than the next step is the way round danger, and leading the herd round it builds rank
        const round = !!target && target !== next && reachFrom(run.species, run.loc).includes(target);
        dest = round ? target : next;
        // following with the herd earns a little trust too, so rising to leader is not only luck (2.1.0)
        if (id === 'lead' || round) { run.cohesion = true; run.standing += 0.5; } else run.standing += 0.25;
        if (round) say(run, id === 'lead' ? 'You steer the herd round the danger. They follow your lead.' : 'You warn the herd and turn aside. They follow you round the danger.');
      }
      if (!dest || !reachFrom(run.species, run.loc).includes(dest)) { say(run, 'There is no path that way.'); break; }
      if (run.nest && run.species === 'mouse') {
        say(run, 'You leave the nest behind. The pups are lost.');
        run.nest = null;
      } else if (run.nest && run.nest.loc === run.loc) {
        say(run, run.species === 'hawk' ? 'You leave the chicks calling in the nest.' : 'You leave the leverets lying still in the grass.');
      }
      if (isFlyer(run.species)) {
        // one flight: cheaper than walking next door, a little more for two paths at once (1.18)
        const far = !loc.adj.includes(dest);
        const cost = (far ? 8 : 5) + moveExtra(run);
        energyCost(run, cost);
        run.loc = dest;
        if (!(run.visited ??= []).includes(dest)) run.visited.push(dest);
        say(run, far ? `You fly high over ${LOCATIONS[pathStep(loc.id, dest).next!].name} and on to ${LOCATIONS[dest].name}. Energy -${cost}.`
          : `You fly on to ${LOCATIONS[dest].name}. Energy -${cost}.`);
        if (stageOf(run) !== 'juvenile' && run.litters < 1 && !run.nest && highPlace(dest) && HAWK_NEST_SEASONS.includes(seasonOf(run))) {
          say(run, 'There are tall trees or crags here, high enough for a nest.');
        }
        break;
      }
      // Broad Antlers snag in the trees (2.2.0)
      const snag = sig(run, 'broad_antlers') && (dest === 'birch_edge' || dest === 'deep_pines') ? ANTLER_SNAG : 0;
      energyCost(run, 6 + moveExtra(run) + (run.species === 'moose' ? 2 : 0) + snag);
      run.loc = dest;
      if (snag) say(run, `Your antlers catch in the branches. Energy -${snag} more.`);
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
      if (run.species === 'hawk') {
        const chicks = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0), 1, 4);
        run.nest = { pups: chicks, turnsLeft: HAWK_NURSE_TURNS, loc: run.loc };
        run.mateCall = false;
        youngBorn(run, 'chicks', chicks);
        energyCost(run, NEST_ENERGY);
        say(run, `You and your mate build a nest high at ${loc.name}. ${chicks} chicks hatch, always hungry.`);
        break;
      }
      if (run.species === 'hare') {
        const lev = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0), 1, 5);
        run.nest = { pups: lev, turnsLeft: hareNurseTurns(run), loc: run.loc };
        run.mateCall = false;
        youngBorn(run, 'leverets', lev);
        energyCost(run, NEST_ENERGY);
        say(run, `You find a mate. ${lev} leverets are born at ${loc.name}, furred and wide-eyed.`);
        break;
      }
      const pups = clamp(2 + (run.satiety >= 70 ? 1 : 0) + (run.mateCall ? 1 : 0) - (seasonOf(run) === 3 ? 1 : 0), 1, 5);
      run.nest = { pups, turnsLeft: NEST_TURNS, loc: run.loc };
      run.mateCall = false;
      youngBorn(run, 'pups', pups);
      energyCost(run, NEST_ENERGY);
      say(run, `You find a mate and nest. ${pups} pups are born.`);
      break;
    }
    case 'nurse': {
      if (!run.nest) break;
      run.nest.turnsLeft--;
      energyCost(run, NURSE_ENERGY);
      if (run.species === 'hawk') {
        gainSatiety(run, -HAWK_FEED_FOOD);
        if (run.nest.turnsLeft <= 0) {
          run.litters++;
          youngWeaned(run, run.nest.pups);
          say(run, `The chicks fledge. ${run.nest.pups} young hawk${run.nest.pups === 1 ? '' : 's'} take${run.nest.pups === 1 ? 's' : ''} to the air.`);
          run.nest = null;
        } else say(run, `You tear your catch into strips for the chicks. Food -${HAWK_FEED_FOOD}, Energy -${NURSE_ENERGY}.`);
        break;
      }
      // Scattered Young: each feed is a use and costs 2 more Energy, the leverets being hidden apart (2.2.0)
      if (run.species === 'hare' && sig(run, 'scattered_young')) { useTrait(run, 'scattered_young'); if (!sig2(run, 'scattered_young')) energyCost(run, 2); }
      if (run.nest.turnsLeft <= 0 && run.species !== 'mouse') {
        run.litters++;
        youngWeaned(run, run.nest.pups);
        say(run, `The leverets are weaned. ${run.nest.pups} young hare${run.nest.pups === 1 ? '' : 's'} lope off.`);
        run.nest = null;
      } else if (run.species !== 'mouse') {
        say(run, `You slip back and feed the leverets. Energy -${NURSE_ENERGY + (sig(run, 'scattered_young') ? 2 : 0)}.`);
      } else if (run.nest.turnsLeft <= 0) {
        run.litters++;
        youngWeaned(run, run.nest.pups);
        say(run, `The litter is weaned. ${run.nest.pups} pup${run.nest.pups === 1 ? '' : 's'} scatter${run.nest.pups === 1 ? 's' : ''} into the grass.`);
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
        run.cooldown = sig2(run, 'rally_howl') ? 1 : 2;
        run.standing = Math.max(0, run.standing - 1);
        say(run, 'You lose the challenge. -3 Health.');
        if (run.hp <= 0) die(run, 'A pack-mate killed you in a challenge.');
      }
      break;
    }
    case 'howl': {
      energyCost(run, 3);
      // Rally Howl: answered 3 times in 4, and a pack-mate joins the next deer hunt with the pack (2.2.0)
      const rally = sig(run, 'rally_howl');
      if (chanceRoll(run, rally ? 0.75 : 0.5, 'Pack answers the howl')) {
        run.standing += 0.7;
        if (rally) {
          useTrait(run, 'rally_howl');
          run.rallied = true;
          sigSay(run, 'rally_howl', 'the pack answers. A pack-mate will run with you on the next deer hunt.');
        } else say(run, 'The pack answers. Your bond grows.');
      }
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
  } else if (run.species === 'hawk' && run.litters >= 1) {
    run.ended = { type: 'win', cause: 'Your chicks have fledged.' };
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
    const nestPart = run.nest ? 0.3 * (1 - run.nest.turnsLeft / hareNurseTurns(run)) : 0;
    return clamp(0.5 * Math.min(1, run.litters + nestPart) + 0.5 * Math.min(1, (run.age + 1) / HARE_YEAR) - 0.05, 0, 0.95);
  }
  if (run.species === 'tiger') {
    return clamp(0.4 * Math.min(1, (run.territory ?? []).length / TERRITORY_NEED) + 0.6 * Math.min(1, run.litters / MATE_NEED), 0, 0.95);
  }
  if (run.species === 'moose') return clamp(run.standing / RUT_NEED, 0, 0.95);
  if (run.species === 'hawk') {
    const grown = stageOf(run) === 'juvenile' ? 0 : 0.2;
    const nestPart = run.nest ? 0.25 + 0.5 * (1 - run.nest.turnsLeft / HAWK_NURSE_TURNS) : 0;
    return clamp(grown + nestPart, 0, 0.95);
  }
  if (run.species === 'mayfly') {
    const river = LOCATIONS[run.loc].biome === 'river' ? 0.1 : 0;
    return clamp(run.mated ? 0.75 : 0.5 * Math.min(1, run.age / duskOf(run)) + river, 0, 0.95);
  }
  if (run.species === 'dormouse') return clamp(0.8 * Math.min(1, (run.fat ?? 0) / 60), 0, 0.95);
  return clamp(((5 - run.rank) / 4) * 0.9 + (Math.min(run.standing, 6) / 6) * 0.1, 0, 0.95);
}

// ---------- the turn ----------

export function act(run0: RunState, actionId0: string, target0?: string): RunState {
  const { id: actionId, target } = playedAs(run0, actionId0, target0);
  const run: RunState = structuredClone(run0);
  if (run.ended) return run;
  run.last = [];
  run.envHits = [];
  const a = getActions(run).find((x) => x.id === actionId);
  // 2.1.0: a food must be on the menu, and a rest length open (a deep sleep under way carries on)
  const food = actionId === 'eat' ? a?.foods?.find((o) => o.id === target) : undefined;
  const len = actionId === 'rest' ? (a?.rests ?? restMenu(run)).find((r) => r.id === target) : undefined;
  if (!a || (a.disabled && actionId !== 'eat') || (actionId === 'eat' && (!food || food.disabled))
    || (actionId === 'rest' && (!len || (len.disabled && !(target === 'deep' && run.sleep))))) {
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
  const rank0 = run.rank;
  const steps0 = goalDetail(run).steps;
  let label = a.label;
  if (target && a.targets) label = (actionId === 'lead' || actionId === 'follow') ? (a.targets.find((t) => t.id === target)?.label ?? a.label)
    : `${a.label}: ${a.targets.find((t) => t.id === target)?.label ?? ''}`;
  if (target && a.foods) label = a.foods.find((o) => o.id === target)?.label ?? label;
  if (target && actionId === 'rest') label = restMenu(run).find((r) => r.id === target)?.label ?? label;
  const eaten = actionId === 'eat' && target ? foodDef(target) : undefined;
  const exposure = eaten ? foodExposure(run, eaten) : undefined;
  const wasGroggy = !!run.groggy;
  perform(run, actionId, target);
  if (wasGroggy) delete run.groggy;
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
      beginTurn(run, false, actionId === 'rest' ? (target as RestKind) : undefined, exposure, actionId === 'nurse');
      // a nudge before Energy runs out (1.11.0), once as it drops to LOW_ENERGY and again as it nears empty
      if (!run.ended && run.energy > 0) {
        const e = Math.round(run.energy);
        if (run.energy <= LOW_ENERGY / 2 && before.energy > LOW_ENERGY / 2) {
          say(run, `Energy nearly gone (${e}). Rest now.`);
        } else if (run.energy <= LOW_ENERGY && before.energy > LOW_ENERGY) {
          say(run, `Energy low (${e}). Rest soon.`);
        }
      }
      if (!run.ended && run.species === 'mayfly') {
        if (wasYoung && stageOf(run) !== 'juvenile') say(run, 'You shed your last skin. Your wings are ready.');
        if (run.age === duskOf(run)) duskOf(run) < DUSK ? sigSay(run, 'early_swarm', 'the swarm rises a turn early, and you rise with it.') : say(run, 'Dusk. Over the river, the swarm begins to rise.');
      }
      if (!run.ended && run.species === 'dormouse' && seasonOf(run) === 2 && (run.age === 0 || seasonOf({ ...run, age: run.age - 1 }) !== 2)) {
        say(run, `Autumn. Eat past full, then hibernate in thick cover. ${turnsToSpring(run) * fatPerSleep(run)} Fat to reach spring.`);
      }
      if (!run.ended && run.species === 'hawk' && wasYoung && stageOf(run) !== 'juvenile' && !run.nest) {
        say(run, HAWK_NEST_SEASONS.includes(seasonOf(run))
          ? 'You are mature, and can nest. Find a tall tree or crag.'
          : 'You are mature. Hawks nest high, in spring and summer.');
      }
      if (!run.ended && run.species === 'mouse' && wasYoung && stageOf(run) !== 'juvenile' && !run.nest) {
        say(run, `You are mature, and can mate. ${nestAdvice(run)}`);
      }
    }
  }
  const arrival = run.last;
  const report: TurnReport = {
    turn: turnNo, action: label, actionId, target, hunt: eaten ? eaten.cls === 'hunt' : undefined, resolve, arrival, before, afterAction, afterArrival: snapOf(run),
    newEvent: run.ended ? undefined : run.event?.name,
    envHits: run.envHits && run.envHits.length ? run.envHits : undefined,
    young: run.youngNote,
  };
  delete run.youngNote;
  // 2.1.0: a change in rank or herd is shown on the main screen, not only in the log
  const goal: { line: string; good: boolean }[] = [];
  if ((run.species === 'deer' || run.species === 'wolf') && run.rank !== rank0) {
    goal.push(run.rank < rank0
      ? { line: run.rank <= 1 ? `You lead the ${run.species === 'deer' ? 'herd' : 'pack'} now` : `Rank ${rank0} → ${run.rank}`, good: true }
      : { line: `Rank ${rank0} → ${run.rank}`, good: false });
  }
  if (run.species === 'deer' && report.afterArrival.herd !== before.herd) {
    const d = report.afterArrival.herd - before.herd;
    goal.push({ line: `${d < 0 ? 'Herd-mate lost' : 'Herd grows'}: Herd ${before.herd} → ${report.afterArrival.herd}`, good: d > 0 });
  }
  // 2.1.0: a goal stage done for the first time this life (Adam's note: reaching the Glen changed nothing on screen)
  if (!run.ended) {
    const steps1 = goalDetail(run).steps;
    const seen = run.goalSeen ?? [];
    const fresh = steps1.filter((s) => s.state === 'done' && !seen.includes(s.label)
      && steps0.find((o) => o.label === s.label)?.state !== 'done');
    if (fresh.length) {
      for (let i = goal.length - 1; i >= 0; i--) if (goal[i].line.startsWith('You lead')) goal.splice(i, 1);
      goal.unshift(...fresh.map((s) => ({ line: `Done: ${s.label}`, good: true })));
    }
    run.goalSeen = [...seen, ...steps1.filter((s) => s.state === 'done' && !seen.includes(s.label)).map((s) => s.label)];
    if (goal.length) {
      report.goal = goal;
      report.goalSteps = steps1.map((s) => ({ label: s.label, done: s.state === 'done', fresh: fresh.includes(s) || undefined }));
    }
  }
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

/** 2.1.0: for a deer moving toward the Glen, the danger it can see on the next step and the best safe way round. */
export function leadRoute(run: RunState): { foe: string; alt?: string; extra: number } | null {
  if (run.species !== 'deer') return null;
  const tier = run.aloft ? 3 : run.visibilityTier;
  const step = pathStep(run.loc, GLEN);
  if (!step.next) return null;
  // you know of the danger if you can see next door, or the wind or a stir told you this turn or the last
  const told = !!run.sensed && run.sensed.loc === step.next && run.age - run.sensed.age <= 1;
  if (tier < 1 && !told) return null;
  const foes = threatsAt(run.world, step.next, run.species);
  if (!foes.length) return null;
  const names = [...new Set(foes.map((f) => PREDATORS[f].name))];
  const foe = names.length > 1 ? 'Predators' : names[0] === 'Wolf pack' ? 'Wolves' : `A ${names[0].toLowerCase()}`;
  let alt: string | undefined; let best = Infinity;
  for (const id of reachFrom(run.species, run.loc)) {
    if (id === step.next || threatsAt(run.world, id, run.species).length) continue;
    const d = id === GLEN ? 0 : pathStep(id, GLEN).dist;
    if (d < best) { best = d; alt = id; }
  }
  return { foe, alt, extra: alt ? Math.max(0, best + 1 - step.dist) : 0 };
}

// ---------- view ----------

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
  if (run.species === 'mouse') {
    goalLine = `Litters weaned: ${run.litters}/2. Mice nest only under cover.`;
    goalShort = `Litters ${run.litters}/2`;
  }
  if (run.species === 'deer') {
    goalLine = `Current Rank ${run.rank}. Herd ${run.herd}/8. Minimum 6 should reach Glen under your lead in winter.`;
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
  }
  // a season-timed goal with little time left shows the time on the chip, in amber (2.1.0)
  const clock = goalClock(run);
  if (clock) { goalShort = clock.short; goalLine = `${goalLine} ${clock.line}`; }
  return {
    goalTight: clock ? true : undefined,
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
    if (run.species === 'mouse' && run.litters < 2 && known && l.cover >= NEST_COVER) n.nest = true;
    if (run.species === 'hawk' && run.litters < 1 && !run.nest && known && highPlace(l.id)) n.nest = true;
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
