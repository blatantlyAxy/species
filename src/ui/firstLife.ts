// 2.6.17 (his ask, Dec 21): random first lives, run as a split. Half of new players start as the mouse, as before;
// the other half start as a mouse, hare, deer or wolf at random. PostHog compares how many of each go on to a
// second life. The arm and the species are kept on this device, so going back to the menu does not reroll them.
import type { SpeciesId } from '../engine';

export type FirstArm = 'mouse' | 'random';
/** The species a random first life can be: the easier four. No tiger, hawk, moose or hidden species. */
export const RANDOM_FIRST: SpeciesId[] = ['mouse', 'hare', 'deer', 'wolf'];

const ARM_KEY = 'mayfly_first_arm';
const SPECIES_KEY = 'mayfly_first_species';

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, v: string): void {
  try { localStorage.setItem(key, v); } catch { /* a first life still starts */ }
}

/** This device's arm, if it has been given one (only players who started fresh since 2.6.17 have one). */
export function currentArm(): FirstArm | null {
  const v = read(ARM_KEY);
  return v === 'mouse' || v === 'random' ? v : null;
}

/** The species of this device's first life, chosen once: the mouse, or one of RANDOM_FIRST at random. */
export function firstLifeSpecies(rand: () => number = Math.random): SpeciesId {
  let arm = currentArm();
  if (!arm) { arm = rand() < 0.5 ? 'mouse' : 'random'; write(ARM_KEY, arm); }
  if (arm === 'mouse') return 'mouse';
  const kept = read(SPECIES_KEY) as SpeciesId | null;
  if (kept && RANDOM_FIRST.includes(kept)) return kept;
  const pick = RANDOM_FIRST[Math.min(RANDOM_FIRST.length - 1, Math.floor(rand() * RANDOM_FIRST.length))];
  write(SPECIES_KEY, pick);
  return pick;
}

/** Erase save: a fresh start gets a fresh draw. */
export function forgetFirstLife(): void {
  try { localStorage.removeItem(ARM_KEY); localStorage.removeItem(SPECIES_KEY); } catch { /* ignore */ }
}
