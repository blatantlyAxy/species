import { SPECIES } from './data';
import { gpCapOf, normalizeAccount, SAVE_VERSION } from './meta';
import type { Account } from './types';

// Cloud saves: the account as it travels between devices, and the rules for two copies that disagree.
// Pure functions, no storage and no network: the store apps' cloud backend calls them (see SAVES.md).
// Only the account travels. The life in progress stays on the device it is played on.

export const CLOUD_FORMAT = 1;

/** The account wrapped for the cloud. */
export interface CloudSave {
  format: number;
  /** SAVE_VERSION of the build that wrote it. A newer one than this build knows is never merged or overwritten. */
  saveVersion: number;
  /** Raised when a player starts over on purpose (erase, or loading a save code). The higher epoch wins outright. */
  epoch: number;
  /** When the account was saved, ISO time. Only breaks a tie. */
  savedAt: string;
  /** Random id of the device that wrote it. */
  device: string;
  account: Account;
}

export function wrapCloudSave(account: Account, meta: { epoch: number; device: string; savedAt?: string }): CloudSave {
  return {
    format: CLOUD_FORMAT,
    saveVersion: SAVE_VERSION,
    epoch: meta.epoch,
    savedAt: meta.savedAt ?? new Date().toISOString(),
    device: meta.device,
    account,
  };
}

export type CloudRead =
  | { kind: 'ok'; save: CloudSave }
  | { kind: 'newer' } // written by a newer build: leave it alone and ask the player to update
  | { kind: 'empty' }
  | { kind: 'bad' };

/** Read a cloud copy as text. Older saves are brought up to date as local saves are; damage reads as 'bad'. */
export function readCloudSave(text: string | null | undefined): CloudRead {
  if (text == null || text === '') return { kind: 'empty' };
  let raw: any;
  try { raw = JSON.parse(text); } catch { return { kind: 'bad' }; }
  if (!raw || typeof raw !== 'object' || !raw.account || typeof raw.account !== 'object' || typeof raw.account.xp !== 'number') return { kind: 'bad' };
  const format = typeof raw.format === 'number' ? raw.format : 0;
  const saveVersion = typeof raw.saveVersion === 'number' ? raw.saveVersion : 0;
  if (format > CLOUD_FORMAT || saveVersion > SAVE_VERSION) return { kind: 'newer' };
  return {
    kind: 'ok',
    save: {
      format: CLOUD_FORMAT,
      saveVersion,
      epoch: typeof raw.epoch === 'number' && Number.isFinite(raw.epoch) ? Math.max(0, Math.floor(raw.epoch)) : 0,
      savedAt: typeof raw.savedAt === 'string' ? raw.savedAt : '',
      device: typeof raw.device === 'string' ? raw.device.slice(0, 64) : '',
      account: normalizeAccount(raw.account),
    },
  };
}

/** Which of two copies of one player's account goes on: more lives played, then more XP, then the newer save. */
export function aheadOf(a: CloudSave, b: CloudSave): CloudSave {
  if (a.account.lives !== b.account.lives) return a.account.lives > b.account.lives ? a : b;
  if (a.account.xp !== b.account.xp) return a.account.xp > b.account.xp ? a : b;
  return Date.parse(a.savedAt) >= Date.parse(b.savedAt) || Number.isNaN(Date.parse(b.savedAt)) ? a : b;
}

/**
 * The kept account, plus anything from the other copy that only ever grows and is never spent: opened species,
 * found hidden species, codex progress, tips and events seen. Gene Points are spent, so they come from the kept
 * account, except for a species only the other copy had opened, which keeps its points from there.
 */
export function mergeAccounts(keep: Account, other: Account): Account {
  const out: Account = structuredClone(keep);
  for (const id of Object.keys(out.unlocked) as (keyof Account['unlocked'])[]) {
    if (other.unlocked[id] && !out.unlocked[id]) {
      out.unlocked[id] = true;
      out.gp[id] = Math.min(gpCapOf(id), Math.max(out.gp[id], other.gp[id], SPECIES[id].startGp));
    }
  }
  for (const id of Object.keys(out.hiddenFound) as (keyof Account['hiddenFound'])[]) out.hiddenFound[id] ||= other.hiddenFound[id];
  for (const id of Object.keys(out.codex) as (keyof Account['codex'])[]) out.codex[id] = Math.max(out.codex[id], other.codex[id]);
  const t = out.tutorial, o = other.tutorial;
  t.introSeen ||= o.introSeen;
  t.coached ||= o.coached;
  t.tourSeen ||= o.tourSeen;
  t.unlockHints ||= o.unlockHints;
  for (const id of Object.keys(t.tipsSeen) as (keyof typeof t.tipsSeen)[]) t.tipsSeen[id] ||= o.tipsSeen[id];
  for (const [id, text] of Object.entries(o.eventsSeen)) if (!(id in t.eventsSeen)) t.eventsSeen[id] = text;
  return normalizeAccount(out);
}

export interface SyncResult {
  /** The account this device should play with now. */
  account: Account;
  /** The epoch this device should hold from now on. */
  epoch: number;
  /** Where the account came from. 'newer' means the cloud copy is from a newer build and was left alone. */
  from: 'local' | 'cloud' | 'merged' | 'newer';
  /** Write the result to the cloud (it differs from what the cloud holds, or the cloud holds nothing usable). */
  push: boolean;
}

/** Settle this device's account against the cloud copy. Never loses an unlock, never touches a newer build's save. */
export function resolveSync(given: CloudSave, cloud: CloudRead): SyncResult {
  const local: CloudSave = { ...given, account: normalizeAccount(given.account) };
  if (cloud.kind === 'newer') return { account: local.account, epoch: local.epoch, from: 'newer', push: false };
  if (cloud.kind !== 'ok') return { account: local.account, epoch: local.epoch, from: 'local', push: true };
  const remote = cloud.save;
  if (remote.epoch !== local.epoch) {
    // someone started over on purpose; that copy wins outright and the older progress is not mixed back in
    return remote.epoch > local.epoch
      ? { account: remote.account, epoch: remote.epoch, from: 'cloud', push: false }
      : { account: local.account, epoch: local.epoch, from: 'local', push: true };
  }
  const keep = aheadOf(local, remote);
  const other = keep === local ? remote : local;
  const account = mergeAccounts(keep.account, other.account);
  const same = (a: Account, b: Account) => JSON.stringify(a) === JSON.stringify(b);
  const from = same(account, local.account) ? 'local' : same(account, remote.account) ? 'cloud' : 'merged';
  return { account, epoch: local.epoch, from, push: !same(account, remote.account) };
}
