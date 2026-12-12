// Which copy of the game this build is: '' for the live game (prod), 'dev' for Claude's working copy, 'test' for
// Akshay's acceptance testing. Set at build time by SPECIES_STAGE (see ENVIRONMENTS.md). Prod builds leave it empty,
// so nothing here shows in the live game or the store apps.
declare const __STAGE__: string;

export type Stage = '' | 'dev' | 'test';

export const STAGE: Stage = typeof __STAGE__ === 'string' && (__STAGE__ === 'dev' || __STAGE__ === 'test') ? __STAGE__ : '';

/** ' · TEST' on a test build, ' · DEV' on a dev build, '' on the live game. Added after the build date in version lines. */
export const STAGE_TAG: string = STAGE ? ` · ${STAGE.toUpperCase()}` : '';

/** On dev and test builds, a small corner label on every screen and a prefixed tab title, so screenshots and
 *  feedback always say which copy they came from. Does nothing on the live game. */
export function showStageBadge(doc: Document = document): void {
  if (!STAGE) return;
  doc.title = `[${STAGE.toUpperCase()}] ${doc.title}`;
  const el = doc.createElement('div');
  el.className = `stagebadge stage-${STAGE}`;
  el.setAttribute('aria-hidden', 'true');
  el.textContent = STAGE.toUpperCase();
  doc.body.appendChild(el);
}

/** The "Open all species" button on the species screen, so every species can be tried on test without earning its
 *  unlock first. Read straight from the build-time value, so a live (prod) build folds it to false and the minifier
 *  drops the button entirely; scripts/stage.ts and the prod build check make sure it stays that way. */
export const TEST_OPEN_ALL: boolean = typeof __STAGE__ === 'string' && (__STAGE__ === 'dev' || __STAGE__ === 'test');
