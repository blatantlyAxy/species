# Species

A turn-based evolution game. Live one animal's life at a time, die often, come back stranger.

**Play it:** https://species.startswithakshay.workers.dev (works offline once loaded; add it to your home screen to install it)

Nine species since 1.18: Field Mouse and Deer from the start; Hare, Moose, Wolf, Tiger and the Hawk (the first that flies) to unlock; and two hidden
species to find, the Mayfly and the Dormouse. Eight places,
about twenty events, six stats, four meters, birth luck, Gene Points, three mutations, a codex, account levels and perks,
sight tiers, a minimap, a tutorial and an in-game guide. Progress is saved on the device, with save codes to move it.

New to the game's terms? The game has a How to play screen. The full reference is [GLOSSARY.md](GLOSSARY.md), and
[CHANGELOG.md](CHANGELOG.md) lists what each version changed.

## Credits

Built on the foundation laid by [TierZoo](https://www.tierzoo.com), the YouTube series by Patrick "Patch" Lacey that explains
evolution as if animals were players choosing builds. Species is an independent fan-made game, not affiliated with or endorsed by TierZoo.

## Run it

```bash
npm install
npm run dev            # local dev server
npm test               # typecheck, sim snapshot, engine checks, log service rules, tutorial rules, UI smoke test
npm run build          # the site in dist/ (one HTML file plus the manifest, icons and service worker)
npm run preview        # serve dist/ locally, with the service worker
npm run sim            # headless balance simulation (a bot plays hundreds of lives)
```

Pushing to `main` deploys the live game to Cloudflare Workers. Changes reach it through a dev copy and a test copy first; [ENVIRONMENTS.md](ENVIRONMENTS.md) has the addresses and how a build is promoted. `wrangler.jsonc` serves `dist/` and runs `worker/index.ts` for the log service. GitHub Actions runs `npm test` and the build on every push.

### Player logs (1.9.1)

Send log on the feedback screen posts a life's log to `POST /api/log`, which stores it and answers with a reference code. Logs are kept in one SQLite-backed Durable Object (`LogBox`, created by the `v1` migration on deploy) and deleted after 90 days. Uploads are capped at 256 KB, 10 per device per hour, 300 a day and 5,000 stored. Network addresses are only kept as a salted hash, for the hourly limit.

Read them at `/logs` (for example https://species.startswithakshay.workers.dev/logs). The page asks for a key, which is the Worker secret `LOG_ADMIN_KEY`. Set it once in the Cloudflare dashboard: Workers & Pages, species, Settings, Variables and Secrets, Add, type Secret, name `LOG_ADMIN_KEY`, value a long random string. Without it the page answers that the reader is not set up. Secrets stay across deploys.

From 1.11.0 each log has a plain story and a sealed detail. The game fetches a public key from `GET /api/log-key` and seals each turn's detail on the device (`worker/seal.ts`: ECDH P-256, HKDF-SHA-256, AES-256-GCM). The private key is made by the `LogBox` Durable Object the first time it is asked and never leaves it, so there is nothing to set up. `/logs` shows every log with its detail opened, and "Open a pasted log" opens one a player emailed or copied. If the Durable Object's storage were ever wiped, older sealed lines could no longer be opened.

To try the Worker locally: `npm run build`, put `LOG_ADMIN_KEY=anything` in `.dev.vars` (ignored by git), then `npx wrangler dev`.

## Phone apps

The App Store and Google Play builds wrap the same game with [Capacitor 8](https://capacitorjs.com). The built `dist/` is copied into each app, so the apps work offline and never load the website.

- App ID (iOS bundle ID and Play package name): `dev.startswithakshay.species`. It can never change after the first upload to either store.
- `npm run app:sync` builds the app version of the game (`npm run build:app`: the live build with the board on, and the apps' version numbers set from `src/ui/version.ts`) and copies it into `ios/` and `android/`. Run it before opening either project.
- Android: open `android/` in Android Studio 2025.2.1 or newer (JDK 21). Targets API 36. Before each upload, raise `versionCode` in `android/app/build.gradle` (scheme: 1.9.2 is 10902) and set `versionName`.
- iPhone: needs macOS with Xcode 26 or newer. Open `ios/App/App.xcodeproj`, pick your team under Signing, then Product > Archive. Set the version in the target's General tab. iPhone only and portrait only; `ITSAppUsesNonExemptEncryption` is false.
- App-only code is in `src/ui/native.ts`: haptics, the privacy link. On the website it all falls back to the browser.
- Saves: `src/ui/storage.ts` is the only code that reads or writes them; `src/ui/saveBackend.ts` decides where they live (localStorage on the web, mirrored to native storage in the apps). `SAVES.md` has the plan for native-first storage and cloud saves.
- Icons and splash screens come from `assets/` (1024 px sources). Change those, then `npm run app:icons`.
- The privacy policy is `public/privacy.html`, served at `/privacy`. Both stores require its URL. It covers Send log; update it before shipping anything else that sends data off the device.

## Layout

- `src/engine/` all game rules in plain TypeScript, no UI code. Reusable for pixel and mobile builds.
  - `data.ts` species, places and paths (the map graph), events, traits, perks
  - `world.ts` food, populations, wandering predators, path finding
  - `run.ts` the turn loop: upkeep, event draw, actions, threat rolls, goals, the view and the minimap
  - `meta.ts` account, save schema and migration, death payout, codex, unlocks
  - `save.ts` save codes; `tutorial.ts` tips and first-death coaching; `alerts.ts` meter warnings (for the Status button and the Meter low tip)
- `src/ui/` React UI. `App.tsx` screens, `PlayParts.tsx` (the Play screen's Status button, scene bars, corner map, sheets and action dock), `pixel/art.ts` (sprites, palette and scene drawing as pure functions) and `pixel/PixelScene.tsx` (the canvas), `Minimap.tsx`, `Guide.tsx` (How to play), `storage.ts` (saves and backup, the only way in) and `saveBackend.ts` (where saves live), `Support.tsx` (feedback, crash screen)
- `public/` manifest, icons and `sw.js` (network first, cache as the offline fallback)
- `worker/` the Cloudflare Worker: `index.ts` (serves the game, the log upload and the private `/logs` page), `logic.ts` (limits and checks, tested by `scripts/worker.ts`), `admin.ts` (the reader page), `seal.ts` (sealing and opening the log's detail, shared with the game)
- `scripts/` `sim.ts` balance bot and `sim.snapshot.txt` (its expected output), `core.ts` engine checks, `tutorial.ts`, `uitest.tsx`, `trace.ts` (prints one life)
- `epics/` planned work (the pixel scene layer; see its status section for what is built)

To change a sprite, edit its grid in `src/ui/pixel/art.ts`: 16 rows of 16 characters from the palette at the top of that file. `npm run test:core` checks every grid.

## Rules that keep it safe to change

- **Mechanics changes show up in the sim.** `npm run test:sim` compares the bot's results with `scripts/sim.snapshot.txt`. If you meant to change balance, regenerate it with `npx tsx scripts/sim.ts 300 > scripts/sim.snapshot.txt` and say so in the commit.
- **Saves must keep loading.** When `Account` changes shape, bump `SAVE_VERSION` in `meta.ts` and teach `normalizeAccount` the step. Storage key names never change. The order of `PATHS` in `data.ts` is part of saved lives.
- Bump `VERSION` in `src/ui/version.ts` on every shipped change, and update `GLOSSARY.md`, `src/ui/Guide.tsx` and `CHANGELOG.md` when a term or screen changes.

## Contested rolls in one line

Chance = 50% + 8 points per stat of difference, clamped to 5% to 95%.
