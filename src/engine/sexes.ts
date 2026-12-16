// 2.6.0: male and female lives. For the tiger and the wolf, the player picks the animal's sex as they pick the species,
// and the two lives play differently. This file holds only words and lookups: the rules are in turn/family.ts.

import { SPECIES, TRAITS } from './data';
import type { RunState, Sex, SpeciesId, TraitId } from './types';

/** The species whose lives differ by sex. */
export const SEX_SPLIT: SpeciesId[] = ['tiger', 'wolf'];

export const splitsBySex = (species: SpeciesId) => SEX_SPLIT.includes(species);

/** The run's sex, for a split species. Runs saved before 2.6.0 play as male, as they did then. */
export function sexOf(run: Pick<RunState, 'species' | 'sex'>): Sex | undefined {
  if (!splitsBySex(run.species)) return undefined;
  return run.sex ?? 'male';
}

/** The sex symbols, shown beside every male/female label so the choice reads at a glance (2.6.1, his ask). */
export const SEX_SYMBOL: Record<Sex, string> = { female: '\u2640', male: '\u2642' };

/** The pick's plain label: "Female" or "Male", unless the species has a real name for that sex ("Tigress").
 *  2.6.1, his words: no invented names like "she-wolf". */
export function sexName(species: SpeciesId, sex: Sex): string {
  if (species === 'tiger' && sex === 'female') return 'Tigress';
  return sex === 'female' ? 'Female' : 'Male';
}

/** The label with its symbol: "\u2640 Tigress", "\u2642 Male". */
export const sexLabel = (species: SpeciesId, sex: Sex) => `${SEX_SYMBOL[sex]} ${sexName(species, sex)}`;

/** What to call the animal in a sentence: "tigress", else the species name ("wolf", "tiger"). */
export function sexNoun(species: SpeciesId, sex?: Sex): string {
  return species === 'tiger' && sex === 'female' ? 'tigress' : SPECIES[species].name.toLowerCase();
}

const GOALS: Partial<Record<SpeciesId, Record<Sex, string>>> = {
  tiger: {
    female: 'Mark a territory, raise a litter of cubs in a den, and teach them to hunt.',
    male: 'Mark two places as your territory, keep your marks fresh, and father two litters.',
  },
  wolf: {
    female: 'Leave your family, find a mate, raise pups in a den, and lead them on their first hunt.',
    male: 'Leave your family, win a mate, feed her and the pups at the den, and lead them on their first hunt.',
  },
};

/** The goal in words, for this species and sex. */
export function goalOf(species: SpeciesId, sex?: Sex): string {
  const g = GOALS[species];
  return g ? g[sex ?? 'male'] : SPECIES[species].goal;
}

/** The goal of a run. */
export const runGoal = (run: Pick<RunState, 'species' | 'sex'>) => goalOf(run.species, sexOf(run));

/** How the win reads in the unlock texts ("Win as a wolf"). */
export function winAs(species: SpeciesId): string {
  return `win as ${species === 'tiger' ? 'a tiger or tigress' : species === 'wolf' ? 'a wolf of either sex' : `a ${SPECIES[species].name.toLowerCase()}`}`;
}

/** A signature reads differently for each sex where the life differs (2.6.0). */
const SIG_BY_SEX: Partial<Record<TraitId, Record<Sex, { benefit?: string; price?: string; tier2?: string }>>> = {
  rally_howl: {
    female: { tier2: 'Awakened: guarding the den costs no Energy' },
    male: { tier2: 'Awakened: food you bring to the den costs 3 less' },
  },
  ghost_stripes: {
    female: { tier2: 'Awakened: one kill with your cubs teaches them all they need' },
    male: { tier2: 'Awakened: a missed stalk or ambush costs half the Energy' },
  },
};

/** A mutation's words, for this species and sex. */
export function traitText(id: TraitId, sex?: Sex): { benefit: string; price: string; tier2: string } {
  const t = TRAITS[id];
  const over = sex ? SIG_BY_SEX[id]?.[sex] : undefined;
  return { benefit: over?.benefit ?? t.benefit, price: over?.price ?? t.price, tier2: over?.tier2 ?? t.tier2 };
}
