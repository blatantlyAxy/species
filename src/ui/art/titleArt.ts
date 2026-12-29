// The title picture's own poses (his ask, Dec 29: "A deer drinking at the glen, a wolf on the distant hill").
// A doe with her head down at the water, in the hind's own palette: outline 2, coat 1, pale 3, dark 0.
import { ROAM_ANIMALS, type Pic } from '../roam/roamArt';

export const DEER_DRINKING: Pic = {
  // slim legs, a long neck down to the water, a small head with its ear up (his note, Dec 29: the first one read as a cow)
  w: 21, h: 17, pal: ['#6f4426', '#b0703f', '#1a1c2c', '#e0b070'],
  rows: [
    '.....................',
    '.....................',
    '.....................',
    '..2..................',
    '.232222222222........',
    '.2331111111112.......',
    '..2111111111112......',
    '..2111111111112......',
    '...2133333312112..2..',
    '....0202220202112202.',
    '....0.0...0.0211212..',
    '....0.0...0.0.211222.',
    '....0.0...0.0..211102',
    '....0.0...0.0...2222.',
    '....0.0...0.0........',
    '....2.2...2.2........',
    '.....................',
  ],
};

/**
 * The Mayfly wordmark with its mayfly lifted off the letters (his note, Dec 29: the mayfly sat on the Y and hid part of
 * it): the same SpriteCook art, the L and the Y's left arm drawn whole again, and the mayfly flying above the Y.
 */
export const LOGO_CLEAR = 'data:image/png;base64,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';

/**
 * The title's stag with an eye (his note, Dec 29: "why does the deer on the title not have an eye?"): the free-roam
 * stag's own standing frame, with a dark eye in his head as the hare and the wolf have. roamArt itself is the art
 * task's, so the eye is added here, for the title only.
 */
export const STAG_TITLE: Pic = (() => {
  const base = ROAM_ANIMALS.stag[0];
  const rows = base.rows.slice();
  rows[5] = rows[5].slice(0, 12) + '2' + rows[5].slice(13);
  return { ...base, rows };
})();
