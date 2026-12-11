import type { SpeciesId } from './types';

/** Longest name the player can give an animal, in characters. Short enough for the scene's name tag. */
export const NAME_MAX = 14;

/**
 * A name as the player typed it, made safe to keep and show: letters (any script), marks, digits, spaces,
 * apostrophes, full stops and hyphens; runs of spaces collapsed; at most NAME_MAX characters. Empty if nothing
 * usable is left.
 */
export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const kept = raw.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim();
  return Array.from(kept).slice(0, NAME_MAX).join('').trim();
}

/** A few names that suit each animal, offered when the player asks for a suggestion. */
export const NAME_IDEAS: Record<SpeciesId, string[]> = {
  mouse: ['Pip', 'Bramble', 'Nib', 'Clover', 'Pepper', 'Thistle', 'Moss', 'Hazel', 'Acorn', 'Tansy', 'Wren', 'Button'],
  deer: ['Fern', 'Willow', 'Briar', 'Rowan', 'Sorrel', 'Aspen', 'Hollis', 'Juniper', 'Linden', 'Dapple', 'Sage', 'Ember'],
  wolf: ['Storm', 'Sable', 'Cinder', 'Frost', 'Quill', 'Ash', 'Kestrel', 'Slate', 'Tamsin', 'Rook', 'Vesper', 'Flint'],
};

/** A suggested name for this animal, never the same as `current`. `roll` is a number in [0, 1). */
export function suggestName(species: SpeciesId, roll: number, current = ''): string {
  const pool = NAME_IDEAS[species].filter((n) => n !== current);
  return pool[Math.min(pool.length - 1, Math.floor(Math.max(0, roll) * pool.length))];
}
