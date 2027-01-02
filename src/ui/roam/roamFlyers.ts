// 2.10.12 (his play, Jan 1: "Hawk and mayfly both lack the sprite movement while actually moving.. nothing like flapping
// of the wings or soaring is present"): the two flyers' own frames, in the game's palette (PAL), facing right.
// The hawk beats its wings up, level and down, and glides with them level; the mayfly's wings flick up and back.
/** The hawk in flight: wings up, level (the glide), down. Feet tucked in. */
export const HAWK_FLY: string[][] = [
  ['................', 'kk..........kk..', 'kBk........kBk..', 'kBBk......kBBk..', '.kBBBk..kBBBk...', '..kBBBBkBBBBk...', '...kBBBBBBBkkk..', '....kBbbbBkwwky.', '....kBbbbbkwkky.', '.....kbbbbbkk...', '......kbbbk.....', '.......kyk......', '................', '................', '................', '................'],
  ['................', '................', '................', '................', '.kkkk......kkkk.', 'kBBBBkkkkkkBBBBk', '.kkkkBBBBBBBkkk.', '....kBbbbBkwwky.', '....kBbbbbkwkky.', '.....kbbbbbkk...', '......kbbbk.....', '.......kyk......', '................', '................', '................', '................'],
  ['................', '................', '................', '................', '................', '................', '...kBBBBBBBkkk..', '..kBkBbbbBkwwky.', '.kBBkBbbbbkwkky.', 'kBBk.kbbbbbkkBk.', 'kBk...kbbbk.kBBk', '.......kyk......', '................', '................', '................', '................'],
];
/** The mayfly: wings up, wings swept back. */
export const MAYFLY_FLY: string[][] = [
  ['................', '................', '.......kk.......', '......kwgk......', '......kwgk......', '.....kwwgk......', '.....kwggk......', 'k....kwggk......', '.k...kwwgk......', '..k...kwgk...kk.', '...k..kwgk..ktyk', '....kkkkkkkkkttk', '.....kbtbtbtbtk.', '......kkkkkkkk..', '.......k..k.k...', '......k..k.k....'],
  ['................', '................', '................', '................', '...kk...........', '..kwgk..........', '..kwwgk.........', 'k..kwwgk........', '.k..kwwgk.......', '..k..kwwgk...kk.', '...k..kwgk..ktyk', '....kkkkkkkkkttk', '.....kbtbtbtbtk.', '......kkkkkkkk..', '.......k..k.k...', '......k..k.k....'],
];
/**
 * Which frame to draw: beating while it moves (a hawk's wings go up, level, down, level; a mayfly's flick fast), and
 * at rest a hawk glides on level wings with a slow beat now and then while a mayfly's wings flutter slowly.
 */
export function flyFrame(sp: 'hawk' | 'mayfly', moving: boolean, ms: number): string[] {
  if (sp === 'mayfly') return MAYFLY_FLY[Math.floor(ms / (moving ? 70 : 170)) % 2];
  if (moving) return HAWK_FLY[[0, 1, 2, 1][Math.floor(ms / 110) % 4]];
  // gliding: level wings, with two slow beats every few seconds
  const t = ms % 3200;
  return t < 900 ? HAWK_FLY[[0, 1, 2, 1][Math.floor(t / 225) % 4]] : HAWK_FLY[1];
}
