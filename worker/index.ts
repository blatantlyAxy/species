// The Species Worker. It serves the game (the built files in dist/) and, from 1.9.1, one small service: players can
// send a life's play log with one tap, and the developer reads them on a private page.
//
//   POST /api/log          a player's log; answers { code } (a reference like "K7Q-4MX"). Open to any origin, so the
//                          store apps can send too. Size-capped and rate-limited.
//   GET  /api/log-key      the public key the game seals each log's detail with (1.11.0). The same for everyone;
//                          the private half never leaves the Durable Object, so only /api/logs below can open it.
//   GET  /logs             the private reading page (it asks for the key; nothing is shown without it)
//   GET  /api/logs         list, newest first          } need  Authorization: Bearer <LOG_ADMIN_KEY>
//   GET  /api/logs/:code   one log as text, opened     } LOG_ADMIN_KEY is a Worker secret set in the
//   POST /api/logs/open    open a pasted log           }
//   DELETE /api/logs/:code delete one                  } Cloudflare dashboard; without it these answer 503.
//   ANY  /m/*              2.8.0: PostHog's address, passed through to PostHog (US), so ad blockers that hide
//                          posthog.com don't hide players. /m/static/* goes to PostHog's file server.
//
// Logs live in one SQLite-backed Durable Object, so no database, namespace or bucket has to be created by hand.
// Each log is deleted after KEEP_DAYS. Network addresses are never stored: a salted hash of one is kept for an
// hour or a day only to count uploads for the rate limit.

import { DurableObject } from 'cloudflare:workers';
import { KEEP_DAYS, allowUpload, buckets, isCode, makeCode, readUpload, sameSecret } from './logic';
import type { UploadMeta } from './logic';
import { ADMIN_PAGE } from './admin';
import { PH_PATH, toPostHog } from './posthog';
import { newLogKeyPair, openLog } from './seal';
import type { LogKeyPair, PublicLogKey } from './seal';

export interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  LOGBOX: DurableObjectNamespace<LogBox>;
  LOG_ADMIN_KEY?: string;
}

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
};

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra } });

const NO_INDEX = { 'X-Robots-Tag': 'noindex', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' };

export class LogBox extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS logs (
      code TEXT PRIMARY KEY, created INTEGER NOT NULL, version TEXT, species TEXT, turns INTEGER, ended TEXT, note TEXT,
      size INTEGER NOT NULL, body TEXT NOT NULL)`);
    this.sql.exec('CREATE INDEX IF NOT EXISTS logs_created ON logs(created)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS hits (who TEXT NOT NULL, hour INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (who, hour))');
    this.sql.exec('CREATE TABLE IF NOT EXISTS days (day INTEGER PRIMARY KEY, n INTEGER NOT NULL)');
    this.sql.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  }

  private salt(): string {
    const row = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'salt').toArray()[0];
    if (row) return String(row.v);
    const s = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
    this.sql.exec('INSERT INTO meta (k, v) VALUES (?, ?)', 'salt', s);
    return s;
  }

  private async who(ip: string): Promise<string> {
    const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${this.salt()}|${ip}`));
    return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  async add(ip: string, log: string, meta: UploadMeta): Promise<{ ok: true; code: string } | { ok: false; status: number; error: string }> {
    const now = Date.now();
    const { hour, day } = buckets(now);
    const who = await this.who(ip);
    const one = (q: string, ...b: unknown[]) => Number(this.sql.exec(q, ...b).toArray()[0]?.n ?? 0);
    const verdict = allowUpload({
      mineThisHour: one('SELECT n FROM hits WHERE who = ? AND hour = ?', who, hour),
      allToday: one('SELECT n FROM days WHERE day = ?', day),
      stored: one('SELECT COUNT(*) AS n FROM logs'),
    });
    if (!verdict.ok) return verdict;
    let code = '';
    for (let i = 0; i < 8 && !code; i++) {
      const c = makeCode(crypto.getRandomValues(new Uint8Array(6)));
      if (!one('SELECT COUNT(*) AS n FROM logs WHERE code = ?', c)) code = c;
    }
    if (!code) return { ok: false, status: 503, error: 'try again' };
    this.sql.exec(
      'INSERT INTO logs (code, created, version, species, turns, ended, note, size, body) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      code, now, meta.version, meta.species, meta.turns, meta.ended, meta.note, log.length, log,
    );
    this.sql.exec('INSERT INTO hits (who, hour, n) VALUES (?, ?, 1) ON CONFLICT(who, hour) DO UPDATE SET n = n + 1', who, hour);
    this.sql.exec('INSERT INTO days (day, n) VALUES (?, 1) ON CONFLICT(day) DO UPDATE SET n = n + 1', day);
    if ((await this.ctx.storage.getAlarm()) === null) await this.ctx.storage.setAlarm(now + 3_600_000);
    return { ok: true, code };
  }

  /** The sealing key pair, made the first time it is needed and kept here for good. */
  private async keyPair(): Promise<LogKeyPair> {
    const row = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'sealkey').toArray()[0];
    if (row) return JSON.parse(String(row.v)) as LogKeyPair;
    const kp = await newLogKeyPair();
    this.sql.exec('INSERT OR IGNORE INTO meta (k, v) VALUES (?, ?)', 'sealkey', JSON.stringify(kp));
    const kept = this.sql.exec('SELECT v FROM meta WHERE k = ?', 'sealkey').toArray()[0];
    return JSON.parse(String(kept.v)) as LogKeyPair;
  }

  /** The public half only. */
  async publicKey(): Promise<PublicLogKey> {
    const kp = await this.keyPair();
    return { kid: kp.kid, pub: kp.pub };
  }

  /** A log's text with its sealed lines opened. */
  async open(text: string): Promise<string> {
    const res = await openLog(await this.keyPair(), text);
    return res.failed ? `${res.text}\n\n(${res.failed} sealed ${res.failed === 1 ? 'entry' : 'entries'} could not be opened)` : res.text;
  }

  list(): Record<string, unknown>[] {
    return this.sql.exec('SELECT code, created, version, species, turns, ended, note, size FROM logs ORDER BY created DESC LIMIT 500').toArray();
  }

  get(code: string): string | null {
    const row = this.sql.exec('SELECT body FROM logs WHERE code = ?', code).toArray()[0];
    return row ? String(row.body) : null;
  }

  remove(code: string): boolean {
    return this.sql.exec('DELETE FROM logs WHERE code = ?', code).rowsWritten > 0;
  }

  /** Hourly: delete logs past their keep date and rate-limit counts that no longer matter. */
  async alarm(): Promise<void> {
    const now = Date.now();
    const { hour, day } = buckets(now);
    this.sql.exec('DELETE FROM logs WHERE created < ?', now - KEEP_DAYS * 86_400_000);
    this.sql.exec('DELETE FROM hits WHERE hour < ?', hour - 1);
    this.sql.exec('DELETE FROM days WHERE day < ?', day - 2);
    const left = Number(this.sql.exec('SELECT COUNT(*) AS n FROM logs').toArray()[0]?.n ?? 0);
    const counting = Number(this.sql.exec('SELECT COUNT(*) AS n FROM hits').toArray()[0]?.n ?? 0);
    if (left || counting) await this.ctx.storage.setAlarm(now + 3_600_000);
  }
}

function box(env: Env) {
  return env.LOGBOX.get(env.LOGBOX.idFromName('logs'));
}

async function upload(req: Request, env: Env): Promise<Response> {
  const declared = Number(req.headers.get('Content-Length') ?? 0);
  if (declared > 400 * 1024) return json({ error: 'log too large' }, 413, CORS);
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > 400 * 1024) return json({ error: 'log too large' }, 413, CORS);
    raw = JSON.parse(text);
  } catch {
    return json({ error: 'not a log' }, 400, CORS);
  }
  const up = readUpload(raw);
  if (!up.ok) return json({ error: up.error }, 400, CORS);
  const ip = req.headers.get('CF-Connecting-IP') ?? 'unknown';
  const res = await box(env).add(ip, up.log, up.meta);
  return res.ok ? json({ code: res.code }, 201, CORS) : json({ error: res.error }, res.status, CORS);
}

async function admin(req: Request, env: Env, url: URL): Promise<Response> {
  const key = env.LOG_ADMIN_KEY ?? '';
  if (!key) return json({ error: 'The log reader is not set up: add the LOG_ADMIN_KEY secret to this Worker.' }, 503, NO_INDEX);
  const given = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!sameSecret(given, key)) {
    await new Promise((r) => setTimeout(r, 400));
    return json({ error: 'wrong key' }, 401, NO_INDEX);
  }
  const code = url.pathname.slice('/api/logs/'.length);
  if (url.pathname === '/api/logs/open') {
    if (req.method !== 'POST') return json({ error: 'not allowed' }, 405, NO_INDEX);
    const text = await req.text();
    if (text.length > 600 * 1024) return json({ error: 'too large' }, 413, NO_INDEX);
    return new Response(await box(env).open(text), { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...NO_INDEX } });
  }
  if (url.pathname === '/api/logs' && req.method === 'GET') return json({ logs: await box(env).list() }, 200, NO_INDEX);
  if (!isCode(code)) return json({ error: 'not found' }, 404, NO_INDEX);
  if (req.method === 'GET') {
    const stub = box(env);
    const body = await stub.get(code);
    return body === null ? json({ error: 'not found' }, 404, NO_INDEX)
      : new Response(await stub.open(body), { headers: { 'Content-Type': 'text/plain; charset=utf-8', ...NO_INDEX } });
  }
  if (req.method === 'DELETE') return json({ deleted: await box(env).remove(code) }, 200, NO_INDEX);
  return json({ error: 'not allowed' }, 405, NO_INDEX);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname.startsWith(PH_PATH + '/')) return toPostHog(req, url);
    if (url.pathname === '/api/log') {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (req.method === 'POST') return upload(req, env);
      return json({ error: 'not allowed' }, 405, CORS);
    }
    if (url.pathname === '/api/log-key') {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
      if (req.method !== 'GET') return json({ error: 'not allowed' }, 405, CORS);
      return json(await box(env).publicKey(), 200, { ...CORS, 'Cache-Control': 'public, max-age=3600' });
    }
    if (url.pathname === '/api/logs' || url.pathname.startsWith('/api/logs/')) return admin(req, env, url);
    if (url.pathname === '/logs' || url.pathname === '/logs/') {
      return new Response(ADMIN_PAGE, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8', ...NO_INDEX,
          'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        },
      });
    }
    return env.ASSETS.fetch(req);
  },
};
