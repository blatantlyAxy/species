/**
 * Who runs from whom (his ask, Dec 29: "Make a top-down list of what runs from what and then embed it into the game.
 * Right now I can just stand beside a wolf as a tiger and there are no runs."). One table, read by every animal on
 * the map: the ones grazing, the ones passing by and the ones drinking at the river.
 *
 * - runsFrom: it bolts when it can see this animal coming, a long way.
 * - shiesFrom: a small animal steps out of a big one's way, a few tiles, and is soon back to feeding.
 * - standsUpTo: it lowers its head and faces this animal, and is not caught by it.
 * - hunts: what this animal can catch if it gets beside it unseen.
 *
 * Top of the chain first. The hawk is listed for when it flies over the map; nothing reads it yet.
 */
export type Beast = 'tiger' | 'wolf' | 'moose' | 'deer' | 'fox' | 'hawk' | 'hare' | 'dormouse' | 'mouse' | 'mayfly';

export interface Link { size: number; runsFrom: Beast[]; shiesFrom: Beast[]; standsUpTo: Beast[]; hunts: Beast[] }

export const FOOD_CHAIN: Record<Beast, Link> = {
  tiger: { size: 6, runsFrom: [], shiesFrom: [], standsUpTo: [], hunts: ['deer', 'wolf', 'fox', 'hare'] },
  moose: { size: 5, runsFrom: ['tiger'], shiesFrom: [], standsUpTo: ['wolf'], hunts: [] },
  wolf: { size: 4, runsFrom: ['tiger'], shiesFrom: ['moose'], standsUpTo: [], hunts: ['deer', 'fox', 'hare', 'mouse'] },
  deer: { size: 4, runsFrom: ['tiger', 'wolf'], shiesFrom: [], standsUpTo: [], hunts: [] },
  fox: { size: 3, runsFrom: ['tiger', 'wolf'], shiesFrom: ['moose', 'deer'], standsUpTo: [], hunts: ['hare', 'mouse', 'dormouse'] },
  hawk: { size: 3, runsFrom: [], shiesFrom: [], standsUpTo: [], hunts: ['mouse', 'dormouse', 'hare'] },
  hare: { size: 2, runsFrom: ['tiger', 'wolf', 'fox', 'hawk'], shiesFrom: ['moose', 'deer'], standsUpTo: [], hunts: [] },
  dormouse: { size: 1, runsFrom: ['fox', 'hawk'], shiesFrom: ['tiger', 'wolf', 'moose', 'deer', 'hare'], standsUpTo: [], hunts: [] },
  mouse: { size: 1, runsFrom: ['tiger', 'wolf', 'fox', 'hawk'], shiesFrom: ['moose', 'deer', 'hare'], standsUpTo: [], hunts: [] },
  // 2.10.12: the mayfly in free roam. Nothing on the ground hunts it or minds it; it lifts away from what walks at it
  mayfly: { size: 0, runsFrom: [], shiesFrom: ['tiger', 'wolf', 'moose', 'deer', 'fox', 'hare', 'dormouse', 'mouse'], standsUpTo: [], hunts: [] },
};

/** How a map look or a player's species reads in the table. */
export const beastOf = (look: string): Beast | null =>
  look === 'hind' || look === 'stag' || look === 'deer' || look === 'calf' ? 'deer'
    : look === 'vole' || look === 'mousepup' ? 'mouse'
      : look in FOOD_CHAIN ? (look as Beast) : null;

/** What `watcher` does when it sees `you` coming: bolt, step aside, stand its ground, or nothing. */
export function reaction(watcher: Beast, you: Beast): 'run' | 'shy' | 'stand' | null {
  const l = FOOD_CHAIN[watcher];
  if (l.runsFrom.includes(you)) return 'run';
  if (l.standsUpTo.includes(you)) return 'stand';
  if (l.shiesFrom.includes(you)) return 'shy';
  return null;
}
export const canCatch = (you: Beast, it: Beast) => FOOD_CHAIN[you].hunts.includes(it);
