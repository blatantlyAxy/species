// The public key the play log seals its detail with (1.11.0). It comes from the game's own server, the same one
// Send log posts to, and is kept on the device. Fetching it sends nothing about the player or their games: it is a
// plain GET with no cookies, and the answer is the same for everyone.

import { isPublicLogKey } from '../../worker/seal';
import type { PublicLogKey } from '../../worker/seal';
import { uploadUrl } from './logUpload';

export const LOG_KEY_STORE = 'species_logkey_v1';
/** How long a kept key is used before asking the server again (the key only changes if the server's is replaced). */
const REFRESH_MS = 7 * 86_400_000;
const TIMEOUT_MS = 15_000;

interface Kept { key: PublicLogKey; at: number }

function kept(): Kept | null {
  try {
    const v = JSON.parse(localStorage.getItem(LOG_KEY_STORE) ?? 'null');
    if (v && isPublicLogKey(v.key) && typeof v.at === 'number') return v;
  } catch { /* ignore */ }
  return null;
}

/** The key on this device, if there is one. */
export function logKey(): PublicLogKey | null {
  return kept()?.key ?? null;
}

/** Where the key is served: beside the log upload address. */
export function keyUrl(loc?: { protocol: string; hostname: string }): string {
  return uploadUrl(loc).replace(/\/api\/log$/, '/api/log-key');
}

let asking: Promise<PublicLogKey | null> | null = null;

/** Make sure a key is on the device, asking the server when there is none or it is a week old. Never throws. */
export function ensureLogKey(): Promise<PublicLogKey | null> {
  const k = kept();
  if (k && Date.now() - k.at < REFRESH_MS) return Promise.resolve(k.key);
  if (asking) return asking;
  if (typeof fetch !== 'function' || (typeof navigator !== 'undefined' && navigator.onLine === false)) return Promise.resolve(k?.key ?? null);
  asking = (async () => {
    await Promise.resolve();
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : undefined;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), TIMEOUT_MS) : undefined;
    try {
      const res = await fetch(keyUrl(), { credentials: 'omit', cache: 'no-store', signal: ctrl?.signal });
      const v = res.ok ? await res.json() : null;
      if (isPublicLogKey(v)) {
        const key = { kid: v.kid, pub: { kty: v.pub.kty, crv: v.pub.crv, x: v.pub.x, y: v.pub.y } };
        try { localStorage.setItem(LOG_KEY_STORE, JSON.stringify({ key, at: Date.now() })); } catch { /* ignore */ }
        return key;
      }
    } catch { /* offline or no answer: try again next time */ } finally {
      if (timer) clearTimeout(timer);
      asking = null;
    }
    return k?.key ?? null;
  })();
  return asking;
}
