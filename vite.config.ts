import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';

// Which copy of the game to build: unset for the live game (prod), 'dev' or 'test' for the other two environments.
// See ENVIRONMENTS.md. Anything else is refused, so a typo can't quietly build the wrong thing.
const STAGE = process.env.SPECIES_STAGE ?? '';
if (STAGE !== '' && STAGE !== 'dev' && STAGE !== 'test') {
  throw new Error(`SPECIES_STAGE must be empty, "dev" or "test", not "${STAGE}"`);
}

/** Dev and test builds only: name the installable app "Species TEST" (or DEV) so it can't be mistaken for the live
 *  one on a home screen, and ask search engines not to list the site. The live build is left exactly as it was. */
function stageFiles(): Plugin {
  return {
    name: 'species-stage',
    apply: 'build',
    closeBundle() {
      if (!STAGE) return;
      const out = fileURLToPath(new URL('./dist', import.meta.url));
      const label = STAGE.toUpperCase();
      const mf = resolve(out, 'manifest.webmanifest');
      const m = JSON.parse(readFileSync(mf, 'utf8'));
      m.name = `${m.name} ${label}`;
      m.short_name = `${m.short_name} ${label}`;
      writeFileSync(mf, JSON.stringify(m, null, 2) + '\n');
      writeFileSync(resolve(out, '_headers'), '/*\n  X-Robots-Tag: noindex\n');
    },
  };
}

/** 2.8.0: put the game's one big inlined script at the end of the page instead of the head, so the browser reaches the
 *  splash (index.html's #splash) and paints it before it reads three megabytes of script. A module script runs after
 *  the page is read either way, so nothing else changes. */
function scriptLast(): Plugin {
  return {
    name: 'species-script-last',
    apply: 'build',
    enforce: 'post',
    generateBundle(_opts, bundle) {
      const html = bundle['index.html'];
      if (!html || html.type !== 'asset' || typeof html.source !== 'string') return;
      const src = html.source;
      const start = src.indexOf('<script type="module"');
      const end = start < 0 ? -1 : src.indexOf('</script>', start);
      const body = src.lastIndexOf('</body>');
      if (start < 0 || end < 0 || body < end) return;
      const tag = src.slice(start, end + '</script>'.length);
      const rest = src.slice(0, start) + src.slice(end + '</script>'.length);
      const at = rest.lastIndexOf('</body>');
      html.source = rest.slice(0, at) + tag + '\n  ' + rest.slice(at);
    },
  };
}

export default defineConfig({
  plugins: [react(), viteSingleFile(), scriptLast(), stageFiles()],
  base: './',
  define: {
    __BUILD_DATE__: JSON.stringify(new Date().toISOString().slice(0, 10)),
    __STAGE__: JSON.stringify(STAGE),
    // 2.8.0 groundwork: SPECIES_PHASER=1 swaps the tile map for the Phaser one (src/ui/phaser). Off everywhere else,
    // so dev, test and live builds are byte-for-byte as before and Phaser is left out of them.
    __PHASER_MAP__: JSON.stringify(process.env.SPECIES_PHASER === '1'),
  },
});
