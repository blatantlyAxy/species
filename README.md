# Mayfly timeline (private)

This branch is not the game. It holds a small Worker that plays any past version of Mayfly, from 0.4.0 (the first
build in the history) to the newest on `dev`, at one private address: `species-timeline`. It is for Akshay only and is
not linked from the game, itch or the stores.

- `scripts/list-versions.sh` lists every version: the last commit on `dev` that carries it in `package.json`, plus
  the builds in `extras.tsv` (2.5.0 from `next`, which never shipped, and the 2.8.0 hex board from `test`).
- `scripts/build-all.sh` builds each one with `vite build` only into `site/versions/<version>/`, as the test copy
  (TEST label, Open all species and the test tools, as each was tried before release). The newest commit on `dev`
  is built as the dev copy, since free roam shows only there.
- `worker.js` answers every request from the chosen version's folder, so each build runs at `/` unchanged. The version
  is kept in a cookie and switched from `/timeline`, which also keeps each version's save apart.
- Private: nothing answers until `/open/<key>` has been opened once. Only the key's SHA-256 is in `wrangler.jsonc`.
- Quiet: a Content-Security-Policy blocks every outside address, so old builds send nothing to PostHog, GA4 or the
  live game's logs, and each build's service worker is replaced by one that removes itself.
- Deployed by `.github/workflows/timeline.yml` on a push to this branch, or by hand to pick up new versions.
