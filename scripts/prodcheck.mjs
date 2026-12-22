// Runs after every `npm run build`. A live build (no SPECIES_STAGE, which is also what the phone apps use) must not
// carry the dev/test "open all species" button (TEST_OPEN_ALL in src/ui/stage.ts). Fails the build if it does.
import { readFileSync } from 'node:fs';

const stage = process.env.SPECIES_STAGE ?? '';
if (stage === '') {
  const html = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  // test-copy buttons: "open all species" (TEST_OPEN_ALL), "Preview only: try the hex map" (the hex demo)
  for (const [re, what] of [[/open all species/i, 'open all species'], [/Preview only: try the hex map/i, 'try the hex map']]) {
    if (re.test(html)) {
      console.error(`prod check: the live build contains the test-only "${what}" button`);
      process.exit(1);
    }
  }
  console.log('prod check ok: no test-only buttons in the live build');
}
