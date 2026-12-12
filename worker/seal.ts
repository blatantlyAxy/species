// Sealed log lines (1.11.0). The game writes the detailed part of each turn's log (dice rolls, odds, event ids,
// where the hunters are) as sealed lines that only the game's server can open, so a log a player reads, copies
// or shares holds a plain story and nothing that would give the game's rules away.
//
// Sealing is public-key encryption: the server keeps a private key and hands out the matching public key. Each line
// is sealed with a fresh key pair of its own (ECDH P-256), the shared secret goes through HKDF-SHA-256 to an
// AES-256-GCM key, and the line is written as
//
//   #S1.<key id>.<the line's own public key>.<iv>.<ciphertext>
//
// all base64url. Only Web Crypto is used, so this file runs the same in the browser, the Worker and the tests.

export const SEAL_PREFIX = '#S1.';
const INFO = new TextEncoder().encode('species-log-seal-v1');

export interface PublicLogKey {
  /** A short id for the key, so the server can tell which key sealed a line. */
  kid: string;
  /** The public key, as a JSON Web Key (EC P-256, no private part). */
  pub: JsonWebKey;
}

export interface LogKeyPair extends PublicLogKey {
  /** The private key. Kept only by the server; never sent anywhere. */
  priv: JsonWebKey;
}

const subtle = () => globalThis.crypto.subtle;

export function b64u(bytes: Uint8Array): string {
  let s = '';
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function unb64u(s: string): Uint8Array<ArrayBuffer> {
  const t = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(t + '='.repeat((4 - (t.length % 4)) % 4));
  const out = new Uint8Array(new ArrayBuffer(bin.length));
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const B64U_RE = /^[A-Za-z0-9_-]+$/;

/** Whether this is a usable public key: EC P-256 with x and y, and no private part. */
export function isPublicLogKey(v: unknown): v is PublicLogKey {
  if (!v || typeof v !== 'object') return false;
  const k = v as Record<string, unknown>;
  const pub = k.pub as Record<string, unknown> | undefined;
  return typeof k.kid === 'string' && /^[a-z0-9]{8,16}$/.test(k.kid) && !!pub && typeof pub === 'object'
    && pub.kty === 'EC' && pub.crv === 'P-256' && typeof pub.x === 'string' && typeof pub.y === 'string'
    && B64U_RE.test(pub.x) && B64U_RE.test(pub.y) && pub.d === undefined;
}

async function kidOf(raw: ArrayBuffer): Promise<string> {
  const h = new Uint8Array(await subtle().digest('SHA-256', raw));
  return [...h.slice(0, 6)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A new key pair for the server. */
export async function newLogKeyPair(): Promise<LogKeyPair> {
  const kp = (await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const raw = await subtle().exportKey('raw', kp.publicKey);
  const pub = await subtle().exportKey('jwk', kp.publicKey);
  const priv = await subtle().exportKey('jwk', kp.privateKey);
  return { kid: await kidOf(raw), pub: { kty: pub.kty, crv: pub.crv, x: pub.x, y: pub.y }, priv };
}

async function aesKey(shared: ArrayBuffer, salt: Uint8Array<ArrayBuffer>, use: KeyUsage): Promise<CryptoKey> {
  const base = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt, info: INFO }, base, { name: 'AES-GCM', length: 256 }, false, [use]);
}

/** Seal one piece of text (it may span lines) into a single sealed line. */
export async function sealText(key: PublicLogKey, text: string): Promise<string> {
  const them = await subtle().importKey('jwk', { ...key.pub, ext: true }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const mine = (await subtle().generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])) as CryptoKeyPair;
  const epk = new Uint8Array(await subtle().exportKey('raw', mine.publicKey));
  const shared = await subtle().deriveBits({ name: 'ECDH', public: them }, mine.privateKey, 256);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const k = await aesKey(shared, epk, 'encrypt');
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(text)));
  return `${SEAL_PREFIX}${key.kid}.${b64u(epk)}.${b64u(iv)}.${b64u(ct)}`;
}

/** Open one sealed line with the server's key. Null if it isn't a sealed line, or isn't this key's, or was altered. */
export async function openSealed(pair: LogKeyPair, line: string): Promise<string | null> {
  if (!line.startsWith(SEAL_PREFIX)) return null;
  const parts = line.slice(SEAL_PREFIX.length).trim().split('.');
  if (parts.length !== 4 || parts[0] !== pair.kid || !parts.slice(1).every((p) => B64U_RE.test(p))) return null;
  try {
    const epk = unb64u(parts[1]);
    const them = await subtle().importKey('raw', epk, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const mine = await subtle().importKey('jwk', pair.priv, { name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']);
    const shared = await subtle().deriveBits({ name: 'ECDH', public: them }, mine, 256);
    const k = await aesKey(shared, epk, 'decrypt');
    const pt = await subtle().decrypt({ name: 'AES-GCM', iv: unb64u(parts[2]) }, k, unb64u(parts[3]));
    return new TextDecoder().decode(pt);
  } catch {
    return null;
  }
}

/** A whole log with every sealed line opened in place (or marked when it can't be). */
export async function openLog(pair: LogKeyPair, text: string): Promise<{ text: string; opened: number; failed: number }> {
  let opened = 0;
  let failed = 0;
  const out: string[] = [];
  for (const line of text.split('\n')) {
    if (!line.startsWith(SEAL_PREFIX)) { out.push(line); continue; }
    const t = await openSealed(pair, line);
    if (t === null) { failed++; out.push('(a sealed entry that could not be opened: another key, or the text was changed)'); }
    else { opened++; out.push(t, ''); }
  }
  return { text: out.join('\n'), opened, failed };
}
