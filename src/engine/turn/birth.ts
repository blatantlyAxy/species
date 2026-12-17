// Birth and the start of a life: the birth roll, the mutations carried over, and the first turn's state.
import { isStag, STAG_START_RANK } from './rut';
import { cleanName } from '../names';
import { LOCATIONS, START_OFFSETS, SPECIES, MASTERY_STEPS, TRAITS, RULES_VERSION } from '../data';
import { seededRand, weightedPick, clamp } from '../rng';
import { initWorld } from '../world';
import { STATS, STAT_LABEL } from '../types';
import type { BirthRoll, SpeciesId, Account, Stat, TraitId, RunState, Sex } from '../types';
import { sexBefore, splitsBySex } from '../sexes';
import { startFamily } from './family';
import { rnd, say, withNotes } from './dice';
import { maxHpOf } from './animal';
import { beginTurn } from './turnStart';
import { snapOf } from './threats';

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
  sex?: Sex,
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
  // 2.6.0: a tiger or wolf is the sex the player picked; the build screen always passes one. A caller that passes none
  // gets what the species played as before its split: a male tiger or wolf, a female mouse or hare (2.6.7)
  if (splitsBySex(species)) { run.sex = sex ?? sexBefore(species); startFamily(run); }
  // 2.6.10: a stag starts at the bottom of the bachelor group's ranks, which he keeps from one rut to the next
  if (isStag(run)) run.rank = birth.litter === 'strong' ? STAG_START_RANK - 1 : STAG_START_RANK;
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
  if (species === 'tiger') say(run, run.sex === 'male'
    ? 'Once grown, mark two places as your territory, away from your mother\'s ground, and father two litters.'
    : 'Once grown, mark a territory, raise cubs in a den there, and teach them to hunt.');
  if (species === 'wolf') say(run, 'Once grown, leave your family, find a mate, and raise pups of your own.');
  if (species === 'mouse' && run.sex === 'male') say(run, 'Once grown, follow the scent of females nearby and father litters with two of them.');
  if (species === 'deer' && run.sex === 'male') say(run, 'Once grown, spar your way up the stags, gather three hinds in the autumn rut, and hold them in the Glen as the rut ends.');
  if (species === 'moose' && run.sex === 'female') say(run, 'Once grown, call a bull in the autumn rut, carry the calf through winter, and keep it safe through its first spring.');
  if (species === 'hawk' && run.sex === 'male') say(run, 'Once grown, build a nest high with your mate, then hunt for the family and carry each catch home until the chicks fledge.');
  if (species === 'hare' && run.sex === 'male') say(run, 'Once grown, chase jills in spring and summer and father two litters. Live a full year.');
  const bornLines = run.last;
  run.last = [];
  const snap0 = snapOf(run);
  const rolls = withNotes(() => beginTurn(run, true));
  run.report = {
    turn: 0, action: 'Born', resolve: bornLines, arrival: run.last, before: snap0, afterAction: snap0,
    afterArrival: snapOf(run), newEvent: run.event?.name,
  };
  if (rolls.length) run.report.rolls = rolls;
  delete run.sigHits;
  run.last = bornLines;
  run.history.push(...bornLines, ...run.report.arrival);
  return { account: acc, run };
}
