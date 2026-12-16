// Runs after every `npm run build`. A live build (no SPECIES_STAGE, which is also what the phone apps use) must not
// carry the dev/test "open all species" button (TEST_OPEN_ALL in src/ui/stage.ts) or the pretend cloud save
// (2.5.0), and its legal pages must not be drafts (2.5.0: draft parts carry data-draft until Akshay approves them).
// Fails the build if any of these is left.
import { existsSync, readFileSync } from 'node:fs';

const stage = process.env.SPECIES_STAGE ?? '';
if (stage === '') {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  if (/open all species/i.test(html) || /pretend cloud/i.test(html)) {
    console.error('prod check: the live build contains a test-only button');
    process.exit(1);
  }
  for (const page of ['privacy.html', 'terms.html']) {
    const url = new URL(`../dist/${page}`, import.meta.url);
    if (existsSync(url) && /data-draft/.test(readFileSync(url, 'utf8'))) {
      console.error(`prod check: ${page} is still a draft. Remove its draft marks once the text is approved.`);
      process.exit(1);
    }
  }
  console.log('prod check ok: no test-only buttons and no draft pages in the live build');
}
