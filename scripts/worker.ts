// Checks for the 1.9.1 log service's rules (worker/logic.ts) and the game's upload address. The Worker itself is
// tried end to end with `wrangler dev` (see README); these run with the rest of `npm test`.
import { CODE_RE, KEEP_DAYS, MAX_LOG_BYTES, PER_DAY, PER_HOUR, allowUpload, buckets, isCode, makeCode, readUpload, sameSecret } from '../worker/logic';
import { LOG_SERVER, uploadUrl } from '../src/ui/logUpload';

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

console.log('worker checks ok');
