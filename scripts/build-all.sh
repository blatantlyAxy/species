#!/usr/bin/env bash
# Build every version in a list (label<TAB>commit<TAB>note<TAB>summary<TAB>stage, from list-versions.sh) from the repo at $1
# into $2/versions/<label>/, write $2/_tl/manifest.json, and keep one build log per version in $3.
# Only the game itself is built (vite build, with SPECIES_STAGE as listed; builds from before stages ignore it):
# no tests or type checks, which old commits may fail.
set -u
REPO=$1; OUT=$2; LOGS=$3; LIST=$4
HERE=$(cd "$(dirname "$0")" && pwd)
WT=$(mktemp -d)/wt
git -C "$REPO" worktree add --detach "$WT" HEAD >/dev/null 2>&1
mkdir -p "$OUT/versions" "$OUT/_tl" "$LOGS"
results=$(mktemp); lockhash=""
while IFS=$'\t' read -r label commit note summary stage; do
  [ -z "$label" ] && continue
  log="$LOGS/$label.log"
  git -C "$WT" checkout -q --force "$commit" >"$log" 2>&1
  git -C "$WT" clean -qfdx -e node_modules >>"$log" 2>&1
  h=$(sha1sum "$WT/package-lock.json" 2>/dev/null | cut -c1-40)
  if [ "$h" != "$lockhash" ]; then
    (cd "$WT" && rm -rf node_modules && npm ci --no-audit --no-fund --loglevel=error) >>"$log" 2>&1 && lockhash=$h || lockhash=""
  fi
  rm -rf "$WT/dist"
  if (cd "$WT" && SPECIES_STAGE="$stage" npx --no-install vite build) >>"$log" 2>&1 && [ -f "$WT/dist/index.html" ]; then
    rm -rf "$OUT/versions/$label"; cp -r "$WT/dist" "$OUT/versions/$label"; ok=true
  else ok=false; fi
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$label" "$commit" "$(git -C "$REPO" log -1 --format=%cI "$commit")" "$note" "$summary" "$ok" >> "$results"
  echo "$label $ok"
done < "$LIST"
node "$HERE/manifest.mjs" "$results" "$REPO/CHANGELOG.md" > "$OUT/_tl/manifest.json"
git -C "$REPO" worktree remove --force "$WT" >/dev/null 2>&1
