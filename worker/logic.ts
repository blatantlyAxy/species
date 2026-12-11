// Pure rules for the log upload service, kept free of Cloudflare types so the game's own tests can check them.

/** The largest log the server takes, in bytes of text. A 30-turn life is about 25 KB. */
export const MAX_LOG_BYTES = 256 * 1024;
/** How long a log is kept before it is deleted. */
export const KEEP_DAYS = 90;
/** Uploads one device (one network address) may make in an hour. */
export const PER_HOUR = 10;
/** Uploads everyone together may make in a day, so a flood can't fill the store. */
export const PER_DAY = 300;
/** Logs kept at once; past this, new ones are refused until old ones expire or are deleted. */
export const MAX_STORED = 5000;

// No 0/O, 1/I/L: a code is read aloud or typed from a screenshot.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A short reference code like "K7Q-4MX", from 6 random bytes. */
export function makeCode(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < 6; i++) s += ALPHABET[bytes[i] % ALPHABET.length];
  return `${s.slice(0, 3)}-${s.slice(3)}`;
}

export const CODE_RE = /^[A-HJ-KM-NP-Z2-9]{3}-[A-HJ-KM-NP-Z2-9]{3}$/;

export function isCode(s: unknown): s is string {
  return typeof s === 'string' && CODE_RE.test(s);
}

/** Compare two secrets in time that doesn't depend on where they differ. */
export function sameSecret(a: string, b: string): boolean {
  const ea = new TextEncoder().encode(a);
  const eb = new TextEncoder().encode(b);
  let diff = ea.length ^ eb.length;
  for (let i = 0; i < Math.max(ea.length, eb.length); i++) diff |= (ea[i] ?? 0) ^ (eb[i] ?? 0);
  return diff === 0 && a.length > 0;
}

export interface UploadMeta {
  version: string;
  species: string;
  turns: number;
  ended: string;
  /** The first words of the player's note, for the list. */
  note: string;
}

const clip = (v: unknown, n: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, n) : '');

/** Check an upload's body. Returns the log and its list details, or why it was refused. */
export function readUpload(raw: unknown): { ok: true; log: string; meta: UploadMeta } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') return { ok: false, error: 'not a log' };
  const r = raw as Record<string, unknown>;
  if (typeof r.log !== 'string' || !r.log.startsWith('Species play log')) return { ok: false, error: 'not a Species log' };
  if (new TextEncoder().encode(r.log).length > MAX_LOG_BYTES) return { ok: false, error: 'log too large' };
  const turns = typeof r.turns === 'number' && Number.isFinite(r.turns) ? Math.max(0, Math.min(999, Math.round(r.turns))) : 0;
  return {
    ok: true, log: r.log,
    meta: { version: clip(r.version, 20), species: clip(r.species, 20), turns, ended: clip(r.ended, 80), note: clip(r.note, 140) },
  };
}

/** The hour and day buckets a time falls in, for rate limits. */
export function buckets(now: number): { hour: number; day: number } {
  return { hour: Math.floor(now / 3_600_000), day: Math.floor(now / 86_400_000) };
}

/** Whether another upload is allowed, given what has come in already. */
export function allowUpload(c: { mineThisHour: number; allToday: number; stored: number }): { ok: true } | { ok: false; error: string; status: number } {
  if (c.mineThisHour >= PER_HOUR) return { ok: false, status: 429, error: 'too many logs from this device this hour' };
  if (c.allToday >= PER_DAY) return { ok: false, status: 429, error: 'the log box is busy today' };
  if (c.stored >= MAX_STORED) return { ok: false, status: 507, error: 'the log box is full' };
  return { ok: true };
}
