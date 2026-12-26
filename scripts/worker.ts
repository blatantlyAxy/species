// Checks for the 1.9.1 log service's rules (worker/logic.ts) and the game's upload address. The Worker itself is
// tried end to end with `wrangler dev` (see README); these run with the rest of `npm test`.
import { CODE_RE, KEEP_DAYS, MAX_LOG_BYTES, PER_DAY, PER_HOUR, allowUpload, buckets, isCode, makeCode, readUpload, sameSecret } from '../worker/logic';
import { LOG_SERVER, uploadUrl } from '../src/ui/logUpload';
import { keyUrl } from '../src/ui/logKey';
import { SEAL_PREFIX, b64u, isPublicLogKey, newLogKeyPair, openLog, openSealed, sealText, unb64u } from '../worker/seal';

const fail = (m: string): never => { throw new Error(m); };

// codes: short, unambiguous, always valid
for (let i = 0; i < 2000; i++) {
  const c = makeCode(crypto.getRandomValues(new Uint8Array(6)));
  if (!isCode(c) || !CODE_RE.test(c)) fail('bad code ' + c);
  if (/[01OIL]/.test(c)) fail('code uses a look-alike character: ' + c);
}
if (makeCode(new Uint8Array([0, 0, 0, 0, 0, 0])) !== 'AAA-AAA') fail('code from zero bytes');
for (const bad of ['', 'AAA-AA', 'aaa-aaa', 'AAA_AAA', 'A0A-AAA', '../etc', 'AAA-AAAA', 42]) if (isCode(bad)) fail('accepted a bad code: ' + bad);

// secrets
if (!sameSecret('k3y', 'k3y') || sameSecret('k3y', 'k3z') || sameSecret('k3y', 'k3') || sameSecret('', '')) fail('sameSecret');

// uploads
const log = 'Species play log\n-- Turn 1 --\nChose: Rest';
const ok = readUpload({ log, version: '1.9.1', species: 'mouse', turns: 12.4, ended: 'Eaten', note: 'line\none' });
if (!ok.ok || ok.meta.turns !== 12 || ok.meta.note !== 'line one' || ok.meta.species !== 'mouse') fail('readUpload good: ' + JSON.stringify(ok));
const clipped = readUpload({ log, note: 'x'.repeat(500), species: 'y'.repeat(99), turns: 1e9 });
if (!clipped.ok || clipped.meta.note.length !== 140 || clipped.meta.species.length !== 20 || clipped.meta.turns !== 999) fail('readUpload should clip');
for (const bad of [null, 'text', {}, { log: 'hello' }, { log: 42 }, { log: 'Species play log' + 'x'.repeat(MAX_LOG_BYTES) }]) {
  if (readUpload(bad).ok) fail('readUpload accepted ' + JSON.stringify(bad).slice(0, 60));
}

// limits
if (!allowUpload({ mineThisHour: PER_HOUR - 1, allToday: PER_DAY - 1, stored: 0 }).ok) fail('should allow under the limits');
const busy = allowUpload({ mineThisHour: PER_HOUR, allToday: 0, stored: 0 });
if (busy.ok || busy.status !== 429) fail('per-hour limit');
if (allowUpload({ mineThisHour: 0, allToday: PER_DAY, stored: 0 }).ok) fail('per-day limit');
const full = allowUpload({ mineThisHour: 0, allToday: 0, stored: 5000 });
if (full.ok || full.status !== 507) fail('store limit');
const b = buckets(Date.UTC(2026, 11, 11, 18, 30));
if (b.hour !== buckets(Date.UTC(2026, 11, 11, 18, 59)).hour || b.hour === buckets(Date.UTC(2026, 11, 11, 19, 0)).hour) fail('hour buckets');
if (KEEP_DAYS !== 90) fail('logs are promised to be deleted after 90 days');

// where the game sends: its own site when served by the Worker, the hosted one from the store apps
if (uploadUrl({ protocol: 'https:', hostname: 'species.startswithakshay.workers.dev' }) !== '/api/log') fail('same-site upload');
if (uploadUrl({ protocol: 'https:', hostname: 'localhost' }) !== `${LOG_SERVER}/api/log`) fail('app upload');
if (uploadUrl({ protocol: 'capacitor:', hostname: 'localhost' }) !== `${LOG_SERVER}/api/log`) fail('ios app upload');

// the key is fetched from beside the upload address
if (keyUrl({ protocol: 'https:', hostname: 'species.startswithakshay.workers.dev' }) !== '/api/log-key') fail('same-site key');
if (keyUrl({ protocol: 'capacitor:', hostname: 'localhost' }) !== `${LOG_SERVER}/api/log-key`) fail('app key');

// 1.11.0 sealing: a sealed line opens with the right key only, and only if untouched
for (const n of [0, 1, 2, 3, 200]) {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  if (b64u(unb64u(b64u(bytes))) !== b64u(bytes) || unb64u(b64u(bytes)).length !== n) fail('base64url round trip ' + n);
}
const pair = await newLogKeyPair();
const other = await newLogKeyPair();
const pub = { kid: pair.kid, pub: pair.pub };
if (!isPublicLogKey(pub)) fail('a fresh public key should be usable');
if (isPublicLogKey({ kid: pair.kid, pub: pair.priv })) fail('a key with its private part must never be taken as a public key');
for (const bad of [null, {}, { kid: 'x', pub: pair.pub }, { kid: pair.kid, pub: { ...pair.pub, crv: 'P-384' } }]) if (isPublicLogKey(bad)) fail('bad key accepted');
const secret = '-- Turn 4 --\nRolls: Event 12% rolled 7 yes\nPredators: here (Clover Field): Fox';
const line = await sealText(pub, secret);
if (!line.startsWith(SEAL_PREFIX + pair.kid + '.') || line.includes('\n') || /Fox|Rolls|Turn/.test(line)) fail('a sealed line should be one opaque line');
if (await openSealed(pair, line) !== secret) fail('the right key should open a sealed line');
if ((await sealText(pub, secret)) === line) fail('sealing the same text twice should differ');
if (await openSealed(other, line) !== null) fail('another key must not open it');
const parts = line.split('.');
const flipped = [...parts.slice(0, 4), parts[4].slice(0, -2) + (parts[4].endsWith('AA') ? 'BB' : 'AA')].join('.');
if (await openSealed(pair, flipped) !== null) fail('an altered line must not open');
const whole = await openLog(pair, ['Species play log', '== Detail ==', line, flipped, 'end'].join('\n'));
if (whole.opened !== 1 || whole.failed !== 1 || !whole.text.includes('Predators: here') || !whole.text.startsWith('Species play log')) fail('openLog: ' + JSON.stringify(whole));

// 2.8.0: PostHog through the game's own address
{
  const { proxyHost } = await import('../src/ui/posthog');
  const { toPostHog, PH_API, PH_ASSETS } = await import('../worker/posthog');
  const at = (hostname: string, protocol = 'https:') => ({ protocol, hostname, origin: `${protocol}//${hostname}` });
  if (proxyHost(at('species.startswithakshay.workers.dev'), '') !== 'https://species.startswithakshay.workers.dev/m') fail('live site uses its own /m');
  if (proxyHost(at('species-dev.startswithakshay.workers.dev'), 'dev') !== 'https://species-dev.startswithakshay.workers.dev/m') fail('dev site uses its own /m');
  if (proxyHost(at('html-classic.itch.zone'), '') !== 'https://species.startswithakshay.workers.dev/m') fail('itch uses the live Worker');
  if (proxyHost(at('localhost', 'capacitor:'), 'test') !== 'https://species-test.startswithakshay.workers.dev/m') fail('a test app uses the test Worker');
  if (proxyHost(at('evil.workers.dev'), '') !== 'https://species.startswithakshay.workers.dev/m') fail('another workers.dev site must not count as ours');
  const seen: { url: string; init: any }[] = [];
  const realFetch = globalThis.fetch;
  (globalThis as any).fetch = async (url: string, init: any) => { seen.push({ url, init }); return new Response('{}', { status: 200, headers: { 'set-cookie': 'a=b', 'access-control-allow-origin': '*' } }); };
  try {
    const req = new Request('https://species-dev.startswithakshay.workers.dev/m/i/v0/e/?ip=0&ver=1', { method: 'POST', body: '{"x":1}', headers: { cookie: 'mine=1', 'cf-connecting-ip': '1.2.3.4', 'content-type': 'application/json' } });
    const res = await toPostHog(req, new URL(req.url));
    const sent = seen[0];
    if (sent.url !== `https://${PH_API}/i/v0/e/?ip=0&ver=1`) fail('events go to PostHog with their path and query: ' + sent.url);
    const h = new Headers(sent.init.headers);
    if (h.get('cookie') || h.get('host') !== PH_API || h.get('x-forwarded-for') !== '1.2.3.4') fail('headers to PostHog');
    if (new TextDecoder().decode(sent.init.body) !== '{"x":1}') fail('the body passes through');
    if (res.headers.get('set-cookie') || res.headers.get('access-control-allow-origin') !== '*') fail('answer headers');
    const req2 = new Request('https://species.startswithakshay.workers.dev/m/static/array.js');
    await toPostHog(req2, new URL(req2.url));
    if (seen[1].url !== `https://${PH_ASSETS}/static/array.js` || seen[1].init.body !== undefined) fail('static files come from PostHog\'s file server');
  } finally { globalThis.fetch = realFetch; }
}

console.log('worker checks ok');
