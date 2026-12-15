import { createAccount, normalizeAccount, normalizeRun } from '../engine';
import type { Account, RunState } from '../engine';
import { saveBackend } from './saveBackend';

// Everything the game saves, and the only place that reads or writes saves. Three keys: the account, a backup of
// the account taken at the end of each life, and the life in progress. The key names keep their "_v1" suffix so
// saves from every earlier build still load; the schema version lives inside the account (SAVE_VERSION).
// Where the slots physically live is the backend's business (saveBackend.ts): localStorage on the website, and
// localStorage mirrored to native storage in the iPhone and Android apps. SAVES.md has the plan for cloud saves.

export const ACCOUNT_KEY = 'species_account_v1';
export const BACKUP_KEY = 'species_account_backup_v1';
export const RUN_KEY = 'species_run_v1';

/** How the account was loaded: as saved, from the backup, or started over because nothing could be read. */
export type LoadState = 'ok' | 'new' | 'backup' | 'reset';

function read(key: string): { found: boolean; value: unknown } {
  try {
    const raw = saveBackend().read(key);
    if (raw === null) return { found: false, value: null };
    const value = JSON.parse(raw);
    return { found: true, value: value && typeof value === 'object' ? value : null };
  } catch {
    return { found: true, value: null };
  }
}

function write(key: string, value: string | null): boolean {
  try {
    saveBackend().write(key, value);
    return true;
  } catch {
    return false;
  }
}

let backupLives = -1;

const ALL_KEYS = [ACCOUNT_KEY, BACKUP_KEY, RUN_KEY] as const;

/** Get the saves ready (in the apps, bring back any slot the web view lost). Call once before the first load. */
export async function restoreSaves(): Promise<void> {
  try { await saveBackend().prepare(ALL_KEYS); } catch { /* the game still starts; read() reports what it finds */ }
}

export function loadAccount(): { account: Account; state: LoadState } {
  const main = read(ACCOUNT_KEY);
  if (main.value) return { account: normalizeAccount(main.value), state: 'ok' };
  const backup = read(BACKUP_KEY);
  if (backup.value) return { account: normalizeAccount(backup.value), state: 'backup' };
  return { account: createAccount(), state: main.found || backup.found ? 'reset' : 'new' };
}

/** Save the account. The backup copy is refreshed once per finished life, so one bad write cannot take both. */
export function saveAccount(account: Account): boolean {
  const text = JSON.stringify(account);
  const ok = write(ACCOUNT_KEY, text);
  if (ok && account.lives !== backupLives) {
    if (write(BACKUP_KEY, text)) backupLives = account.lives;
  }
  return ok;
}

/** The life in progress, or null. A run that cannot be played is dropped here instead of crashing later. */
export function loadRun(): { run: RunState | null; dropped: boolean } {
  const r = read(RUN_KEY);
  if (!r.found) return { run: null, dropped: false };
  const run = normalizeRun(r.value);
  if (!run) write(RUN_KEY, null);
  return { run, dropped: !run };
}

export function saveRun(run: RunState | null): boolean {
  return write(RUN_KEY, run ? JSON.stringify(run) : null);
}

export function eraseAll(): void {
  backupLives = -1;
  write(ACCOUNT_KEY, null);
  write(BACKUP_KEY, null);
  write(RUN_KEY, null);
}

/**
 * The saves exactly as stored, unchecked, for the crash report. Never throws; an unreadable slot is null.
 */
export function peekSaves(): { account: any; run: any } {
  const peek = (key: string) => {
    try {
      const raw = saveBackend().read(key);
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  };
  return { account: peek(ACCOUNT_KEY), run: peek(RUN_KEY) };
}

/** Drop the life in progress everywhere it is kept and wait, for when the page reloads straight after. */
export function discardRunNow(): Promise<void> {
  return saveBackend().removeNow(RUN_KEY).catch(() => undefined);
}

/** Ask the browser not to clear this site's storage under pressure. Best effort; never throws. */
export function requestPersistence(): void {
  try { void navigator.storage?.persist?.().catch(() => undefined); } catch { /* not supported */ }
}
