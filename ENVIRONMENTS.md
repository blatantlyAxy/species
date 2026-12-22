# Dev, test and prod

Species runs as three separate copies of the game. Each has its own address, its own player logs and its own saves.

| Copy | Address | Branch | For | Deployed by |
|---|---|---|---|---|
| **dev** | https://species-dev.startswithakshay.workers.dev | `dev` | Claude's working copy. Changes land here first and may be rough. | GitHub Actions (`deploy.yml`) on every push to `dev` |
| **test** | https://species-test.startswithakshay.workers.dev | `test` | Akshay's acceptance testing (UAT). Only builds Claude thinks are ready. | GitHub Actions (`deploy.yml`) on every push to `test` |
| **prod** | https://species.startswithakshay.workers.dev | `main` | The live game players use. | Cloudflare's Git integration, as before |

Dev and test show a small **DEV** or **TEST** label at the top of every screen, put `[TEST]` in the tab title, add
`· TEST` after the build date in the version line, feedback mail and play logs, install to a home screen as
"Species TEST", and ask search engines not to list them. Prod shows none of this and builds exactly as before.

## How a change moves

```
feature branch --PR--> dev --fast-forward--> test --PR, "Create a merge commit"--> main (live)
```

1. **Build it on dev.** Claude works on a branch and opens a pull request into `dev`. CI runs the tests and the
   Android build. Merging it deploys the dev copy. Claude can do this without asking, because dev isn't public.
2. **Hand it to test.** When a version is ready for you to try, Claude moves `test` to exactly what `dev` has:
   `git push origin origin/dev:test`. That is a fast-forward, so test gets the same commits, nothing rebuilt by hand.
   The push deploys the test copy and Claude tells you the version to try.
3. **Ship it.** When you say a test build is good, Claude opens a pull request from `test` into `main`. Merging it
   (with **Create a merge commit**, not Squash) puts exactly the commits you tested on the live game. Merging stays
   your yes.

Rules that keep the three in step:

- `main` only takes pull requests from `test`, and `test` only moves forward to what `dev` has. Then what you tested
  is what ships.
- Never squash or rebase a `test` into `main` pull request. Squashing gives `main` different commits from `test`, and
  the next release then shows old changes again or conflicts.
- If something ever has to go straight to `main` (an urgent fix), merge `main` back into `dev` straight after, so the
  next release carries it.
- Bump `VERSION` on `dev`, as the README says. Test and prod show the version they were given.

## What is kept apart

- **Saves.** A browser keeps each address's saves separately, so playing on test never touches your live save.
  Save codes move a save between them if you want your live progress on test.
- **Player logs.** Each copy is its own Worker with its own Durable Object, so logs sent from test land in test's
  `/logs`, never in prod's. Each copy needs its own `LOG_ADMIN_KEY` (below) to read them.
- **Phone apps.** The App Store and Google Play builds are always built as prod (`npm run app:sync` -> `npm run build:app`: no stage, board on) and
  send logs to the live server.

- **Open all species (dev and test only).** The main menu (and species screen) on dev and test has a "Test copy
  only: open all species" button, so every species can be tried without earning its unlock. After it, Begin goes to
  the species screen even on a fresh save. It only changes that copy's save. A live
  build leaves it out, and `npm run build` fails if it ever shows up there (`scripts/prodcheck.mjs`).

To build a copy locally: `SPECIES_STAGE=test npm run build` (or `dev`). Unset means prod. Anything else is refused.

## One-time setup (Akshay's steps)

1. **A Cloudflare API token for GitHub.** In the Cloudflare dashboard: My Profile, API Tokens, Create Token, use the
   **Edit Cloudflare Workers** template, set Account Resources to your account and Zone Resources to All zones,
   then Create Token and copy it (Cloudflare shows it once).
2. **Give it to GitHub.** In the species repo on GitHub: Settings, Secrets and variables, Actions, New repository
   secret. Name `CLOUDFLARE_API_TOKEN`, value the token.
3. **Create the `dev` and `test` branches from `main`** (Claude does this once you say yes). The first push to each
   creates the `species-dev` and `species-test` Workers.
4. **Optional: read logs on dev and test.** After the first deploy, add a `LOG_ADMIN_KEY` secret to `species-dev`
   and `species-test` the same way the README describes for prod (Workers & Pages, the Worker, Settings, Variables
   and Secrets). Use a different value from prod's.
   If the dashboard then says to update your Wrangler configuration, ignore it: a secret must never go in
   `wrangler.jsonc`, which is public. Deploys keep secrets, and `keep_vars` keeps any variable set in the dashboard.
5. **Optional: stop the failing preview check.** Cloudflare's own preview build for the `species` Worker fails on
   every branch other than `main` (it has since #7). To stop the red cross on pull requests: Workers & Pages,
   species, Settings, Build, Branch control, turn off builds for non-production branches. Production builds from
   `main` stay on.

## itch.io

Each push to `main` also uploads the live build to https://mayflyspecies.itch.io/mayfly (`.github/workflows/itch.yml`).
It builds exactly as prod does (`npm run build`, no stage) and runs `butler push dist mayflyspecies/mayfly:html5
--userversion <VERSION>`, so the itch page shows the same version as the live game. No zip by hand any more.

- **Key:** the repository secret `BUTLER_API_KEY`, an itch API key (itch: Settings, API keys). If it is missing the
  workflow fails with a clear error and uploads nothing.
- **Pushes to `dev` and pull requests** only run `butler status`: a read-only check that the key works. They never
  change the itch page.
- **One-time on itch, after the first upload:** the butler upload appears as a new file on the game's Edit page, next
  to the zips uploaded by hand. Tick "This file will be played in the browser" on the new one, then delete (or hide)
  the old hand-made zip so players get the butler build. Later pushes replace the same upload, so this is needed once.
- **Rolling back itch:** ship the earlier version again through `test` and `main`, or upload an older zip by hand and
  mark it as the browser file.

## Rolling back prod

In the Cloudflare dashboard: Workers & Pages, species, Deployments, pick the earlier version, Rollback. Then revert
the change on `main` (through `test` as usual) so the next release doesn't bring it back.
