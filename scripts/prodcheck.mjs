// Runs after every `npm run build`. A live build (no SPECIES_STAGE, which is also what the phone apps use) must not
// carry the dev/test "open all species" button (TEST_OPEN_ALL in src/ui/stage.ts). Fails the build if it does.
import { readFileSync } from 'node:fs';

const stage = process.env.SPECIES_STAGE ?? '';
if (stage === '') {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  if (/open all species/i.test(html)) {
    console.error('prod check: the live build contains the test-only "open all species" button');
    process.exit(1);
  }
  console.log('prod check ok: no test-only buttons in the live build');
}
