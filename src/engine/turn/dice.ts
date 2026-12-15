// Dice and log notes: the random draws a turn makes, and the note each one leaves for the player's log.
import { nextRand } from '../rng';
import type { RunState, RollNote } from '../types';

export const rnd = (run: RunState) => nextRand(run);

// While a turn is played, every roll is noted here and kept on that turn's report, so the player's log can show the
// odds and the roll behind each outcome. Noting a roll never changes it: the same numbers are drawn in the same order.

export let rollNotes: RollNote[] | null = null;

export function note(n: RollNote) {
  if (rollNotes) rollNotes.push(n);
}

/** Run `f` with its rolls noted, and return them. Nested turns (the shortcut's look-ahead) keep their own notes. */
export function withNotes(f: () => void): RollNote[] {
  const saved = rollNotes;
  const mine: RollNote[] = [];
  rollNotes = mine;
  try { f(); } finally { rollNotes = saved; }
  return mine;
}

/** A yes-or-no roll that comes up yes with probability `p`. Same draw as `rnd(run) < p`. */
export function chanceRoll(run: RunState, p: number, what: string): boolean {
  return chanceRollAt(run, p, what).ok;
}
/** The same roll, with the number it drew, for when a signature's share of the odds decided it (2.2.3). */
export function chanceRollAt(run: RunState, p: number, what: string): { ok: boolean; r: number } {
  const r = rnd(run);
  const ok = r < p;
  note({ what, chance: Math.round(p * 1000) / 10, roll: Math.round(r * 1000) / 10, ok });
  return { ok, r };
}

/** A random spread on an amount. Same draw as `rnd(run)`. */
export function spreadRoll(run: RunState, what: string): number {
  const r = rnd(run);
  note({ what, roll: Math.round(r * 1000) / 10 });
  return r;
}

/** A trusted lead keeps the herd together. */
export function keep(run: RunState): number {
  return run.rank <= 1 ? 0.3 : run.rank <= 3 ? 0.6 : 1;
}

export function say(run: RunState, s: string) {
  run.last.push(s);
}
