// Sending a life's play log to the game's own server (1.9.1). Only ever called when the player presses Send log.
// The server keeps the log for 90 days under a short reference code and stores nothing else about the player.

import type { LifeLog } from './playLog';

/** Where the game is hosted; the store apps (which run from their own local address) send here. */
export const LOG_SERVER = 'https://species.startswithakshay.workers.dev';

const TIMEOUT_MS = 20_000;
const CODE_RE = /^[A-HJ-KM-NP-Z2-9]{3}-[A-HJ-KM-NP-Z2-9]{3}$/;

export type UploadResult =
  | { ok: true; code: string }
  | { ok: false; why: 'offline' | 'busy' | 'refused' | 'failed'; message: string };

/** The address to post to: the same site when the game is served by its Worker, the hosted one otherwise. */
export function uploadUrl(loc?: { protocol: string; hostname: string }): string {
  loc ??= typeof location !== 'undefined' ? location : { protocol: '', hostname: '' };
  const sameSite = loc.protocol === 'https:' && loc.hostname.endsWith('.workers.dev');
  return sameSite ? '/api/log' : `${LOG_SERVER}/api/log`;
}

export async function uploadLog(life: LifeLog, text: string, note: string): Promise<UploadResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, why: 'offline', message: 'You seem to be offline, so the log could not be sent.' };
  }
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : undefined;
  try {
    const res = await fetch(uploadUrl(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        log: text, version: life.version, species: life.species, turns: life.lastTurn,
        ended: life.end ? life.end.split(':')[0] : '', note: note.slice(0, 140),
      }),
      signal: ctrl?.signal,
      credentials: 'omit',
      cache: 'no-store',
    });
    let body: { code?: unknown; error?: unknown } = {};
    try { body = await res.json(); } catch { /* not JSON: handled below */ }
    if (res.ok && typeof body.code === 'string' && CODE_RE.test(body.code)) return { ok: true, code: body.code };
    if (res.status === 429 || res.status === 507) {
      return { ok: false, why: 'busy', message: 'The log server is taking no more logs from this device for now.' };
    }
    if (res.status === 400 || res.status === 413) {
      return { ok: false, why: 'refused', message: 'The log server could not take this log.' };
    }
    return { ok: false, why: 'failed', message: 'The log server did not answer properly.' };
  } catch {
    return { ok: false, why: 'failed', message: 'The log could not reach the server.' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
