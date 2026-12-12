// Checks for the dev and test labels (src/ui/stage.ts, ENVIRONMENTS.md): the live game shows nothing, a test build
// labels itself, and each copy sends player logs to its own server. Runs with the rest of `npm test`.
import { JSDOM } from 'jsdom';
import { uploadUrl } from '../src/ui/logUpload';

const fail = (m: string): never => { throw new Error(m); };

async function load(stage: string | undefined) {
  if (stage === undefined) delete (globalThis as { __STAGE__?: string }).__STAGE__;
  else (globalThis as { __STAGE__?: string }).__STAGE__ = stage;
  // a fresh copy of the module each time, since STAGE is read once at load
  return import(`../src/ui/stage.ts?stage=${stage ?? 'none'}`) as Promise<typeof import('../src/ui/stage')>;
}

function page() {
  return new JSDOM('<!doctype html><html><head><title>Species</title></head><body></body></html>').window.document;
}

// prod: nothing at all
for (const s of [undefined, '', 'prod', 'TEST']) {
  const m = await load(s);
  const doc = page();
  m.showStageBadge(doc);
  if (m.STAGE !== '' || m.STAGE_TAG !== '') fail(`stage ${String(s)} should read as prod`);
  if (doc.title !== 'Species' || doc.querySelector('.stagebadge')) fail(`stage ${String(s)} changed the page`);
}

// dev and test: a label, a tab title and a tag for version lines
for (const s of ['dev', 'test'] as const) {
  const m = await load(s);
  const doc = page();
  m.showStageBadge(doc);
  const label = s.toUpperCase();
  if (m.STAGE !== s || m.STAGE_TAG !== ` · ${label}`) fail(`stage ${s} tag`);
  if (doc.title !== `[${label}] Species`) fail(`stage ${s} title: ${doc.title}`);
  const b = doc.querySelector('.stagebadge');
  if (!b || b.textContent !== label || !b.classList.contains(`stage-${s}`) || b.getAttribute('aria-hidden') !== 'true') fail(`stage ${s} badge`);
}

// each copy posts logs to its own Worker, so test logs never reach prod's log store
for (const host of ['species-dev.startswithakshay.workers.dev', 'species-test.startswithakshay.workers.dev', 'species.startswithakshay.workers.dev']) {
  if (uploadUrl({ protocol: 'https:', hostname: host }) !== '/api/log') fail(`${host} should send logs to itself`);
}

console.log('stage labels ok');
