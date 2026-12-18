// The animal itself: its stage, stats, upkeep and signatures; eating, healing, hurting and dying; its young.
import { LOCATIONS, SPECIES, TRAITS, CODEX_NOTES } from '../data';
import { clamp } from '../rng';
import type { RunState, YoungKind, Stage, Stat, TraitId, SignatureId, SpeciesId, CodexId, TurnReport } from '../types';
import { DUSK, FAT_PER_SLEEP, HARE_NURSE_TURNS } from './species';
import { note, rnd, say } from './dice';
import { sexOf, traitName } from '../sexes';

// A record of each litter, and a note on the turn's report so the card can show them. None of it draws a random
// number or changes play: the cosmetic counts (cubs, eggs, calves) come from a fixed mix of the life's own numbers.

/** A fixed number from lo to hi for this life and this moment: varies between lives, never touches the dice. */
export function quietCount(run: RunState, salt: number, lo: number, hi: number): number {
  let h = (run.startOffset * 73856093) ^ (run.age * 19349663) ^ (salt * 83492791) ^ (run.loc.length * 2654435761) ^ ((run.stats.health ?? 0) * 40503);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  h ^= h >>> 13;
  return lo + (Math.abs(h) % (hi - lo + 1));
}

export function youngBorn(run: RunState, kind: YoungKind, count: number, sired?: boolean) {
  const place = LOCATIONS[run.loc].name;
  // pups and leverets count as raised once weaned, chicks once fledged; cubs (their mother raises them), eggs and
  // calves once born
  // 2.6.7: a male mouse's or a jack's young are their mother's to raise, so they count once born
  const nursed = !sired && (kind === 'pups' || kind === 'leverets' || kind === 'chicks');
  // 2.6.0: a tigress's cubs and a wolf's pups are born in a den the player raises them in
  const den = (run.species === 'tiger' || run.species === 'wolf') && run.breed?.stage === 'den';
  (run.young ??= []).push({ kind, born: count, ...(nursed || den ? {} : { raised: count }), place, turn: run.age + 1, ...(den ? { den } : {}), ...(sired ? { sired } : {}) });
  run.youngNote = { kind, count, place, moment: kind === 'eggs' ? 'laid' : 'born', species: run.species, ...(den ? { den } : {}), ...(sired ? { sired } : {}) };
}

export function youngWeaned(run: RunState, count: number) {
  const rec = run.young?.[run.young.length - 1];
  if (rec && rec.raised === undefined) rec.raised = count;
  run.youngNote = { kind: rec?.kind ?? (run.species === 'hare' ? 'leverets' : run.species === 'hawk' ? 'chicks' : 'pups'), count, place: LOCATIONS[run.loc].name, moment: 'weaned', species: run.species, ...(rec?.den ? { den: true } : {}) };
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

export const hasTrait = (run: RunState, t: TraitId) => run.traits.includes(t);
export const tierOf = (run: RunState, t: TraitId) => run.traitTiers[t] ?? 1;
export function useTrait(run: RunState, t: TraitId) {
  run.traitUsesRun[t] = (run.traitUsesRun[t] ?? 0) + 1;
}
/** 2.2.3 (his test note): a signature that just worked says so in the log, by name, so you know it did something. */
export function sigSay(run: RunState, t: SignatureId, s: string) {
  say(run, `${traitName(t, sexOf(run))}: ${s}`);
  // 2.3.1 (his test note: Burrow Dash worked and nothing on screen said so): the turn report carries it too
  (run.sigHits ??= []).push({ id: t, text: s });
}

/** 2.3.1: the signatures that worked, grouped by signature in the order they first worked, with each line once. */
export function sigsOf(hits: { id: SignatureId; text: string }[] | undefined): TurnReport['sigs'] {
  if (!hits?.length) return undefined;
  const out: NonNullable<TurnReport['sigs']> = [];
  for (const h of hits) {
    const text = h.text.replace(/^./, (c) => c.toUpperCase());
    const g = out.find((o) => o.id === h.id);
    if (!g) out.push({ id: h.id, lines: [text] });
    else if (!g.lines.includes(text)) g.lines.push(text);
  }
  return out;
}
/** 2.2.0: the signature mutation is carried this life, and at Tier II (awakened) or not. */
/** 2.2.0 signature numbers, tuned in the simulator (scripts/sigsim.ts, 15 Dec). */
export const RALLY_FOOD = 4;      // the pack-mate a Rally Howl brings eats first: the hunt it joins gives this much less Food
export const RALLY_HUNT = 2;      // and that hunt is this much likelier
export const SENTINEL_GRAZE = 2;  // Sentinel grazes with its head up
export const SCATTER_FIND = 0.75; // Scattered Young: hunters find leverets a quarter less often
export const ANTLER_SNAG = 3;     // Broad Antlers: extra Energy into Birch Edge or Deep Pines
export const BURROW_COST = 2;     // Burrow Dash: extra Energy on Bolt for cover
export const GHOST_COVER = 2;     // Ghost Stripes: on stalks and ambushes where cover is 3 or more
export const RAZOR_RIVAL = 2;     // Razor Talons: on Lock talons in the air against a rival hawk
export const RAZOR_BOLT = 1;      // Razor Talons' price: on Take to the air and Break away

export const sig = (run: RunState, t: SignatureId) => run.traits.includes(t);
export const sig2 = (run: RunState, t: SignatureId) => sig(run, t) && tierOf(run, t) >= 2;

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

export function moveExtra(run: RunState): number {
  return upkeepOf(run.species, run.stats).move;
}

export function addFam(run: RunState, id: CodexId, n: number, why: string) {
  const cur = run.famGain[id] ?? 0;
  const add = Math.min(n, 40 - cur);
  if (add <= 0) return;
  run.famGain[id] = cur + add;
  run.famNotes.push(`${CODEX_NOTES[id].name} familiarity +${add} (${why})`);
}

export function clash(run: RunState, a: number, d: number, label: string) {
  const chance = clamp(50 + 8 * (a - d), 5, 95);
  const roll = 1 + Math.floor(rnd(run) * 100);
  const ok = roll <= chance;
  note({ what: label, chance, roll, ok, detail: `${a} vs ${d}` });
  return { ok, chance, roll };
}

export function die(run: RunState, cause: string, killedBy?: CodexId) {
  if (run.ended) return;
  run.ended = { type: 'death', cause, killedBy };
  say(run, `You die. ${cause}`);
}

export function energyCost(run: RunState, n: number) {
  run.energy = clamp(run.energy - n, 0, 100);
}

export function gainSatiety(run: RunState, n: number) {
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
export function eat(run: RunState, n: number, fatMult = 1): { sum: string; gorge?: string; belly?: boolean } {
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
export function sayMeal(run: RunState, line: string, meal: { gorge?: string; belly?: boolean }) {
  say(run, line);
  if (meal.belly) sigSay(run, 'round_belly', 'half again as much of it goes to Fat.');
  if (meal.gorge) say(run, meal.gorge);
}

/** Record Health lost to the world, so the turn report can name the cause. */
/** Health lost on a turn begun with no Energy, given how many such turns came just before it: 1, then 2, then 3, and so on. */
export function exhaustionLoss(before: number | undefined): number {
  return Math.max(0, before ?? 0) + 1;
}

export function envHit(run: RunState, cause: string, chip: string, hp: number) {
  (run.envHits ??= []).push({ cause, chip, hp });
}

/** Heal up to the maximum; returns the Health actually gained. */
export function heal(run: RunState, n: number): number {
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
